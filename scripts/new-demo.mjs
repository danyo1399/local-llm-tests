#!/usr/bin/env node
/**
 * Scaffold a new demo: creates the folder (auto-named <id>__<model-slug>),
 * a placeholder index.html, and appends an entry to the manifest.
 *
 * Usage:
 *   npm run new-demo -- --id cube-rain --model "Jundot/Qwen4-35B-A3B-oQ6h-mtp" --engine omlx
 *
 * Options:
 *   --id           demo id (lowercase, dashes) [required]
 *   --model        model name (folder slug is derived from it) [required]
 *   --engine       inference engine [required]
 *   --harness      agent/harness used to produce the demo (also added to folder name)
 *   --variant      variant slug for multiple versions of one demo (e.g. temp-1);
 *                  auto-numbered (v2, v3, ...) when omitted and the
 *                  (id, model, harness) combination already exists
 *   --title        display title (default: id)
 *   --description  short description
 *   --prompt       reproduction prompt step; repeat for multiple steps
 *                  (--prompt "step 1" --prompt "step 2")
 *   --settings     model settings as a JSON string, e.g. '{"temperature":0.7}'
 *   --libs         comma-separated list, e.g. "three@0.160.0"
 *   --date         YYYY-MM-DD (default: today)
 *   --community    scaffold under community/ instead of demos/ (requires --author)
 *   --author       author handle (community submissions)
 */
import { parseArgs } from 'node:util';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expectedFolder, versionKey } from './lib.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

const { values: args } = parseArgs({
  options: {
    id: { type: 'string' },
    model: { type: 'string' },
    engine: { type: 'string' },
    harness: { type: 'string' },
    variant: { type: 'string' },
    title: { type: 'string' },
    description: { type: 'string', default: '' },
    prompt: { type: 'string', multiple: true },
    settings: { type: 'string', default: '' },
    libs: { type: 'string', default: '' },
    date: { type: 'string' },
    community: { type: 'boolean', default: false },
    author: { type: 'string', default: '' },
  },
});

function fail(msg) {
  console.error(`error: ${msg}`);
  process.exit(1);
}

const { id, model, engine } = args;
if (!id) fail('--id is required');
if (!/^[a-z0-9][a-z0-9-]*$/.test(id)) fail(`--id '${id}' must match /^[a-z0-9][a-z0-9-]*$/`);
if (!model) fail('--model is required');
if (!engine) fail('--engine is required');
if (args.community && !args.author.trim()) fail('--community requires --author');

const date = args.date ?? new Date().toISOString().slice(0, 10);
if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(new Date(`${date}T00:00:00Z`).getTime())) {
  fail(`--date '${date}' must be YYYY-MM-DD`);
}

let settings = {};
if (args.settings.trim()) {
  try {
    settings = JSON.parse(args.settings);
  } catch {
    fail(`--settings is not valid JSON: ${args.settings}`);
  }
}
const libs = args.libs ? args.libs.split(',').map((s) => s.trim()).filter(Boolean) : [];
const prompt = (args.prompt ?? []).map((s) => s.trim());
if (prompt.some((s) => !s)) fail('--prompt steps must not be empty');

const treeName = args.community ? 'community' : 'demos';
const tree = join(ROOT, treeName);
const manifestPath = args.community ? join(tree, 'demos.json') : join(ROOT, 'demos.json');
const title = args.title ?? id;

if (!existsSync(manifestPath)) fail(`manifest not found: ${manifestPath}`);

const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
if (!Array.isArray(manifest.demos)) fail(`${manifestPath}: missing 'demos' array`);

// Versioning: same (id, model, harness) may exist multiple times, distinguished
// by variant. Auto-number v2, v3, ... when --variant is omitted.
let variant = args.variant;
if (!variant) {
  const same = manifest.demos.filter(
    (d) => d.id === id && d.model?.name === model && (d.harness ?? '') === (args.harness ?? '')
  );
  if (same.length) {
    let n = 2;
    while (same.some((d) => d.variant === `v${n}`)) n++;
    variant = `v${n}`;
  }
}
const entryTuple = {
  id,
  model: { name: model },
  ...(args.harness ? { harness: args.harness } : {}),
  ...(variant ? { variant } : {}),
};
if (manifest.demos.some((d) => versionKey(d) === versionKey(entryTuple))) {
  fail(`a demo with id '${id}', model '${model}', harness '${args.harness ?? ''}', variant '${variant ?? ''}' already exists`);
}

const folder = expectedFolder(entryTuple);
const demoDir = join(tree, folder);
if (existsSync(demoDir)) fail(`folder already exists: ${treeName}/${folder}/`);

// Placeholder demo page — replace with the LLM-generated output
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const placeholder = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${esc(title)}</title>
<style>
  body { margin: 0; min-height: 100vh; display: grid; place-items: center;
         background: #0f1419; color: #e6edf3;
         font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif; }
  main { text-align: center; padding: 24px; }
  h1 { font-weight: normal; }
  p { color: #8b98a5; }
  code { background: #1a2129; padding: 2px 6px; border-radius: 4px; }
</style>
</head>
<body>
<main>
  <h1>${esc(title)}</h1>
  <p>⏳ Demo pending — replace <code>index.html</code> with the generated output.</p>
  <p>Model: ${esc(model)} · Engine: ${esc(engine)}</p>
</main>
</body>
</html>
`;

mkdirSync(demoDir, { recursive: true });
writeFileSync(join(demoDir, 'index.html'), placeholder);

const entry = {
  id,
  title,
  description: args.description,
  date,
  model: { name: model, settings },
  engine,
  ...(args.harness ? { harness: args.harness } : {}),
  ...(variant ? { variant } : {}),
  libs,
  prompt,
  ...(args.community ? { author: args.author } : {}),
};
manifest.demos.push(entry);

writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);

console.log(`created ${treeName}/${folder}/`);
if (variant) console.log(`  variant: ${variant}`);
console.log(`  - index.html (placeholder — replace with demo output)`);
console.log(`  - appended entry to ${args.community ? 'community/demos.json' : 'demos.json'}`);
console.log(`next: replace the placeholder, then run: npm run build`);
