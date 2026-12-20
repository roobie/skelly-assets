/** @import { Mat3, Vec3 } from '../packages/construct/src/foundation/math.ts' */
/** @import { Mesh } from '../../site/clearance.mjs' */
/** @import { HandShape, Hold } from '../../site/fingers.mjs' */
/** @import { Angles, Box, ClampReport } from '../../site/kinematics.mjs' */
/** @import { Pose } from '../packages/mobgen/src/core/pose.ts' */
/** @import { DollBone, DollRig } from '../../site/poseFile.mjs' */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { posedSolid, signedDepth } from '../../site/clearance.mjs';
import { decodeFrame } from '../../site/clipFrames.mjs';
import { closeHand, handAngles, handIssues, holdItem, padOf } from '../../site/fingers.mjs';
import {
  applyPoint,
  boneOf,
  dot,
  frameAbout,
  length,
  mat3ToQuat,
  mulMV,
  rotY,
  sub,
  transformOf,
} from '../../site/kinematics.mjs';
import { lookup } from '../../site/lookup.mjs';
import { compilePose } from '../../site/poseFile.mjs';
import { perAxis } from '../packages/construct/src/foundation/math.ts';
import { jointAngles, jointRotation } from '../packages/mobgen/src/core/joints.ts';
import { boneTransforms } from '../packages/mobgen/src/core/pose.ts';
import { mapValues } from '../wieldBake.mjs';
import { itemAt } from './itemAt.mjs';
import { box } from './toyDoll.mjs';

// A hand in tools/dollRig.mjs, `dollRig`'s shape, part boxes in the doll frame: the palm faces -x as the doll's
// reference side does, one finger of three phalanges hangs from it, flexing about the knuckle row so positive flex
// curls toward the palm, and a thumb of three bones hangs beside its front edge (+z), flexing about the palm's normal
// so positive flex swings it across the palm toward the finger, its root free to swing, roll and lift
// (models/dolls/player/rig.libsonnet). The arm above is there for the hold's two-bone reach, its
// forearm pronating as the doll's does. A held handle crosses the palm near the knuckles, at the hand's grip share.
/** @type {DollBone['limits']} */
const wide = { flex: [-90, 90], twist: [-90, 90], abduct: [-90, 90] };
/** @type {Vec3} */
const sense = [1, 1, 1];
/**
 * @param {string} id
 * @param {string | null} parent
 * @param {Vec3} head
 * @param {Vec3} tail
 * @param {Box} box
 * @param {Vec3} flexAxis
 * @param {DollBone['limits']} limits
 * @param {Partial<DollBone>} [extra]
 * @returns {DollBone}
 */
const bone = (id, parent, head, tail, box, flexAxis, limits, extra = {}) => ({
  id,
  parent,
  head,
  tail,
  limits,
  sense,
  frame: frameAbout(head, tail, flexAxis),
  bind: { box, mirror: true },
  ...extra,
});
/** @param {number} k */
const phalanxId = (k) => `index_0${k + 1}`;
/**
 * @param {number} k
 * @param {Vec3} head
 * @param {DollBone['limits']} limits
 */
const phalanx = (k, head, limits) =>
  bone(
    phalanxId(k),
    k === 0 ? 'hand' : phalanxId(k - 1),
    head,
    [head[0], head[1] - 0.03, head[2]],
    box([-0.008, head[1] - 0.03, -0.008], [0.008, head[1], 0.008]),
    [0, 0, -1],
    limits,
    { digit: 'index', ...(k === 0 ? { spread: 1 } : {}) },
  );
/** @param {number} k */
const thumbId = (k) => `thumb_0${k + 1}`;
/**
 * @param {number} k
 * @param {Vec3} head
 * @param {DollBone['limits']} limits
 */
const thumb = (k, head, limits) =>
  bone(
    thumbId(k),
    k === 0 ? 'hand' : thumbId(k - 1),
    head,
    [head[0], head[1] - 0.02, head[2]],
    box([-0.006, head[1] - 0.02, 0.04], [0.006, head[1], 0.056]),
    [1, 0, 0],
    limits,
    { digit: 'thumb' },
  );
/** @type {HandShape} */
const fist = { curl: 1, thumb: { across: 0.6, oppose: 0.7, lift: 0.6, curl: 0.8 } };
/** @type {DollRig} */
const rig = {
  id: 'fixture',
  revision: 1,
  presets: { fist },
  bones: [
    bone('upper', null, [0, 1.5, 0], [0, 1.2, 0], box([-0.04, 1.2, -0.04], [0.04, 1.5, 0.04]), [-1, 0, 0], wide),
    bone(
      'fore',
      'upper',
      [0, 1.2, 0],
      [0, 0.95, 0],
      box([-0.03, 0.95, -0.03], [0.03, 1.2, 0.03]),
      [-1, 0, 0],
      { flex: [0, 150], twist: [0, 0], abduct: [0, 0] },
      { pronates: true },
    ),
    bone(
      'hand',
      'fore',
      [0, 0.95, 0],
      [0, 0.86, 0],
      box([-0.012, 0.86, -0.04], [0.012, 0.95, 0.04]),
      [-1, 0, 0],
      wide,
      { reach: { chain: ['upper', 'fore'], pole: [0, 0, -1] }, grip: 0.9, gripSlant: 0 },
    ),
    phalanx(0, [0, 0.86, 0], { flex: [-20, 90], twist: [0, 0], abduct: [-15, 15] }),
    phalanx(1, [0, 0.83, 0], { flex: [0, 110], twist: [0, 0], abduct: [0, 0] }),
    phalanx(2, [0, 0.8, 0], { flex: [0, 80], twist: [0, 0], abduct: [0, 0] }),
    thumb(0, [0, 0.93, 0.04], { flex: [-25, 60], twist: [-30, 30], abduct: [-10, 60] }),
    thumb(1, [0, 0.91, 0.04], { flex: [-10, 80], twist: [0, 0], abduct: [0, 0] }),
    thumb(2, [0, 0.89, 0.04], { flex: [0, 80], twist: [0, 0], abduct: [0, 0] }),
  ],
};
const bones = new Map(rig.bones.map((b) => [b.id, b]));
/** @type {Pose} */
const rest = { root: [0, 0, 0], rotations: {} };
/**
 * @param {Vec3} a
 * @param {Vec3} b
 */
const near = (a, b, tolerance = 1e-9) => assert.ok(length(sub(a, b)) < tolerance, `${a} is not ${b}`);
// The palm's face where a held handle crosses it, at rest.
/** @type {Vec3} */
const gripAt = [-0.012, 0.95 - 0.9 * 0.09, 0];

/**
 * A closed box mesh, as a held item's mesh comes.
 * @param {Box} box
 * @returns {Mesh}
 */
const boxMesh = ({ min, max }) => {
  /** @param {number} i */
  const corner = (i) => perAxis((a) => ((i >> a) & 1 ? max[a] : min[a]));
  const positions = [0, 1, 2, 3, 4, 5, 6, 7].flatMap(corner);
  /** @type {[number, number, number, number][]} */
  const quads = [
    [0, 1, 3, 2],
    [4, 6, 7, 5],
    [0, 4, 5, 1],
    [2, 3, 7, 6],
    [0, 2, 6, 4],
    [1, 5, 7, 3],
  ];
  return { positions, indices: quads.flatMap(([a, b, c, d]) => [a, b, c, a, c, d]) };
};
/**
 * @param {Pose} pose
 * @param {string} id
 */
const tipOf = (pose, id) => applyPoint(transformOf(boneTransforms(rig.bones, pose), id), boneOf(bones, id).tail);

/**
 * @param {Readonly<Record<string, Angles>>} angles
 * @returns {Pose}
 */
const posedBy = (angles) => ({
  root: [0, 0, 0],
  rotations: mapValues(angles, (a, id) => jointRotation(boneOf(bones, id), a)),
});
// The thumb's pad faces the finger at rest, the way its joints bend.
/** @param {Pose} pose */
const thumbPad = (pose) => mulMV(transformOf(boneTransforms(rig.bones, pose), 'thumb_01').r, [0, 0, -1]);

test('a curl shorthand turns every digit toward the palm by its share, the thumb across, rolled and lifted by its own', () => {
  const angles = handAngles(rig, 'hand', {
    curl: 0.5,
    spread: 1,
    thumb: { lift: 1, across: 0.5, oppose: 0.5, curl: 0.5 },
  });
  assert.deepEqual(angles.index_01, [45, 0, 15]);
  assert.deepEqual(angles.index_02, [55, 0, 0]);
  assert.deepEqual(angles.index_03, [40, 0, 0]);
  assert.deepEqual(angles.thumb_01, [30, 15, 60]);
  assert.deepEqual(angles.thumb_02, [40, 0, 0]);
  assert.deepEqual(angles.thumb_03, [40, 0, 0]);
  const pose = posedBy(angles);
  assert.ok(
    tipOf(pose, 'index_03')[0] < tipOf(rest, 'index_03')[0] - 0.02,
    'the curled fingertip comes back toward the palm face',
  );
});

test('a sweep across carries the thumb over the palm, a lift stands it off the palm face and opposition rolls its pad', () => {
  const from = boneOf(bones, 'thumb_01').head;
  const across = sub(tipOf(posedBy(handAngles(rig, 'hand', { thumb: { across: 1 } })), 'thumb_03'), from);
  assert.ok(across[2] < -0.8 * length(across), `the thumb swung across runs toward the finger, not ${across}`);
  assert.ok(Math.abs(across[0]) < 1e-9, 'and stays in the plane of the palm');
  const lifted = sub(tipOf(posedBy(handAngles(rig, 'hand', { thumb: { lift: 1 } })), 'thumb_03'), from);
  assert.ok(lifted[0] < -0.8 * length(lifted), 'the lifted thumb stands out of the palm plane on the palm side');
  // Rolled, the pad turns from the finger to face back at the palm, where a thumb lifted before it meets a fingertip.
  const rolled = posedBy(handAngles(rig, 'hand', { thumb: { oppose: 1 } }));
  assert.ok(thumbPad(rolled)[0] > 0.4, `the rolled pad turns back toward the palm, not ${thumbPad(rolled)}`);
  near(tipOf(rolled, 'thumb_03'), tipOf(rest, 'thumb_03'), 1e-9);
});

test('a preset names a shorthand, and a shorthand over it changes only what it says', () => {
  assert.deepEqual(handAngles(rig, 'hand', 'fist'), handAngles(rig, 'hand', fist));
  const eased = handAngles(rig, 'hand', { preset: 'fist', thumb: { curl: 0 } });
  assert.deepEqual(eased.thumb_01, handAngles(rig, 'hand', 'fist').thumb_01);
  assert.deepEqual(eased.thumb_03, [0, 0, 0]);
  assert.deepEqual(eased.index_01, handAngles(rig, 'hand', 'fist').index_01);
  assert.match(handIssues(rig, 'hand', 'wave').join(), /no preset wave/);
});

// A square haft `width` across lying along the knuckle row, seated on the palm's grip socket as a hold without a place
// seats it, reaching `span` either side of the palm's middle.
/**
 * @param {number} width
 * @param {number} span
 */
const seatedHaft = (width, span) => {
  const handle = box([-width / 2, -width / 2, -span], [width / 2, width / 2, span]);
  const { item } = holdItem(
    rig,
    rest,
    'hand',
    { model: 'haft', socket: { at: [width / 2, 0, 0], into: [-1, 0, 0], axis: [0, 0, 1] } },
    [],
  );
  return { solid: posedSolid(boxMesh(handle), item), centre: applyPoint(item, [0, 0, 0]) };
};

test('a hand closes round a haft on its grip socket, every phalanx resting on it and the fingertip wrapping past it', () => {
  // The haft spans the finger only, so the thumb meets nothing.
  const { solid, centre } = seatedHaft(0.024, 0.02);
  const { pose, closed } = closeHand(rig, rest, 'hand', solid);
  assert.ok(lookup(closed, 'index', 'closed digit').touched, 'the finger touches the haft');
  const transforms = boneTransforms(rig.bones, pose);
  for (const id of ['index_01', 'index_02', 'index_03']) {
    // The pad is the phalanx's palm-side face, -x at rest.
    const { min, max } = boneOf(bones, id).bind.box;
    const pad = applyPoint(transformOf(transforms, id), [min[0], (min[1] + max[1]) / 2, 0]);
    const gap = signedDepth(solid, pad, 0.05);
    assert.ok(gap > -0.0015 && gap < 0.005, `${id}'s pad rests on the haft, not ${gap * 1000} mm off it`);
  }
  assert.ok(tipOf(pose, 'index_03')[0] < centre[0], "the fingertip wraps past the haft's middle");
  const thumb = boneOf(bones, 'thumb_01');
  const closedThumb = lookup(closed, 'thumb', 'closed digit');
  assert.ok(
    !closedThumb.touched && itemAt(lookup(closedThumb.angles, 'thumb_01', 'joint'), 0) === thumb.limits.flex[1],
    'a digit that meets nothing closes fully',
  );
});

test('a thumb the pose lifts into a haft backs out across the palm until it rests on it, not in it', () => {
  // The haft spans the thumb too; half lifted off the palm, the thumb's tip stands inside it.
  const { solid } = seatedHaft(0.024, 0.06);
  const lifted = posedBy(handAngles(rig, 'hand', { thumb: { lift: 0.5 } }));
  assert.ok(signedDepth(solid, tipOf(lifted, 'thumb_03'), 0.05) < -0.0015, 'the lifted thumb starts in the haft');
  const { pose, closed } = closeHand(rig, lifted, 'hand', solid);
  const closedThumb = lookup(closed, 'thumb', 'closed digit');
  const across = itemAt(lookup(closedThumb.angles, 'thumb_01', 'joint'), 0);
  const { flex } = boneOf(bones, 'thumb_01').limits;
  assert.ok(
    closedThumb.touched && across < 0 && across > flex[0],
    `the thumb backs out onto the haft, not to a limit (${across})`,
  );
  for (const id of ['thumb_01', 'thumb_02', 'thumb_03'])
    assert.ok(signedDepth(solid, tipOf(pose, id), 0.05) > -0.0015, `${id} sinks into the haft`);
});

test('a held pinch sets the thumb and index pads on either face of a thin tab, closing leaving them there', () => {
  // A tab 8 mm thick across the knuckle row, before the palm where the curled index and the opposed thumb meet, held
  // with its frame on the hand's: its socket is the palm's own.
  const tab = box([-0.03, 0.88, 0.006], [-0.01, 0.9, 0.014]);
  /** @type {Readonly<Record<string, Vec3>>} */
  const pinch = { index: [-0.02, 0.89, tab.min[2]], thumb: [-0.02, 0.89, tab.max[2]] };
  const file = {
    rig: { id: rig.id, revision: rig.revision },
    hold: { hand: { model: 'tab', socket: { at: gripAt, into: [-1, 0, 0], axis: [0, 0, 1] }, pinch } },
  };
  const { frame, report, held } = compilePose(rig, file, { meshOf: () => boxMesh(tab) });
  const pinched = lookup(report.grips, 'hand', 'grips');
  const solid = posedSolid(boxMesh(tab), lookup(held, 'hand', 'held item'));
  const transforms = boneTransforms(rig.bones, decodeFrame(frame));
  /** @param {string} id */
  const pad = (id) => applyPoint(transformOf(transforms, id), padOf(boneOf(bones, id)));
  /** @type {[digit: string, tip: string][]} */
  const pinchedDigits = [
    ['index', 'index_03'],
    ['thumb', 'thumb_03'],
  ];
  for (const [digit, tip] of pinchedDigits) {
    const { residual } = lookup(pinched, digit, 'pinched digit');
    assert.ok(residual !== undefined, `the ${digit} is pinched, so it reports how far its pad is off`);
    assert.ok(residual < 0.0005, `the ${digit} pad reaches its point, not ${residual * 1000} mm off`);
    assert.ok(Math.abs(signedDepth(solid, pad(tip), 0.05)) < 0.0005, `the ${digit} pad rests on the tab`);
  }
  const across = sub(pad('thumb_03'), pad('index_03'));
  assert.ok(
    dot(sub([-0.02, 0.89, 0.01], pad('index_03')), across) > 0 &&
      dot(sub(pad('thumb_03'), [-0.02, 0.89, 0.01]), across) > 0,
    'the tab lies between the pads',
  );
});

test('a held item without a place follows the posed palm, its socket on the palm face with the thumb along its axis', () => {
  /** @type {Pose} */
  const pose = {
    root: [0, 0, 0],
    rotations: {
      hand: jointRotation(boneOf(bones, 'hand'), [30, 0, 10]),
      fore: jointRotation(boneOf(bones, 'fore'), [40, 0, 0]),
    },
  };
  /** @type {Hold['socket']} */
  const socket = { at: [0.1, 0.2, 0.3], into: [0, 1, 0], axis: [1, 0, 0] };
  const { item, residual } = holdItem(rig, pose, 'hand', { model: 'thing', socket }, []);
  assert.equal(residual, 0);
  const t = transformOf(boneTransforms(rig.bones, pose), 'hand');
  near(applyPoint(item, socket.at), applyPoint(t, gripAt));
  near(mulMV(item.r, socket.into), mulMV(t.r, [-1, 0, 0]));
  near(mulMV(item.r, socket.axis), mulMV(t.r, [0, 0, 1]));
});

// The rig with a forearm that twists under a wrist that cannot, as the doll's arm is.
/**
 * @param {string} id
 * @param {readonly [number, number]} twist
 */
const limited = (id, twist) => (/** @type {DollBone} */ bone) =>
  bone.id === id ? { ...bone, limits: { ...bone.limits, twist } } : bone;
/** @type {DollRig} */
const twisting = { ...rig, bones: rig.bones.map(limited('fore', [-80, 80])).map(limited('hand', [0, 0])) };
/** @type {Hold['socket']} */
const socket = { at: [0, 0, 0], into: [-1, 0, 0], axis: [0, 0, 1] };
/**
 * A hold whose socket is the palm's rest face carried to `wrist` and turned by `turn`, so the reach puts the wrist there.
 * @param {Vec3} wrist
 * @param {Mat3} turn
 * @returns {Hold}
 */
const holdAt = (wrist, turn) => ({
  model: 'thing',
  at: applyPoint({ r: turn, t: wrist }, sub(gripAt, [0, 0.95, 0])),
  turn: mat3ToQuat(turn),
  socket,
});
/** @param {Pose} pose */
const wristOf = (pose) =>
  applyPoint(transformOf(boneTransforms(twisting.bones, pose), 'hand'), boneOf(bones, 'hand').head);

test('a hold turns the palm onto a socket by twisting the forearm where the wrist cannot twist', () => {
  // The item sits so the wrist stays where it hangs, its socket turned 40° about the vertical from the palm's rest
  // normal: a turn about the hanging arm's own axis, which only the forearm can give.
  const turn = rotY(40);
  /** @type {ClampReport} */
  const report = [];
  const { pose, residual } = holdItem(twisting, rest, 'hand', holdAt([0, 0.95, 0], turn), report);
  assert.ok(residual < 1e-3, `the wrist stays put, residual ${residual}`);
  assert.deepEqual(
    report.filter(({ bone }) => bone === 'hand'),
    [],
    'the hand is not held short',
  );
  const palm = transformOf(boneTransforms(twisting.bones, pose), 'hand').r;
  near(mulMV(palm, [-1, 0, 0]), mulMV(turn, [-1, 0, 0]), 1e-3);
  assert.ok(
    Math.abs(Math.abs(jointAngles(boneOf(bones, 'fore'), lookup(pose.rotations, 'fore', 'rotation'))[1]) - 40) < 1.5,
    'the forearm gives the turn',
  );
});

test('a hold on a bent arm rolls the forearm to turn the hand, leaving the wrist where the reach put it', () => {
  // The item is held out in front with the elbow bent, its socket turned about the vertical, so the palm meets it
  // only with the forearm's twist, which rolls the hand about the bent forearm rather than swinging the wrist.
  /** @type {Vec3} */
  const wrist = [0, 1.15, 0.2];
  const { pose, residual } = holdItem(twisting, rest, 'hand', holdAt(wrist, rotY(40)), []);
  assert.ok(residual < 1e-3, `the reach puts the wrist there, residual ${residual}`);
  const [flex, twist] = jointAngles(boneOf(bones, 'fore'), lookup(pose.rotations, 'fore', 'rotation'));
  assert.ok(
    flex > 30 && Math.abs(twist) > 5,
    `the elbow bends and the forearm rolls, not flex ${flex}, twist ${twist}`,
  );
  near(wristOf(pose), wrist, 1e-3);
});
