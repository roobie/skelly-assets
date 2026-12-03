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
