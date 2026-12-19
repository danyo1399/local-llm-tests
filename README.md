# Local LLM Demo Results

Browsable results from local LLM experiments — self-contained web demos (three.js and other libs) hosted via GitHub Pages.

**Live gallery:** https://danyo1399.github.io/local-llm-tests/

## Structure

```
index.html                  gallery page — fetches the built demos.json
demos.json                  CURATED manifest (maintainer only)
demos/                      curated demos, one folder each
community/
├── demos.json              COMMUNITY manifest (public PRs add entries here)
└── <id>__<model-slug>/     community demos
scripts/build.py            validator + deterministic site builder
.github/workflows/ci.yml    validate on PR; build + deploy dist/ to Pages on main
CONTRIBUTING.md             how the public submits demos via pull request
dist/                       GENERATED (git-ignored) — what Pages serves
```

## Demo folder naming convention

`<demo-id>__<model-slug>` — e.g. `train__jundot-qwen4-35b-a3b-oq6h-mtp`.
The model slug is the model name lowercased with `:`, `.`, `/`, etc. replaced
by `-`. The build script enforces this and fails if manifest and folder
disagree, so demos are also browsable via the file system.

## Trust model

- **Curated** (`demos/`, `demos.json`): maintainer-reviewed, merged directly.
- **Community** (`community/`): submitted via pull request, CI-validated, and
  displayed separately with a "not verified" warning. Community PRs may only
  add files under `community/`.

## Build

```sh
python3 scripts/build.py          # validate + build dist/
python3 scripts/build.py --check  # validate only (what CI runs on PRs)
```

Validation covers: required manifest fields, id format + global uniqueness,
date format, folder naming convention, entry files exist and are HTML,
community demos staying inside their own folder, and orphan folders.

`dist/` is deployed to GitHub Pages by the CI workflow on every push to `main`.
To preview locally: build, then `python3 -m http.server -d dist 8000`.

## Adding a demo (maintainer)

1. Create `demos/<id>__<model-slug>/index.html`.
2. Add an entry to `demos.json` (see `CONTRIBUTING.md` for the schema).
3. Push to `main` — CI validates and deploys.

## Adding a demo (public)

See [CONTRIBUTING.md](CONTRIBUTING.md) — submit via pull request.
