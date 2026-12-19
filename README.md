# Local LLM Demo Results

Browsable results from local LLM experiments — self-contained web demos (three.js and other libs) hosted via GitHub Pages.

**Live gallery:** https://danyo1399.github.io/local-llm-tests/

## Structure

```
index.html      gallery page — fetches demos.json and renders cards
demos.json      manifest: all demo metadata (single source of truth)
demos/          one folder per demo
  └── <id>/
      └── index.html
```

## Adding a demo

1. Create a folder: `demos/<id>/` with a self-contained `index.html` (or assets alongside it).
2. Add an entry to `demos.json`:

```json
{
  "id": "my-demo",
  "title": "Human-readable title",
  "description": "What the demo shows.",
  "entry": "demos/my-demo/index.html",
  "date": "YYYY-MM-DD",
  "model": {
    "name": "model-name:tag",
    "settings": { "temperature": 0.7, "top_p": 0.9 }
  },
  "engine": "inference engine + version",
  "libs": ["three@0.160.0"],
  "prompt": "optional: the prompt used to generate this demo, so viewers can try to replicate it"
}
```

3. Commit and push — the gallery updates automatically.

Metadata fields: `id`, `title`, `description`, `entry`, `date`, `model.name`, `model.settings` (free-form), `engine`, `libs`, `prompt` (optional — shown on the gallery card with a copy button so viewers can try to replicate the result with their own local model).
