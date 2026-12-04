// @ts-check
import assert from 'node:assert/strict';

/**
 * The item at `index`, which must be there.
 * @template T
 * @param {readonly T[]} list
 * @param {number} index
 * @returns {T}
 */
export function itemAt(list, index) {
  const item = list[index];
  assert.ok(item !== undefined, `there is no item ${index}, only ${list.length}`);
  return item;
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
