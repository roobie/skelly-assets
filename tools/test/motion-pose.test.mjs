// @ts-check
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AXES } from '../../site/modelFrame.mjs';
import { apply, MODEL_LATERAL, motionAtSite, movingSites, poseAt, stowClips } from '../../site/motionPose.mjs';
/** @import { Vec3 } from '../packages/construct/src/foundation/math.ts' */
/** @import { HingeStage, Motion, SlideStage } from '../packages/motion/src/motion.ts' */
import { isStowed, posePoint, reflection, transformMotion } from '../packages/motion/src/motion.ts';
import { itemAt } from './itemAt.mjs';

// The motion package takes the axis as an index of the three, which the model frame states as a plain number.
const lateralAxis = AXES.find((axis) => axis === MODEL_LATERAL);
assert.ok(lateralAxis !== undefined, `the model frame's lateral axis ${MODEL_LATERAL} is none of x, y, z`);
/** @param {Motion} motion */
const mirrorMotion = (motion) => transformMotion(motion, reflection(lateralAxis));
const stops = [
  { name: 'rest', clock: 0 },
  { name: 'open', clock: 1 },
];

/** @type {HingeStage} */
const hinge = { kind: 'hinge', axis: { from: [0, 0, 0], to: [0, 1, 0] }, angle: 90, share: 0.5 };
/** @type {SlideStage} */
const shutter = { kind: 'slide', direction: [0, 1, 0], travel: 1, share: 0.5, stow: 1 };
// Off every axis's centre, so a twin reflected across the wrong axis swings about the wrong pin.
/** @type {Motion} */
const door = { stages: [{ ...hinge, axis: { from: [0.3, 0, 0.2], to: [0.3, 1, 0.2] } }], stops };
/** @type {Motion} */
const roller = { stages: [shutter, { ...hinge, axis: { from: [0, 0, 0], to: [1, 0, 0] } }], stops };
/**
 * @param {readonly number[]} a
 * @param {readonly number[]} b
 */
const close = (a, b) => a.forEach((value, i) => assert.ok(Math.abs(value - itemAt(b, i)) < 1e-9, `${a} vs ${b}`));
/**
 * @param {Vec3} p
 * @param {Vec3} q
 * @returns {Vec3}
 */
const plus = ([x, y, z], [u, v, w]) => [x + u, y + v, z + w];
// Points on a lattice around the part, so a plane is crossed from both sides.
/** @type {Vec3[]} */
const lattice = [-0.5, -0.1, 0.35, 0.9, 1.4].flatMap((x) =>
  [-0.5, 0.2, 0.7, 1.3, 1.9].flatMap((y) => [-0.4, 0.15, 0.8].map(/** @returns {Vec3} */ (z) => [x, y, z])),
);

test('a part is posed where the game would pose it, whatever the site it sits at or its mirror', () => {
  /** @type {Vec3} */
  const at = [0.5, 0.25, -0.75];
  for (const mirror of [false, true]) {
    const placed = motionAtSite(door, { at, mirror }, MODEL_LATERAL);
    const game = mirror ? mirrorMotion(door) : door;
    for (const clock of [0, 0.4, 1]) {
      for (const p of lattice) {
        const expected = posePoint(game, p, clock);
        close(apply(poseAt([placed], [clock]), plus(p, at), [0, 0, 0]), plus(expected, at));
      }
    }
  }
});

test('a motion placed without naming the frame it mirrors in fails, rather than mirror a far twin across a guessed axis', () => {
  // Left out, as a caller of an older signature would: the types forbid it, so the call goes through a lax view of it.
  const lax = /** @type {(...args: unknown[]) => unknown} */ (motionAtSite);
  assert.throws(() => lax(door, { at: [0, 0, 0], mirror: true }), /lateral/);
  assert.throws(() => motionAtSite(door, { at: [0, 0, 0], mirror: false }, 1), /lateral/);
});

test('what a slide stows is hidden exactly where the game hides it, at the site, mirrored or not', () => {
  /** @type {Vec3} */
  const at = [0.5, 0.25, -0.75];
  for (const mirror of [false, true]) {
    const placed = motionAtSite(roller, { at, mirror }, MODEL_LATERAL);
    const game = mirror ? mirrorMotion(roller) : roller;
    for (const clock of [0, 0.3, 0.6, 1]) {
      const clips = stowClips([placed], [clock]);
      assert.equal(clips.length, 1);
      const pose = poseAt([placed], [clock]);
      for (const p of lattice) {
        const world = apply(pose, plus(p, at), [0, 0, 0]);
        const { normal, constant } = itemAt(clips, 0);
        const shown = normal.reduce((sum, n, k) => sum + n * itemAt(world, k), 0) + constant;
        if (Math.abs(shown) < 1e-6) continue;
        assert.equal(shown < 0, isStowed(game, p, clock), `${p} at ${clock}`);
      }
    }
  }
});

/** @type {Parameters<typeof movingSites>[0]} */
const sites = [
  { site: 'body', model: 'shell', at: [0, 0, 0] },
  { site: 'door', model: 'panel', at: [1, 0, 0] },
  { site: 'glass', model: 'pane', at: [1, 0, 0], rides: 'door' },
  { site: 'flap', model: 'panel', at: [2, 0, 0], rides: 'glass' },
];
/** @type {Map<string, Motion>} */
const motions = new Map([['panel', door]]);

test('a part that rides a moving carrier follows it, nested inside the carrier, and one that rides nothing moving stays', () => {
  const found = movingSites(sites, motions);
  assert.deepEqual(
    found.map(({ index }) => index),
    [1, 2, 3],
  );
  const [carrier, pane, flap] = [itemAt(found, 0), itemAt(found, 1), itemAt(found, 2)];
  assert.equal(carrier.layers.length, 1);
  assert.equal(pane.layers.length, 1, "the pane has no motion of its own, so it takes the door's");
  assert.equal(flap.layers.length, 2, 'the flap turns inside the door');
  assert.deepEqual(itemAt(pane.layers, 0), itemAt(carrier.layers, 0));
  assert.deepEqual(itemAt(flap.layers, 0), itemAt(carrier.layers, 0), 'the door, the outermost carrier, comes first');
});

test('a vehicle whose models do not move has no site that moves, so nothing offers to open it', () => {
  assert.deepEqual(movingSites(sites, new Map()), []);
});

test('sites that name no site, as the doll wears a piece, ride nothing, so each moves by its own motion alone', () => {
  /** @type {Parameters<typeof movingSites>[0]} */
  const worn = [
    { model: 'shell', at: [0, 0, 0] },
    { model: 'panel', at: [1, 0, 0] },
    { model: 'pane', at: [2, 0, 0] },
  ];
  const found = movingSites(worn, motions);
  assert.deepEqual(
    found.map(({ index }) => index),
    [1],
  );
  assert.equal(itemAt(found, 0).layers.length, 1);
});

test('each layer takes its own clock, and a list too short for the layers fails rather than leave one at rest', () => {
  /** @type {Motion} */
  const slide = { stages: [{ kind: 'slide', direction: [1, 0, 0], travel: 2, share: 1 }], stops };
  const pose = poseAt([slide, door], [0.5, 0]);
  close(apply(pose, [0, 0, 0], [0, 0, 0]), [1, 0, 0]);
  assert.throws(() => poseAt([slide, door], [0.5]), /no clock for layer 1/);
  assert.throws(() => stowClips([roller, door], [0.5]), /no clock for layer 1/);
});
