// @ts-check
/** @import { Skeleton } from '../dollRig.mjs' */
/** @import { Vec3 } from '../packages/construct/src/foundation/math.ts' */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { lookup } from '../../site/lookup.mjs';
import { evaluateJsonnet } from '../jsonnet/index.mjs';
import { boneIn } from '../keyFrames.mjs';
import { length, sub } from '../packages/construct/src/foundation/math.ts';
import { dollTree, repo } from './doll-tree.mjs';

/** @typedef {'upperWidth' | 'upperDepth' | 'foreWidth' | 'wristWidth' | 'palmLength' | 'palmWidth' | 'palmThickness'} Girth */
/** @typedef {Record<Girth, number> & { fingers: string[]; phalanxLengths: number[][] }} ArmMeasures */

// The player's arm measures beside the UAL doll's, and UAL's skeleton.
/** @type {{ player: ArmMeasures; ual: ArmMeasures; skeleton: Skeleton }} */
const { player, ual, skeleton } = JSON.parse(
  evaluateJsonnet(
    `{ player: import 'models/measures/arm.libsonnet', ual: (import 'models/dolls/ual/measures.libsonnet').arm,
       skeleton: (import 'models/dolls/ual/skeleton.libsonnet').bones }`,
    repo,
  ),
);
const { rig } = dollTree({});
// A joint is held to a tenth of a millimetre, past what the eye can judge; a girth is UAL's within the eye's error, a
// millimetre.
const JOINT = 1e-4;
const MM = 1e-3;
/**
 * @param {number} actual
 * @param {number} expected
 * @param {string} what
 */
const near = (actual, expected, what, within = MM) =>
  assert.ok(Math.abs(actual - expected) <= within, `${what}: the player's ${actual} m, UAL's ${expected} m`);
/**
 * @param {Vec3} a
 * @param {Vec3} b
 */
const span = (a, b) => length(sub(a, b));
/** @param {string} id */
const ualBone = (id) => lookup(skeleton, id, 'UAL bone');

test("the player's arm and hand are as thick and as long as UAL's", () => {
  /** @type {Girth[]} */
  const girths = ['upperWidth', 'upperDepth', 'foreWidth', 'wristWidth', 'palmLength', 'palmWidth', 'palmThickness'];
  for (const girth of girths) near(player[girth], ual[girth], girth);
});

// The built rig, not the measures, so a part's socket that strays from the joint it stands on shows here. The rig
// rests its arms swung down from the skeleton's, so each bone is judged by its span from its parent's joint.
test("the player's built elbow and wrist stand as far from the joint before them as UAL's", () => {
  /** @type {[bone: string, joint: string][]} */
  const joints = [
    ['forearm', 'lowerarm'],
    ['hand', 'hand'],
  ];
  for (const [bone, joint] of joints) {
    const child = boneIn(rig, `${bone}.L`);
    assert.ok(child.parent, `${bone}.L has a parent bone`);
    const ualJoint = ualBone(`${joint}_l`);
    assert.ok(ualJoint.parent, `UAL's ${joint}_l has a parent bone`);
    near(
      span(child.head, boneIn(rig, child.parent).head),
      span(ualJoint.head, ualBone(ualJoint.parent).head),
      `${bone}.L`,
      JOINT,
    );
  }
});

// The player's fingers hang straight down the arm from UAL's knuckles, so each bone runs as long as UAL's runs along
// the arm; the thumb leans as UAL's does, so each of its bones runs as long as UAL's whole.
test("the player's built knuckles stand where UAL's do, each finger bone runs as long along the arm as UAL's and each thumb bone as long as UAL's", () => {
  /** @param {string} child */
  const along = (child) => {
    const bone = boneIn(rig, child);
    assert.ok(bone.parent, `${child} has a parent bone`);
    return span(bone.head, boneIn(rig, bone.parent).head);
  };
  /** @param {string} joint */
  const fromWrist = (joint) => span(ualBone(`${joint}_l`).head, ualBone('hand_l').head);
  [...player.fingers.map((finger) => `${finger}_01`), 'thumb_01'].forEach((joint) =>
    near(along(`${joint}.L`), fromWrist(joint), `${joint}.L from the wrist`, JOINT),
  );
  player.fingers.forEach((finger, i) => {
    const lengths = player.phalanxLengths[i];
    assert.ok(lengths, `the player's ${finger} has phalanx lengths`);
    // The last length runs on to the fingertip, which no bone stands on.
    [1, 2].forEach((k) => {
      const phalanx = lengths[k - 1];
      assert.ok(phalanx !== undefined, `${finger} has a length for phalanx ${k}`);
      near(along(`${finger}_0${k + 1}.L`), phalanx, `${finger}_0${k}.L`, JOINT);
    });
  });
  [1, 2].forEach((k) =>
    near(
      along(`thumb_0${k + 1}.L`),
      span(ualBone(`thumb_0${k + 1}_l`).head, ualBone(`thumb_0${k}_l`).head),
      `thumb_0${k}.L`,
      JOINT,
    ),
  );
});
