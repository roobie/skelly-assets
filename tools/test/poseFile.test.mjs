import assert from 'node:assert/strict';
import { test } from 'node:test';
import { decodeFrame } from '../../site/clipFrames.mjs';
import {
  add,
  applyPoint,
  frameAbout,
  IDENTITY_M,
  length,
  mat3ToQuat,
  mulMM,
  quatToMat3,
  rotX,
  rotY,
  sub,
  transformOf,
} from '../../site/kinematics.mjs';
import { lookup } from '../../site/lookup.mjs';
import {
  checkedClip,
  checkedPose,
  clipIssues,
  compilePose,
  groundLift,
  poseFileOf,
  poseIssues,
  rigFrame,
} from '../../site/poseFile.mjs';
import { CLIP_PLACES, roundedClips } from '../keyFrames.mjs';
import { perAxis } from '../packages/construct/src/foundation/math.ts';
import { jointAngles } from '../packages/mobgen/src/core/joints.ts';
import { boneTransforms } from '../packages/mobgen/src/core/pose.ts';
import { itemAt } from './itemAt.mjs';

/** @import { Vec3 } from '../packages/construct/src/foundation/math.ts' */
/** @import { Frame } from '../../site/clipFrames.mjs' */
/** @import { Quat } from '../../site/kinematics.mjs' */
/** @import { DollBone, DollRig } from '../../site/poseFile.mjs' */

// A rig in tools/dollRig.mjs, `dollRig`'s shape: a pelvis standing a metre up, a spine that absorbs a mob's chest, and
// an arm whose hand reaches by two-bone IK. Each part box hugs its bone.
/** @type {DollBone['limits']} */
const wide = { flex: [-90, 90], twist: [-90, 90], abduct: [-90, 90] };
/**
 * @param {string} id
 * @param {string | null} parent
 * @param {Vec3} head
 * @param {Vec3} tail
 * @param {DollBone['limits']} limits
 * @param {Pick<DollBone, 'absorbs' | 'reach' | 'grip' | 'gripSlant'>} [extra]
 * @returns {DollBone}
 */
const bone = (id, parent, head, tail, limits, extra = {}) => ({
  id,
  parent,
  head,
  tail,
  frame: frameAbout(head, tail, [-1, 0, 0]),
  limits,
  sense: [1, 1, 1],
  bind: {
    box: {
      min: perAxis((a) => Math.min(head[a], tail[a]) - 0.05),
      max: perAxis((a) => Math.max(head[a], tail[a]) + 0.05),
    },
  },
  ...extra,
});
const pelvis = bone('pelvis', null, [0, 1, 0], [0, 1.1, 0], wide);
const spine = bone('spine', 'pelvis', [0, 1.1, 0], [0, 1.5, 0], wide, { absorbs: ['chest'] });
const upper = bone('upper', 'spine', [0.2, 1.45, 0], [0.2, 1.15, 0], wide);
const fore = bone('fore', 'upper', [0.2, 1.15, 0], [0.2, 0.9, 0], {
  flex: [0, 150],
  twist: [0, 0],
  abduct: [0, 0],
});
const hand = bone('hand', 'fore', [0.2, 0.9, 0], [0.2, 0.8, 0], wide, {
  reach: { chain: ['upper', 'fore'], pole: [0, 0, -1] },
  grip: 0.9,
  gripSlant: 0,
});
const rig = /** @satisfies {DollRig} */ ({ id: 'fixture', revision: 3, bones: [pelvis, spine, upper, fore, hand] });
const ours = { id: rig.id, revision: rig.revision };
/**
 * @param {Vec3} a
 * @param {Vec3} b
 */
const near = (a, b, tolerance = 1e-9) => assert.ok(length(sub(a, b)) < tolerance, `${a} is not ${b}`);
/**
 * The vector part of a quaternion.
 * @param {Quat} q
 * @returns {Vec3}
 */
const axisOf = ([x, y, z]) => [x, y, z];
/**
 * @param {Quat} a
 * @param {Quat} b
 */
const nearQuat = (a, b) =>
  assert.ok(
    Math.min(
      length(sub(axisOf(a), axisOf(b))) + Math.abs(a[3] - b[3]),
      length(add(axisOf(a), axisOf(b))) + Math.abs(a[3] + b[3]),
    ) < 1e-9,
    `${a} is not ${b}`,
  );
/** @param {Frame} frame */
const transformsOf = (frame) => boneTransforms(rig.bones, decodeFrame(frame));
/**
 * The turn a frame gives a bone.
 * @param {Frame} frame
 * @param {string} id
 */
const turnOf = ({ rotations }, id) => lookup(rotations, id, 'turn');

test('a pose file that does not fit the rig is refused with every issue named', () => {
  const file = {
    rig: { id: rig.id, revision: rig.revision + 1 },
    angles: { spine: [10, Number.NaN, 0], tail: [0, 0, 0] },
    reach: { upper: { target: [0, 1, 0] }, hand: { target: [0, 1], pole: [0, 0, -1], weight: 1 } },
    level: ['hand', 'paw'],
    pose: 'standing',
  };
  const issues = poseIssues(rig, file).join('\n');
  for (const named of [
    /revision/,
    /angles\.spine/,
    /no bone tail/,
    /upper is not a reach bone/,
    /reach\.hand\.target/,
    /unknown key weight/,
    /no bone paw/,
    /unknown key pose/,
  ]) {
    assert.match(issues, named);
  }
  assert.throws(() => compilePose(rig, file), /does not fit rig fixture/);
  assert.deepEqual(poseIssues(rig, { rig: ours, angles: { spine: [10, 0, 0] } }), []);
});

test('a moved part is a clock 0..1 of a model some hand holds', () => {
  const hold = { hand: { model: 'rifle', socket: { at: [0, 0, 0], into: [0, 1, 0], axis: [0, 0, 1] } } };
  assert.deepEqual(poseIssues(rig, { rig: ours, hold, moved: { rifle: { bolt: 0, handle: 1 } } }), []);
  const issues = poseIssues(rig, {
    rig: ours,
    hold,
    moved: { rifle: { bolt: 1.5, handle: 'back' }, axe: { head: 0 } },
  }).join('\n');
  for (const named of [
    /moved\.rifle\.bolt is a clock/,
    /moved\.rifle\.handle is a clock/,
    /moved\.axe: no hand holds axe/,
  ])
    assert.match(issues, named);
  assert.match(poseIssues(rig, { rig: ours, hold, moved: [] }).join('\n'), /moved maps held models/);
});

test('angles past a limit are held to it and the hold is reported', () => {
  const { frame, report } = compilePose(rig, { rig: ours, angles: { fore: [170, 0, 0] } });
  assert.deepEqual(report.clamped, [{ bone: 'fore', asked: [170, 0, 0], held: [150, 0, 0] }]);
  assert.deepEqual(
    lookup(poseFileOf(rig, frame).angles, 'fore', 'angles').map((a) => Math.round(a) + 0),
    [150, 0, 0],
  );
});

test('ground stands the posed figure on y = 0 before the reach, so a target is read in the standing world', () => {
  const standing = { rig: ours, angles: { spine: [30, 0, 0] }, ground: true };
  const { frame: stood } = compilePose(rig, standing);
  assert.ok(Math.abs(groundLift(rig, decodeFrame(stood))) < 1e-9, 'the unreached figure stands on y = 0');
  // A target off the shoulder as the standing figure shows it.
  const target = add(applyPoint(transformOf(transformsOf(stood), 'upper'), upper.head), [0.1, -0.3, 0.25]);
  const { frame, report } = compilePose(rig, { ...standing, reach: { hand: { target } } });
  const residual = lookup(report.residuals, 'hand', 'residual');
  assert.ok(residual < 1e-9, `residual ${residual}`);
  near(applyPoint(transformOf(transformsOf(frame), 'fore'), fore.tail), target);
  assert.equal(frame.root[1], stood.root[1]);
});

test('a reach twist rolls the middle bone about itself without moving the joint it reaches', () => {
  /** @type {DollBone} */
  const pronating = { ...fore, pronates: true, limits: { ...fore.limits, twist: [-90, 60] } };
  const rolling = { ...rig, bones: rig.bones.map((b) => (b.id === 'fore' ? pronating : b)) };
  /** @type {Vec3} */
  const target = [0.35, 1.0, 0.25];
  /** @param {Frame} frame */
  const wrist = (frame) =>
    applyPoint(transformOf(boneTransforms(rolling.bones, decodeFrame(frame)), 'fore'), pronating.tail);
  const { frame, report } = compilePose(rolling, { rig: ours, reach: { hand: { target, twist: -70 } } });
  assert.deepEqual(report.clamped, []);
  near(wrist(frame), target);
  assert.ok(Math.abs(itemAt(jointAngles(pronating, quatToMat3(turnOf(frame, 'fore'))), 1) + 70) < 1e-9);
  const past = compilePose(rolling, { rig: ours, reach: { hand: { target, twist: 80 } } });
  assert.deepEqual(
    past.report.clamped.map(({ bone, held }) => [bone, held[1]]),
    [['fore', 60]],
  );
});

test('a levelled bone is levelled again after the reach moves its parents', () => {
  const { frame } = compilePose(rig, { rig: ours, reach: { hand: { target: [0.35, 1.0, 0.25] } }, level: ['hand'] });
  transformOf(transformsOf(frame), 'hand').r.forEach((v, i) => assert.ok(Math.abs(v - itemAt(IDENTITY_M, i)) < 1e-9));
});

test('a frame read back as a pose file compiles to the same frame', () => {
  const { frame } = compilePose(rig, {
    rig: ours,
    angles: { spine: [20, -15, 10], upper: [40, 30, -20], fore: [60, 0, 0] },
    root: [0.1, 0.2, 0.3],
  });
  const again = compilePose(rig, poseFileOf(rig, frame));
  assert.deepEqual(again.report.clamped, []);
  near(again.frame.root, frame.root);
  for (const id of Object.keys(frame.rotations)) nearQuat(turnOf(again.frame, id), turnOf(frame, id));
});

test('an actor frame folds absorbed bones into their bone, drops bones the rig lacks and stands on the rig ground', () => {
  const spineTurn = rotX(20),
    chestTurn = rotY(30);
  /** @type {Frame} */
  const actor = {
    root: [0.1, 0.05, 0],
    rotations: { spine: mat3ToQuat(spineTurn), chest: mat3ToQuat(chestTurn), jaw: mat3ToQuat(rotX(10)) },
  };
  const frame = rigFrame(rig, actor);
  assert.deepEqual(Object.keys(frame.rotations), ['spine']);
  nearQuat(turnOf(frame, 'spine'), mat3ToQuat(mulMM(spineTurn, chestTurn)));
  near(frame.root, [0.1, 0.05 + groundLift(rig, { root: [0, 0, 0], rotations: {} }), 0]);
});

test('a clip naming bones the rig lacks or holding no unit quaternions is refused', () => {
  const good = { kind: 'pose', frames: [{ root: [0, 0, 0], rotations: { spine: [0, 0, 0, 1] } }] };
  assert.deepEqual(clipIssues(rig, good), []);
  const bad = { kind: 'pose', frames: [{ root: [0, 0, 0], rotations: { jaw: [0, 0, 0, 1], spine: [0, 0, 0, 2] } }] };
  const issues = clipIssues(rig, bad).join('\n');
  assert.match(issues, /no bone jaw/);
  assert.match(issues, /spine is no unit quaternion/);
  assert.notDeepEqual(clipIssues(rig, { kind: 'loop', frames: [] }), []);
});

test('a checked pose file is the file itself, and one that does not fit the rig is refused naming its issues', () => {
  const fits = { rig: ours, angles: { spine: [10, 0, 0] } };
  assert.equal(checkedPose(rig, fits), fits, 'a pose file that fits the rig is returned as it is');
  assert.throws(
    () => checkedPose(rig, { rig: ours, angles: { tail: [0, 0, 0] } }),
    { message: 'pose does not fit rig fixture: angles: the rig has no bone tail' },
    'a pose file that names a bone the rig lacks is refused with the issue',
  );
});

test('a checked clip is the file itself, and one that does not fit the rig is refused naming its issues', () => {
  const fits = { kind: 'pose', frames: [{ root: [0, 0, 0], rotations: { spine: [0, 0, 0, 1] } }] };
  assert.equal(checkedClip(rig, fits), fits, 'a clip that fits the rig is returned as it is');
  assert.throws(
    () => checkedClip(rig, { kind: 'loop', frames: [] }),
    { message: 'clip does not fit rig fixture: a clip is { kind: "pose", frames: [...] } with one frame or more' },
    'a clip of another kind is refused with the issue',
  );
});

test('a clip whose timing is not the kind the page reads is refused naming each field', () => {
  const frames = [{ root: [0, 0, 0], rotations: { spine: [0, 0, 0, 1] } }];
  const timed = {
    kind: 'pose',
    frames,
    loop: true,
    cursor: 'time',
    keyPhases: [0, 1],
    easing: ['ease-in', 'ease-out'],
    periodSimSeconds: 2,
  };
  assert.deepEqual(clipIssues(rig, timed), [], 'a clip stating its timing the way the page reads it fits');
  assert.deepEqual(clipIssues(rig, { ...timed, easing: 'minimum-jerk' }), [], 'one easing may name every move');
  /** @type {[Record<string, unknown>, string][]} */
  const refused = [
    [{ loop: 'yes' }, 'loop is true or false'],
    [{ cursor: 'clock' }, 'cursor is one of gaitPhase, time, progress'],
    [{ cursor: ['time'] }, 'cursor is one of gaitPhase, time, progress'],
    [{ keyPhases: [0, 'x'] }, 'keyPhases lists numbers'],
    [{ easing: 'wobble' }, 'easing names one of minimum-jerk, ease-in, ease-out, or lists one for each move'],
    [
      { easing: ['ease-in', undefined] },
      'easing names one of minimum-jerk, ease-in, ease-out, or lists one for each move',
    ],
    [{ periodSimSeconds: '2' }, 'periodSimSeconds is a finite number'],
    [{ strideMetres: Number.NaN }, 'strideMetres is a finite number'],
  ];
  for (const [field, message] of refused)
    assert.deepEqual(clipIssues(rig, { ...timed, ...field }), [message], `${JSON.stringify(field)} is refused`);
  assert.throws(
    () => checkedClip(rig, { ...timed, loop: 'yes' }),
    { message: 'clip does not fit rig fixture: loop is true or false' },
    'a clip refused by its timing is refused by checkedClip with the issue',
  );
});

test('a rounded clip decodes to the pose it was rounded from, within the rounding', () => {
  const { frame } = compilePose(rig, {
    rig: ours,
    root: [0.123456, 0.987654, -0.314159],
    angles: { upper: [33, 21, -12], fore: [71, 0, 0] },
  });
  const { walk, idle } = roundedClips({ walk: { frames: [frame] }, idle: { base: frame } });
  const [rounded] = walk?.frames ?? [];
  assert.ok(rounded);
  assert.deepEqual(idle?.base, rounded);
  const [exact, read] = [decodeFrame(frame), decodeFrame(rounded)];
  // Rounding moves each root coordinate and each quaternion component by at most half a unit of the last place. Since
  // `quatToMat3` normalises, a matrix element moves by at most 2‖δ‖₂, and ‖δ‖₂ ≤ 2·half over four components.
  const half = 0.5 * 10 ** -CLIP_PLACES;
  for (const [i, c] of read.root.entries()) assert.ok(Math.abs(c - (exact.root[i] ?? NaN)) <= half, `root[${i}]`);
  assert.ok(Object.keys(frame.rotations).length > 0);
  for (const [id, was] of Object.entries(exact.rotations)) {
    const now = lookup(read.rotations, id, 'decoded turn');
    for (const [i, m] of now.entries()) assert.ok(Math.abs(m - (was[i] ?? NaN)) <= 4 * half, `${id}[${i}]`);
  }
});
