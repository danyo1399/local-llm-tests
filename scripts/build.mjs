#!/usr/bin/env node
/**
 * Validate demo manifests and build dist/ for GitHub Pages.
 *
 * Usage:
 *   npm run build           # auto-fix folder names, validate, build dist/
 *   npm run check           # validate only, no changes (CI on PRs)
 *
 * Demo folders follow the convention <id>__<model-slug> (see slugify()).
 * Manifests do NOT contain entry paths — they are derived from id + model.name:
 *   curated:   demos/<id>__<model-slug>/index.html
 *   community: community/<id>__<model-slug>/index.html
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
 *
 * In build mode, folders named <id>/ are auto-renamed to the convention.
 * Exits non-zero with per-entry errors if validation fails.
 */
import { readdirSync, readFileSync, writeFileSync, existsSync, rmSync, mkdirSync, cpSync, renameSync, statSync } from 'node:fs';
import { join, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { slugify, expectedFolder, folderPrefixes, versionKey, derivedEntry, derivedTranscript, TREE_NAMES, classifyDemoLayout, rewriteAbsoluteRefs, findMissingRefs } from './lib.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = join(ROOT, 'dist');

const ID_RE = /^[a-z0-9][a-z0-9-]*$/;
const REQUIRED_FIELDS = ['id', 'date', 'engine']; // model validated separately
const CROSS_ORIGIN_ESCAPE_RE = /(?:src|href)\s*=\s*["'][^"']*\.\.\//i;

const TREES = { curated: join(ROOT, 'demos'), community: join(ROOT, 'community') };
const MANIFESTS = {
  curated: join(ROOT, 'demos.json'),
  community: join(ROOT, 'community', 'demos.json'),
};

const errors = [];
const err = (msg) => errors.push(msg);

/**
 * Rename stale folders to the convention when needed (build mode only):
 * Migrates any stale prefix: <id>/, <id>__<model>/, <id>__<model>__<harness>/ -> expected folder.
 */
function autofixFolders(source, demos) {
  const tree = TREES[source];
  if (!existsSync(tree)) return;
  for (const demo of demos) {
    const exp = expectedFolder(demo);
    const { id } = demo;
    if (!exp || typeof id !== 'string') continue;
    if (existsSync(join(tree, exp))) continue;
    const candidates = [id, ...folderPrefixes(demo)];
    for (const stale of candidates) {
      if (stale !== exp && existsSync(join(tree, stale))) {
        renameSync(join(tree, stale), join(tree, exp));
        console.log(`renamed ${TREE_NAMES[source]}/${stale}/ -> ${TREE_NAMES[source]}/${exp}/ (folder convention)`);
        break;
      }
    }
  }
}

function validateEntry(demo, source, seenIds) {
  const where = `[${source}] ${demo.id ?? '<missing id>'}:`;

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
  if (source === 'community' && !String(demo.author ?? '').trim()) {
    err(`${where} community demos require 'author'`);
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
    const entryPath = join(TREES[source], exp, 'index.html');
    if (!existsSync(entryPath)) {
      err(`${where} missing ${TREE_NAMES[source]}/${exp}/index.html (folder must follow '<id>__<model-slug>[__<harness-slug>]' convention)`);
    } else {
      const html = readFileSync(entryPath, 'utf8');
      if (!html.trim()) {
        err(`${where} index.html is empty: ${TREE_NAMES[source]}/${exp}/index.html`);
      } else if (!/<html/i.test(html)) {
        err(`${where} index.html does not look like an HTML document: ${TREE_NAMES[source]}/${exp}/index.html`);
      }
      if (source === 'community' && CROSS_ORIGIN_ESCAPE_RE.test(html)) {
        err(`${where} community demo must not reference files outside its folder ('../' in src/href)`);
      }
    }
  }
}

function readManifest(path) {
  try {
    const data = JSON.parse(readFileSync(path, 'utf8'));
    return Array.isArray(data.demos) ? data.demos.filter((d) => d && typeof d === 'object') : null;
  } catch {
    return null;
  }
}

function loadManifest(path, source, seenIds) {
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
  for (const demo of data.demos) {
    if (!demo || typeof demo !== 'object') {
      err(`${path.slice(ROOT.length + 1)}: each demo must be an object`);
      continue;
    }
    validateEntry(demo, source, seenIds);
    demos.push({ ...demo, source });
  }
  return demos;
}

function checkOrphanFolders(source, manifest) {
  const tree = TREES[source];
  if (!existsSync(tree)) return;
  const referenced = new Set(manifest.map(expectedFolder).filter(Boolean));
  for (const child of readdirSync(tree, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    if (child.isDirectory() && !referenced.has(child.name)) {
      err(`[${source}] orphan folder '${TREE_NAMES[source]}/${child.name}/' not referenced by its manifest`);
    }
  }
}

/** Run the demo's optional 'build' command (only for source-only demos). */
function runDemoBuild(demo, dir) {
  console.log(`building ${dir.slice(ROOT.length + 1)}/: ${demo.build}`);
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
function copyDemo(tree, name, demo) {
  const src = join(tree, name);
  const layout = classifyDemoLayout(src);
  const from = layout.kind === 'nested-build' ? layout.buildDir : src;
  const dest = join(DIST, TREE_NAMES[demo.source], name);
  cpSync(from, dest, { recursive: true, filter: (p) => basename(p) !== 'node_modules' });
  const entryPath = join(dest, 'index.html');
  const { html, count } = rewriteAbsoluteRefs(readFileSync(entryPath, 'utf8'));
  if (count) {
    writeFileSync(entryPath, html);
    console.log(`  ${TREE_NAMES[demo.source]}/${name}: rewrote ${count} absolute URL ref(s) to relative`);
  }
  const missing = findMissingRefs(dest, html);
  if (missing.length) {
    err(`[${demo.source}] ${demo.id}: entry index.html references missing file(s): ${missing.join(', ')}`);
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
  for (const [source, tree] of Object.entries(TREES)) {
    if (!existsSync(tree)) continue;
    mkdirSync(join(DIST, TREE_NAMES[source]), { recursive: true });
    for (const child of readdirSync(tree, { withFileTypes: true })) {
      if (child.isDirectory()) {
        const demo = demos.find((d) => d.source === source && expectedFolder(d) === child.name);
        if (demo) {
          copyDemo(tree, child.name, demo);
        } else {
          cpSync(join(tree, child.name), join(DIST, TREE_NAMES[source], child.name), { recursive: true });
        }
      }
    }
  }
  // Inject derived entry paths; sort curated first (by id), then community
  demos.sort((a, b) => {
    const rank = (d) => (d.source === 'curated' ? 0 : 1);
    return rank(a) - rank(b) || String(a.id).localeCompare(String(b.id));
  });
  for (const d of demos) {
    const entry = derivedEntry(d.source, d);
    if (entry) d.entry = entry;
    const transcript = derivedTranscript(ROOT, d.source, d);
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

function main() {
  const check = process.argv.includes('--check');

  if (!check) {
    for (const [source, path] of Object.entries(MANIFESTS)) {
      if (existsSync(path)) {
        const demos = readManifest(path) ?? [];
        autofixFolders(source, demos);
      }
    }
  }

  const seenIds = new Set();
  const allDemos = [];
  for (const [source, path] of Object.entries(MANIFESTS)) {
    const demos = loadManifest(path, source, seenIds);
    checkOrphanFolders(source, demos);
    allDemos.push(...demos);
  }

  // Resolve demo layouts: source-only demos must declare a 'build' command.
  for (const demo of allDemos) {
    const folder = expectedFolder(demo);
    if (!folder) continue;
    const dir = join(TREES[demo.source], folder);
    if (classifyDemoLayout(dir).kind === 'needs-build' && !(typeof demo.build === 'string' && demo.build.trim())) {
      err(
        `[${demo.source}] ${demo.id}: index.html is an unbuilt dev entry — add a 'build' command to the manifest ` +
          `(run at build time, cwd = demo folder) or commit a built page`
      );
    }
  }

  if (errors.length) {
    console.error(`validation FAILED with ${errors.length} error(s):`);
    for (const e of errors) console.error(`  - ${e}`);
    return 1;
  }

  const curated = allDemos.filter((d) => d.source === 'curated').length;
  console.log(`validation OK (${curated} curated, ${allDemos.length - curated} community)`);
  if (!check) {
    // Build source-only demos before copying, so dist/ gets their output.
    for (const demo of allDemos) {
      const folder = expectedFolder(demo);
      if (!folder || !(typeof demo.build === 'string' && demo.build.trim())) continue;
      const dir = join(TREES[demo.source], folder);
      if (classifyDemoLayout(dir).kind !== 'needs-build') continue;
      try {
        runDemoBuild(demo, dir);
      } catch (e) {
        err(`[${demo.source}] ${demo.id}: build command failed (${e.message})`);
        continue;
      }
      if (classifyDemoLayout(dir).kind === 'needs-build') {
        err(`[${demo.source}] ${demo.id}: build command produced no dist/index.html or build/index.html`);
      }
    }
    if (errors.length) {
      console.error(`build FAILED with ${errors.length} error(s):`);
      for (const e of errors) console.error(`  - ${e}`);
      return 1;
    }
    build(allDemos);
    if (errors.length) {
      console.error(`build FAILED with ${errors.length} error(s):`);
      for (const e of errors) console.error(`  - ${e}`);
      return 1;
    }
  }
  return 0;
}

process.exit(main());
