/** @import { BuiltBone } from '../dollRig.mjs' */
/** @import { Mat3, Transform, Vec3 } from '../packages/construct/src/foundation/math.ts' */
/** @import { Pose } from '../packages/mobgen/src/core/pose.ts' */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { decodeFrame } from '../../site/clipFrames.mjs';
import {
  add,
  applyPoint,
  IDENTITY_M,
  mat3ToQuat,
  mulMM,
  mulMV,
  quatToMat3,
  rotAxis,
  sub,
} from '../../site/kinematics.mjs';
import { encodeFrame } from '../../site/poseFile.mjs';
import { eyeInNode, restOffset } from '../dollRig.mjs';
import { treeMeshes } from '../dollRigExport.mjs';
import { isPieceSite, pointAt } from '../dress.mjs';
import { boneIn } from '../keyFrames.mjs';
import { AXES, perAxis } from '../packages/construct/src/foundation/math.ts';
import { boneTransforms } from '../packages/mobgen/src/core/pose.ts';
import { dollTree, WEAR } from './doll-tree.mjs';

const { built, manifest, rig, sitesIn } = dollTree({ wears: [WEAR] });
const meshes = treeMeshes(built, manifest);

/**
 * @param {Vec3} a
 * @param {Vec3} b
 * @param {string} message
 */
const close = (a, b, message) => {
  for (const i of AXES) assert.ok(Math.abs(a[i] - b[i]) < 1e-4, `${message}: ${a} vs ${b}`);
};

// A pose turning every bone about a different axis, written as a clip frame and read back as a game plays it.
const posed = () => {
  /** @type {Record<string, Mat3>} */
  const rotations = {};
  for (const [i, { id }] of rig.bones.entries()) {
    rotations[id] = rotAxis([1 + (i % 3), 2 - (i % 2), 1 + (i % 4)], 15 + 7 * (i % 5));
  }
  return decodeFrame(encodeFrame({ root: [0.2, -0.1, 0.3], rotations }));
};

// The nodes a game builds: every bone a node at its head under its parent's, turned by the clip's quaternion (the
// node's rest rotation being identity).
/** @param {Pose} frame */
const nodesOf = (frame) => {
  /** @type {Map<string, Transform & { head: Vec3 }>} */
  const nodes = new Map();
  for (const { id, parent, head, node } of rig.bones) {
    assert.deepEqual(node.rotation, [0, 0, 0, 1], id);
    const turn = frame.rotations[id] ?? IDENTITY_M;
    const up = parent === null ? undefined : nodes.get(parent);
    assert.ok(parent === null || up, `${id}'s parent ${parent} comes after it in the rig`);
    nodes.set(id, {
      head,
      r: up ? mulMM(up.r, turn) : turn,
      t: up ? add(up.t, mulMV(up.r, sub(head, up.head))) : add(head, frame.root),
    });
  }
  return nodes;
};

// Where a game puts a point of a part's own model frame: the part a child of its bone's node by bind.rest alone.
/**
 * @param {Pose} frame
 * @param {BuiltBone} bone
 * @param {Vec3} q
 */
const seatedBy = (frame, bone, q) => {
  const { rotation, translation, scale } = bone.bind.rest;
  const local = add(
    mulMV(
      quatToMat3(rotation),
      perAxis((a) => q[a] * scale[a]),
    ),
    translation,
  );
  const node = nodesOf(frame).get(bone.id);
  assert.ok(node, `the rig has no node ${bone.id}`);
  return applyPoint(node, local);
};

test("a worn piece seated from its bone's bind alone follows the posed part copy it is drawn in", () => {
  const frame = posed();
  const transforms = boneTransforms(rig.bones, frame);
  const worn = sitesIn(WEAR).filter(isPieceSite);
  assert.ok(worn.length > 0, `${WEAR} is drawn on no part`);
  for (const site of worn) {
    const bone = rig.bones.find(({ bind }) => bind.part === site.part && bind.side === site.side);
    assert.ok(bone, `the rig has no bone for the ${site.side} ${site.part} that ${site.model} is drawn on`);
    const boneAtRest = transforms.get(bone.id);
    assert.ok(boneAtRest, `${bone.id} has no transform`);
    for (const { positions } of meshes(site.model)) {
      for (let i = 0; i < positions.length; i += 3) {
        const q = pointAt(positions, i);
        /** @type {Vec3} */
        const flipped = site.mirror ? [-q[0], q[1], q[2]] : q;
        const atRest = add(site.turn ? mulMV(quatToMat3(site.turn), flipped) : flipped, site.at);
        close(seatedBy(frame, bone, q), applyPoint(boneAtRest, atRest), `${site.model} on ${bone.id}`);
      }
    }
  }
});

test('the exported eye, seated under the posed head node, is where a look aims from', () => {
  const frame = posed();
  const { eye } = rig;
  assert.ok(eye, 'the player has an eye');
  const bone = boneIn(rig, eye.bone);
  const seated = eyeInNode(eye, bone);
  const node = nodesOf(frame).get(bone.id);
  assert.ok(node, `the rig has no node ${bone.id}`);
  const aimed = boneTransforms(rig.bones, frame).get(bone.id);
  assert.ok(aimed, `${bone.id} has no transform`);
  close(applyPoint(node, seated.at), applyPoint(aimed, add(bone.head, eye.at)), 'the eye');
});

test("a node rest-turned off the model's axes seats the part through its own rotation", () => {
  const turn = rotAxis([0.3, 1, 0.2], 50);
  /** @type {Vec3} */
  const head = [0.1, 0.5, -0.2];
  /** @type {Vec3} */
  const at = [0.4, 0.2, 0.3];
  /** @type {Vec3} */
  const q = [0.05, -0.1, 0.2];
  for (const mirror of [false, true]) {
    const { rotation, translation, scale } = restOffset({ at, mirror }, head, mat3ToQuat(turn));
    const local = add(
      mulMV(
        quatToMat3(rotation),
        perAxis((a) => q[a] * scale[a]),
      ),
      translation,
    );
    // The node in the model: at its head, turned by its rest rotation.
    close(add(head, mulMV(turn, local)), add(mirror ? [-q[0], q[1], q[2]] : q, at), `mirror ${mirror}`);
  }
});
