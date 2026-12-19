# Contributing a demo

Community demos are submitted via pull request. They are clearly separated from
curated demos and shown under a "not verified" warning — community submissions
must **only** add files under `community/`.

## Rules

1. **Only touch `community/` and its manifest.** PRs that modify `demos/`,
   `demos.json`, build scripts, or CI will be closed without review.
2. **One folder per demo**, named `<demo-id>__<model-slug>` where
   `<model-slug>` is the model name lowercased with `:`, `.`, `/` and other
   unsafe characters replaced by `-`.
   Example: model `Jundot/Qwen4-35B-A3B-oQ6h-mtp`, id `train` →
   `community/train__jundot-qwen4-35b-a3b-oq6h-mtp/`
3. **Self-contained demo**: a single `index.html` (plus local assets in the same
   folder). CDN libraries are fine; references to files outside your folder
   (`../`) will fail validation.
4. **Include the prompt** (optional but encouraged) in the `prompt` field so
   others can try to replicate your result.

## Steps

1. Create your demo folder and add an entry to `community/demos.json`:

   ```json
   {
     "id": "maze",
     "title": "Maze generator",
     "description": "Randomized maze rendered with three.js.",
     "entry": "community/maze__llama3-1-8b/index.html",
     "date": "2025-12-20",
     "model": {
       "name": "llama3.1:8b",
       "settings": { "temperature": 0.7, "top_p": 0.9 }
     },
     "engine": "ollama",
     "libs": ["three@0.160.0"],
     "author": "your-handle",
     "prompt": "Create a single-file three.js maze generator…"
   }
   ```

   Required: `id`, `title`, `description`, `entry`, `date`, `model` (with
   `model.name`), `engine`, `author`. Optional: `libs`, `prompt`.

2. Validate locally — the build script enforces everything above:

   ```sh
   python3 scripts/build.py --check
   ```

3. Open a pull request and complete the checklist. CI runs the same validator;
   the PR cannot merge until validation passes.

## What the build does

- Validates both manifests (schema, id uniqueness across curated + community,
  folder naming convention, entry files exist and are HTML, community demos
  stay inside their folder)
- Detects orphan folders (demo folders not referenced by a manifest)
- Builds `dist/` (the exact site served by GitHub Pages) deterministically
