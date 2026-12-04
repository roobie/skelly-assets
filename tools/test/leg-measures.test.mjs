// @ts-check
/** @import { Skeleton } from '../dollRig.mjs' */
/** @import { Vec3 } from '../packages/construct/src/foundation/math.ts' */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { lookup } from '../../site/lookup.mjs';
import { evaluateJsonnet } from '../jsonnet/index.mjs';
import { boneIn } from '../keyFrames.mjs';
import { AXES } from '../packages/construct/src/foundation/math.ts';
import { dollTree, repo } from './doll-tree.mjs';

/** @typedef {{ toeReach: number; heelReach: number }} LegMeasures */

// The player's leg measures beside UAL's, the hips' foot the player's bust stands on in UAL's frame, and UAL's
// skeleton.
/** @type {{ player: LegMeasures; ual: LegMeasures; bustBase: Vec3; skeleton: Skeleton }} */
const { player, ual, bustBase, skeleton } = JSON.parse(
  evaluateJsonnet(
    `
  local joints = import 'models/dolls/ual/joints.libsonnet';
  { player: import 'models/measures/leg.libsonnet', ual: (import 'models/dolls/ual/measures.libsonnet').leg,
    bustBase: joints.bustBase, skeleton: (import 'models/dolls/ual/skeleton.libsonnet').bones }`,
    repo,
  ),
);
const { rig } = dollTree({});
// A joint is held to a tenth of a millimetre, past what the eye can judge; a girth is the player's own within the eye's
// error, a millimetre.
const JOINT = 1e-4;
const MM = 1e-3;
/**
 * @param {number} actual
 * @param {number} expected
 * @param {string} what
 */
const near = (actual, expected, what, within = MM) =>
  assert.ok(Math.abs(actual - expected) <= within, `${what}: the player's ${actual} m, UAL's ${expected} m`);

test("the player's foot reaches as far as UAL's, toe and heel", () => {
  near(player.toeReach, ual.toeReach, 'toe reach');
  near(player.heelReach, ual.heelReach, 'heel reach');
});

// The built rig, not the measures, so a part's socket or anchor that strays from the joint it stands on shows here.
test("the player's built hip, knee, ankle and ball stand where UAL's do, the shin raking back as UAL's does", () => {
  /** @type {[bone: string, joint: string][]} */
  const joints = [
    ['thigh.L', 'thigh_l'],
    ['shin.L', 'calf_l'],
    ['foot.L', 'foot_l'],
    ['ball.L', 'ball_l'],
  ];
  for (const [bone, joint] of joints) {
    const { head } = boneIn(rig, bone);
    const ualHead = lookup(skeleton, joint, 'UAL bone').head;
    for (const axis of AXES) {
      near(head[axis] + bustBase[axis], ualHead[axis], `${bone} along ${'xyz'[axis]}`, JOINT);
    }
  }
});
