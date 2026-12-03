import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { installJsonnetSources } from '../sources.mjs';

await installJsonnetSources();
const { exportMob } = await import('../mobs.mjs');
const { outputPath, readMobRows, riggedPack } = await import('../layout.mjs');
const { glbAccessor, glbJson } = await import('../glb.mjs');
const { applyJointDelta, applyMotion, applyOverlay, decodeFrame, sampleClip } = await import('../actorCompose.mjs');
const { slerp } = await import('../../site/clipFrames.mjs');
const { boneTransforms } = await import('../packages/mobgen/src/core/pose.ts');
const { quatToMat3, mulMM, mulMV } = await import('../packages/mobgen/src/core/math.ts');

// The rigged GLB is held to the clips file as a consumer of each plays it: a glTF player keys each joint linearly
// (slerp for rotations) and skins each vertex by its joint, while a consumer of the clips composes them with
// tools/actorCompose.mjs over the base, side and speed the rigged GLB states it chose. The two place each bone's head
// and tail alike, in metres, to KEY_TOLERANCE at every key, which is the float32 rounding of a skeleton's chain, and
// halfway between keys to BETWEEN_TOLERANCE: a pose clip's frames interpolate the same way in both, while a composed
// clip's live composition curves where its keys run straight, by up to a quarter of a degree at each joint
// (tools/actorRigClips.mjs), which over the bogling's chains of under a metre is a few millimetres.
const KEY_TOLERANCE = 1e-5;
const BETWEEN_TOLERANCE = { pose: 1e-5, composed: 5e-3 };
// An idle's motion is keyed densely over minutes; this many of its keys, spread through it, are sampled.
const SAMPLED_KEYS = 240;

const bogling = readMobRows().find((row) => row.id === 'bogling');
assert.ok(bogling, 'models/mobs.json has the bogling');

/** The bogling's body, clips and rigged GLB, baked from its row. */
function bake() {
  const out = mkdtempSync(join(tmpdir(), 'actor-rig-'));
  try {
    exportMob(bogling, out);
    const read = (pack, file) => readFileSync(join(out, outputPath(pack, file)));
    return {
      body: JSON.parse(read(bogling.pack, bogling.body)),
      clips: JSON.parse(read(bogling.pack, bogling.clips)),
      rigged: read(riggedPack(bogling.pack), bogling.glb),
    };
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
}

/** Each animation as a function from time to every joint node's local translation and rotation. */
function players(buffer) {
  const gltf = glbJson(buffer);
  const read = (index, size) => {
    const flat = glbAccessor(buffer, gltf, index);
    return Array.from({ length: flat.length / size }, (_, k) => flat.slice(k * size, k * size + size));
  };
  return new Map(
    gltf.animations.map((animation) => {
      const channels = animation.channels.map(({ sampler, target }) => {
        const { input, output, interpolation } = animation.samplers[sampler];
        assert.equal(interpolation, 'LINEAR');
        const times = read(input, 1).map(([t]) => t);
        return { target, times, values: read(output, target.path === 'rotation' ? 4 : 3) };
      });
      const at = (time) => {
        const nodes = gltf.nodes.map((node) => ({
          translation: node.translation ?? [0, 0, 0],
          rotation: [0, 0, 0, 1],
        }));
        for (const { target, times, values } of channels) {
          const k = Math.max(
            0,
            times.findLastIndex((t) => t <= time),
          );
          const next = Math.min(k + 1, times.length - 1);
          const w = next === k ? 0 : (time - times[k]) / (times[next] - times[k]);
          const [a, b] = [values[k], values[next]];
          nodes[target.node][target.path] =
            target.path === 'rotation' ? slerp(a, b, w) : a.map((x, i) => x + (b[i] - x) * w);
        }
        return nodes;
      };
      const keys = [...new Set(channels.flatMap(({ times }) => times))].sort((a, b) => a - b);
      return [animation.name, { at, keys, extras: animation.extras }];
    }),
  );
}

/** Each joint's skin transform at the nodes' pose: its world transform after its inverse bind matrix. */
function skinTransforms(buffer, nodes) {
  const gltf = glbJson(buffer);
  const [skin] = gltf.skins;
  const inverse = glbAccessor(buffer, gltf, skin.inverseBindMatrices);
  const world = new Map();
  const place = (index, parent) => {
    const { translation, rotation } = nodes[index];
    const r = quatToMat3(rotation);
    const local = { r, t: translation };
    const own = parent
      ? { r: mulMM(parent.r, local.r), t: mulMV(parent.r, local.t).map((x, i) => x + parent.t[i]) }
      : local;
    world.set(index, own);
    for (const child of gltf.nodes[index].children ?? []) place(child, own);
  };
  place(skin.skeleton, undefined);
  return skin.joints.map((joint, j) => {
    const { r, t } = world.get(joint);
    const offset = inverse.slice(j * 16 + 12, j * 16 + 15);
    return { r, t: mulMV(r, offset).map((x, i) => x + t[i]) };
  });
}

/** The pose the clips file gives at `time` for the clip at `path`, composed as the animation's extras state. */
function clipPose(body, clips, path, time, baked) {
  const [stance, ...rest] = path.split('/');
  const clip = rest.reduce((node, key) => node[key], clips[stance]);
  const base = () => {
    const [, ...idlePath] = baked.base.split('/');
    const idle = idlePath.reduce((node, key) => node[key], clips[stance]);
    return idle.kind ? decodeFrame(idle.frames[0]) : decodeFrame(idle.base);
  };
  if (clip.motion) return applyMotion(decodeFrame(clip.base), clip.motion, time, baked.seed);
  const span = () => (clip.strideMetres * (clip.cycles ?? 1)) / (clip.speedMetresPerSecond ?? bogling.walk_speed);
  switch (clip.kind) {
    case 'pose':
      return decodeFrame(sampleClip(clip, clip.loop ? time / (clip.periodSimSeconds ?? span()) : time));
    case 'overlay':
      return applyOverlay(body, base(), clip, time, baked.side, stance);
    case 'jointDelta':
      return applyJointDelta(body, base(), clip, clip.cursor === 'gaitPhase' ? (2 * Math.PI * time) / span() : time, {
        speed: baked.walkSpeed,
        side: baked.side,
      });
    default:
      throw new Error(`no clip kind ${clip.kind}`);
  }
}

/** Every clip in the clips file by path, as the rigged GLB names its animations. */
function clipPaths(clips) {
  const paths = [];
  const visit = (node, path) => {
    if (typeof node.kind === 'string' || Array.isArray(node.motion)) paths.push(path);
    else for (const [key, child] of Object.entries(node)) visit(child, `${path}/${key}`);
  };
  for (const [stance, set] of Object.entries(clips)) visit(set, stance);
  return paths.sort();
}

const { body, clips, rigged } = bake();
const animations = players(rigged);

test('the rigged bogling has an animation for each clip, named by its path through the clips file', () => {
  assert.deepEqual([...animations.keys()].sort(), clipPaths(clips));
});

test('the rigged bogling has a joint per body bone, in body order, skinned at each bone', () => {
  const gltf = glbJson(rigged);
  const joints = gltf.skins[0].joints.map((node) => gltf.nodes[node].name);
  assert.deepEqual(
    joints,
    body.bones.map((bone) => bone.id),
  );
});

for (const [name, animation] of animations)
  test(`the rigged bogling's ${name} places every bone as the clips file composes it`, () => {
    const { keys, extras } = animation;
    const stride = Math.max(1, Math.floor(keys.length / SAMPLED_KEYS));
    const sampled = keys.filter((_, k) => k % stride === 0);
    const composed = extras.clip.kind !== 'pose';
    const between = composed ? BETWEEN_TOLERANCE.composed : BETWEEN_TOLERANCE.pose;
    const error = (time) => {
      const expected = boneTransforms(body.bones, clipPose(body, clips, name, time, extras.baked));
      const skins = skinTransforms(rigged, animation.at(time));
      return Math.max(
        ...body.bones.flatMap((bone, j) =>
          [bone.head, bone.tail].map((point) => {
            const want = expected.get(bone.id);
            const got = skins[j];
            const a = mulMV(want.r, point).map((x, i) => x + want.t[i]);
            const b = mulMV(got.r, point).map((x, i) => x + got.t[i]);
            return Math.hypot(...a.map((x, i) => x - b[i]));
          }),
        ),
      );
    };
    // A loop's closing key is its first again, which the clips file reaches by wrapping round.
    for (const time of sampled) assert.ok(error(time) <= KEY_TOLERANCE, `${name} at key ${time}: ${error(time)} m`);
    for (const [k, time] of sampled.slice(0, -1).entries()) {
      const mid = (time + (keys[keys.indexOf(time) + 1] ?? time)) / 2;
      assert.ok(error(mid) <= between, `${name} at ${mid}, between keys ${k}: ${error(mid)} m`);
    }
  });
