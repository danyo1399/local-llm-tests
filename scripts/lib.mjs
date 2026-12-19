/** Shared helpers for build.mjs and new-demo.mjs (no side effects). */

/** Source name -> source-tree directory name. */
export const TREE_NAMES = { curated: 'demos', community: 'community' };

/** Model name -> filesystem-safe slug: 'Jundot/Qwen4-35B' -> 'jundot-qwen4-35b'. */
export function slugify(name) {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

/** Folder convention: <id>__<model-slug>. */
export function expectedFolder(demo) {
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
