// @ts-check
// A cached check is keyed by its task as JSON and its worker is posted the task by structured clone. They hold the same
// only while the task is plain data, which `plain` makes it.

/**
 * `value` as JSON would carry it, so the task a check is keyed by (as JSON) is the task the worker is posted: no key
 * holds undefined, and a negative zero is zero.
 * @template T
 * @param {T} value
 * @returns {T}
 */
export const plain = (value) => {
  if (Array.isArray(value)) return /** @type {T} */ (value.map(plain));
  if (value !== null && typeof value === 'object') {
    return /** @type {T} */ (
      Object.fromEntries(
        Object.entries(value)
          .filter(([, inner]) => inner !== undefined)
          .map(([name, inner]) => [name, plain(inner)]),
      )
    );
  }
  return /** @type {T} */ (value === 0 ? 0 : value);
};
