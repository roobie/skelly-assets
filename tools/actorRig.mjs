// The rigged GLB: the actor's mesh skinned to a joint per bone, with each clip as a glTF animation, for a consumer
// that plays glTF animations rather than posing the body from its clips itself.
//
// A joint rests unturned at its bone's head, placed from its parent's head, so a pose's rotation of a bone about its
// head in rest axes (tools/packages/mobgen/src/core/pose.ts) is the joint's own rotation, and the root's offset adds
// to the root joint's place. Each inverse bind matrix moves the head back to the origin, so a joint's skin matrix is
// the bone's posed transform. Every vertex hangs wholly on the bone that owns it, as the body's posing moves it.
//
// The joints hang from an armature node that never moves, beside the mesh's node rather than under a joint, as a
// Blender export lays them out: raylib reads the root joint's parent without asking whether it has one.
//
// A generic player reads every standard attribute for what glTF says it is, so the colour is only colour and the
// data the plain GLB packs into its alpha and texture coordinates go under names of the application's own: alpha
// would read the emissive as see-through, and a second UV set would read bone indices.
/** @import { Bone } from './packages/mobgen/src/core/body.ts' */
/** @import { Vec3 } from './packages/mobgen/src/core/math.ts' */
/** @import { ActorMesh, MeshAttribute } from './actorMesh.mjs' */
/** @import { Timeline } from './actorRigClips.mjs' */
/** @import { GlbBuilder } from './glb.mjs' */
import { GLB_ASSET, meshNode, meshPrimitive } from './actorMesh.mjs';
import { glbBuilder } from './glb.mjs';

// A consumer that reads names into fixed buffers (raylib keeps 31 bytes of an animation's, in its `name[32]`) would
// mistake two long names that share their start, so a longer name is refused. The limit is in bytes of UTF-8, as the
// file stores a name: a name of 31 characters is longer where one of them is not ASCII.
const NAME_LIMIT = 31;
const utf8 = new TextEncoder();
const MESH_NODE = 0;
const ARMATURE_NODE = 1;
const FIRST_JOINT = 2;
// The steps by which the held key is tried past the end (see heldTime): less than a frame at any rate a player
// resamples at, and far more than a float32 rounds a time of a minute by.
const HELD_STEP_SECONDS = 0.001;
// raylib resamples an animation over its last key's float32 time, and each of its versions keeps its own rate: the
// time of the last frame each would take, as its C arithmetic gives it. 5.5 steps 17 ms (GLTF_ANIMDELAY); 5.6 samples
// 60 times a second (GLTF_FRAMERATE).
/** @type {readonly ((last: number) => number)[]} */
const RAYLIB_LAST_FRAMES = [
  (last) => Math.fround(Math.fround(Math.trunc(Math.fround(Math.fround(last * 1000) / 17)) * 17) / 1000),
  (last) => Math.fround(Math.trunc(Math.fround(last * 60)) / 60),
];

/**
 * The bones in skeleton order: one root first, each bone after its parent, as players that walk joints in order need.
 * @param {readonly Pick<Bone, 'id' | 'parent'>[]} bones
 * @returns {(number | null)[]} each bone's parent index
 */
function parentIndices(bones) {
  /** @type {Map<string, number>} */
  const seen = new Map();
  return bones.map((bone, index) => {
    if ((index === 0) !== (bone.parent === null)) throw new Error(`rig: ${bone.id} breaks the one root, first`);
    const parent = bone.parent === null ? null : seen.get(bone.parent);
    if (parent === undefined) throw new Error(`rig: ${bone.id} comes before its parent ${bone.parent}`);
    seen.set(bone.id, index);
    return parent;
  });
}

/**
 * @param {Vec3} a
 * @param {Vec3} b
 * @returns {Vec3}
 */
const minus = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

/**
 * Each quaternion unit length and on the same side as the one before, so any player's interpolation between two
 * keys takes the shorter way, as the clips' own does.
 * @param {readonly (readonly number[])[]} quats
 */
function quatTrack(quats) {
  /** @type {number[][]} */
  const track = [];
  for (const q of quats) {
    const n = Math.hypot(...q);
    const before = track.at(-1);
    const flip = before && before.reduce((dot, x, i) => dot + x * (q[i] ?? 0), 0) < 0 ? -1 : 1;
    track.push(q.map((x) => (x * flip) / n));
  }
  return track;
}

/**
 * Whether a channel's values never change.
 * @param {readonly (readonly number[])[]} values
 */
const isConstant = (values) => values.every((value) => value.every((x, i) => x === values[0]?.[i]));

/**
 * An accessor of key times, which states its first and last as an animation input must. glTF needs the times to rise
 * strictly as stored, and keys closer than a float32 can tell apart would fall on one time.
 * @param {GlbBuilder} glb
 * @param {readonly number[]} times
 */
function timeAccessor(glb, times) {
  const keys = Float32Array.from(times);
  const tied = keys.findIndex((time, k) => k > 0 && !(time > (keys[k - 1] ?? time)));
  if (tied !== -1) throw new Error(`rig: key times ${times[tied - 1]} and ${times[tied]} s fall on one float32`);
  return glb.accessor(keys, 'SCALAR', { min: [keys[0]], max: [keys.at(-1)] });
}

/**
 * When a channel holds its closing value once more after `end`: the first step past it on which no version of raylib
 * takes its last frame. raylib's GetPoseAtTimeGLTF takes a key only for a time before the next key's, and a time on
 * the last key falls through to the first two keys' second value, so a last frame on the end, or on the held key,
 * would show that pose instead of the closing one.
 * @param {number} end
 */
function heldTime(end) {
  for (let steps = 1; steps * HELD_STEP_SECONDS < 1 / 60; steps++) {
    const held = Math.fround(end + steps * HELD_STEP_SECONDS);
    if (RAYLIB_LAST_FRAMES.every((lastFrame) => lastFrame(held) < held)) return held;
  }
  throw new Error(`rig: raylib takes a last frame on every key just past ${end} s`);
}

/**
 * The animation of one timeline: a rotation channel per joint and a translation channel for the root, each keyed
 * at every time or, where it never moves, at the first and last alike, since a player reads a channel only between
 * two key times (raylib 5.5 leaves a joint of one key at rest). Each channel holds its closing value once more just
 * past the timeline's end (see heldTime), while the extras still state the end itself.
 * @param {GlbBuilder} glb
 * @param {Timeline} timeline
 * @param {readonly Pick<Bone, 'id' | 'head'>[]} bones
 */
function animation(glb, timeline, bones) {
  const nameBytes = utf8.encode(timeline.name).length;
  if (nameBytes > NAME_LIMIT)
    throw new Error(
      `rig: clip name ${timeline.name} is ${nameBytes} bytes long, over the ${NAME_LIMIT} a player keeps`,
    );
  const end = timeline.times.at(-1) ?? 0;
  if (timeline.times[0] !== 0 || !(end > 0)) throw new Error(`rig: ${timeline.name} does not run on from time 0`);
  const pastEnd = heldTime(end);
  /** @type {number | undefined} */
  let input;
  const keyTimes = () => {
    input ??= timeAccessor(glb, [...timeline.times, pastEnd]);
    return input;
  };
  /** @type {number | undefined} */
  let ends;
  const endTimes = () => {
    ends ??= timeAccessor(glb, [0, pastEnd]);
    return ends;
  };
  /** @type {object[]} */
  const samplers = [];
  /** @type {object[]} */
  const channels = [];
  /**
   * @param {number} joint
   * @param {'rotation' | 'translation'} path
   * @param {readonly (readonly number[])[]} values
   */
  const channel = (joint, path, values) => {
    const constant = isConstant(values);
    const keys = constant ? [values[0] ?? [], values[0] ?? []] : [...values, values.at(-1) ?? []];
    samplers.push({
      input: constant ? endTimes() : keyTimes(),
      output: glb.accessor(Float32Array.from(keys.flat()), path === 'rotation' ? 'VEC4' : 'VEC3'),
      interpolation: 'LINEAR',
    });
    channels.push({ sampler: samplers.length - 1, target: { node: FIRST_JOINT + joint, path } });
  };
  const root = bones[0];
  if (!root) throw new Error('rig: a skeleton needs a bone');
  channel(
    0,
    'translation',
    timeline.frames.map((frame) => [
      root.head[0] + frame.root[0],
      root.head[1] + frame.root[1],
      root.head[2] + frame.root[2],
    ]),
  );
  bones.forEach((bone, joint) =>
    channel(joint, 'rotation', quatTrack(timeline.frames.map((frame) => frame.rotations[bone.id] ?? [0, 0, 0, 1]))),
  );
  return { name: timeline.name, channels, samplers, extras: timeline.extras };
}

/**
 * The rigged GLB of the actor `id`: its mesh, skinned to a joint per bone of `bones`, and an animation per timeline.
 * @param {string} id
 * @param {readonly Pick<Bone, 'id' | 'parent' | 'head'>[]} bones
 * @param {ActorMesh} mesh
 * @param {readonly Timeline[]} timelines
 */
export function riggedGlb(id, bones, mesh, timelines) {
  const parents = parentIndices(bones);
  const glb = glbBuilder();
  const joints = (bones.length > 256 ? Uint16Array : Uint8Array).from(
    [...mesh.owners].flatMap((owner) => [owner, 0, 0, 0]),
  );
  const weights = Uint8Array.from([...mesh.owners].flatMap(() => [255, 0, 0, 0]));
  const primitive = meshPrimitive(
    glb,
    [
      ['POSITION', 'VEC3', mesh.positions],
      ['NORMAL', 'VEC3', mesh.normals],
      ['COLOR_0', 'VEC3', mesh.colors],
      ['JOINTS_0', 'VEC4', joints],
      ['WEIGHTS_0', 'VEC4', weights],
      ['_EMISSIVE', 'SCALAR', mesh.emissive],
      ['_BONE', 'VEC2', mesh.bones],
      ['_CROWD_EMISSION', 'VEC2', mesh.crowdEmission],
      ...(mesh.cells ? [/** @type {MeshAttribute} */ (['_CELL', 'VEC2', mesh.cells])] : []),
      ...(mesh.paint ? [/** @type {MeshAttribute} */ (['_PAINT', 'VEC2', mesh.paint])] : []),
      ...(mesh.wearRegion ? [/** @type {MeshAttribute} */ (['_WEAR_REGION', 'VEC2', mesh.wearRegion])] : []),
    ],
    mesh.indices,
  );
  const inverseBind = Float32Array.from(
    bones.flatMap(({ head }) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -head[0], -head[1], -head[2], 1]),
  );
  const skin = {
    joints: bones.map((_, joint) => FIRST_JOINT + joint),
    inverseBindMatrices: glb.accessor(inverseBind, 'MAT4'),
    skeleton: ARMATURE_NODE,
  };
  const jointNodes = bones.map((bone, joint) => {
    const parent = parents[joint];
    const children = parents.flatMap((of, child) => (of === joint ? [FIRST_JOINT + child] : []));
    return {
      name: bone.id,
      translation:
        parent === null || parent === undefined ? bone.head : minus(bone.head, bones[parent]?.head ?? [0, 0, 0]),
      ...(children.length > 0 ? { children } : {}),
    };
  });
  const animations = timelines.map((timeline) => animation(glb, timeline, bones));
  return glb.write({
    asset: GLB_ASSET,
    scene: 0,
    scenes: [{ nodes: [MESH_NODE, ARMATURE_NODE] }],
    nodes: [{ ...meshNode(id, bones, mesh), skin: 0 }, { name: 'armature', children: [FIRST_JOINT] }, ...jointNodes],
    meshes: [{ primitives: [primitive] }],
    skins: [skin],
    animations,
  });
}
