#!/usr/bin/env node
/**
 * Validate the demo manifest and build dist/ for GitHub Pages.
 *
 * Usage:
 *   npm run build           # auto-fix folder names, validate, build dist/
 *   npm run check           # validate only, no changes (CI on PRs)
 *
 * demos.json groups each demo's shared fields once (title, description, libs,
 * prompt) with a 'versions' array holding run-specific fields (date, model,
 * engine, harness, variant, build). Build expands groups into the flat
 * dist/demos.json consumed by the gallery.
 *
 * Demo folders follow the convention <id>__<model-slug> (see slugify()).
 * The manifest does NOT contain entry paths — they are derived from
 * id + model.name:
 *   demos/<id>__<model-slug>/index.html
 *
 * In build mode, folders named <id>/ are auto-renamed to the convention.
 * Exits non-zero with per-entry errors if validation fails.
 *
 * Demos are agent-generated and may ship in any shape; the entry is resolved
 * at copy time (see classifyDemoLayout()):
 *   - static single-file/built page at the folder root -> copied as-is
 *   - unbuilt dev entry with a nested dist//build/ page -> that build is
 *     promoted to the demo root in dist/
 *   - source-only project -> run the manifest's optional 'build' command
 *     (shell, cwd = demo folder) before resolving, e.g.
 *     "build": "npm ci && npx vite build --base=./"
 * Absolute (root) src/href refs in the entry are rewritten to relative ones
 * so demos work under the GitHub Pages project base path.
 */
import { readdirSync, readFileSync, writeFileSync, existsSync, rmSync, mkdirSync, cpSync, renameSync, statSync } from 'node:fs';
import { join, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { slugify, expectedFolder, folderPrefixes, versionKey, derivedEntry, derivedTranscript, classifyDemoLayout, rewriteAbsoluteRefs, findMissingRefs, expandVersion, flattenDemos } from './lib.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = join(ROOT, 'dist');
const DEMOS_DIR = join(ROOT, 'demos');
const MANIFEST = join(ROOT, 'demos.json');

const ID_RE = /^[a-z0-9][a-z0-9-]*$/;
const REQUIRED_FIELDS = ['id', 'date', 'engine']; // model validated separately

const errors = [];
const err = (msg) => errors.push(msg);

/**
 * Rename stale folders to the convention when needed (build mode only):
 * Migrates any stale prefix: <id>/, <id>__<model>/, <id>__<model>__<harness>/ -> expected folder.
 */
function autofixFolders(demos) {
  if (!existsSync(DEMOS_DIR)) return;
  for (const demo of demos) {
    const exp = expectedFolder(demo);
    const { id } = demo;
    if (!exp || typeof id !== 'string') continue;
    if (existsSync(join(DEMOS_DIR, exp))) continue;
    const candidates = [id, ...folderPrefixes(demo)];
    for (const stale of candidates) {
      if (stale !== exp && existsSync(join(DEMOS_DIR, stale))) {
        renameSync(join(DEMOS_DIR, stale), join(DEMOS_DIR, exp));
        console.log(`renamed demos/${stale}/ -> demos/${exp}/ (folder convention)`);
        break;
      }
    }
  }
}

function validateEntry(demo, seenIds) {
  const where = `[demos] ${demo.id ?? '<missing id>'}:`;

  for (const field of REQUIRED_FIELDS) {
    const value = demo[field];
    if (typeof value !== 'string' || !value.trim()) {
      err(`${where} missing or empty required field '${field}'`);
    }
  }
  const model = demo.model;
  if (typeof model?.name !== 'string' || !model.name.trim()) {
    err(`${where} model.name must be a non-empty string`);
  }
  if ('entry' in demo) {
    err(`${where} 'entry' is no longer used; remove it (it is derived from id + model.name)`);
  }
  if (demo.harness !== undefined && (typeof demo.harness !== 'string' || !demo.harness.trim())) {
    err(`${where} harness must be a non-empty string when present`);
  }
  if (demo.variant !== undefined && (typeof demo.variant !== 'string' || !/^[a-z0-9][a-z0-9-]*$/.test(demo.variant))) {
    err(`${where} variant '${demo.variant}' must be lowercase with dashes only (e.g. 'temp-1'), or omit it`);
  }
  if (demo.build !== undefined && (typeof demo.build !== 'string' || !demo.build.trim())) {
    err(`${where} 'build' must be a non-empty shell command when present`);
  }
  if (demo.prompt !== undefined) {
    if (!Array.isArray(demo.prompt) || demo.prompt.some((p) => typeof p !== 'string' || !p.trim())) {
      err(`${where} prompt must be an array of non-empty strings (one entry per step)`);
    }
  }

  const { id } = demo;
  if (typeof id === 'string') {
    if (!ID_RE.test(id)) err(`${where} id '${id}' must match ${ID_RE}`);
    const key = versionKey(demo);
    if (seenIds.has(key)) {
      err(`${where} duplicate demo: id '${id}' + model + harness + variant already exists (use 'variant' to distinguish versions)`);
    }
    seenIds.add(key);
  }

  const date = demo.date;
  if (typeof date === 'string' && date.trim()) {
    const parsed = new Date(`${date}T00:00:00Z`);
    if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) {
      err(`${where} date '${date}' must be YYYY-MM-DD`);
    }
  }

  const exp = expectedFolder(demo);
  if (exp) {
    const entryPath = join(DEMOS_DIR, exp, 'index.html');
    if (!existsSync(entryPath)) {
      err(`${where} missing demos/${exp}/index.html (folder must follow '<id>__<model-slug>[__<harness-slug>]' convention)`);
    } else {
      const html = readFileSync(entryPath, 'utf8');
      if (!html.trim()) {
        err(`${where} index.html is empty: demos/${exp}/index.html`);
      } else if (!/<html/i.test(html)) {
        err(`${where} index.html does not look like an HTML document: demos/${exp}/index.html`);
      }
    }
  }
}

function readManifest(path) {
  try {
    const data = JSON.parse(readFileSync(path, 'utf8'));
    return Array.isArray(data.demos) ? flattenDemos(data.demos) : null;
  } catch {
    return null;
  }
}

function loadManifest(path, seenIds) {
  if (!existsSync(path)) {
    err(`missing manifest: ${path.slice(ROOT.length + 1)}`);
    return [];
  }
  let data;
  try {
    data = JSON.parse(readFileSync(path, 'utf8'));
  } catch (e) {
    err(`${path.slice(ROOT.length + 1)}: invalid JSON (${e.message})`);
    return [];
  }
  if (!Array.isArray(data.demos)) {
    err(`${path.slice(ROOT.length + 1)}: must contain a 'demos' array`);
    return [];
  }
  const demos = [];
  const seenGroups = new Set();
  for (const group of data.demos) {
    if (!group || typeof group !== 'object' || Array.isArray(group)) {
      err(`${path.slice(ROOT.length + 1)}: each demo must be an object`);
      continue;
    }
    if (typeof group.id !== 'string' || !group.id.trim()) {
      err(`[demos] ${group.id ?? '<missing id>'}: missing or empty required field 'id'`);
      continue;
    }
    if (seenGroups.has(group.id)) {
      err(`[demos] ${group.id}: duplicate demo group id — merge versions into one group`);
      continue;
    }
    seenGroups.add(group.id);
    if (!Array.isArray(group.versions) || group.versions.length === 0) {
      err(`[demos] ${group.id}: 'versions' must be a non-empty array`);
      continue;
    }
    for (const version of group.versions) {
      if (!version || typeof version !== 'object' || Array.isArray(version)) {
        err(`[demos] ${group.id}: each version must be an object`);
        continue;
      }
      const demo = expandVersion(group, version);
      validateEntry(demo, seenIds);
      demos.push(demo);
    }
  }
  return demos;
}

function checkOrphanFolders(demos) {
  if (!existsSync(DEMOS_DIR)) return;
  const referenced = new Set(demos.map(expectedFolder).filter(Boolean));
  for (const child of readdirSync(DEMOS_DIR, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    if (child.isDirectory() && !referenced.has(child.name)) {
      err(`[demos] orphan folder 'demos/${child.name}/' not referenced by the manifest`);
    }
  }
}

/** Run the demo's optional 'build' command (only for source-only demos). */
function runDemoBuild(demo, dir) {
  console.log(`building demos/${basename(dir)}/: ${demo.build}`);
  execFileSync('sh', ['-c', demo.build], { cwd: dir, stdio: 'inherit' });
}

/**
 * Copy a demo folder into dist/, normalizing the layout:
 * - promote a nested dist//build/ page to the demo root when the root
 *   index.html is an unbuilt dev entry
 * - skip node_modules/
 * - rewrite root-absolute src/href refs to relative (Pages base-path safe)
 * - fail on entry refs that do not resolve
 */
function copyDemo(name) {
  const src = join(DEMOS_DIR, name);
  const layout = classifyDemoLayout(src);
  const from = layout.kind === 'nested-build' ? layout.buildDir : src;
  const dest = join(DIST, 'demos', name);
  cpSync(from, dest, { recursive: true, filter: (p) => basename(p) !== 'node_modules' });
  const entryPath = join(dest, 'index.html');
  const { html, count } = rewriteAbsoluteRefs(readFileSync(entryPath, 'utf8'));
  if (count) {
    writeFileSync(entryPath, html);
    console.log(`  demos/${name}: rewrote ${count} absolute URL ref(s) to relative`);
  }
  const missing = findMissingRefs(dest, html);
  if (missing.length) {
    err(`[demos] ${name}: entry index.html references missing file(s): ${missing.join(', ')}`);
  }
}

function build(demos) {
  rmSync(DIST, { recursive: true, force: true });
  mkdirSync(DIST, { recursive: true });
  // Stamp the gallery with a build id so demos.json fetches are cache-busted
  // on every deploy (GitHub Pages caches responses for 10 minutes).
  const buildId = (process.env.GITHUB_SHA || `${Date.now()}`).slice(0, 7);
  const gallery = readFileSync(join(ROOT, 'index.html'), 'utf8').replaceAll('__BUILD_ID__', buildId);
  writeFileSync(join(DIST, 'index.html'), gallery);
  if (existsSync(DEMOS_DIR)) {
    mkdirSync(join(DIST, 'demos'), { recursive: true });
    for (const child of readdirSync(DEMOS_DIR, { withFileTypes: true })) {
      if (child.isDirectory()) {
        copyDemo(child.name);
      }
    }
  }
  // Inject derived entry paths; sort by id
  demos.sort((a, b) => String(a.id).localeCompare(String(b.id)));
  for (const d of demos) {
    const entry = derivedEntry(d);
    if (entry) d.entry = entry;
    const transcript = derivedTranscript(ROOT, d);
    if (transcript) {
      d.transcript = transcript;
      const size = statSync(join(ROOT, transcript)).size;
      if (size > 2 * 1024 * 1024) {
        console.warn(`warning: ${transcript} is ${(size / 1024 / 1024).toFixed(1)} MB — large transcripts may slow the gallery`);
      }
    }
  }
  writeFileSync(join(DIST, 'demos.json'), `${JSON.stringify({ demos }, null, 2)}\n`);
  console.log(`built dist/ with ${demos.length} demo(s)`);
}

function failBuild() {
  console.error(`build FAILED with ${errors.length} error(s):`);
  for (const e of errors) console.error(`  - ${e}`);
  return 1;
}

function main() {
  const check = process.argv.includes('--check');

  if (!check && existsSync(MANIFEST)) {
    const demos = readManifest(MANIFEST) ?? [];
    autofixFolders(demos);
  }

  const seenIds = new Set();
  const allDemos = loadManifest(MANIFEST, seenIds);
  checkOrphanFolders(allDemos);

  // Resolve demo layouts: source-only demos must declare a 'build' command.
  for (const demo of allDemos) {
    const folder = expectedFolder(demo);
    if (!folder) continue;
    const dir = join(DEMOS_DIR, folder);
    if (classifyDemoLayout(dir).kind === 'needs-build' && !(typeof demo.build === 'string' && demo.build.trim())) {
      err(
        `[demos] ${demo.id}: index.html is an unbuilt dev entry — add a 'build' command to the manifest ` +
          `(run at build time, cwd = demo folder) or commit a built page`
      );
    }
  }

  if (errors.length) {
    console.error(`validation FAILED with ${errors.length} error(s):`);
    for (const e of errors) console.error(`  - ${e}`);
    return 1;
  }

  console.log(`validation OK (${allDemos.length} demo(s))`);
  if (!check) {
    // Build source-only demos before copying, so dist/ gets their output.
    for (const demo of allDemos) {
      const folder = expectedFolder(demo);
      if (!folder || !(typeof demo.build === 'string' && demo.build.trim())) continue;
      const dir = join(DEMOS_DIR, folder);
      if (classifyDemoLayout(dir).kind !== 'needs-build') continue;
      try {
        runDemoBuild(demo, dir);
      } catch (e) {
        err(`[demos] ${demo.id}: build command failed (${e.message})`);
        continue;
      }
      if (classifyDemoLayout(dir).kind === 'needs-build') {
        err(`[demos] ${demo.id}: build command produced no dist/index.html or build/index.html`);
      }
    }
    if (errors.length) return failBuild();
    build(allDemos);
    if (errors.length) return failBuild();
  }
  return 0;
}

process.exit(main());
