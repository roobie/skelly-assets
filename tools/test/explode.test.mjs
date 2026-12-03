// @ts-check
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { explode, facingView } from '../../site/explode.mjs';
import { EXPLODED_VIEWS, perAxis, RIGHT, UP } from '../../site/modelFrame.mjs';

/** @import { AxisIndex, Vec3 } from '../packages/construct/src/foundation/math.ts' */
/** @import { Box } from '../../site/kinematics.mjs' */

/** @type {readonly AxisIndex[]} */
const AXES = [0, 1, 2];

/**
 * The item at `index`, which must be there.
 * @template T
 * @param {readonly T[]} list
 * @param {number} index
 * @returns {T}
 */
function at(list, index) {
  const item = list[index];
  assert.ok(item !== undefined, `there is no item ${index}, only ${list.length}`);
  return item;
}

/**
 * @param {Vec3} min
 * @param {Vec3} max
 * @returns {Box}
 */
const box = (min, max) => ({ min, max });
/** @param {Box} b */
const centre = ({ min, max }) => perAxis((axis) => (min[axis] + max[axis]) / 2);
/**
 * @param {Box} b
 * @param {Vec3} by
 */
const shifted = ({ min, max }, by) =>
  box(
    perAxis((a) => min[a] + by[a]),
    perAxis((a) => max[a] + by[a]),
  );
/**
 * @param {Box} a
 * @param {Box} b
 */
const overlapping = (a, b) => AXES.every((axis) => a.min[axis] < b.max[axis] && b.min[axis] < a.max[axis]);
/**
 * @param {Vec3} a
 * @param {Vec3} b
 */
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/**
 * @param {Vec3} a
 * @param {Vec3} b
 * @returns {Vec3}
 */
const cross = ([ax, ay, az], [bx, by, bz]) => [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx];
/** @param {readonly Box[]} boxes */
const whole = (boxes) =>
  box(
    perAxis((axis) => Math.min(...boxes.map((b) => b.min[axis]))),
    perAxis((axis) => Math.max(...boxes.map((b) => b.max[axis]))),
  );

// An engine-bay-like assembly: a hollow shell round everything, a core, accessories touching or cutting into the core,
// a near and far twin, and a part sticking out of the shell.
const shell = box([-1, 0, -2], [1, 1.4, 2]);
const core = box([-0.3, 0.3, 1], [0.3, 0.8, 1.5]);
const assembly = [
  shell,
  core,
  box([-0.4, 0.4, 1.2], [-0.25, 0.55, 1.4]), // an alternator cutting into the core's side
  box([-0.2, 0.3, 1.5], [0.2, 0.6, 1.52]), // a belt flat on the core's front face
  box([-0.1, 0.8, 1.1], [0.1, 0.9, 1.3]), // a cover resting on the core
  box([-0.9, 0.2, -0.5], [-0.4, 1.2, 0.3]), // a near seat
  box([0.4, 0.2, -0.5], [0.9, 1.2, 0.3]), // its far twin
  box([-0.95, 0, 1.1], [-0.7, 0.6, 1.7]), // a wheel poking out under the shell
];

test('a single-piece model stays where it is', () => {
  assert.deepEqual(explode([core]), [[0, 0, 0]]);
});

test('every part moves away from the assembly centre, along the line through its own centre', () => {
  const middle = centre(whole(assembly));
  explode(assembly).forEach((offset, i) => {
    const part = centre(at(assembly, i));
    const away = perAxis((axis) => part[axis] - middle[axis]);
    assert.ok(dot(offset, away) >= 0, `part ${i} moves toward the centre`);
    assert.ok(Math.hypot(...cross(offset, away)) < 1e-9, `part ${i} leaves its line from the centre`);
  });
});

test('no exploded part overlaps another, accessories and their core included', () => {
  const offsets = explode(assembly);
  const apart = assembly.map((b, i) => shifted(b, at(offsets, i)));
  for (let i = 0; i < apart.length; i++) {
    for (let j = i + 1; j < apart.length; j++)
      assert.ok(!overlapping(at(apart, i), at(apart, j)), `parts ${i} and ${j} still overlap`);
  }
});

test('a part with no line of its own, at the assembly centre, is lifted clear of the part it shares the centre with', () => {
  const plate = box([-1, -0.05, -1], [1, 0.05, 1]);
  const post = box([-0.1, -0.5, -0.1], [0.1, 0.5, 0.1]);
  const offsets = explode([plate, post]);
  const still = at(offsets, 0);
  const lifted = at(offsets, 1);
  assert.deepEqual(still, [0, 0, 0]);
  assert.ok(Math.hypot(...cross(lifted, UP)) < 1e-9 && dot(lifted, UP) > 0, 'the second part is not lifted');
  assert.ok(!overlapping(plate, shifted(post, lifted)));
});

test('an exploded view looks from the side its parts move out toward, and from the first view when they part evenly', () => {
  const left = perAxis((axis) => -RIGHT[axis]);
  const first = at(EXPLODED_VIEWS, 0);
  const fromLeft = facingView([left, left, RIGHT], EXPLODED_VIEWS);
  assert.ok(dot(fromLeft[1], left) > 0);
  assert.equal(facingView([RIGHT, RIGHT, left], EXPLODED_VIEWS), first);
  assert.equal(facingView([left, RIGHT], EXPLODED_VIEWS), first);
});
