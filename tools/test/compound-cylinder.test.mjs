// @ts-check
/** @import { AnalyticPiece } from '../packages/thing-core/src/motion.ts' */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compileCompound } from './compound-harness.mjs';

/** @typedef {Extract<AnalyticPiece, { kind: 'turned' }> & { readonly slot: string }} Cylinder */

/**
 * @param {string} call a call of `h.cylinder` or `h.hollowCylinder`
 * @returns {Cylinder}
 */
const turned = (call) => JSON.parse(compileCompound(call));

const solid = [
  [0, 0],
  [0, 0.5],
  [2, 0.5],
  [2, 0],
];

// `at` holds the two axes across the cylinder's own, in x, y, z order.
test('a cylinder starts at `from` on its axis and sits at `at` across it', () => {
  /** @param {string} axis */
  const cylinder = (axis) => turned(`h.cylinder('c', 's', '${axis}', 0.5, 1, 3, [10, 20])`);
  assert.deepEqual(cylinder('x'), {
    id: 'c',
    slot: 's',
    kind: 'turned',
    axis: 'x',
    profile: solid,
    origin: [1, 10, 20],
  });
  assert.deepEqual(cylinder('y').origin, [10, 1, 20]);
  assert.deepEqual(cylinder('z').origin, [10, 20, 1]);
});

test('a cylinder stands on its axis through the origin unless `at` moves it', () => {
  assert.deepEqual(turned("h.cylinder('c', 's', 'z', 1, 0, 2)").origin, [0, 0, 0]);
});

test('a cylinder may run toward the negative end of its axis', () => {
  assert.deepEqual(turned("h.cylinder('c', 's', 'x', 1, 3, 1)").profile[2], [-2, 1]);
});

test('a hollow cylinder closes its ring on its first point', () => {
  /** @param {string} axis */
  const ring = (axis) => turned(`h.hollowCylinder('t', 's', '${axis}', 0.2, 0.5, 1, 4, [7, 8])`);
  assert.deepEqual(ring('y'), {
    id: 't',
    slot: 's',
    kind: 'turned',
    axis: 'y',
    profile: [
      [0, 0.2],
      [0, 0.5],
      [3, 0.5],
      [3, 0.2],
      [0, 0.2],
    ],
    origin: [7, 1, 8],
  });
  assert.deepEqual(ring('x').origin, [1, 7, 8]);
  assert.deepEqual(ring('z').origin, [7, 8, 1]);
});

test('a hollow cylinder may have no inner radius and may run toward the negative end of its axis', () => {
  assert.deepEqual(turned("h.hollowCylinder('t', 's', 'x', 0, 1, 3, 1)").profile[2], [-2, 1]);
  assert.deepEqual(turned("h.hollowCylinder('t', 's', 'x', 0, 1, 0, 1)").profile[0], [0, 0]);
});

test('a cylinder refuses what cannot be a cylinder', () => {
  assert.throws(() => compileCompound("h.cylinder('c', 's', 'w', 1, 0, 1)"), /cylinder c: axis w is not x, y or z/);
  assert.throws(() => compileCompound("h.cylinder('c', 's', 'x', 0, 0, 1)"), /cylinder c: radius 0 is not above 0/);
  assert.throws(() => compileCompound("h.cylinder('c', 's', 'x', 1, 2, 2)"), /cylinder c: it has no length/);
  assert.throws(
    () => compileCompound("h.cylinder('c', 's', 'x', 1, 0, 1, [0])"),
    /cylinder c: `at` is not two numbers/,
  );
  assert.throws(
    () => compileCompound("h.cylinder('c', 's', 'x', 1, 0, 1, ['a', 'b'])"),
    /cylinder c: `at` is not two numbers/,
  );
});

test('a hollow cylinder refuses what cannot be a tube', () => {
  assert.throws(
    () => compileCompound("h.hollowCylinder('t', 's', 'q', 0.1, 1, 0, 1)"),
    /hollow cylinder t: axis q is not x, y or z/,
  );
  assert.throws(
    () => compileCompound("h.hollowCylinder('t', 's', 'x', 0.5, 0.5, 0, 1)"),
    /hollow cylinder t: inner radius 0.5 is not below outer radius 0.5/,
  );
  assert.throws(
    () => compileCompound("h.hollowCylinder('t', 's', 'x', -0.1, 0.5, 0, 1)"),
    /hollow cylinder t: inner radius -0.1 is below 0/,
  );
  assert.throws(
    () => compileCompound("h.hollowCylinder('t', 's', 'x', 0.1, 0.5, 1, 1)"),
    /hollow cylinder t: it has no length/,
  );
  assert.throws(
    () => compileCompound("h.hollowCylinder('t', 's', 'x', 0.1, 0.5, 0, 1, ['a', 0])"),
    /hollow cylinder t: `at` is not two numbers/,
  );
});

// Overriding the axis, origin or profile of a helper's result would sidestep what it checked, so its checks sit on the
// object itself.
test('the checks still run when a caller overrides the result', () => {
  assert.throws(
    () => compileCompound("h.cylinder('c', 's', 'w', 1, 0, 1) + { origin: [0, 0, 0], axis: 'x' }"),
    /cylinder c: axis w is not x, y or z/,
  );
  assert.throws(
    () => compileCompound("h.hollowCylinder('t', 's', 'x', 1, 0.5, 0, 1) + { axis: 'y' }"),
    /hollow cylinder t: inner radius 1 is not below outer radius 0.5/,
  );
});
