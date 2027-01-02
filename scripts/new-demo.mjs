#!/usr/bin/env node
/**
 * Scaffold a new demo: creates the folder (auto-named <id>__<model-slug>),
 * a placeholder index.html, and adds a version to demos.json. Existing demo
 * ids get the version appended to their group and inherit the group's shared
 * fields (title, description, libs, prompt).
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
 *   --title        display title (default: id for a new demo, inherited for an existing one)
 *   --description  short description
 *   --prompt       reproduction prompt step; repeat for multiple steps
 *                  (--prompt "step 1" --prompt "step 2")
 *   --settings     model settings as a JSON string, e.g. '{"temperature":0.7}'
 *   --libs         comma-separated list, e.g. "three@0.160.0"
 *   --build        build command for source-only demos
 *   --date         YYYY-MM-DD (default: today)
 */
import { parseArgs } from 'node:util';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expectedFolder, versionKey, nextVariant, placeholderHtml, flattenDemos } from './lib.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

const { values: args } = parseArgs({
  options: {
    id: { type: 'string' },
    model: { type: 'string' },
    engine: { type: 'string' },
    harness: { type: 'string' },
    variant: { type: 'string' },
    title: { type: 'string' },
    description: { type: 'string' },
    prompt: { type: 'string', multiple: true },
    settings: { type: 'string' },
    libs: { type: 'string' },
    build: { type: 'string' },
    date: { type: 'string' },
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

const date = args.date ?? new Date().toISOString().slice(0, 10);
if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(new Date(`${date}T00:00:00Z`).getTime())) {
  fail(`--date '${date}' must be YYYY-MM-DD`);
}

let settings = {};
if (typeof args.settings === 'string' && args.settings.trim()) {
  try {
    settings = JSON.parse(args.settings);
  } catch {
    fail(`--settings is not valid JSON: ${args.settings}`);
  }
}

const libs = args.libs !== undefined ? args.libs.split(',').map((s) => s.trim()).filter(Boolean) : undefined;
const prompt = args.prompt !== undefined ? args.prompt.map((s) => s.trim()) : undefined;
if (prompt && prompt.some((s) => !s)) fail('--prompt steps must not be empty');
if (args.build !== undefined && !args.build.trim()) fail('--build must be a non-empty string');

const tree = join(ROOT, 'demos');
const manifestPath = join(ROOT, 'demos.json');

if (!existsSync(manifestPath)) fail(`manifest not found: ${manifestPath}`);

const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
if (!Array.isArray(manifest.demos)) fail(`${manifestPath}: missing 'demos' array`);

const groups = manifest.demos;
const flatDemos = flattenDemos(groups);
const harness = args.harness?.trim() || undefined;

// Versioning: same (id, model, harness) may exist multiple times, distinguished
// by variant. Auto-number v2, v3, ... when --variant is omitted.
let variant = args.variant ?? nextVariant(flatDemos, { id, model: { name: model }, harness });
const entryTuple = {
  id,
  model: { name: model },
  ...(harness ? { harness } : {}),
  ...(variant ? { variant } : {}),
};
if (flatDemos.some((d) => versionKey(d) === versionKey(entryTuple))) {
  fail(`a demo with id '${id}', model '${model}', harness '${harness ?? ''}', variant '${variant ?? ''}' already exists`);
}

const folder = expectedFolder(entryTuple);
const demoDir = join(tree, folder);
if (existsSync(demoDir)) fail(`folder already exists: demos/${folder}/`);

const version = {
  date,
  model: { name: model, settings },
  engine,
  ...(harness ? { harness } : {}),
  ...(variant ? { variant } : {}),
  ...(args.build !== undefined ? { build: args.build.trim() } : {}),
};

const existingGroup = groups.find((g) => g && typeof g === 'object' && g.id === id);

if (existingGroup) {
  if (!Array.isArray(existingGroup.versions)) fail(`demos.json: '${id}' has no 'versions' array`);
  // Explicitly supplied shared fields override the group only for this version.
  if (args.title !== undefined) version.title = args.title;
  if (args.description !== undefined) version.description = args.description;
  if (libs !== undefined) version.libs = libs;
  if (prompt !== undefined) version.prompt = prompt;
  existingGroup.versions.push(version);
} else {
  const group = {
    id,
    title: args.title ?? id,
    description: args.description ?? '',
    libs: libs ?? [],
    prompt: prompt ?? [],
    versions: [version],
  };
  groups.push(group);
}

mkdirSync(demoDir, { recursive: true });
const placeholderDemo = {
  id,
  title: existingGroup ? version.title ?? existingGroup.title ?? id : version.title ?? args.title ?? id,
  model: version.model,
  engine: version.engine,
  harness: version.harness,
  variant: version.variant,
};
writeFileSync(join(demoDir, 'index.html'), placeholderHtml(placeholderDemo));
writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);

console.log(`created demos/${folder}/`);
if (variant) console.log(`  variant: ${variant}`);
console.log(`  - index.html (placeholder — replace with demo output)`);
console.log(existingGroup ? `  - appended version to '${id}' in demos.json` : `  - appended entry to demos.json`);
console.log('next: replace the placeholder, then run: npm run build');
