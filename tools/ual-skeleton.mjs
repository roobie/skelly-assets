// @ts-check
// The rest skeleton of Quaternius's Universal Animation Library mannequin (models/references/ual1), as tracked content
// (models/dolls/ual/skeleton.json): the UAL doll's measures derive from it, and a game on UAL's skeleton seats the
// doll's parts under nodes that carry its rotations. Run again when the GLB changes; its test fails until it is.
// Usage: node tools/ual-skeleton.mjs
/** @import { Mat3, Vec3 } from './packages/construct/src/foundation/math.ts' */
/** @import { Quaternion } from './dress.mjs' */
/** @import { Skeleton } from './dollRig.mjs' */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { add, IDENTITY_M, mulMM, mulMV, quatToMat3 } from '../site/kinematics.mjs';
import { replaceFileIfChanged } from './generated-json.mjs';
import { glbItem, glbJson } from './glb.mjs';
import { round4 } from './keyFrames.mjs';

/** @typedef {{ source: { path: string; sha256: string }; bones: Skeleton }} SkeletonFile The tracked file. */

const repo = resolve(import.meta.dirname, '..');
export const GLB = 'models/references/ual1/UAL1_Standard.glb';
export const SKELETON = 'models/dolls/ual/skeleton.json';

/** @param {number} digits */
const round = (digits) => (/** @type {number} */ v) => Math.round(v * 10 ** digits) / 10 ** digits || 0;
const to6 = round(6);
// Heads to 0.1 mm, the rig's own precision; rotations to 1e-6, well inside the 1e-4 the doll's rig is held to.
/** @param {Vec3} p @returns {Vec3} */
const head4 = ([x, y, z]) => [round4(x), round4(y), round4(z)];
/** @param {Quaternion} q @returns {Quaternion} */
const rotation6 = ([x, y, z, w]) => [to6(x), to6(y), to6(z), to6(w)];

/** @param {Buffer} buffer */
export const sha256 = (buffer) => createHash('sha256').update(buffer).digest('hex');

/**
 * The skin's joints in parent-first order, each with its parent, its head in the world frame and its local rotation.
 * The world frame is the glTF scene's: the root joint's -90 degrees about x, which turns UAL's Z-up bones upright, is
 * folded into the heads, and the root keeps that turn as its rotation as the node stores it. So the doll frame (y up,
 * +z forward) is UAL's world frame at rest, and every rotation is the one a game's node holds at rest.
 * @param {Buffer} glb
 * @returns {Skeleton}
 */
export function restSkeleton(glb) {
  const { nodes, skins = [] } = glbJson(glb);
  const joints = new Set(glbItem(skins, 0, 'skin').joints);
  /** @type {Map<number, number>} */
  const parentOf = new Map();
  nodes.forEach(({ children = [] }, i) => {
    for (const child of children) parentOf.set(child, i);
  });
  const hangsUnderJoint = (/** @type {number} */ i) => {
    const parent = parentOf.get(i);
    return parent !== undefined && joints.has(parent);
  };
  const [root, ...extra] = [...joints].filter((i) => !hangsUnderJoint(i));
  if (root === undefined) throw new Error('the skin has no root joint');
  if (extra.length) throw new Error('the skin has more than one root joint');
  const parentIndex = parentOf.get(root);
  const above = parentIndex === undefined ? undefined : glbItem(nodes, parentIndex, 'node');
  if (above?.translation || above?.rotation || above?.scale) throw new Error('the root joint hangs under a transform');

  /** @type {Record<string, Skeleton[string]>} */
  const bones = {};
  /**
   * @param {number} i
   * @param {string | null} parent
   * @param {Mat3} parentRotation
   * @param {Vec3} parentHead
   */
  const walk = (i, parent, parentRotation, parentHead) => {
    const node = glbItem(nodes, i, 'node');
    const { name, translation = [0, 0, 0], rotation = [0, 0, 0, 1], scale = [1, 1, 1] } = node;
    if (name === undefined) throw new Error(`joint ${i} has no name`);
    if (scale.some((s) => Math.abs(s - 1) > 1e-5)) throw new Error(`${name} is scaled, which the skeleton leaves out`);
    if (Object.hasOwn(bones, name)) throw new Error(`two joints are named ${name}`);
    const head = add(parentHead, mulMV(parentRotation, translation));
    bones[name] = { parent, head: head4(head), rotation: rotation6(rotation) };
    for (const child of node.children ?? []) {
      if (joints.has(child)) walk(child, name, mulMM(parentRotation, quatToMat3(rotation)), head);
    }
  };
  walk(root, null, IDENTITY_M, [0, 0, 0]);
  return bones;
}

/**
 * The tracked file's text: one bone to a line, so a change reads as the bones it moves.
 * @param {Buffer} glb
 */
export const skeletonText = (glb) => {
  const bones = Object.entries(restSkeleton(glb)).map(
    ([name, bone]) => `    ${JSON.stringify(name)}: ${JSON.stringify(bone)}`,
  );
  const source = JSON.stringify({ path: GLB, sha256: sha256(glb) });
  return `{\n  "source": ${source},\n  "bones": {\n${bones.join(',\n')}\n  }\n}\n`;
};

if (import.meta.main) {
  replaceFileIfChanged(join(repo, SKELETON), skeletonText(readFileSync(join(repo, GLB))));
  console.log(`${SKELETON} from ${GLB}`);
}
