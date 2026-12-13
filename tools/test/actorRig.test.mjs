/** @import { BodyFile } from '../actorBake.mjs' */
/** @import { TimelineExtras } from '../actorRigClips.mjs' */
/** @import { Gltf, GltfAnimation, GltfSkin } from '../glb.mjs' */
/** @import { BuiltClips, BuiltDelta, BuiltLeaf } from '../plainClips.mjs' */
/** @import { Frame } from '../../site/clipFrames.mjs' */
/** @import { Pose } from '../packages/mobgen/src/core/pose.ts' */
/** @import { Quat, Transform, Vec3 } from '../packages/mobgen/src/core/math.ts' */
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { parse } from 'valibot';
import { valueFor } from '../../site/lookup.mjs';
import { installJsonnetSources } from '../sources.mjs';
import { mapValues } from '../wieldBake.mjs';
import { itemAt, present, withId } from './itemAt.mjs';

await installJsonnetSources();
const { exportMob } = await import('../mobs.mjs');
const { outputPath, readMobRows, riggedPack } = await import('../layout.mjs');
const { pointAt, quatAt } = await import('../dress.mjs');
const { glbAccessor, glbItem, glbJson } = await import('../glb.mjs');
const { applyJointDelta, applyMotion, applyOverlay, decodeFrame, sampleClip } = await import('../actorCompose.mjs');
const { clipEntries, requirePlaySeconds, slerp } = await import('../../site/clipFrames.mjs');
const { isOverlay, leafAt, replacedIn } = await import('./builtClips.mjs');
const { rigTimelines, TimelineExtrasSchema } = await import('../actorRigClips.mjs');
const { riggedGlb } = await import('../actorRig.mjs');
const { boneTransforms } = await import('../packages/mobgen/src/core/pose.ts');
const { IDENTITY_M, add, applyPoint, mulMM, mulMV, quatToMat3, scale, sub } = await import(
  '../packages/mobgen/src/core/math.ts'
);

// The rigged GLB is held to the clips file as a consumer of each plays it: a glTF player keys each joint linearly
// (slerp for rotations) and skins each vertex by its joint, while a consumer of the clips composes them with
// tools/actorCompose.mjs over the base, side and speed the rigged GLB states it chose. The two place each bone's head
// and tail alike, in metres, to KEY_TOLERANCE at every key, which is the float32 rounding of a skeleton's chain, and
// between keys to BETWEEN_TOLERANCE: a pose clip's frames interpolate the same way in both, while a composed clip's
// live composition curves where its keys run straight, by up to a quarter of a degree at each joint and a millimetre
// at the root (tools/actorRigClips.mjs), which over chains of under a metre is a few millimetres. Between keys is
// sampled all through each gap, where a bend may lie anywhere, and at ninths, which the bake never judges a gap at,
// since it judges at eighths and halves.
const KEY_TOLERANCE = 1e-5;
const BETWEEN_TOLERANCE = { pose: 1e-5, composed: 5e-3 };
const BETWEEN_KEYS = Array.from({ length: 8 }, (_, k) => (k + 1) / 9);
// A composed clip also keeps, between keys, to the tolerances its extras state for each joint's turn and the root's
// place, give or take the float32 rounding of its keys.
const ROUNDING = { deg: 1e-3, metres: 1e-6 };
// An idle's motion is keyed densely over many seconds; this many of its keys, spread through it, are sampled.
const SAMPLED_KEYS = 240;

// The bogling idles on motion and plays overlays; an acid zombie's clips are joint deltas; shamblers also crawl, their
// root lifted by whichever part touches the ground, which bends it sharply as a hand comes down in a crawling attack.
const MOBS = ['bogling', 'acid_zombie.1', 'brute_shambler.5', 'shambler.4'];

/** @typedef {ReturnType<typeof bake>} Baked */
/** An animation of a rigged GLB, which names itself and states the extras its bake chose. */
/** @typedef {GltfAnimation & { name: string; extras: TimelineExtras }} RiggedAnimation */
/** A joint node's local transform as a player has it at one time. */
/** @typedef {{ translation: Vec3; rotation: Quat }} JointPose */

/**
 * The first clip of the clips file that `isWanted` accepts, with its path of keys joined by `/`. The typed clip is read
 * again by its path, since clipEntries yields untyped records.
 * @template {BuiltLeaf} Wanted
 * @param {BuiltClips} clips
 * @param {(clip: BuiltLeaf) => clip is Wanted} isWanted
 * @returns {[string, Wanted] | undefined}
 */
function firstClip(clips, isWanted) {
  for (const [keys] of clipEntries(clips)) {
    const path = keys.join('/');
    const clip = leafAt(clips, path);
    if (isWanted(clip)) return [path, clip];
  }
  return undefined;
}

/**
 * @param {BuiltLeaf} clip
 * @returns {clip is BuiltDelta}
 */
const isGait = (clip) => clip.kind === 'jointDelta' && clip.loop === true;

/**
 * The mob's row, body, clips, plain GLB and rigged GLB, baked from its row.
 * @param {string} id
 */
function bake(id) {
  const row = withId(readMobRows(), id, 'models/mobs.json row');
  const out = mkdtempSync(join(tmpdir(), 'actor-rig-'));
  try {
    exportMob(row, out);
    /**
     * @param {string} pack
     * @param {string} file
     */
    const read = (pack, file) => readFileSync(join(out, outputPath(pack, file)));
    /** @type {BodyFile} */
    const body = JSON.parse(read(row.pack, row.body).toString('utf8'));
    /** @type {BuiltClips} */
    const clips = JSON.parse(read(row.pack, row.clips).toString('utf8'));
    return {
      row,
      body,
      clips,
      plain: read(row.pack, row.glb),
      rigged: read(riggedPack(row.pack), row.glb),
    };
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
}

/**
 * The animations of a rigged GLB.
 * @param {Gltf} gltf
 * @returns {RiggedAnimation[]}
 */
function animationsOf(gltf) {
  return present(gltf.animations, 'the GLB has animations').map(({ name, extras, ...animation }) => ({
    ...animation,
    name: present(name, 'an animation name'),
    extras: parse(TimelineExtrasSchema, extras),
  }));
}

/**
 * The skin of a rigged GLB, which has its inverse bind matrices and the node its joints hang from.
 * @param {Gltf} gltf
 * @returns {GltfSkin & { inverseBindMatrices: number; skeleton: number }}
 */
function skinOf(gltf) {
  const skin = itemAt(present(gltf.skins, 'the GLB has skins'), 0);
  return {
    ...skin,
    inverseBindMatrices: present(skin.inverseBindMatrices, 'the skin has inverse bind matrices'),
    skeleton: present(skin.skeleton, 'the skin has a skeleton'),
  };
}

/**
 * One channel of an animation, keyed at `times`.
 * @typedef {{ node: number; times: number[] } & (
 *   | { path: 'rotation'; values: Quat[] }
 *   | { path: 'translation'; values: Vec3[] }
 * )} Channel
 */

/**
 * Each animation as a function from time to every joint node's local translation and rotation.
 * @param {Buffer} buffer
 */
function players(buffer) {
  const gltf = glbJson(buffer);
  return new Map(
    animationsOf(gltf).map((animation) => {
      /** @type {Channel[]} */
      const channels = animation.channels.map(({ sampler, target }) => {
        const { input, output, interpolation } = itemAt(animation.samplers, sampler);
        assert.equal(interpolation, 'LINEAR');
        const times = glbAccessor(buffer, gltf, input);
        const flat = glbAccessor(buffer, gltf, output);
        const { node, path } = target;
        if (path === 'rotation') return { node, path, times, values: times.map((_, k) => quatAt(flat, k)) };
        if (path === 'translation') return { node, path, times, values: times.map((_, k) => pointAt(flat, 3 * k)) };
        throw new Error(`${animation.name} keys a ${path}, which a rigged GLB never writes`);
      });
      /**
       * @param {number} time
       * @returns {JointPose[]}
       */
      const at = (time) => {
        /** @type {JointPose[]} */
        const nodes = gltf.nodes.map((node) => ({
          translation: node.translation ?? [0, 0, 0],
          rotation: [0, 0, 0, 1],
        }));
        for (const channel of channels) {
          const { times, node } = channel;
          const k = Math.max(
            0,
            times.findLastIndex((t) => t <= time),
          );
          const next = Math.min(k + 1, times.length - 1);
          const w = next === k ? 0 : (time - itemAt(times, k)) / (itemAt(times, next) - itemAt(times, k));
          const joint = itemAt(nodes, node);
          if (channel.path === 'rotation')
            joint.rotation = slerp(itemAt(channel.values, k), itemAt(channel.values, next), w);
          else {
            const [a, b] = [itemAt(channel.values, k), itemAt(channel.values, next)];
            joint.translation = add(a, scale(sub(b, a), w));
          }
        }
        return nodes;
      };
      // The key held past the stated end is no time of the clip's.
      const end = Math.fround(animation.extras.baked.durationSeconds);
      const keys = [...new Set(channels.flatMap(({ times }) => times))].filter((t) => t <= end).sort((a, b) => a - b);
      return [animation.name, { at, keys, extras: animation.extras }];
    }),
  );
}

/**
 * Each joint's skin transform at the nodes' pose: its world transform after its inverse bind matrix.
 * @param {Buffer} buffer
 * @param {readonly JointPose[]} nodes
 * @returns {Transform[]}
 */
function skinTransforms(buffer, nodes) {
  const gltf = glbJson(buffer);
  const skin = skinOf(gltf);
  const inverse = glbAccessor(buffer, gltf, skin.inverseBindMatrices);
  /** @type {Map<number, Transform>} */
  const world = new Map();
  /**
   * @param {number} index
   * @param {Transform | undefined} parent
   */
  const place = (index, parent) => {
    const { translation, rotation } = itemAt(nodes, index);
    const r = quatToMat3(rotation);
    const local = { r, t: translation };
    const own = parent ? { r: mulMM(parent.r, local.r), t: add(mulMV(parent.r, local.t), parent.t) } : local;
    world.set(index, own);
    for (const child of glbItem(gltf.nodes, index, 'node').children ?? []) place(child, own);
  };
  place(skin.skeleton, undefined);
  return skin.joints.map((joint, j) => {
    const { r, t } = valueFor(world, joint, 'world transform of joint');
    return { r, t: add(mulMV(r, pointAt(inverse, j * 16 + 12)), t) };
  });
}

/**
 * The pose the clips file gives at `time` for the clip at `path`, composed as the animation's extras state.
 * @param {Baked} baked
 * @param {string} path
 * @param {number} time
 * @param {TimelineExtras['baked']} facts
 * @returns {Pose}
 */
function clipPose({ row, body, clips }, path, time, facts) {
  const steps = path.split('/');
  const stance = itemAt(steps, 0);
  const clip = leafAt(clips, path);
  const base = () => {
    const [, ...idlePath] = present(facts.base, `the clip ${path}'s base`).split('/');
    const idle = leafAt(clips, [stance, ...idlePath].join('/'));
    switch (idle.kind) {
      case 'pose':
        return decodeFrame(itemAt(idle.frames, 0));
      case undefined:
        return decodeFrame(idle.base);
      default:
        throw new Error(`${path} is composed over a ${idle.kind} clip`);
    }
  };
  if (clip.kind === undefined)
    return applyMotion(decodeFrame(clip.base), clip.motion, time, present(facts.seed, 'seed'));
  const span = () => requirePlaySeconds(clip, row.walk_speed, path);
  switch (clip.kind) {
    case 'pose':
      return decodeFrame(sampleClip(clip, clip.loop ? time / span() : time));
    case 'overlay':
      return applyOverlay(body, base(), clip, time, present(facts.side, `the side of ${path}`), stance);
    case 'jointDelta':
      return applyJointDelta(body, base(), clip, clip.cursor === 'gaitPhase' ? (2 * Math.PI * time) / span() : time, {
        speed: present(facts.walkSpeed, `the walk speed of ${path}`),
        side: present(facts.side, `the side of ${path}`),
      });
    default:
      throw new Error(`no clip kind in ${JSON.stringify(clip, ['kind'])}`);
  }
}

/**
 * How far the joints' pose `nodes` strays from the composed `pose`: the largest turn between a joint's rotation and
 * its bone's, in degrees, and the root's distance, in metres.
 * @param {Buffer} buffer
 * @param {BodyFile['bones']} bones
 * @param {readonly JointPose[]} nodes
 * @param {Pose} pose
 */
function strayOf(buffer, bones, nodes, pose) {
  const gltf = glbJson(buffer);
  const joints = skinOf(gltf).joints;
  const deg = Math.max(
    ...bones.map((bone, j) => {
      const got = quatToMat3(itemAt(nodes, itemAt(joints, j)).rotation);
      const want = pose.rotations[bone.id] ?? IDENTITY_M;
      const trace = want.reduce((sum, x, i) => sum + x * itemAt(got, i), 0);
      return (Math.acos(Math.max(-1, Math.min(1, (trace - 1) / 2))) * 180) / Math.PI;
    }),
  );
  const root = sub(sub(itemAt(nodes, itemAt(joints, 0)).translation, itemAt(bones, 0).head), pose.root);
  return { deg, metres: Math.hypot(...root) };
}

/**
 * A rigged GLB of one bone and one triangle, its root swaying through a timeline keyed at `times`.
 * @param {readonly number[]} times
 * @param {string} [name] the timeline's, which names its animation
 */
function swayingTriangle(times, name = 'sway') {
  /** @param {number} size */
  const perVertex = (size) => new Float32Array(3 * size);
  const mesh = {
    positions: Float32Array.of(0, 0, 0, 1, 0, 0, 0, 1, 0),
    normals: Float32Array.of(0, 0, 1, 0, 0, 1, 0, 0, 1),
    colors: perVertex(3),
    emissive: perVertex(1),
    bones: perVertex(2),
    owners: new Uint16Array(3),
    crowdEmission: perVertex(2),
    cells: undefined,
    paint: undefined,
    paintAreas: [],
    wearRegion: undefined,
    wearRegions: [],
    indices: Uint32Array.of(0, 1, 2),
  };
  const frames = times.map(/** @returns {Frame} */ (time) => ({ root: [time, 0, 0], rotations: {} }));
  return riggedGlb('triangle', [{ id: 'root', parent: null, head: [0, 0, 0] }], mesh, [
    {
      name,
      times,
      frames,
      extras: { clip: {}, baked: { loop: false, durationSeconds: present(times.at(-1), 'the last key time') } },
    },
  ]);
}

// A player keys by float32 times, which must rise strictly as stored.
test('a rigged GLB refuses key times that a float32 cannot tell apart', () => {
  assert.doesNotThrow(() => swayingTriangle([0, 0.5, 1]));
  assert.throws(() => swayingTriangle([0, 1, 1 + 1e-9]), /fall on one float32/);
});

// raylib reads a name into `name[32]`, so the limit is 31 bytes of UTF-8, not 31 characters.
test('a rigged GLB refuses an animation name longer than 31 bytes', () => {
  const still = [0, 1];
  assert.doesNotThrow(() => swayingTriangle(still, 'standing/attack/'.padEnd(31, 'a')));
  assert.throws(() => swayingTriangle(still, 'standing/attack/'.padEnd(32, 'a')), /is 32 bytes long, over the 31/);
  // 30 characters, 31 bytes; then 31 characters, 32 bytes.
  assert.doesNotThrow(() => swayingTriangle(still, 'standing/attack/é'.padEnd(30, 'a')));
  assert.throws(() => swayingTriangle(still, 'standing/attack/é'.padEnd(31, 'a')), /is 32 bytes long, over the 31/);
});

// The bake names a row's animations by its moved paths, so a row's own path is held to the limit, not only a
// template's: the bogling is the row that moves its clips.
test("a row's clip path too long for an animation name fails its bake", () => {
  const row = withId(readMobRows(), 'bogling', 'models/mobs.json row');
  assert.ok(row.clip_paths, 'the bogling moves its clips');
  const long = 'standing/attack/'.padEnd(40, 'a');
  const out = mkdtempSync(join(tmpdir(), 'actor-rig-'));
  try {
    assert.throws(
      () => exportMob({ ...row, clip_paths: { ...row.clip_paths, 'standing/attack': long } }, out),
      /is 40 bytes long, over the 31/,
    );
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

/**
 * Every clip in the clips file by path, as the rigged GLB names its animations.
 * @param {BuiltClips} clips
 */
const clipPaths = (clips) => [...clipEntries(clips)].map(([path]) => path.join('/')).sort();

// The names a consumer of a mob's clips already knows them by, written out rather than walked as the bake walks them.
/** @type {Readonly<Record<string, readonly string[]>>} */
const NAMES = {
  bogling: [
    'standing/attack/lunge-grab',
    'standing/flinch/light',
    'standing/idle/aggravated',
    'standing/idle/slack',
    'standing/move/run',
    'standing/move/trudge',
  ],
};

for (const id of MOBS) {
  const baked = bake(id);
  const { row, body, clips, rigged } = baked;
  const animations = players(rigged);

  // A clip that does not loop runs from its first frame to its last, which one frame cannot.
  const overlay = firstClip(clips, isOverlay);
  if (overlay)
    test(`a composed clip of ${id}'s with one frame fails its bake`, () => {
      const [path, clip] = overlay;
      const single = replacedIn(clips, path, { ...clip, frames: clip.frames.slice(0, 1) });
      assert.throws(() => rigTimelines(body, single, row), /a clip of 1 frames cannot run over/);
    });
  if (overlay)
    test(`an overlay of ${id}'s that loops fails its bake`, () => {
      const [path, clip] = overlay;
      const looped = replacedIn(clips, path, { ...clip, loop: true });
      assert.throws(() => rigTimelines(body, looped, row), /an overlay cannot loop/);
    });

  // A gait's joint deltas run round with its phase however few frames it states, and its animation says it loops.
  const gait = firstClip(clips, isGait);
  if (gait)
    test(`a gait of ${id}'s with one frame still loops`, () => {
      const [path, clip] = gait;
      const single = replacedIn(clips, path, { ...clip, frames: clip.frames.slice(0, 1) });
      const timeline = rigTimelines(body, single, row).find(({ name }) => name === path);
      assert.ok(timeline !== undefined, `${path} is timed`);
      assert.equal(timeline.extras.baked.loop, true);
    });

  test(`the rigged ${id} has an animation for each clip, named by its path through the clips file`, () => {
    assert.deepEqual([...animations.keys()].sort(), clipPaths(clips));
  });

  const named = NAMES[id];
  if (named)
    test(`the rigged ${id}'s animations are named as its clips are known`, () => {
      assert.deepEqual([...animations.keys()].sort(), named);
    });

  // A consumer that switches to the rigged GLB keeps every vertex datum the plain one gave it, paint included.
  test(`the rigged ${id} carries the plain GLB's vertex data under its own names`, () => {
    /** @param {Buffer} glb */
    const attributes = (glb) => {
      const gltf = glbJson(glb);
      const primitive = itemAt(itemAt(gltf.meshes, 0).primitives, 0);
      const node = present(
        gltf.nodes.find((candidate) => candidate.mesh === 0),
        'the node of mesh 0',
      );
      const data = mapValues(primitive.attributes, (accessor) => glbAccessor(glb, gltf, accessor));
      return {
        data,
        indices: glbAccessor(glb, gltf, present(primitive.indices, 'the primitive has indices')),
        extras: node.extras,
      };
    };
    const plain = attributes(baked.plain);
    const rig = attributes(rigged);
    const { COLOR_0, TEXCOORD_1, TEXCOORD_2, TEXCOORD_3, TEXCOORD_4, TEXCOORD_5, ...shared } = plain.data;
    const colour = present(COLOR_0, 'the plain GLB has COLOR_0');
    const named = {
      ...shared,
      COLOR_0: colour.filter((_, i) => i % 4 !== 3),
      _EMISSIVE: colour.filter((_, i) => i % 4 === 3),
      _BONE: present(TEXCOORD_1, 'the plain GLB has TEXCOORD_1'),
      _CROWD_EMISSION: present(TEXCOORD_2, 'the plain GLB has TEXCOORD_2'),
      ...(TEXCOORD_3 ? { _CELL: TEXCOORD_3 } : {}),
      ...(TEXCOORD_4 ? { _PAINT: TEXCOORD_4 } : {}),
      ...(TEXCOORD_5 ? { _WEAR_REGION: TEXCOORD_5 } : {}),
    };
    const { JOINTS_0, WEIGHTS_0, ...carried } = rig.data;
    assert.deepEqual(carried, named);
    assert.deepEqual(rig.indices, plain.indices);
    assert.deepEqual(rig.extras, plain.extras);
  });

  if (row.paint)
    test(`the painted ${id}'s rigged GLB names the areas its paint indices point at`, () => {
      const gltf = glbJson(rigged);
      const paintAreas = present(glbItem(gltf.nodes, 0, 'node').extras?.paintAreas, 'the paint areas of node 0');
      assert.ok(paintAreas.length > 0);
      const { _PAINT } = itemAt(itemAt(gltf.meshes, 0).primitives, 0).attributes;
      const paint = glbAccessor(rigged, gltf, present(_PAINT, 'the _PAINT attribute'));
      for (let v = 0; v < paint.length; v += 2) assert.ok(itemAt(paint, v) <= paintAreas.length, `vertex ${v / 2}`);
      assert.deepEqual(body.paintable, paintAreas);
    });

  // A dressable body's table, its node's names and both GLBs' region indices tell one story.
  if (body.wearRegions)
    test(`the ${id}'s wear region table, node names and both GLBs' indices agree`, () => {
      const regions = body.wearRegions ?? [];
      assert.ok(regions.length > 0);
      for (const { glb, attribute } of [
        { glb: baked.plain, attribute: 'TEXCOORD_5' },
        { glb: rigged, attribute: '_WEAR_REGION' },
      ]) {
        const gltf = glbJson(glb);
        assert.deepEqual(glbItem(gltf.nodes, 0, 'node').extras?.wearRegions, regions);
        const accessor = itemAt(itemAt(gltf.meshes, 0).primitives, 0).attributes[attribute];
        const index = glbAccessor(glb, gltf, present(accessor, `the ${attribute} attribute`));
        const used = new Set();
        for (let v = 0; v < index.length; v += 2) {
          assert.ok(itemAt(index, v) <= regions.length, `vertex ${v / 2}`);
          used.add(itemAt(index, v));
        }
        for (let region = 1; region <= regions.length; region++)
          assert.ok(used.has(region), `${regions[region - 1]} is drawn`);
      }
    });

  test(`the rigged ${id}'s vertices each hang wholly on one joint, weighed in bytes`, () => {
    const gltf = glbJson(rigged);
    const { WEIGHTS_0 } = itemAt(itemAt(gltf.meshes, 0).primitives, 0).attributes;
    const weighed = present(WEIGHTS_0, 'the WEIGHTS_0 attribute');
    const { componentType, normalized, type } = glbItem(gltf.accessors, weighed, 'accessor');
    assert.deepEqual({ componentType, normalized, type }, { componentType: 5121, normalized: true, type: 'VEC4' });
    const weights = glbAccessor(rigged, gltf, weighed);
    for (let v = 0; v < weights.length; v += 4)
      assert.deepEqual(weights.slice(v, v + 4), [255, 0, 0, 0], `vertex ${v / 4} weighs ${weights.slice(v, v + 4)}`);
  });

  test(`the rigged ${id} has a joint per body bone, in body order, skinned at each bone`, () => {
    const gltf = glbJson(rigged);
    const joints = skinOf(gltf).joints.map((node) => glbItem(gltf.nodes, node, 'node').name);
    assert.deepEqual(
      joints,
      body.bones.map((bone) => bone.id),
    );
  });

  // raylib reads the root joint's parent unasked, and a mesh under a joint would be moved twice.
  test(`the rigged ${id}'s joints hang from a node outside the skin, beside the mesh's`, () => {
    const gltf = glbJson(rigged);
    const skin = skinOf(gltf);
    const joints = new Set(skin.joints);
    const parentOf = new Map(
      gltf.nodes.flatMap((node, index) =>
        (node.children ?? []).map(/** @returns {[number, number]} */ (child) => [child, index]),
      ),
    );
    /**
     * @param {number} node
     * @returns {number | undefined}
     */
    const jointAbove = (node) => {
      const parent = parentOf.get(node);
      return parent === undefined || joints.has(parent) ? parent : jointAbove(parent);
    };
    for (const joint of joints) {
      /** @type {number | undefined} */
      let node = joint;
      while (node !== undefined && joints.has(node)) node = parentOf.get(node);
      assert.notEqual(node, undefined, `joint ${glbItem(gltf.nodes, joint, 'node').name} reaches a scene root`);
    }
    const meshNode = gltf.nodes.findIndex((node) => node.mesh !== undefined);
    assert.equal(jointAbove(meshNode), undefined, 'the mesh hangs under no joint');
    const armature = parentOf.get(itemAt(skin.joints, 0));
    assert.equal(skin.skeleton, armature, "the skin's skeleton is the root joint's armature");
    const { name, children, ...transform } = glbItem(gltf.nodes, present(armature, 'the root joint armature'), 'node');
    assert.deepEqual(transform, {}, 'the armature never moves');
  });

  // A player reads a channel only between two key times, so every channel spans its whole animation.
  test(`every channel of the rigged ${id} is keyed from 0 to at or past its animation's stated end`, () => {
    const gltf = glbJson(rigged);
    for (const animation of animationsOf(gltf)) {
      const end = animation.extras.baked.durationSeconds;
      assert.ok(end > 0, `${animation.name} lasts ${end} s`);
      for (const { input } of animation.samplers) {
        const { min, max, count } = glbItem(gltf.accessors, input, 'accessor');
        assert.ok(count >= 2, `${animation.name} has a channel of ${count} keys`);
        assert.equal(itemAt(present(min, 'the key times min'), 0), 0, `${animation.name} has a channel from ${min}`);
        assert.ok(
          itemAt(present(max, 'the key times max'), 0) >= Math.fround(end),
          `${animation.name} has a channel to ${max}, before ${end}`,
        );
      }
    }
  });

  // raylib's GetPoseAtTimeGLTF takes a key only for a time before the next key's, and otherwise reads the first two
  // keys at their second. It resamples as many frames as its float arithmetic counts in the animation's last key time,
  // each at its own float time: 5.5 steps 17 ms, 5.6 takes 60 frames a second. Each frame from the stated end on must
  // show the closing pose.
  test(`raylib reads the rigged ${id}'s closing pose on every frame from its end`, () => {
    const gltf = glbJson(rigged);
    /** @type {Readonly<Record<string, { count: (duration: number) => number; time: (frame: number) => number }>>} */
    const raylibs = {
      5.5: {
        count: (duration) => Math.trunc(Math.fround(Math.fround(duration * 1000) / 17)) + 1,
        time: (j) => Math.fround(Math.fround(j * 17) / 1000),
      },
      5.6: { count: (duration) => Math.trunc(Math.fround(duration * 60)) + 1, time: (j) => Math.fround(j / 60) },
    };
    for (const animation of animationsOf(gltf)) {
      const end = Math.fround(animation.extras.baked.durationSeconds);
      const samplers = animation.samplers.map(({ input, output }) => ({
        times: glbAccessor(rigged, gltf, input),
        values: glbAccessor(rigged, gltf, output),
      }));
      const duration = Math.max(...samplers.map(({ times }) => present(times.at(-1), 'a last key time')));
      for (const { times, values } of samplers) {
        const size = values.length / times.length;
        /** @param {number} k */
        const valueAt = (k) => [...values.slice(k * size, k * size + size)];
        const closing = valueAt(times.findLastIndex((t) => t <= end));
        for (const [version, { count, time: frameTime }] of Object.entries(raylibs)) {
          for (let j = 0; j < count(duration); j++) {
            const time = frameTime(j);
            if (time < end) continue;
            const gap = times.findIndex((t, k) => t <= time && time < (times[k + 1] ?? -Infinity));
            for (const read of gap === -1 ? [valueAt(1)] : [valueAt(gap), valueAt(gap + 1)])
              assert.deepEqual(
                read,
                closing,
                `raylib ${version} ${animation.name} frame ${j} at ${time} s from ${end} s`,
              );
          }
        }
      }
    }
  });

  // An idle's waves are chosen to come round together every 30 s, and a player holds a pose per frame of its loop.
  const idles = [...animations].filter(([, { extras }]) => extras.clip.kind === undefined);
  if (idles.length > 0)
    test(`the rigged ${id}'s idles on motion each loop in 30 s`, () => {
      for (const [name, { extras }] of idles)
        assert.ok(
          Math.abs(extras.baked.durationSeconds - 30) < 1e-9,
          `${name} loops in ${extras.baked.durationSeconds} s`,
        );
    });

  for (const [name, animation] of animations)
    test(`the rigged ${id}'s ${name} places every bone as the clips file composes it`, () => {
      const { keys, extras } = animation;
      const stride = Math.max(1, Math.floor(keys.length / SAMPLED_KEYS));
      const sampled = keys.filter((_, k) => k % stride === 0);
      const composed = extras.clip.kind !== 'pose';
      const between = composed ? BETWEEN_TOLERANCE.composed : BETWEEN_TOLERANCE.pose;
      /** @param {number} time */
      const error = (time) => {
        const expected = boneTransforms(body.bones, clipPose(baked, name, time, extras.baked));
        const skins = skinTransforms(rigged, animation.at(time));
        return Math.max(
          ...body.bones.flatMap((bone, j) =>
            [bone.head, bone.tail].map((point) => {
              const want = valueFor(expected, bone.id, 'bone transform');
              const got = itemAt(skins, j);
              return Math.hypot(...sub(applyPoint(want, point), applyPoint(got, point)));
            }),
          ),
        );
      };
      // A loop's closing key is its first again, which the clips file reaches by wrapping round.
      for (const time of sampled) assert.ok(error(time) <= KEY_TOLERANCE, `${name} at key ${time}: ${error(time)} m`);
      for (const time of sampled.slice(0, -1)) {
        const next = keys[keys.indexOf(time) + 1] ?? time;
        for (const at of BETWEEN_KEYS) {
          const t = time + (next - time) * at;
          assert.ok(error(t) <= between, `${name} at ${t}, between keys at ${time} and ${next}: ${error(t)} m`);
          const { toleranceDeg, rootToleranceMetres } = extras.baked;
          if (toleranceDeg === undefined) continue;
          const stray = strayOf(rigged, body.bones, animation.at(t), clipPose(baked, name, t, extras.baked));
          assert.ok(stray.deg <= toleranceDeg + ROUNDING.deg, `${name} at ${t} turns a joint ${stray.deg}° off`);
          if (rootToleranceMetres !== undefined)
            assert.ok(
              stray.metres <= rootToleranceMetres + ROUNDING.metres,
              `${name} at ${t} places the root ${stray.metres} m off`,
            );
        }
      }
    });
}
