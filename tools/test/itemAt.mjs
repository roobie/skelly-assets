// @ts-check
import assert from 'node:assert/strict';

/**
 * The item at `index`, which must be there.
 * @template T
 * @param {ArrayLike<T>} list a list or a typed array
 * @param {number} index
 * @returns {T}
 */
export function itemAt(list, index) {
  const item = list[index];
  assert.ok(item !== undefined, `there is no item ${index}, only ${list.length}`);
  return item;
}

/**
 * A value an optional field of a file or a bake's extras may lack, which a test needs there.
 * @template T
 * @param {T | undefined} value
 * @param {string} what
 * @returns {T}
 */
export function present(value, what) {
  assert.ok(value !== undefined, `${what} is missing`);
  return value;
}

/**
 * The item of `list` whose id is `id`, which must be there.
 * @template {{ readonly id: string }} T
 * @param {readonly T[]} list
 * @param {string} id
 * @param {string} what
 * @returns {T}
 */
export function withId(list, id, what) {
  const item = list.find((each) => each.id === id);
  assert.ok(item !== undefined, `no ${what} ${id} among ${list.length}`);
  return item;
}
