/** Shared helpers for build.mjs and new-demo.mjs (no side effects). */
import { readdirSync } from 'node:fs';
import { join } from 'node:path';

/** Source name -> source-tree directory name. */
export const TREE_NAMES = { curated: 'demos', community: 'community' };

/** Model name -> filesystem-safe slug: 'Jundot/Qwen4-35B' -> 'jundot-qwen4-35b'. */
export function slugify(name) {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

/** Folder convention: <id>__<model-slug>[__<harness-slug>][__<variant-slug>]. */
export function expectedFolder(demo) {
  const parts = folderPrefixes(demo);
  return parts.length ? parts[parts.length - 1] : null;
}

/**
 * Progressively longer folder-name candidates, shortest first:
 *   <id>__<model-slug>, +harness, +variant.
 * The last entry is the expected folder; earlier ones are stale names the
 * auto-renamer migrates from.
 */
export function folderPrefixes(demo) {
  const { id } = demo;
  const model = demo.model?.name;
  if (typeof id !== 'string' || typeof model !== 'string' || !model) return [];
  const parts = [`${id}__${slugify(model)}`];
  if (typeof demo.harness === 'string' && demo.harness.trim()) {
    parts.push(`${parts[0]}__${slugify(demo.harness)}`);
  }
  if (typeof demo.variant === 'string' && demo.variant.trim()) {
    parts.push(`${parts[parts.length - 1]}__${slugify(demo.variant)}`);
  }
  return parts;
}

/** Identity key: a demo is the tuple (id, model, harness, variant). */
export function versionKey(demo) {
  return [demo.id, demo.model?.name ?? '', demo.harness ?? '', demo.variant ?? ''].join('\u0000');
}

/** Placeholder demo page (shared by new-demo and fork-demo). */
export function placeholderHtml(demo) {
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const title = demo.title ?? demo.id;
  return `<!DOCTYPE html>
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
  <p>⏳ Demo pending — replace <code>index.html</code> with the regenerated output.</p>
  <p>Model: ${esc(demo.model?.name ?? '')} · Engine: ${esc(demo.engine ?? '')}${demo.harness ? ` · Harness: ${esc(demo.harness)}` : ''}${demo.variant ? ` · Variant: ${esc(demo.variant)}` : ''}</p>
</main>
</body>
</html>
`;
}

/**
 * Next free variant slug (v2, v3, ...) for demos sharing the same
 * (id, model.name, harness). Returns null when the tuple is unused.
 * @param {object} entry demo-shaped: { id, model: { name }, harness? }
 */
export function nextVariant(demos, entry) {
  const modelName = entry.model?.name;
  const same = demos.filter(
    (d) => d.id === entry.id && d.model?.name === modelName && (d.harness ?? '') === (entry.harness ?? '')
  );
  if (!same.length) return null;
  let n = 2;
  while (same.some((d) => d.variant === `v${n}`)) n++;
  return `v${n}`;
}

/** Derived entry path (manifests no longer store entry). */
export function derivedEntry(source, demo) {
  const folder = expectedFolder(demo);
  return folder ? `${TREE_NAMES[source]}/${folder}/index.html` : null;
}

/**
 * Transcript path (relative to repo root) when the demo folder contains a
 * `transcript.<ext>` file — e.g. transcript.md, transcript.txt, transcript.jsonl.
 * Prefers transcript.md, then alphabetical; null when there is no transcript.
 * The gallery renders .md with marked and everything else as plain text.
 */
export function derivedTranscript(root, source, demo) {
  const folder = expectedFolder(demo);
  if (!folder) return null;
  let files;
  try {
    files = readdirSync(join(root, TREE_NAMES[source], folder));
  } catch {
    return null;
  }
  const matches = files
    .filter((f) => /^transcript\.[A-Za-z0-9]+$/.test(f))
    .sort((a, b) => (a === 'transcript.md' ? -1 : b === 'transcript.md' ? 1 : a.localeCompare(b)));
  if (!matches.length) return null;
  return `${TREE_NAMES[source]}/${folder}/${matches[0]}`;
}
