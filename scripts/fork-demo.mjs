#!/usr/bin/env node
/**
 * Fork an existing demo into a new version: copies its manifest entry
 * (metadata preserved), applies your overrides, and scaffolds a placeholder
 * index.html — the demo content must be regenerated under the new settings.
 * The source demo's HTML is never copied.
 *
 * Usage:
 *   npm run fork-demo -- --from train --harness codex
 *   npm run fork-demo -- --from train --model "llama3.1:8b" --engine ollama
 *   npm run fork-demo -- --from train --variant temp-1 --settings '{"temperature":1}'
 *
 * Options:
 *   --from       id of the demo to fork [required]
 *   --variant    which version to fork (default: newest by date)
 *   --to-tree    fork into community/ instead of the source's tree
 *
 * Any field flag overrides the copied value; omitted fields are preserved:
 *   --id --model --engine --harness --variant --title --description
 *   --settings (JSON) --prompt (repeatable) --libs (comma list) --date
 */
import { parseArgs } from 'node:util';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expectedFolder, nextVariant, placeholderHtml } from './lib.mjs';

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
    toTree: { type: 'string' },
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

// Locate source demo in either manifest (curated first)
const trees = {
  curated: { dir: join(ROOT, 'demos'), manifest: join(ROOT, 'demos.json') },
  community: { dir: join(ROOT, 'community'), manifest: join(ROOT, 'community', 'demos.json') },
};

let source = null;
let sourceTree = null;
for (const [name, tree] of Object.entries(trees)) {
  if (!existsSync(tree.manifest)) continue;
  const demos = JSON.parse(readFileSync(tree.manifest, 'utf8')).demos ?? [];
  const matches = demos.filter((d) => d.id === args.from);
  if (!matches.length) continue;
  const pick = args.variant
    ? matches.find((d) => d.variant === args.variant)
    : [...matches].sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))[0];
  if (!pick) fail(`no version '${args.variant}' of '${args.from}' in ${name}`);
  source = pick;
  sourceTree = { name, ...tree, demos };
  break;
}
if (!source) fail(`no demo with id '${args.from}' found`);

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

// Target tree
const targetName = args.toTree ?? sourceTree.name;
if (!trees[targetName]) fail(`--to-tree must be 'curated' or 'community'`);
const target = trees[targetName];
const targetDemos = targetName === sourceTree.name
  ? sourceTree.demos
  : (JSON.parse(readFileSync(target.manifest, 'utf8')).demos ?? []);

// Resolve variant: explicit --variant wins; otherwise auto-number only when
// the forked tuple collides with an existing demo (e.g. forking itself).
if (args.variant !== undefined) {
  entry.variant = args.variant;
} else {
  const auto = nextVariant(targetDemos, entry);
  if (auto) entry.variant = auto;
  else delete entry.variant; // overrides changed the tuple: keep it clean
}

const folder = expectedFolder(entry);
const srcFolder = join(sourceTree.dir, expectedFolder(source));
const dstDir = join(target.dir, folder);

if (existsSync(dstDir)) fail(`folder already exists: ${targetName}/${folder}/`);
if (!existsSync(srcFolder)) fail(`source folder missing: ${expectedFolder(source)}`);

mkdirSync(dstDir, { recursive: true });
writeFileSync(join(dstDir, 'index.html'), placeholderHtml(entry));
targetDemos.push(entry);
writeFileSync(target.manifest, `${JSON.stringify({ demos: targetDemos }, null, 2)}\n`);

console.log(`forked '${source.id}' -> ${targetName}/${folder}/`);
console.log(`  metadata copied from ${sourceTree.name}/${expectedFolder(source)}/ (HTML not copied)`);
if (entry.variant) console.log(`  variant: ${entry.variant}`);
console.log(`next: regenerate index.html under the new settings, then run: npm run build`);
