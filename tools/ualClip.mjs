// @ts-check
// The UAL mannequin's clips (models/references/ual1) as a game on its skeleton plays them: each node's world transform
// at one key, and from those the move of each bone of the UAL doll's rig from its rest. The joint-cover report
// (tools/joint-cover.mjs) and the clip tests pose the doll with it.
/** @import { Transform, Vec3 } from './packages/construct/src/foundation/math.ts' */
/** @import { BuiltRig } from './dollRig.mjs' */
/** @import { Quat } from '../site/kinematics.mjs' */
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { add, IDENTITY_M, mulMM, mulMV, quatToMat3, sub, transpose } from '../site/kinematics.mjs';
import { pointAt } from './dress.mjs';
import { glbAccessor, glbItem, glbJson } from './glb.mjs';
import { GLB } from './ual-skeleton.mjs';

const repo = resolve(import.meta.dirname, '..');

/**
 * The `at`th quaternion of an accessor's flat components.
 * @param {number[]} values
 * @param {number} at
 * @returns {Quat}
 */
const quatAt = (values, at) => {
  const [x, y, z, w] = values.slice(at * 4, (at + 1) * 4);
  if (x === undefined || y === undefined || z === undefined || w === undefined)
    throw new Error(`the GLB has no quaternion ${at}`);
  return [x, y, z, w];
};

/**
 * The mannequin's clips, read once: `keys(clip)`, how many keys a clip holds, and `nodes(clip, key)`, the node tree
 * at that key, or at rest for a null clip, by node name: each node's own translation, rotation and scale, the clip's
 * where it animates them and the node's rest otherwise, composed from the scene down.
 * @param {string} [root]
 */
export function ualClips(root = repo) {
  const glb = readFileSync(join(root, GLB));
  const gltf = glbJson(glb);
  const animations = gltf.animations ?? [];
  /** @param {string} name */
  const clipOf = (name) => {
    const clip = animations.find((animation) => animation.name === name);
    if (!clip) throw new Error(`the UAL mannequin has no clip ${name}`);
    return clip;
  };
  /** @param {number} accessor */
  const countOf = (accessor) => glbItem(gltf.accessors, accessor, 'accessor').count;
  /** @param {string} name */
  const keys = (name) => Math.max(...clipOf(name).samplers.map(({ input }) => countOf(input)));
  /**
   * @param {string | null} name
   * @param {number} key
   * @returns {Map<string, Transform>}
   */
  const nodes = (name, key) => {
    const clip = name === null ? { channels: [], samplers: [] } : clipOf(name);
    /** @type {{ translation: Vec3; rotation: Quat; scale: Vec3 }[]} */
    const local = gltf.nodes.map(({ translation = [0, 0, 0], rotation = [0, 0, 0, 1], scale = [1, 1, 1] }) => ({
      translation,
      rotation,
      scale,
    }));
    /** @type {Set<number>} */
    const times = new Set();
    for (const { sampler, target } of clip.channels) {
      const { input, output } = glbItem(clip.samplers, sampler, 'sampler');
      const at = Math.min(key, countOf(input) - 1);
      times.add(glbItem(glbAccessor(glb, gltf, input), at, 'key time'));
      const values = glbAccessor(glb, gltf, output);
      const node = glbItem(local, target.node, 'node');
      if (target.path === 'rotation') node.rotation = quatAt(values, at);
      else node[target.path] = pointAt(values, 3 * at);
    }
    // The clip is baked, every channel keyed at the same times, so one key is one instant of every node.
    if (times.size > 1) throw new Error(`${name} keys its channels apart`);
    /** @type {Map<string, Transform>} */
    const world = new Map();
    /**
     * @param {number} index
     * @param {Transform} up
     */
    const walk = (index, up) => {
      const { name: nodeName, children = [] } = glbItem(gltf.nodes, index, 'node');
      if (nodeName === undefined) throw new Error(`node ${index} has no name`);
      const { translation, rotation, scale } = glbItem(local, index, 'node');
      const r = mulMM(quatToMat3(rotation), [scale[0], 0, 0, 0, scale[1], 0, 0, 0, scale[2]]);
      const node = { r: mulMM(up.r, r), t: add(up.t, mulMV(up.r, translation)) };
      world.set(nodeName, node);
      for (const child of children) walk(child, node);
    };
    for (const index of glbItem(gltf.scenes, gltf.scene ?? 0, 'scene').nodes)
      walk(index, { r: IDENTITY_M, t: [0, 0, 0] });
    return world;
  };
  return { keys, nodes };
}

/**
 * Each rig bone's move from rest, { r, t } by bone id, with its node where `nodes` has it: the bone's node rests at
 * the bone's head turned by `node.rotation`, so the move carries a point of the doll frame at rest to where the posed
 * node holds it.
 * @param {Pick<BuiltRig, 'bones'>} rig
 * @param {ReadonlyMap<string, Transform>} nodes
 * @returns {Map<string, Transform>}
 */
export function boneMoves(rig, nodes) {
  return new Map(
    rig.bones.map(({ id, head, node }) => {
      const posed = nodes.get(id);
      if (!posed) throw new Error(`the UAL mannequin has no node ${id}`);
      const r = mulMM(posed.r, transpose(quatToMat3(node.rotation)));
      return [id, { r, t: sub(posed.t, mulMV(r, head)) }];
    }),
  );
}
