/** Shared helpers for build.mjs and new-demo.mjs (no side effects). */

/** Source name -> source-tree directory name. */
export const TREE_NAMES = { curated: 'demos', community: 'community' };

/** Model name -> filesystem-safe slug: 'Jundot/Qwen4-35B' -> 'jundot-qwen4-35b'. */
export function slugify(name) {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

/** Folder convention: <id>__<model-slug>[__<harness-slug>] (harness omitted when absent). */
export function expectedFolder(demo) {
  const { id } = demo;
  const model = demo.model?.name;
  if (typeof id !== 'string' || typeof model !== 'string' || !model) return null;
  const harness = typeof demo.harness === 'string' && demo.harness.trim() ? `__${slugify(demo.harness)}` : '';
  return `${id}__${slugify(model)}${harness}`;
}

/** Folder name without the harness suffix (used for auto-rename migration). */
export function modelOnlyFolder(demo) {
  const { id } = demo;
  const model = demo.model?.name;
  if (typeof id !== 'string' || typeof model !== 'string' || !model) return null;
  return `${id}__${slugify(model)}`;
}

/** Derived entry path (manifests no longer store entry). */
export function derivedEntry(source, demo) {
  const folder = expectedFolder(demo);
  return folder ? `${TREE_NAMES[source]}/${folder}/index.html` : null;
}
