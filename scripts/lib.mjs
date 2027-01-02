/** Shared helpers for build.mjs and new-demo.mjs (no side effects). */
import { readdirSync, existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/** Model name -> filesystem-safe slug: 'Jundot/Qwen4-35B' -> 'jundot-qwen4-35b'. */
export function slugify(name) {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

/** Fields stored once on a demo group in demos.json and inherited by versions. */
export const SHARED_FIELDS = ['title', 'description', 'libs', 'prompt'];

/** Fields stored per version in demos.json. */
export const VERSION_FIELDS = ['date', 'model', 'engine', 'harness', 'variant', 'build'];

/** Merge a demo group's shared fields with one version object. */
export function expandVersion(group, version) {
  if (!group || typeof group !== 'object' || Array.isArray(group)) return null;
  if (!version || typeof version !== 'object' || Array.isArray(version)) return null;
  const { versions: _versions, ...common } = group;
  return { ...common, ...version, id: group.id };
}

/**
 * Expand the grouped manifest into the flat demo list used for folder lookup,
 * validation, and dist/demos.json. One entry per version.
 */
export function flattenDemos(groups) {
  const demos = [];
  if (!Array.isArray(groups)) return demos;
  for (const group of groups) {
    if (!group || typeof group !== 'object' || Array.isArray(group)) continue;
    if (!Array.isArray(group.versions)) continue;
    for (const version of group.versions) {
      const demo = expandVersion(group, version);
      if (demo) demos.push(demo);
    }
  }
  return demos;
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

/**
 * Demo layout detection. Demos are produced by AI agents in whatever shape
 * the agent's toolchain leaves behind, so the build resolves the entry
 * instead of assuming one layout:
 *   static        root index.html is a complete page (single file or built)
 *   nested-build  root index.html is an unbuilt dev entry, but dist/ or
 *                 build/ holds a built page -> promote that directory
 *   needs-build   dev entry only, no build anywhere -> needs the manifest's
 *                 'build' command (or a committed built page)
 *   missing-entry no usable index.html anywhere
 * @param {string} dir demo folder
 */
const NESTED_BUILD_DIRS = ['dist', 'build'];

/** References that mean "unbuilt dev-server entry" (e.g. Vite's /src/main.js). */
const DEV_ENTRY_RE = /(?:src|href)\s*=\s*["'](?:\/src\/|@vite\/|(?:\.\/)?src\/[^"']*\.js)/i;

export function classifyDemoLayout(dir) {
  const nested = NESTED_BUILD_DIRS.find((d) => existsSync(join(dir, d, 'index.html')));
  const rootHtml = join(dir, 'index.html');
  if (!existsSync(rootHtml)) {
    return nested ? { kind: 'nested-build', buildDir: join(dir, nested) } : { kind: 'missing-entry' };
  }
  const html = readFileSync(rootHtml, 'utf8');
  if (DEV_ENTRY_RE.test(html)) {
    return nested ? { kind: 'nested-build', buildDir: join(dir, nested) } : { kind: 'needs-build' };
  }
  return { kind: 'static' };
}

/**
 * Rewrite root-absolute src/href refs to relative ones, so a page works under
 * any hosting base path (GitHub Pages serves under /<repo>/). Protocol-relative
 * (//cdn...) and scheme URLs are untouched.
 * @returns {{ html: string, count: number }}
 */
export function rewriteAbsoluteRefs(html) {
  let count = 0;
  // quoted: src="/assets/x.js" -> src="./assets/x.js"
  let out = html.replace(/(\b(?:src|href)\s*=\s*)(["'])\/(?!\/)([^"']*)\2/gi, (_m, pre, q, path) => {
    count++;
    return `${pre}${q}./${path}${q}`;
  });
  // unquoted: src=/assets/x.js -> src=./assets/x.js (quoted refs already handled)
  out = out.replace(/(\b(?:src|href)\s*=\s*)(\/)(?!\/)([^\s"'>]*)/gi, (m, pre, _s, path) => {
    count++;
    return `${pre}./${path}`;
  });
  return { html: out, count };
}

/**
 * Local src/href refs in html that do not resolve to a file under dir.
 * Skips absolute URLs, fragments, and root-absolute refs.
 * @returns {string[]} list of unresolved refs
 */
export function findMissingRefs(dir, html) {
  const missing = [];
  // Scan markup only: strip script/style bodies (JS like `x.src = expr`
  // would otherwise look like an attribute reference). Opening tags — and
  // their src/href attributes — are kept.
  const markup = html
    .replace(/(<script\b[^>]*>)[\s\S]*?(<\/script>)/gi, '$1$2')
    .replace(/(<style\b[^>]*>)[\s\S]*?(<\/style>)/gi, '$1$2');
  const re = /(?:src|href)\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s"'>]+))/gi;
  for (const m of markup.matchAll(re)) {
    const ref = m[1] ?? m[2] ?? m[3];
    if (/^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(ref) || ref.startsWith('/')) continue;
    const rel = ref.split('#')[0].split('?')[0];
    if (rel && !existsSync(join(dir, rel))) missing.push(ref);
  }
  return missing;
}

/** Derived entry path (manifests no longer store entry). */
export function derivedEntry(demo) {
  const folder = expectedFolder(demo);
  return folder ? `demos/${folder}/index.html` : null;
}

/**
 * Transcript path (relative to repo root) when the demo folder contains a
 * `transcript.<ext>` file — e.g. transcript.md, transcript.txt, transcript.jsonl.
 * Prefers transcript.md, then alphabetical; null when there is no transcript.
 * The gallery renders .md with marked and everything else as plain text.
 */
export function derivedTranscript(root, demo) {
  const folder = expectedFolder(demo);
  if (!folder) return null;
  let files;
  try {
    files = readdirSync(join(root, 'demos', folder));
  } catch {
    return null;
  }
  const matches = files
    .filter((f) => /^transcript\.[A-Za-z0-9]+$/.test(f))
    .sort((a, b) => (a === 'transcript.md' ? -1 : b === 'transcript.md' ? 1 : a.localeCompare(b)));
  if (!matches.length) return null;
  return `demos/${folder}/${matches[0]}`;
}
