// @ts-check
/** @import { Vec3 } from '../packages/construct/src/foundation/math.ts' */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { evaluateJsonnet } from '../jsonnet/index.mjs';
import { dot } from '../packages/construct/src/foundation/math.ts';

const repo = resolve(import.meta.dirname, '../..');
const epsilon = 1e-9;
/** @type {Vec3[]} */
const points = [
  [0, 0, 0],
  [1, 0, 0],
  [0, 2, 0],
  [0, 0, 3],
  [1, 2, 3],
  [0.5, 1, 1.5],
  [0.2, 1.9, 2.5],
];
/**
 * @param {readonly Vec3[]} pts
 * @param {string} [args] the rings and segments, as the Jsonnet call's trailing arguments
 * @returns {{ clip: { normal: Vec3; offset: number }[] }}
 */
const hull = (pts, args = '') =>
  JSON.parse(
    evaluateJsonnet(
      `
  local h = import 'tools/packages/thing-authoring-tool/compound.libsonnet';
  h.hull('sack', 'cloth', ${JSON.stringify(pts)}${args})`,
      repo,
    ),
  );

test('a hull holds every point and its every plane touches one', () => {
  const { clip } = hull(points, ', 5, 12');
  for (const { normal, offset } of clip) {
    const reach = points.map((p) => dot(normal, p));
    for (const r of reach) assert.ok(r <= offset + epsilon, `${r} outside ${offset}`);
    assert.ok(Math.max(...reach) >= offset - epsilon, 'a plane floats clear of the points');
  }
});

test('a hull does not depend on the order of its points', () => {
  assert.deepEqual(hull([...points].reverse()), hull(points));
  assert.deepEqual(hull([...points.slice(3), ...points.slice(0, 3)]), hull(points));
});

test('a hull leaves out the directions the bounds already serve', () => {
  // Three equator rings of four segments, less the four along the axes, plus nothing at the poles.
  assert.equal(hull(points, ', 4, 8').clip.length, 3 * 8 - 4);
});

test('a hull refuses points it cannot wrap', () => {
  assert.throws(() => hull(points.slice(0, 3)), /hull sack: points must be at least four/);
  const short = /** @type {Vec3} */ (/** @type {unknown} */ ([1, 2])); // the one input the type rules out
  assert.throws(() => hull([...points.slice(0, 3), short]), /hull sack: points must be at least four \[x, y, z\]/);
});

test('a hull refuses too few rings or segments, or a fraction of one', () => {
  assert.throws(() => hull(points, ', 1'), /hull sack: rings must be a whole number of at least 2/);
  assert.throws(() => hull(points, ', 2.5'), /hull sack: rings must be a whole number of at least 2/);
  assert.throws(() => hull(points, ', 4, 2'), /hull sack: segments must be a whole number of at least 3/);
  assert.throws(() => hull(points, ', 4, 3.5'), /hull sack: segments must be a whole number of at least 3/);
});

test('a hull refuses points lying in a plane', () => {
  /** @type {Vec3[]} */
  const flat = [
    [0, 0, 0],
    [1, 0, 0],
    [0, 2, 0],
    [1, 2, 0],
  ];
  assert.throws(() => hull(flat), /hull sack: its points lie in a plane/);
});
