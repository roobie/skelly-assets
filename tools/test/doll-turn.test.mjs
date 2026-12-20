import assert from 'node:assert/strict';
import { test } from 'node:test';
/** @import { Mat3, Transform, Vec3 } from '../packages/construct/src/foundation/math.ts' */
/** @import { JointFrame } from '../../site/kinematics.mjs' */
/** @import { Pose } from '../packages/mobgen/src/core/pose.ts' */
/** @import { BoneSpec, BuiltBone, BuiltRig, RigContent, Skeleton } from '../dollRig.mjs' */
/** @import { Doll, DollDressing, DollLimb, DressModel, FigureModel, LimbTurn, PartMesh, Place, Quaternion } from '../dress.mjs' */
import { padOf } from '../../site/fingers.mjs';
import {
  add,
  applyPoint,
  boundBox,
  IDENTITY_M,
  mat3ToQuat,
  mulMM,
  mulMV,
  quatToMat3,
  rotAxis,
  sub,
  transpose,
} from '../../site/kinematics.mjs';
import { lookup, valueFor } from '../../site/lookup.mjs';
import { dollRig, eyeInNode, restMeshes } from '../dollRig.mjs';
import { dollOf, pointAt, wornSites } from '../dress.mjs';
import { lookAt } from '../keyFrames.mjs';
import { perAxis } from '../packages/construct/src/foundation/math.ts';
import { jointRotation } from '../packages/mobgen/src/core/joints.ts';
import { boneTransforms } from '../packages/mobgen/src/core/pose.ts';
import { heldSeat } from '../wieldBake.mjs';
import { itemAt, withId } from './itemAt.mjs';
import { box, boxPart, copiesOf, viewOf } from './toyDoll.mjs';
import { closeVector } from './vectors.mjs';

// A toy doll that rests its arms in a T-pose: the arm model hangs down -y and the doll turns it a quarter turn about z
// at its site, -90 degrees on the right and the mirrored left one by derivation, not by a second authoring. The rig's
// nodes are rest-turned off the model's axes, as the UAL mannequin's are.
// The rig rounds what it writes to four places, which is all the agreement these ask of it.
/**
 * @param {readonly number[]} actual
 * @param {readonly number[]} expected
 * @param {string} [message]
 */
const close = (actual, expected, message) => closeVector(actual, expected, message, 1e-4);
/**
 * @param {Vec3} v
 * @returns {Vec3}
 */
const mirrorX = ([x, y, z]) => [-x, y, z];
// The reflection of a rotation across x = 0, and of a frame's polar axes; a rotation axis (flex) flips with it.
/**
 * @param {Mat3} m
 * @returns {Mat3}
 */
const reflect = (m) => mulMM(mulMM([-1, 0, 0, 0, 1, 0, 0, 0, 1], m), [-1, 0, 0, 0, 1, 0, 0, 0, 1]);
// A pose of the mirrored side, its angles the reference side's times the bone's sense, is the reference's pose reflected.
/**
 * @param {Pick<BuiltBone, 'sense'>} bone
 * @param {Vec3} angles
 * @returns {Vec3}
 */
const senseOf = ({ sense }, angles) => perAxis((axis) => angles[axis] * sense[axis]);
/**
 * A quaternion of the toy's own, which the rig's content takes mutable where the kinematics hands one back read-only.
 * @param {Mat3} m
 * @returns {Quaternion}
 */
const quaternionOf = (m) => {
  const [x, y, z, w] = mat3ToQuat(m);
  return [x, y, z, w];
};
/**
 * @template T
 * @param {readonly T[]} list
 * @returns {[T, T]}
 */
const pairOf = (list) => {
  assert.equal(list.length, 2, `expected a right and a left, got ${list.length}`);
  return [itemAt(list, 0), itemAt(list, 1)];
};
/**
 * The turn of a site or a part copy, which must have one.
 * @param {{ turn?: Quaternion | undefined }} turned
 * @returns {Quaternion}
 */
const turnOf = ({ turn }) => {
  assert.ok(turn !== undefined, 'a limb of the doll rests turned');
  return turn;
};
/**
 * The two bones of a sided bone, right then left.
 * @param {BuiltRig} of
 * @param {string} id
 * @returns {[BuiltBone, BuiltBone]}
 */
const sidesOf = (of, id) => [withId(of.bones, `${id}.R`, 'bone'), withId(of.bones, `${id}.L`, 'bone')];
/** @type {Vec3} */
const UP_Z = [0, 0, 1];
/**
 * @param {Pick<Doll, 'sites'>} of
 * @returns {[Quaternion, Quaternion]} the right limb's turn and the left's
 */
const limbTurns = ({ sites }) => {
  const [right, left] = pairOf(sites.slice(1));
  return [turnOf(right), turnOf(left)];
};

/** @type {{ spine: Quaternion; upper: Record<'right' | 'left', Quaternion>; fore: Record<'right' | 'left', Quaternion> }} */
const rotations = {
  spine: quaternionOf(rotAxis([1, 0, 0], 20)),
  upper: { right: quaternionOf(rotAxis([0.3, 1, 0.2], 50)), left: quaternionOf(rotAxis([-0.3, 1, 0.2], -35)) },
  fore: { right: quaternionOf(rotAxis([0, 0, 1], 70)), left: quaternionOf(rotAxis([0.5, 0.5, 0.1], 25)) },
};
/** @type {BoneSpec} */
const spineBone = {
  nodeRotation: rotations.spine,
  part: 'torso',
  parent: null,
  pivot: 'origin',
  along: [0, 1, 0],
  limits: { flex: [0, 0], twist: [0, 0], abduct: [0, 0] },
};
/** @type {BoneSpec} */
const upperBone = {
  sided: true,
  nodeRotation: rotations.upper,
  part: 'upper',
  parent: 'spine',
  pivot: 'origin',
  along: [0, -1, 0],
  limits: { flex: [-10, 20], twist: [-30, 40], abduct: [-5, 60] },
};
/** @type {BoneSpec} */
const foreBone = {
  sided: true,
  nodeRotation: rotations.fore,
  part: 'fore',
  parent: 'upper',
  pivot: 'origin',
  along: [0, -1, 0],
  limits: { flex: [0, 100], twist: [-10, 10], abduct: [0, 0] },
};
/** @type {RigContent} */
const rigContent = {
  id: 'toy',
  revision: 1,
  root: 'spine',
  reference: 'right',
  clips: 'toy',
  eye: { bone: 'spine', at: [0, 0.5, 0] },
  bones: { spine: spineBone, upper: upperBone, fore: foreBone },
};
/** @type {DollLimb} */
const arm = { name: 'arm', model: 'arm', anchor: 'shoulder', turn: { axis: [0, 0, 1], degrees: -90 } };
/** @type {DollDressing} */
const dressing = {
  id: 'toy',
  pack: 'toy.body',
  rigPath: 'toy.rig.json',
  rig: rigContent,
  bust: 'bust',
  limbs: [arm],
  sides: ['right', 'left'],
  mirrored: 'left',
  boneSuffix: { right: '.R', left: '.L' },
  piece: 'body',
  slots: { cuff: { slot: 'arms', part: 'upper' } },
  regions: {},
  places: [],
  layers: [],
  lying: [],
};
/** @type {{ bust: FigureModel; arm: FigureModel }} */
const figure = {
  bust: {
    parts: [boxPart('torso', [0, 0, 0], [-0.1, 0, -0.1], [0.1, 0.5, 0.1])],
    anchors: { shoulder_right: [-0.1, 0.4, 0], shoulder_left: [0.1, 0.4, 0] },
  },
  arm: {
    parts: [
      boxPart('upper', [0, 0, 0], [-0.05, -0.4, -0.05], [0.05, 0, 0.05]),
      boxPart('fore', [0, -0.4, 0], [-0.04, -0.8, -0.04], [0.04, -0.4, 0.04]),
    ],
    anchors: { shoulder: [0, 0, 0] },
  },
};
const doll = dollOf(dressing, figure);
const shoulder = lookup(doll.anchors, 'shoulder_right', 'bust anchor');
// A point swung about the shoulder by the seven degrees some tests turn the arm.
/**
 * @param {Vec3} p
 * @returns {Vec3}
 */
const swing = (p) => add(mulMV(rotAxis([0, 0, 1], -7), sub(p, shoulder)), shoulder);

const rig = dollRig(doll, dressing);
/** @param {string} id */
const bone = (id) => withId(rig.bones, id, 'bone');

test('the left arm takes the right arm turn mirrored across x, and neither turns the bust', () => {
  assert.equal(itemAt(doll.sites, 0).turn, undefined);
  const [right, left] = limbTurns(doll);
  close(right, [0, 0, -Math.SQRT1_2, Math.SQRT1_2], 'right');
  close(left, [0, 0, Math.SQRT1_2, Math.SQRT1_2], 'left');
  assert.equal(itemAt(copiesOf(doll, 'torso'), 0).turn, undefined);
});

test('a turned limb hangs from its anchor with its parts, origins and boxes in the doll frame', () => {
  const [right, left] = pairOf(copiesOf(doll, 'fore'));
  close(right.at, [-0.5, 0.4, 0], 'right fore');
  close(left.at, [0.5, 0.4, 0], 'left fore');
  close(itemAt(copiesOf(doll, 'upper'), 0).at, [-0.1, 0.4, 0], 'right upper');
  close(right.box.min, [-0.9, 0.36, -0.04], 'right fore box');
  close(right.box.max, [-0.5, 0.44, 0.04], 'right fore box');
  close(left.box.min, [0.5, 0.36, -0.04], 'left fore box');
  close(left.box.max, [0.9, 0.44, 0.04], 'left fore box');
  // The site puts the limb's own anchor on the bust's.
  close(itemAt(doll.sites, 1).at, [-0.1, 0.4, 0], 'right site');
  close(itemAt(doll.sites, 2).at, [0.1, 0.4, 0], 'left site');
});

test('a bust stood off the doll frame origin carries its parts, its anchors and the limbs hung on them', () => {
  /** @type {Vec3} */
  const by = [0.01, 0.9, -0.02];
  const stood = dollOf({ ...dressing, bustAt: by }, figure);
  close(itemAt(stood.sites, 0).at, by, 'bust site');
  close(itemAt(copiesOf(stood, 'torso'), 0).at, by, 'torso');
  close(itemAt(copiesOf(stood, 'torso'), 0).box.min, [-0.09, 0.9, -0.12], 'torso box');
  close(lookup(stood.anchors, 'shoulder_right', 'bust anchor'), [-0.09, 1.3, -0.02], 'anchor');
  for (const [i, copy] of copiesOf(stood, 'fore').entries()) {
    const { at } = itemAt(copiesOf(doll, 'fore'), i);
    close(
      copy.at,
      perAxis((axis) => at[axis] + by[axis]),
      `fore ${copy.side}`,
    );
  }
});

test("a bone's head, reach and joint frame follow the turn, the left a mirror image of the right", () => {
  const [right, left] = sidesOf(rig, 'upper');
  close(right.head, [-0.1, 0.4, 0]);
  close(right.tail, [-0.5, 0.4, 0]);
  close(left.tail, [0.5, 0.4, 0]);
  close(bone('fore.R').tail, [-0.9, 0.4, 0], 'fore reaches its far face');
  close(bone('fore.L').tail, [0.9, 0.4, 0]);
  // Flex axis x turns to -y on the right and +y on the left, the axial image of a rotation across the plane.
  close([right.frame.x, right.frame.y, right.frame.z].flat(), [0, -1, 0, -1, 0, 0, 0, 0, -1]);
  close([left.frame.x, left.frame.y, left.frame.z].flat(), [0, 1, 0, 1, 0, 0, 0, 0, -1]);
});

// The skeleton the toy is measured off: each bone's head where its part's origin lies, and its node's rotation stored
// local to its parent's, as a GLB's are.
/** @type {Skeleton} */
const skeleton = (() => {
  /** @param {string} id */
  const world = (id) => quatToMat3(bone(id).node.rotation);
  return Object.fromEntries(
    rig.bones.map(
      /** @returns {[string, Skeleton[string]]} */ ({ id, parent, head }) => [
        id,
        {
          parent,
          head,
          rotation: quaternionOf(parent === null ? world(id) : mulMM(transpose(world(parent)), world(id))),
        },
      ],
    ),
  );
})();
/** @param {string} id */
const skeletonBone = (id) => lookup(skeleton, id, 'skeleton bone');
/** @param {Skeleton} bones */
const measured = (bones) => dollRig(doll, { ...dressing, rig: { ...rigContent, skeleton: bones } });

test("a doll measured off a skeleton seats each part on its bone's head and rests each node as the skeleton's", () => {
  assert.doesNotThrow(() => measured(skeleton));
  const off = {
    ...skeleton,
    'fore.L': { ...skeletonBone('fore.L'), head: add(skeletonBone('fore.L').head, [0, 0.0002, 0]) },
  };
  assert.throws(() => measured(off), /fore\.L's part lies 0\.00020 m from the skeleton's head/);
  const spine = skeletonBone('spine');
  const turned = quaternionOf(mulMM(quatToMat3(spine.rotation), rotAxis([0, 1, 0], 0.05)));
  assert.throws(() => measured({ ...skeleton, spine: { ...spine, rotation: turned } }), /spine's node rests/);
  const { 'upper.R': _, ...missing } = skeleton;
  assert.throws(() => measured(missing), /upper\.R is no bone of the skeleton/);
  const rehung = { ...skeleton, 'fore.L': { ...skeletonBone('fore.L'), parent: 'upper.R' } };
  assert.throws(() => measured(rehung), /fore\.L hangs from upper\.L, not upper\.R as in the skeleton/);
  // The skeleton may hold a node above the rig's root, as UAL's `root` above its pelvis.
  const root = itemAt(
    rig.bones.filter(({ parent }) => parent === null),
    0,
  );
  /** @type {Skeleton} */
  const above = { root: { parent: null, head: [0, 0, 0], rotation: [0, 0, 0, 1] } };
  assert.doesNotThrow(() =>
    measured({ ...skeleton, ...above, [root.id]: { ...skeletonBone(root.id), parent: 'root' } }),
  );
});

test('the eye is seated in the node frame of its bone, and refused on a bone the rig lacks', () => {
  const { eye } = rig;
  assert.ok(eye, 'the toy rig has an eye');
  const on = bone(eye.bone);
  const seated = eyeInNode(eye, on);
  assert.equal(seated.bone, 'spine');
  // The spine's node rests 20 degrees about x, so the authored [0, 0.5, 0] along the model's axes is turned back by it.
  closeVector(seated.at, [0, 0.5 * Math.cos(Math.PI / 9), -0.5 * Math.sin(Math.PI / 9)], 'the node-frame eye', 1e-4);
  closeVector(mulMV(quatToMat3(on.node.rotation), seated.at), eye.at, 'the eye turned back', 1e-4);
  assert.throws(
    () => dollRig(doll, { ...dressing, rig: { ...rigContent, eye: { bone: 'head', at: [0, 0, 0] } } }),
    /the eye is on head, which is no bone/,
  );
});

test('a look is refused a rig whose eye is not on a head', () => {
  assert.throws(
    () => lookAt(rig, {}, [0, 0, 1]),
    /a look aims an eye on a bone named head, and this doll's eye is on spine/,
  );
});

test("a limb hangs on each side from that side's own bone of a paired bust part", () => {
  // Both girdle bones move the toy's one bust part, which is all a parent needs to be.
  /** @type {BoneSpec} */
  const girdle = { ...spineBone, parent: 'spine' };
  const paired = dollRig(doll, {
    ...dressing,
    rig: {
      ...rigContent,
      bones: {
        ...rigContent.bones,
        clavicle_r: girdle,
        clavicle_l: girdle,
        upper: { ...upperBone, parent: { right: 'clavicle_r', left: 'clavicle_l' } },
      },
    },
  });
  /** @param {string} id */
  const parentOf = (id) => withId(paired.bones, id, 'bone').parent;
  assert.equal(parentOf('upper.R'), 'clavicle_r');
  assert.equal(parentOf('upper.L'), 'clavicle_l');
  assert.equal(parentOf('fore.L'), 'upper.L');
  const oneSided = { ...upperBone, parent: { right: 'spine' } };
  assert.throws(
    () => dollRig(doll, { ...dressing, rig: { ...rigContent, bones: { ...rigContent.bones, upper: oneSided } } }),
    /bone upper hangs from no bone on the left/,
  );
});

test("the left's limits mirror the axes in the mirror plane as they were written, under the turn", () => {
  const [right, left] = sidesOf(rig, 'upper');
  assert.deepEqual(right.limits, { flex: [-10, 20], twist: [-30, 40], abduct: [-5, 60] });
  assert.deepEqual(left.limits, { flex: [-10, 20], twist: [-40, 30], abduct: [-60, 5] });
  assert.deepEqual(left.sense, [1, -1, -1]);
  /** @type {Vec3} */
  const angles = [12, -20, 33];
  close(jointRotation(left, senseOf(left, angles)), reflect(jointRotation(right, angles)));
});

/**
 * @param {BoneSpec} upper
 * @param {Doll} [on]
 */
const withUpper = (upper, on = doll) =>
  dollRig(on, { ...dressing, rig: { ...rigContent, bones: { ...rigContent.bones, upper } } });

test('a bone running obliquely in its part mirrors as squarely as one running down a doll axis', () => {
  const [right, left] = sidesOf(withUpper({ ...upperBone, along: [0.3, -1, 0.4] }), 'upper');
  close(left.frame.y, mirrorX(right.frame.y), 'the bone mirrored');
  assert.deepEqual(left.sense, [1, -1, -1]);
  /** @type {Vec3} */
  const angles = [12, -20, 33];
  close(jointRotation(left, senseOf(left, angles)), reflect(jointRotation(right, angles)));
});

test('a bone is refused a direction that leaves it no joint frame, or a mirrored copy turned apart from its own', () => {
  assert.throws(() => withUpper({ ...upperBone, along: [0, 0, 0] }), /bone upper runs along no direction/);
  assert.throws(() => withUpper({ ...upperBone, along: [2, 0, 0] }), /bone upper runs along its flex axis/);
  assert.throws(() => withUpper({ ...upperBone, flexAxis: [1, 1, 0] }), /bone upper flexes about .* neither along x/);
  const parts = new Map(doll.parts);
  parts.set(
    'upper',
    copiesOf(doll, 'upper').map((copy) =>
      copy.side === 'left' ? { ...copy, turn: quaternionOf(rotAxis([0, 0, 1], 80)) } : copy,
    ),
  );
  assert.throws(() => withUpper(upperBone, { ...doll, parts }), /bone upper's left copy is turned no mirror image/);
});

// The model meshes of the toy: one triangle per part, in the model frame.
/**
 * @param {readonly Vec3[]} points
 * @param {Vec3} offset
 * @returns {Omit<PartMesh, 'part'>}
 */
const triangle = (points, offset) => ({
  positions: points.flatMap((p) => add(p, offset)),
  indices: [0, 1, 2],
  pieces: [undefined, undefined, undefined],
});
/** @type {readonly Vec3[]} */
const POINTS = [
  [0.02, -0.1, 0.03],
  [0.05, -0.3, 0],
  [0, -0.2, -0.04],
];
/** @type {Record<string, PartMesh[]>} */
const models = {
  bust: [{ part: 'torso', ...triangle(POINTS, [0, 0.2, 0]) }],
  arm: [
    { part: 'upper', ...triangle(POINTS, [0, 0, 0]) },
    { part: 'fore', ...triangle(POINTS, [0, -0.4, 0]) },
  ],
  sleeve_worn_cuff: [{ part: 'upper', ...triangle(POINTS, [0, 0.05, 0]) }],
};
/** @param {string} id */
const meshesOf = (id) => lookup(models, id, 'toy model');
/** @type {DressModel} */
const sleeve = { id: 'sleeve', tags: { slot: ['arms'] } };
/** @type {DressModel[]} */
const wearable = [sleeve, { id: 'sleeve_worn_cuff', tags: { fit: ['worn'] } }];
const sites = wornSites(sleeve, viewOf({ dressing, doll, models: wearable }));
const rest = restMeshes(rig, sites, meshesOf);
/** @typedef {{ positions: ArrayLike<number> }} Cloud A mesh, as far as its points are read. */
/** @typedef {{ bone: string; mesh: Cloud }} Ridden A mesh and the bone it rides. */
/** @param {Cloud} mesh */
const pointsOf = ({ positions }) => Array.from({ length: positions.length / 3 }, (_, i) => pointAt(positions, i * 3));
/** @param {Cloud} mesh */
const firstPoint = (mesh) => itemAt(pointsOf(mesh), 0);
// The mesh a rest list draws for `id`'s bone, which it must have.
/**
 * @param {readonly Ridden[]} list
 * @param {string} id
 */
const meshOfBone = (list, id) => {
  const found = list.find(({ bone: each }) => each === id);
  assert.ok(found !== undefined, `no rest mesh for the bone ${id}`);
  return found.mesh;
};

test('rest meshes and worn pieces turn with the arm they ride', () => {
  const upper = meshOfBone(rest.body, 'upper.R');
  // The model's -y is the arm's length: -90 about z takes it to -x, and a point off the axis by x goes to -y.
  close(firstPoint(upper), [-0.1 - 0.1, 0.4 - 0.02, 0.03], 'right upper');
  const left = meshOfBone(rest.body, 'upper.L');
  close(firstPoint(left), [0.1 + 0.1, 0.4 - 0.02, 0.03], 'left upper, mirrored then turned the other way');
  const cuffs = rest.pieces.filter(({ piece }) => piece === 'sleeve_worn_cuff');
  assert.deepEqual(
    cuffs.map(({ bone: id }) => id),
    ['upper.R', 'upper.L'],
  );
  // The cuff is drawn in the upper arm's frame, so it lies where the arm's own part would at the same model point.
  close(firstPoint(itemAt(cuffs, 0).mesh), [-0.1 - 0.05, 0.4 - 0.02, 0.03], 'right cuff');
  close(firstPoint(itemAt(cuffs, 1).mesh), [0.1 + 0.05, 0.4 - 0.02, 0.03], 'left cuff');
});

test('a worn piece of more vertices than the stack has arguments is joined whole', () => {
  const vertices = 70_000;
  /**
   * @param {number} offset
   * @returns {PartMesh}
   */
  const big = (offset) => ({
    part: 'upper',
    positions: Array.from({ length: vertices * 3 }, (_, i) => (i % 3) * 0.01 + offset),
    indices: Array.from({ length: vertices }, (_, i) => i),
    pieces: Array.from({ length: vertices }, () => undefined),
  });
  const joined = restMeshes(rig, sites, (id) => (id === 'sleeve_worn_cuff' ? [big(0), big(1)] : meshesOf(id)));
  const { positions, indices } = itemAt(joined.pieces, 0).mesh;
  assert.equal(positions.length, 2 * vertices * 3);
  assert.deepEqual(
    Array.from(indices).slice(vertices - 1, vertices + 1),
    [vertices - 1, vertices],
    'the second mesh is offset',
  );
});

// A game's joint nodes, glTF-style: each a translation and a rotation under its parent, at rest the node's rest rotation.
// The clip's turn of a bone about its head, `r` in the pose, is the node's local rotation Np^-1 * r * N, as a game that
// plays a clip over the rest-turned nodes would write it.
/**
 * @param {string} id
 * @param {Pose} pose
 * @returns {Transform}
 */
const nodeWorld = (id, pose) => {
  /** @type {BuiltBone[]} */
  const chain = [];
  /** @type {BuiltBone | null} */
  let each = bone(id);
  while (each !== null) {
    chain.unshift(each);
    each = each.parent === null ? null : bone(each.parent);
  }
  /** @type {Transform} */
  let world = { r: IDENTITY_M, t: pose.root };
  /** @type {BuiltBone | undefined} */
  let parent;
  for (const b of chain) {
    const n = quatToMat3(b.node.rotation);
    const turn = pose.rotations[b.id] ?? IDENTITY_M;
    const local = parent ? mulMM(transpose(quatToMat3(parent.node.rotation)), mulMM(turn, n)) : mulMM(turn, n);
    const move = parent ? mulMV(transpose(quatToMat3(parent.node.rotation)), sub(b.head, parent.head)) : b.head;
    world = { r: mulMM(world.r, local), t: add(world.t, mulMV(world.r, move)) };
    parent = b;
  }
  return world;
};
/**
 * @param {BuiltBone} b
 * @param {Vec3} q
 * @param {Pose} pose
 */
const seated = (b, q, pose) => {
  const { rotation, translation, scale } = b.bind.rest;
  const local = add(
    mulMV(
      quatToMat3(rotation),
      perAxis((axis) => q[axis] * scale[axis]),
    ),
    translation,
  );
  return applyPoint(nodeWorld(b.id, pose), local);
};

/** @type {{ rest: Pose; posed: Pose }} */
const POSES = {
  rest: { root: [0, 0, 0], rotations: {} },
  posed: {
    root: [0.2, -0.1, 0.3],
    rotations: Object.fromEntries(
      rig.bones.map(
        /** @returns {[string, Mat3]} */ ({ id }, i) => [
          id,
          rotAxis([1 + (i % 3), 2 - (i % 2), 1 + (i % 4)], 15 + 7 * (i % 5)),
        ],
      ),
    ),
  },
};

for (const [name, pose] of Object.entries(POSES)) {
  test(`bind.rest seats a part point through rest-turned nodes where the rest mesh is moved, ${name}`, () => {
    const transforms = boneTransforms(rig.bones, pose);
    const arms = rest.body.filter(({ bone: id }) => /^(upper|fore)\./.test(id));
    assert.equal(arms.length, 4);
    for (const { bone: id, mesh } of arms) {
      const b = bone(id);
      // bind.rest takes a point of the part's own frame, whose origin is the part's `at` in its model.
      pointsOf(mesh).forEach((atRest, i) => {
        close(
          seated(b, itemAt(POINTS, i), pose),
          applyPoint(valueFor(transforms, id, 'bone transform'), atRest),
          `${id} point ${i}`,
        );
      });
    }
  });
}

test('a worn piece is seated on the turned arm by the arm bone alone', () => {
  const pose = POSES.posed;
  const transforms = boneTransforms(rig.bones, pose);
  for (const { bone: id, mesh } of rest.pieces) {
    const b = bone(id);
    pointsOf(mesh).forEach((atRest, i) => {
      close(
        seated(b, add(itemAt(POINTS, i), [0, 0.05, 0]), pose),
        applyPoint(valueFor(transforms, id, 'bone transform'), atRest),
        `${id} cuff point ${i}`,
      );
    });
  }
  // The cuff keeps its mirror: a left point is the right's reflected across x.
  const [r, l] = pairOf(rest.pieces.map(({ mesh }) => firstPoint(mesh)));
  close(l, mirrorX(r));
});

for (const [name, pose] of Object.entries(POSES)) {
  test(`a held seat stands a weapon on a rest-turned node where its rest model frame seat stands it, ${name}`, () => {
    const transforms = boneTransforms(rig.bones, pose);
    // A weapon's grip point and held axes in its file, and where the bake seats that file in the bone's rest model frame.
    const weapon = { at: /** @type {Vec3} */ ([0.01, 0.02, -0.1]), held: rotAxis([0, 1, 0], 90) };
    /** @type {Transform} */
    const seat = { r: rotAxis([1, 2, 3], 40), t: [0.05, -0.35, 0.1] };
    for (const id of ['fore.R', 'fore.L']) {
      const held = heldSeat(rig, seat, weapon, id);
      const turn = mulMM(quatToMat3(held.turn), weapon.held);
      for (const [i, q] of POINTS.entries()) {
        close(
          applyPoint(nodeWorld(id, pose), add(mulMV(turn, sub(q, weapon.at)), held.at)),
          applyPoint(valueFor(transforms, id, 'bone transform'), applyPoint(seat, q)),
          `${id} weapon point ${i}`,
        );
      }
    }
  });
}

// ---- the mirror image of a turn, for any turn and either side as the rig's reference ----

/** @type {Record<string, LimbTurn>} */
const TURNS = {
  'about z, where the mirror image is the inverse': { axis: [0, 0, 1], degrees: -90 },
  'about y, where the mirror image is the inverse': { axis: [0, 1, 0], degrees: 90 },
  'about x, where the mirror image is the turn itself': { axis: [1, 0, 0], degrees: 90 },
  'about x, the other way': { axis: [1, 0, 0], degrees: -90 },
  'about y, the other way': { axis: [0, 1, 0], degrees: -90 },
  // A half turn is its own inverse and mirror image, so it cannot tell the mirror rule from a plain inverse; it only
  // checks the half turn itself.
  'about -x by a half turn': { axis: [-1, 0, 0], degrees: 180 },
  // An arm swung a little clear of the hips, and a turn askew of every face, which no quarter turn can stand in for.
  'about z by a few degrees': { axis: [0, 0, 1], degrees: 7 },
  'about x by an oblique angle': { axis: [1, 0, 0], degrees: -35 },
};
/** @type {Vec3} */
const slanted = [0.6, -0.8, 0];

/**
 * @param {LimbTurn} turn
 * @param {string} reference
 */
const scenario = (turn, reference) => {
  const turned = { ...dressing, limbs: [{ ...arm, turn }] };
  const toy = dollOf(turned, figure);
  const content = {
    ...rigContent,
    reference,
    bones: { ...rigContent.bones, fore: { ...foreBone, along: slanted } },
  };
  const toyRig = dollRig(toy, { ...turned, rig: content });
  const toySites = wornSites(sleeve, viewOf({ dressing: turned, doll: toy, models: wearable }));
  return { toy, toyRig, meshes: restMeshes(toyRig, toySites, meshesOf) };
};

for (const [name, turn] of Object.entries(TURNS)) {
  for (const reference of ['right', 'left']) {
    test(`a turn ${name}: the left arm is the right's image across x, ${reference} the rig's reference`, () => {
      const { toy, toyRig, meshes } = scenario(turn, reference);
      const [right, left] = limbTurns(toy);
      close(left, [right[0], -right[1], -right[2], right[3]], 'mirrored quaternion');
      /**
       * @param {readonly Ridden[]} list
       * @param {string} id
       */
      const meshOf = (list, id) => pointsOf(meshOfBone(list, id));
      for (const id of ['upper', 'fore']) {
        meshOf(meshes.body, `${id}.L`).forEach((p, i) =>
          close(p, mirrorX(itemAt(meshOf(meshes.body, `${id}.R`), i)), id),
        );
        const [r, l] = sidesOf(toyRig, id);
        close(l.head, mirrorX(r.head), `${id} head`);
        close(l.tail, mirrorX(r.tail), `${id} tail`);
        close(l.frame.y, mirrorX(r.frame.y), `${id} frame y`);
        close(l.frame.z, mirrorX(r.frame.z), `${id} frame z`);
        close(
          l.frame.x,
          mirrorX(r.frame.x).map((c) => -c),
          `${id} frame x, an axis of rotation`,
        );
        const [from, to] = reference === 'right' ? [r, l] : [l, r];
        /** @type {Vec3} */
        const angles = [12, -20, 33];
        close(
          jointRotation(to, senseOf(to, angles)),
          reflect(jointRotation(from, angles)),
          `${id} posed from the ${reference}`,
        );
      }
      meshOf(meshes.pieces, 'upper.L').forEach((p, i) =>
        close(p, mirrorX(itemAt(meshOf(meshes.pieces, 'upper.R'), i)), 'cuff'),
      );
    });
  }
}

test("a turn by any angle reads the turned part's faces off its box as it hangs, swung about its anchor", () => {
  /** @param {number} degrees */
  const rigOf = (degrees) => {
    const turned = { ...dressing, limbs: [{ ...arm, turn: { axis: UP_Z, degrees } }] };
    return dollRig(dollOf(turned, figure), turned);
  };
  const hanging = rigOf(0);
  const swung = rigOf(-7);
  const reach = (/** @type {BuiltRig} */ r) => withId(r.bones, 'fore.R', 'bone');
  // A looser box, the turned one's bound, would carry the reach and the pad past the part's far face and off its side.
  close(reach(swung).tail, swing(reach(hanging).tail), 'fore reach');
  close(padOf(reach(swung)), swing(padOf(reach(hanging))), 'pad');
});

test('a turn that is no angle about a doll axis is refused', () => {
  /** @param {LimbTurn} turn */
  const refused = (turn) => () => dollOf({ ...dressing, limbs: [{ ...arm, turn }] }, figure);
  assert.throws(refused({ axis: [0, 0, 1], degrees: Number.NaN }), /no angle/);
  assert.throws(refused({ axis: [0.4, 0.2, 1], degrees: 90 }), /not a doll axis/);
  assert.throws(refused({ axis: [0, 0, 0], degrees: 90 }), /not a doll axis/);
  assert.throws(refused({ axis: [0, 0, 2], degrees: 90 }), /not a doll axis/);
});

test('a loose wearable on a turned part rests against it as it hangs and swings with it about its anchor', () => {
  const swungDressing = {
    ...dressing,
    limbs: [{ ...arm, turn: { axis: UP_Z, degrees: -7 } }],
  };
  /** @type {Place[]} */
  const places = [{ slot: 'arms', part: 'upper', against: [-1, 0, 0], sink: 0.5 }];
  const watch = box([-0.02, -0.1, -0.02], [0.02, 0, 0.02]);
  const worn = wornSites(
    { id: 'watch', tags: { slot: ['arms'] } },
    viewOf({
      dressing: { ...swungDressing, places },
      doll: dollOf(swungDressing, figure),
      models: [],
      boxOf: () => watch,
    }),
  );
  const placed = itemAt(worn, worn.length - 1);
  // As the upper arm hangs it spans x -0.15 to -0.05 and y 0 to 0.4 here, so the watch rests half sunk on its outer face,
  // at x -0.15, halfway down it.
  /**
   * @param {Vec3} p
   * @returns {Vec3}
   */
  const hung = (p) => add(p, [-0.15, 0.25, 0]);
  /** @type {Vec3[]} */
  const corners = [watch.min, watch.max, [0.02, -0.1, -0.02]];
  for (const corner of corners)
    close(add(mulMV(quatToMat3(turnOf(placed)), corner), placed.at), swing(hung(corner)), 'watch');
});

test('a loose wearable across both copies of a turned part is refused, since they turn apart', () => {
  assert.throws(
    () =>
      wornSites(
        { id: 'sleeves', tags: { slot: ['arms'] } },
        viewOf({
          dressing: { ...dressing, places: [{ slot: 'arms', part: 'upper', both: true, against: [0, 0, 0], sink: 0 }] },
          doll,
          models: [],
        }),
      ),
    /turned apart/,
  );
});

// ---- a limb hung on a limb, turned askew of every axis: a thumb on its hand ----

// The thumb hangs down -y in its own model, and rests on the arm leaning 30 degrees toward the arm's -z: its frame's
// axes in the arm's are the columns of that turn about x.
const lean = rotAxis([1, 0, 0], 30);
/** @type {JointFrame} */
const leanFrame = { x: [lean[0], lean[3], lean[6]], y: [lean[1], lean[4], lean[7]], z: [lean[2], lean[5], lean[8]] };
/** @type {DollLimb} */
const thumb = { name: 'thumb', model: 'thumb', anchor: 'thumb_root', on: 'arm', turn: { frame: leanFrame } };
/** @type {DollDressing} */
const thumbed = { ...dressing, limbs: [arm, thumb] };
/** @type {Record<'bust' | 'arm' | 'thumb', FigureModel>} */
const thumbFigure = {
  ...figure,
  arm: { ...figure.arm, anchors: { ...figure.arm.anchors, thumb_root: [0, -0.6, 0.04] } },
  thumb: {
    parts: [boxPart('thumb', [0, 0, 0], [-0.01, -0.06, -0.01], [0.01, 0, 0.01])],
    anchors: { thumb_root: [0, 0, 0] },
  },
};

test("a limb hung on a limb hangs from that limb's anchor and takes its turn before its own, mirrored on the left", () => {
  const hung = dollOf(thumbed, thumbFigure);
  const [right, left] = pairOf(copiesOf(hung, 'thumb'));
  // The right arm's quarter turn carries the arm's (x, y, z) onto (y, -x, z) about the shoulder, [-0.1, 0.4, 0].
  close(right.at, [-0.7, 0.4, 0.04], 'right root');
  close(left.at, [0.7, 0.4, 0.04], 'left root');
  // The tip lies on the thumb's own y, which a mirror across x leaves where it is.
  /** @param {{ at: Vec3; turn?: Quaternion | undefined }} copy */
  const tip = (copy) => add(copy.at, mulMV(quatToMat3(turnOf(copy)), [0, -0.06, 0]));
  /** @type {Vec3} */
  const along = [-0.06 * Math.cos(Math.PI / 6), 0, -0.06 * Math.sin(Math.PI / 6)];
  close(tip(right), add([-0.7, 0.4, 0.04], along), 'right tip');
  close(tip(left), add([0.7, 0.4, 0.04], mirrorX(along)), 'left tip');
  close(turnOf(right), quaternionOf(mulMM(rotAxis([0, 0, 1], -90), lean)), 'right turn');
  // The thumb's sites come after the limbs listed before it, so theirs keep their numbers.
  assert.deepEqual(
    hung.sites.map(({ model }) => model),
    ['bust', 'arm', 'arm', 'thumb', 'thumb'],
  );
  close(itemAt(hung.sites, 3).at, right.at, 'right site');
  assert.equal(itemAt(hung.sites, 4).mirror, true);
  // Every drawn point of the left copy is the right one's mirrored.
  right.points.forEach((p, i) => close(itemAt(left.points, i), mirrorX(p), 'left point'));
});

test('a limb hung on a limb is refused one the doll has not hung before it, or an anchor that limb has not', () => {
  assert.throws(() => dollOf({ ...thumbed, limbs: [thumb, arm] }, thumbFigure), /has not hung before it/);
  assert.throws(() => dollOf({ ...thumbed, limbs: [arm, { ...thumb, on: 'leg' }] }, thumbFigure), /has not hung/);
  assert.throws(() => dollOf(thumbed, { ...thumbFigure, arm: figure.arm }), /no thumb_root anchor/);
});

test('a turn frame that would shear or mirror the limb is refused', () => {
  /** @param {LimbTurn} turn */
  const refused = (turn) => () => dollOf({ ...thumbed, limbs: [arm, { ...thumb, turn }] }, thumbFigure);
  assert.throws(refused({ frame: { ...leanFrame, x: [2, 0, 0] } }), /not three unit axes/);
  assert.throws(refused({ frame: { ...leanFrame, y: leanFrame.z } }), /not three unit axes/);
  assert.throws(refused({ frame: { ...leanFrame, x: [-1, 0, 0] } }), /right-handed/);
  // A frame missing its z is what a hand-written dressing could hold, which the type forbids.
  const noZ = /** @type {LimbTurn} */ (/** @type {unknown} */ ({ frame: { x: [1, 0, 0], y: [0, 1, 0] } }));
  assert.throws(refused(noZ), /needs x, y and z/);
});

test('a bone of a limb hung on a limb runs and flexes as its part is turned, and seats its part by its bind', () => {
  const hung = dollOf(thumbed, thumbFigure);
  /** @type {BoneSpec} */
  const thumbBone = {
    sided: true,
    nodeRotation: [0, 0, 0, 1],
    part: 'thumb',
    parent: 'fore',
    pivot: 'origin',
    along: [0, -1, 0],
    flexAxis: [0, 0, -1],
    limits: { flex: [0, 60], twist: [0, 0], abduct: [0, 0] },
  };
  const thumbRig = dollRig(hung, {
    ...thumbed,
    rig: { ...rigContent, bones: { ...rigContent.bones, thumb: thumbBone } },
  });
  const [right, left] = sidesOf(thumbRig, 'thumb');
  close(right.head, [-0.7, 0.4, 0.04], 'right head');
  close(right.frame.y, [-Math.cos(Math.PI / 6), 0, -Math.sin(Math.PI / 6)], 'right run');
  close(left.frame.y, [Math.cos(Math.PI / 6), 0, -Math.sin(Math.PI / 6)], 'left run');
  assert.equal(right.bind.model, 'thumb');
  assert.equal(right.bind.site, 3);
  // The part's tip, in its own model frame, lands on the bone's tail through bind.rest in the unturned node.
  /** @type {Vec3} */
  const tipOfPart = [0, -0.06, 0];
  for (const b of [right, left]) {
    const { translation, rotation, scale } = b.bind.rest;
    const placedTip = add(
      mulMV(
        quatToMat3(rotation),
        perAxis((axis) => tipOfPart[axis] * scale[axis]),
      ),
      translation,
    );
    close(add(b.head, placedTip), b.tail, `${b.id} tip`);
    // Its exact box is the part's own, before the arm's turn and the thumb's swing it about the root.
    close(sub(boundBox(b.bind).box.max, boundBox(b.bind).box.min), [0.02, 0.06, 0.02], `${b.id} box`);
  }
});
