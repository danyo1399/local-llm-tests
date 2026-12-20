#!/usr/bin/env node
/**
 * Fork an existing demo into a new version: copies its manifest entry
 * (metadata preserved), applies your overrides, and creates an empty folder.
 * The demo content must be regenerated under the new settings — validation
 * fails until index.html exists.
 *
 * Usage:
 *   npm run fork-demo -- --from train --harness codex
 *   npm run fork-demo -- --from train --model "llama3.1:8b" --engine ollama
 *   npm run fork-demo -- --from train --variant temp-1 --settings '{"temperature":1}'
 *
 * Options:
 *   --from       id of the demo to fork [required]
 *   --variant    which version to fork (default: newest by date)
 *
 * Any field flag overrides the copied value; omitted fields are preserved:
 *   --id --model --engine --harness --variant --title --description
 *   --settings (JSON) --prompt (repeatable) --libs (comma list) --date
 */
import { parseArgs } from 'node:util';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expectedFolder, nextVariant } from './lib.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

const { values: args } = parseArgs({
  options: {
    from: { type: 'string' },
    variant: { type: 'string' },
    id: { type: 'string' },
    model: { type: 'string' },
    engine: { type: 'string' },
    harness: { type: 'string' },
    title: { type: 'string' },
    description: { type: 'string' },
    settings: { type: 'string' },
    prompt: { type: 'string', multiple: true },
    libs: { type: 'string' },
    date: { type: 'string' },
  },
});

function fail(msg) {
  console.error(`error: ${msg}`);
  process.exit(1);
}

if (!args.from) fail('--from <demo-id> is required');

let settings;
if (args.settings !== undefined) {
  try {
    settings = JSON.parse(args.settings);
  } catch {
    fail(`--settings is not valid JSON: ${args.settings}`);
  }
}

// Locate the source demo in the manifest
const manifestPath = join(ROOT, 'demos.json');
const treeDir = join(ROOT, 'demos');

let source = null;
if (!existsSync(manifestPath)) fail(`manifest not found: ${manifestPath}`);
const demos = JSON.parse(readFileSync(manifestPath, 'utf8')).demos ?? [];
const matches = demos.filter((d) => d.id === args.from);
if (!matches.length) fail(`no demo with id '${args.from}' found`);
{
  const pick = args.variant
    ? matches.find((d) => d.variant === args.variant)
    : [...matches].sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))[0];
  if (!pick) fail(`no version '${args.variant}' of '${args.from}'`);
  source = pick;
}

// Apply overrides
const entry = JSON.parse(JSON.stringify(source)); // deep copy
if (args.id !== undefined) entry.id = args.id;
if (args.model !== undefined) entry.model = { ...entry.model, name: args.model };
if (args.engine !== undefined) entry.engine = args.engine;
if (args.harness !== undefined) entry.harness = args.harness;
if (args.title !== undefined) entry.title = args.title;
if (args.description !== undefined) entry.description = args.description;
if (settings !== undefined) entry.model = { ...entry.model, settings };
if (args.prompt !== undefined) entry.prompt = args.prompt.map((s) => s.trim());
if (args.libs !== undefined) entry.libs = args.libs.split(',').map((s) => s.trim()).filter(Boolean);
if (args.date !== undefined) entry.date = args.date;

// Resolve variant: explicit --variant wins; otherwise auto-number only when
// the forked tuple collides with an existing demo (e.g. forking itself).
if (args.variant !== undefined) {
  entry.variant = args.variant;
} else {
  const auto = nextVariant(demos, entry);
  if (auto) entry.variant = auto;
  else delete entry.variant; // overrides changed the tuple: keep it clean
}

const folder = expectedFolder(entry);
const srcFolder = join(treeDir, expectedFolder(source));
const dstDir = join(treeDir, folder);

if (existsSync(dstDir)) fail(`folder already exists: demos/${folder}/`);
if (!existsSync(srcFolder)) fail(`source folder missing: ${expectedFolder(source)}`);

mkdirSync(dstDir, { recursive: true });
demos.push(entry);
writeFileSync(manifestPath, `${JSON.stringify({ demos }, null, 2)}\n`);

console.log(`forked '${source.id}' -> demos/${folder}/ (empty)`);
console.log(`  metadata copied from demos/${expectedFolder(source)}/ (HTML not copied)`);
if (entry.variant) console.log(`  variant: ${entry.variant}`);
console.log(`next: generate index.html in the folder under the new settings, then run: npm run build`);
