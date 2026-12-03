// @ts-check
// The terms a model's tags give a facet, and the two shape tests the taxonomy checks share. A cached check keys its
// work by its module's import closure (tools/importClosure.mjs), so what it needs of a taxonomy lives apart from the
// vocabulary file's reader in tools/taxonomy.mjs, whose edits it would otherwise re-key by.

/**
 * @param {unknown} value
 * @returns {value is Readonly<Record<string, unknown>>}
 */
export const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
/**
 * @param {unknown} value
 * @returns {value is readonly string[]}
 */
export const isTermList = (value) => Array.isArray(value) && value.every((term) => typeof term === 'string');

/**
 * The terms a taxonomy's tags give `facet`, none if they name none.
 * @param {unknown} tags
 * @param {string} facet
 * @returns {readonly string[]}
 */
export function facetTerms(tags, facet) {
  if (!isObject(tags)) return [];
  const terms = tags[facet] ?? [];
  if (!isTermList(terms)) throw new Error(`taxonomy tags ${facet} must list terms, read ${JSON.stringify(terms)}`);
  return terms;
}
