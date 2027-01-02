#!/usr/bin/env node
/**
 * Sync demo folders with the manifests: creates missing folders (empty) and
 * renames stale ones to the <id>__<model-slug>[__<harness-slug>][__<variant-slug>]
 * convention. Use after editing demos.json by hand. Then validation runs —
 * it will fail until each folder has a generated index.html.
 *
 * Usage:
 *   npm run sync
 */
import { readdirSync, readFileSync, existsSync, mkdirSync, renameSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { expectedFolder, folderPrefixes, flattenDemos } from './lib.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const MANIFEST = join(ROOT, 'demos.json');

let changes = 0;
{
  if (!existsSync(MANIFEST)) {
    console.error(`${MANIFEST}: not found; run: npm run check`);
    process.exit(1);
  }
  let demos;
  try {
    demos = flattenDemos(JSON.parse(readFileSync(MANIFEST, 'utf8')).demos ?? []);
  } catch (e) {
    console.error(`${MANIFEST}: invalid JSON (${e.message}); run: npm run check`);
    process.exit(1);
  }
  const tree = join(ROOT, 'demos');
  mkdirSync(tree, { recursive: true });

  for (const demo of demos) {
    const exp = expectedFolder(demo);
    if (!exp) continue; // invalid entry — validation will report it
    const target = join(tree, exp);
    if (existsSync(target)) continue;

    // rename a stale prefix if one exists, otherwise create an empty folder
    const stale = [demo.id, ...folderPrefixes(demo)].find(
      (name) => name !== exp && existsSync(join(tree, name))
    );
    if (stale) {
      renameSync(join(tree, stale), target);
      console.log(`renamed demos/${stale}/ -> demos/${exp}/`);
    } else {
      mkdirSync(target, { recursive: true });
      console.log(`created demos/${exp}/ (empty — generate index.html)`);
    }
    changes++;
  }

  // warn about folders no manifest entry claims
  const claimed = new Set(demos.map(expectedFolder).filter(Boolean));
  for (const child of readdirSync(tree, { withFileTypes: true })) {
    if (child.isDirectory() && !claimed.has(child.name)) {
      console.warn(`warning: demos/${child.name}/ is not referenced by any manifest entry`);
    }
  }
}

console.log(changes ? `synced ${changes} folder(s)` : 'all folders match the manifests');
const result = spawnSync(process.execPath, [join(ROOT, 'scripts', 'build.mjs'), '--check'], { stdio: 'inherit' });
process.exit(result.status ?? 1);
