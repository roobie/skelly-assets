// @ts-check
// The elements a page's own markup holds, by id and as the kind their tag makes them, so a page's script reads them
// without a cast and a page whose markup lost one says which.

/**
 * The element of `doc` with `id` as a `kind`, which the markup of the page called `page` holds.
 * @template {object} Kind
 * @param {{ getElementById(id: string): unknown }} doc
 * @param {string} page
 * @param {string} id
 * @param {abstract new () => Kind} kind
 * @returns {Kind}
 */
export const control = (doc, page, id, kind) => {
  const element = doc.getElementById(id);
  if (!(element instanceof kind)) throw new Error(`${page} page: #${id} is no ${kind.name}`);
  return element;
};
