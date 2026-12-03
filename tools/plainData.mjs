// @ts-check
// A cached check is keyed by its task as JSON and its worker is posted the task by structured clone. They hold the same
// only while the task is plain data, which `plain` makes it.

/**
 * `value` as JSON carries it, by construction, so the task a check is keyed by (as JSON) is the task the worker is
 * posted: an undefined key is gone, a negative zero is zero, and a number JSON cannot hold is null in both.
 * @template T
 * @param {T} value
 * @returns {T}
 */
export const plain = (value) => JSON.parse(JSON.stringify(value));
