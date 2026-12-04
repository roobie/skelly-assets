// @ts-check
import assert from 'node:assert/strict';
import { itemAt } from './itemAt.mjs';

/**
 * Asserts two vectors, a point or a quaternion or a flattened matrix, agree component by component. The scalar `close`
 * of architecture-helpers.mjs compares one number.
 * @param {readonly number[]} actual
 * @param {readonly number[]} expected
 * @param {string} [message] names the vector in a failure
 * @param {number} [tolerance]
 */
export const closeVector = (actual, expected, message = '', tolerance = 1e-9) => {
  assert.equal(actual.length, expected.length, `${message} ${actual} is not ${expected}`);
  actual.forEach((x, i) =>
    assert.ok(Math.abs(x - itemAt(expected, i)) < tolerance, `${message} ${actual} is not ${expected}`),
  );
};
