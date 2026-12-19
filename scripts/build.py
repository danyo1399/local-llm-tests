#!/usr/bin/env python3
"""Validate demo manifests and build dist/ for GitHub Pages.

Usage:
    python3 scripts/build.py           # validate + build dist/
    python3 scripts/build.py --check   # validate only (CI on PRs)

Deterministic: same inputs -> same dist/. Exits non-zero with a list of
per-entry errors if validation fails.
"""
import argparse
import json
import re
import shutil
import sys
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DIST = ROOT / "dist"

ID_RE = re.compile(r"^[a-z0-9][a-z0-9-]*$")
REQUIRED_FIELDS = ["id", "title", "description", "entry", "date", "engine"]
REQUIRED_OBJECT_FIELDS = ["model"]  # validated separately
CROSS_ORIGIN_ESCAPE_RE = re.compile(r"""(?:src|href)\s*=\s*["'][^"']*\.\./""", re.IGNORECASE)

errors: list[str] = []


def err(msg: str) -> None:
    errors.append(msg)


def slugify(name: str) -> str:
    """Model name -> filesystem-safe slug: 'Jundot/Qwen4-35B' -> 'jundot-qwen4-35b'."""
    return re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")


def expected_folder(demo: dict) -> str | None:
    """Folder name convention: <id>__<model-slug>."""
    demo_id = demo.get("id")
    model = (demo.get("model") or {}).get("name")
    if not isinstance(demo_id, str) or not isinstance(model, str) or not model:
        return None
    return f"{demo_id}__{slugify(model)}"


def validate_entry(demo: dict, source: str, seen_ids: set[str]) -> None:
    where = f"[{source}] {demo.get('id', '<missing id>')}:"

    # Required fields
    for field in REQUIRED_FIELDS:
        value = demo.get(field)
        if not isinstance(value, str) or not value.strip():
            err(f"{where} missing or empty required field '{field}'")
    model = demo.get("model")
    if not isinstance(model, dict) or not isinstance(model.get("name"), str) or not model["name"].strip():
        err(f"{where} model.name must be a non-empty string")
        model = None
    if source == "community" and not str(demo.get("author", "")).strip():
        err(f"{where} community demos require 'author'")

    # id format + global uniqueness
    demo_id = demo.get("id")
    if isinstance(demo_id, str):
        if not ID_RE.match(demo_id):
            err(f"{where} id '{demo_id}' must match {ID_RE.pattern}")
        if demo_id in seen_ids:
            err(f"{where} duplicate id '{demo_id}' (must be unique across curated + community)")
        seen_ids.add(demo_id)

    # Date format
    date = demo.get("date")
    if isinstance(date, str) and date.strip():
        try:
            datetime.strptime(date, "%Y-%m-%d")
        except ValueError:
            err(f"{where} date '{date}' must be YYYY-MM-DD")

    # Folder naming convention: <id>__<model-slug>
    exp = expected_folder(demo) if (demo_id and model) else None
    entry = demo.get("entry")
    if isinstance(entry, str) and exp:
        folder = Path(entry).parent.name
        if folder != exp:
            err(f"{where} folder '{folder}' violates convention; rename to '{exp}'")

    # Entry path: inside the source tree, no escapes, file exists
    if isinstance(entry, str) and entry.strip():
        p = Path(entry)
        if ".." in p.parts:
            err(f"{where} entry '{entry}' must not contain '..'")
        elif not (ROOT / p).is_file():
            err(f"{where} entry file not found: {entry}")
        else:
            html = (ROOT / p).read_text(encoding="utf-8", errors="replace")
            if not html.strip():
                err(f"{where} entry file is empty: {entry}")
            elif "<html" not in html.lower():
                err(f"{where} entry file does not look like an HTML document: {entry}")
            if source == "community" and CROSS_ORIGIN_ESCAPE_RE.search(html):
                err(f"{where} community demo must not reference files outside its folder ('../' in src/href): {entry}")

    # Community demos must live under community/
    if source == "community" and isinstance(entry, str) and not entry.startswith("community/"):
        err(f"{where} community entry must start with 'community/': {entry}")


def load_manifest(path: Path, source: str, seen_ids: set[str]) -> list[dict]:
    if not path.is_file():
        err(f"missing manifest: {path.relative_to(ROOT)}")
        return []
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as e:
        err(f"{path.relative_to(ROOT)}: invalid JSON ({e})")
        return []
    demos = data.get("demos")
    if not isinstance(demos, list):
        err(f"{path.relative_to(ROOT)}: must contain a 'demos' array")
        return []
    for demo in demos:
        if not isinstance(demo, dict):
            err(f"{path.relative_to(ROOT)}: each demo must be an object")
            continue
        validate_entry(demo, source, seen_ids)
    return [{**demo, "source": source} for demo in demos if isinstance(demo, dict)]


def check_orphan_folders(source: str, tree: Path, manifest: list[dict]) -> None:
    """Every demo folder must be referenced by its manifest."""
    if not tree.is_dir():
        return
    referenced = {Path(d["entry"]).parent.name for d in manifest if isinstance(d.get("entry"), str)}
    for child in sorted(tree.iterdir()):
        if child.is_dir() and child.name not in referenced:
            err(f"[{source}] orphan folder '{child.name}/' not referenced by {tree.name}/demos.json")


def build(demos: list[dict]) -> None:
    if DIST.exists():
        shutil.rmtree(DIST)
    DIST.mkdir()
    shutil.copy2(ROOT / "index.html", DIST / "index.html")
    for source_tree in ("demos", "community"):
        tree = ROOT / source_tree
        if not tree.is_dir():
            continue
        for child in sorted(tree.iterdir()):
            if child.is_dir():
                shutil.copytree(child, DIST / source_tree / child.name)
    # Merged manifest: curated first (by id), then community (by id)
    demos = sorted(demos, key=lambda d: (0 if d.get("source") == "curated" else 1, d.get("id", "")))
    (DIST / "demos.json").write_text(
        json.dumps({"demos": demos}, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )
    print(f"built dist/ with {len(demos)} demo(s)")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="validate only, do not build")
    args = parser.parse_args()

    seen_ids: set[str] = set()
    curated = load_manifest(ROOT / "demos.json", "curated", seen_ids)
    community = load_manifest(ROOT / "community" / "demos.json", "community", seen_ids)
    check_orphan_folders("curated", ROOT / "demos", curated)
    check_orphan_folders("community", ROOT / "community", community)

    if errors:
        print(f"validation FAILED with {len(errors)} error(s):", file=sys.stderr)
        for e in errors:
            print(f"  - {e}", file=sys.stderr)
        return 1

    print(f"validation OK ({len(curated)} curated, {len(community)} community)")
    if not args.check:
        build(curated + community)
    return 0


if __name__ == "__main__":
    sys.exit(main())
