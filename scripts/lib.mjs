/** Shared helpers for build.mjs and new-demo.mjs (no side effects). */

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
