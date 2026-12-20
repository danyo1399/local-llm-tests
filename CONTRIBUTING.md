# Contributing a demo

Community demos are submitted via pull request. They are clearly separated from
curated demos and shown under a "not verified" warning — community submissions
must **only** add files under `community/`.

## Rules

1. **Only touch `community/` and its manifest.** PRs that modify `demos/`,
   `demos.json`, build scripts, or CI will be closed without review.
2. **Let the tooling name your folder.** Run:

   ```sh
   npm run new-demo -- --id maze --model "llama3.1:8b" --engine ollama --community --author your-handle
   ```

   This creates `community/maze__llama3-1-8b/` (folder convention:
   `<demo-id>__<model-slug>[__<harness-slug>]`, slugs lowercased with unsafe
   chars → `-`; the harness suffix appears when `--harness` is given),
   writes a placeholder `index.html`, and appends your manifest entry.
3. **Self-contained demo**: a single `index.html` (plus local assets in the same
   folder). CDN libraries are fine; references to files outside your folder
   (`../`) will fail validation.
4. **Include the prompt** (optional but encouraged) via `--prompt` so others
   can try to replicate your result.

## Manifest fields

The scaffold handles these; no `entry` field needed — it's derived from
`id` + `model.name`:

| Field | Required | Notes |
|---|---|---|
| `id` | yes | lowercase, dashes; a demo is `(id, model, harness, variant)` — share an `id` across versions |
| `title` | default = id | display title |
| `description` | no | short description for the gallery card |
| `date` | yes | YYYY-MM-DD (defaults to today) |
| `model.name` | yes | model identifier, e.g. `Jundot/Qwen4-35B-A3B-oQ6h-mtp` |
| `model.settings` | no | free-form JSON (temperature, top_p, …) |
| `engine` | yes | inference engine, e.g. `omlx` |
| `harness` | no | agent/harness used to produce the demo, e.g. `pi` |
| `variant` | no | slug distinguishing versions of one demo (e.g. `temp-1`); `new-demo` auto-numbers (`v2`, …) when omitted |
| `libs` | no | e.g. `three@0.160.0` |
| `prompt` | no | array of strings — one per step; shown with per-step and "copy all" buttons |
| `author` | yes (community) | your handle |
| `build` | no | shell command run at build time (cwd = demo folder) for demos that ship as unbuilt source; see below |

## Demos that need a build step

Most demos are a single `index.html` (or a built page with local assets) and
need nothing else. If a demo ships as **unbuilt source** (e.g. a Vite project
whose `index.html` still references `/src/...`), validation will fail until
either:

- the folder contains a built page (a committed build output, or a nested
  `dist/`/`build/` directory — the build promotes it automatically), or
- the manifest entry declares a `build` command, e.g.:

  ```json
  "build": "npm ci && npx vite build --base=./"
  ```

  It runs only in `npm run build` (deploy), not in `npm run check` (PR
  validation), so PRs don't need network access.

If you use `npm ci` in the command, the demo's `package-lock.json` must pin
**all platforms'** optional dependencies (native binaries like rolldown/esbuild
bindings). A lockfile generated on one machine may only pin that machine's
binding and will fail on the Linux CI runner. Regenerate with:

```sh
rm -rf node_modules package-lock.json && npm install
```

## Steps

1. Scaffold: `npm run new-demo -- ... --community --author your-handle`
2. Replace the placeholder `index.html` with your demo
3. If you edited `community/demos.json` by hand instead of using `new-demo`, run `npm run sync` to create the folder; then validate with `npm run check`
4. Open a pull request and complete the checklist. CI runs the same validator;
   the PR cannot merge until validation passes.

Tip: enable the pre-commit hook to run the same check locally before every
commit (takes ~100ms):

```
git config core.hooksPath .githooks
```

## Session transcripts (optional)

To make the session that produced a demo viewable from the gallery, drop a
`transcript.<ext>` file in the demo folder (e.g. `transcript.md`,
`transcript.txt`, `transcript.jsonl`). Nothing goes in the manifest — the
build detects the file and the gallery adds a 📜 Transcript button.

- `transcript.md` renders as Markdown; any other extension renders as plain
  text (more renderers may be added over time, with plain text as the fallback)
- If several `transcript.*` files exist, `transcript.md` wins, then alphabetical

## What the build does

- Validates both manifests (schema, id uniqueness across curated + community,
  folder naming convention, demo files exist and are HTML, community demos
  stay inside their own folder)
- Detects orphan folders (demo folders not referenced by a manifest)
- Resolves each demo's entry: a complete page at the folder root is used as-is;
  an unbuilt dev entry with a nested `dist/`/`build/` page promotes that build;
  source-only demos must declare a `build` command. Root-absolute `src`/`href`
  refs in the entry are rewritten to relative so demos work under the Pages
  base path, and refs to missing files fail the build
- Detects optional `transcript.*` files in demo folders and wires them into
  the built manifest for the gallery's transcript viewer
- Builds `dist/` (the exact site served by GitHub Pages) deterministically
