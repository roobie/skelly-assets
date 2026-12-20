import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  applyPoint,
  dot,
  frameAbout,
  length,
  levelBone,
  mat3ToQuat,
  mulMM,
  quatToMat3,
  rotX,
  rotZ,
  solveTwoBone,
  sub,
  transformOf,
} from '../../site/kinematics.mjs';
import { lookup } from '../../site/lookup.mjs';
import { jointAngles, jointRotation } from '../packages/mobgen/src/core/joints.ts';
import { boneTransforms } from '../packages/mobgen/src/core/pose.ts';
import { itemAt } from './itemAt.mjs';

/** @import { ClampReport, JointFrame } from '../../site/kinematics.mjs' */
/** @import { Bone } from '../packages/mobgen/src/core/body.ts' */
/** @import { Pose } from '../packages/mobgen/src/core/pose.ts' */
/** @import { Vec3 } from '../packages/construct/src/foundation/math.ts' */
/** @import { Limits } from '../dollRig.mjs' */
/** @typedef {Bone & { frame: JointFrame; limits: Limits }} ArmBone A bone as a rig gives it, with its frame and limits. */

// An arm hanging from a shoulder at the origin: two bones straight down, then a hand, with a hinge elbow that only
// closes forward (+z is the front).
/**
 * @param {string} id
 * @param {string | null} parent
 * @param {Vec3} head
 * @param {Vec3} tail
 * @param {Limits} limits
 * @returns {ArmBone}
 */
const bone = (id, parent, head, tail, limits) => ({
  id,
  parent,
  head,
  tail,
  frame: frameAbout(head, tail, [-1, 0, 0]),
  limits,
});
/** @type {Limits} */
const wide = { flex: [-180, 180], twist: [-180, 180], abduct: [-180, 180] };
const upper = bone('upper', null, [0, 0, 0], [0, -0.3, 0], wide);
const fore = bone('fore', 'upper', [0, -0.3, 0], [0, -0.55, 0], { flex: [0, 150], twist: [0, 0], abduct: [0, 0] });
const hand = bone('hand', 'fore', [0, -0.55, 0], [0, -0.65, 0], { flex: [-70, 80], twist: [0, 0], abduct: [-25, 20] });
const arm = { bones: [upper, fore, hand] };
/** @type {Pose} */
const rest = { root: [0, 0, 0], rotations: {} };
/**
 * @param {Vec3} a
 * @param {Vec3} b
 */
const near = (a, b, tolerance = 1e-6) => assert.ok(length(sub(a, b)) < tolerance, `${a} is not ${b}`);
/**
 * @param {readonly number[]} a
 * @param {readonly number[]} b
 */
const sameMatrix = (a, b) => a.forEach((v, i) => assert.ok(Math.abs(v - itemAt(b, i)) < 1e-12, `${a} is not ${b}`));
/**
 * Where a bone's tail stands in a pose.
 * @param {{ bones: readonly Bone[] }} rig
 * @param {Pose} pose
 * @param {Bone} tailed
 */
const tailOf = (rig, pose, { id, tail }) => applyPoint(transformOf(boneTransforms(rig.bones, pose), id), tail);
/**
 * What a pose turns a bone by.
 * @param {Pose} pose
 * @param {string} id
 */
const rotationOf = (pose, id) => lookup(pose.rotations, id, 'rotation');

test('two-bone IK reaches a target in reach with a hinge elbow bent toward the pole', () => {
  /** @type {Vec3} */
  const target = [0.1, -0.3, 0.3];
  const { pose, residual } = solveTwoBone(arm, rest, ['upper', 'fore'], target, [0, 0, -1]);
  assert.ok(residual < 1e-9, `residual ${residual}`);
  near(tailOf(arm, pose, fore), target);
  const [flex, twist, abduct] = jointAngles(fore, rotationOf(pose, 'fore'));
  assert.ok(flex > 1, 'the elbow bends');
  assert.ok(Math.abs(twist) < 1e-6 && Math.abs(abduct) < 1e-6, 'the elbow stays a hinge');
  // Bent toward the pole, behind the shoulder-to-hand line.
  const elbow = applyPoint(transformOf(boneTransforms(arm.bones, pose), 'fore'), fore.head);
  assert.ok(elbow[2] < target[2] / 2);
});

test('two-bone IK holds the elbow to its limits and reports the distance left', () => {
  // A shoulder that only swings in the sagittal plane cannot turn the elbow round, so a hand behind the back with the
  // elbow in front would need the elbow to bend backwards: its flex is held at 0 and the hand falls short.
  /** @type {Limits} */
  const swingsOnly = { flex: [-180, 180], twist: [0, 0], abduct: [0, 0] };
  const sagittal = { bones: arm.bones.map((b) => (b.id === 'upper' ? { ...b, limits: swingsOnly } : b)) };
  /** @type {ClampReport} */
  const clamped = [];
  const { pose, residual } = solveTwoBone(sagittal, rest, ['upper', 'fore'], [0, -0.3, -0.3], [0, 0, 1], clamped);
  assert.ok(residual > 0.05, `residual ${residual}`);
  assert.ok(clamped.some(({ bone: id }) => id === 'fore'));
  assert.ok(Math.abs(itemAt(jointAngles(fore, rotationOf(pose, 'fore')), 0)) < 1e-6);
});

test('two-bone IK turns the pole with the bone the chain hangs from', () => {
  // A shoulder turned a quarter about y carries a pole of -z round to -x, so the elbow bends that way.
  const trunk = bone('trunk', null, [0, 0.1, 0], [0, 0.4, 0], wide);
  const shouldered = {
    bones: [trunk, ...arm.bones.map((b) => (b.parent === null ? { ...b, parent: 'trunk' } : b))],
  };
  /** @type {Pose} */
  const turned = { root: [0, 0, 0], rotations: { trunk: jointRotation(trunk, [0, 90, 0]) } };
  /** @type {Vec3} */
  const target = [0, -0.45, 0];
  const { pose, residual } = solveTwoBone(shouldered, turned, ['upper', 'fore'], target, [0, 0, -1]);
  assert.ok(residual < 1e-9, `residual ${residual}`);
  const elbow = applyPoint(transformOf(boneTransforms(shouldered.bones, pose), 'fore'), fore.head);
  assert.ok(elbow[0] < -0.05 && Math.abs(elbow[2]) < 1e-6, `elbow at ${elbow}`);
});

test('a levelled bone keeps its rest orientation within its limits whatever its parents do', () => {
  /** @type {Pose} */
  const bentArm = {
    root: [0, 0, 0],
    rotations: { upper: jointRotation(upper, [30, 0, 0]), fore: jointRotation(fore, [40, 0, 0]) },
  };
  const levelled = levelBone(arm, bentArm, 'hand');
  sameMatrix(
    transformOf(boneTransforms(arm.bones, levelled), 'hand').r.map((v) => Math.round(v * 1e9) / 1e9),
    [1, 0, 0, 0, 1, 0, 0, 0, 1],
  );
  // Past the hand's flex limit it is held there, and the hold is reported.
  /** @type {ClampReport} */
  const report = [];
  const tooFar = { ...bentArm, rotations: { ...bentArm.rotations, fore: jointRotation(fore, [120, 0, 0]) } };
  levelBone(arm, tooFar, 'hand', report);
  assert.equal(report[0]?.bone, 'hand');
});

test('a quaternion rounded to a few decimals still turns rigidly', () => {
  /** @param {number} v */
  const rounded = (v) => Math.round(v * 1e4) / 1e4 + 3e-5;
  const [x, y, z, w] = mat3ToQuat(mulMM(rotX(15), rotZ(-50)));
  const m = quatToMat3([rounded(x), rounded(y), rounded(z), rounded(w)]);
  /** @type {Vec3[]} */
  const columns = [
    [m[0], m[3], m[6]],
    [m[1], m[4], m[7]],
    [m[2], m[5], m[8]],
  ];
  for (const column of columns) assert.ok(Math.abs(length(column) - 1) < 1e-9);
  assert.ok(Math.abs(dot(itemAt(columns, 0), itemAt(columns, 1))) < 1e-9);
});
