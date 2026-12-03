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
const { clipEntries, clipPlaySeconds, isClipNode, slerp } = await import('../../site/clipFrames.mjs');
const { rigTimelines } = await import('../actorRigClips.mjs');
const { riggedGlb } = await import('../actorRig.mjs');
const { boneTransforms } = await import('../packages/mobgen/src/core/pose.ts');
const { quatToMat3, mulMM, mulMV } = await import('../packages/mobgen/src/core/math.ts');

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

/** The mob's row, body, clips, plain GLB and rigged GLB, baked from its row. */
function bake(id) {
  const row = readMobRows().find((candidate) => candidate.id === id);
  assert.ok(row, `models/mobs.json has ${id}`);
  const out = mkdtempSync(join(tmpdir(), 'actor-rig-'));
  try {
    exportMob(row, out);
    const read = (pack, file) => readFileSync(join(out, outputPath(pack, file)));
    return {
      row,
      body: JSON.parse(read(row.pack, row.body)),
      clips: JSON.parse(read(row.pack, row.clips)),
      plain: read(row.pack, row.glb),
      rigged: read(riggedPack(row.pack), row.glb),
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
      // The key held past the stated end is no time of the clip's.
      const end = Math.fround(animation.extras.baked.durationSeconds);
      const keys = [...new Set(channels.flatMap(({ times }) => times))].filter((t) => t <= end).sort((a, b) => a - b);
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
function clipPose({ row, body, clips }, path, time, baked) {
  const [stance, ...rest] = path.split('/');
  const clip = rest.reduce((node, key) => node[key], clips[stance]);
  const base = () => {
    const [, ...idlePath] = baked.base.split('/');
    const idle = idlePath.reduce((node, key) => node[key], clips[stance]);
    return idle.kind ? decodeFrame(idle.frames[0]) : decodeFrame(idle.base);
  };
  if (clip.motion) return applyMotion(decodeFrame(clip.base), clip.motion, time, baked.seed);
  const span = () => clipPlaySeconds(clip, row.walk_speed);
  switch (clip.kind) {
    case 'pose':
      return decodeFrame(sampleClip(clip, clip.loop ? time / span() : time));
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

/**
 * How far the joints' pose `nodes` strays from the composed `pose`: the largest turn between a joint's rotation and
 * its bone's, in degrees, and the root's distance, in metres.
 */
function strayOf(buffer, bones, nodes, pose) {
  const gltf = glbJson(buffer);
  const joints = gltf.skins[0].joints;
  const deg = Math.max(
    ...bones.map((bone, j) => {
      const got = quatToMat3(nodes[joints[j]].rotation);
      const want = pose.rotations[bone.id] ?? [1, 0, 0, 0, 1, 0, 0, 0, 1];
      const trace = want.reduce((sum, x, i) => sum + x * got[i], 0);
      return (Math.acos(Math.max(-1, Math.min(1, (trace - 1) / 2))) * 180) / Math.PI;
    }),
  );
  const root = nodes[joints[0]].translation.map((x, i) => x - bones[0].head[i] - pose.root[i]);
  return { deg, metres: Math.hypot(...root) };
}

/** A rigged GLB of one bone and one triangle, its root swaying through a timeline keyed at `times`. */
function swayingTriangle(times) {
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
    indices: Uint32Array.of(0, 1, 2),
  };
  const frames = times.map((time) => ({ root: [time, 0, 0], rotations: {} }));
  return riggedGlb('triangle', [{ id: 'root', parent: null, head: [0, 0, 0] }], mesh, [
    { name: 'sway', times, frames, extras: {} },
  ]);
}

// A player keys by float32 times, which must rise strictly as stored.
test('a rigged GLB refuses key times that a float32 cannot tell apart', () => {
  assert.doesNotThrow(() => swayingTriangle([0, 0.5, 1]));
  assert.throws(() => swayingTriangle([0, 1, 1 + 1e-9]), /fall on one float32/);
});

/** Every clip in the clips file by path, as the rigged GLB names its animations. */
const clipPaths = (clips) => [...clipEntries(clips)].map(([path]) => path.join('/')).sort();

// The names a consumer of a mob's clips already knows them by, written out rather than walked as the bake walks them.
const NAMES = {
  bogling: [
    'standing/attack/lunge-grab',
    'standing/flinch/light',
    'standing/idle/aggravated',
    'standing/idle/slack',
    'standing/move/trudge',
  ],
};

for (const id of MOBS) {
  const baked = bake(id);
  const { row, body, clips, rigged } = baked;
  const animations = players(rigged);

  // A clip that does not loop runs from its first frame to its last, which one frame cannot.
  const overlay = [...clipEntries(clips)].find(([, clip]) => clip.kind === 'overlay');
  if (overlay)
    test(`a composed clip of ${id}'s with one frame fails its bake`, () => {
      const [[stance, ...path], clip] = overlay;
      const single = structuredClone(clips);
      const parent = path.slice(0, -1).reduce((node, key) => node[key], single[stance]);
      parent[path.at(-1)] = { ...clip, frames: clip.frames.slice(0, 1) };
      assert.throws(() => rigTimelines(body, single, row), /a clip of 1 frames cannot run over/);
    });
  if (overlay)
    test(`an overlay of ${id}'s that loops fails its bake`, () => {
      const [[stance, ...path], clip] = overlay;
      const looped = structuredClone(clips);
      const parent = path.slice(0, -1).reduce((node, key) => node[key], looped[stance]);
      parent[path.at(-1)] = { ...clip, loop: true };
      assert.throws(() => rigTimelines(body, looped, row), /an overlay cannot loop/);
    });

  // A gait's joint deltas run round with its phase however few frames it states, and its animation says it loops.
  const gait = [...clipEntries(clips)].find(([, clip]) => clip.kind === 'jointDelta' && clip.loop);
  if (gait)
    test(`a gait of ${id}'s with one frame still loops`, () => {
      const [[stance, ...path], clip] = gait;
      const single = structuredClone(clips);
      const parent = path.slice(0, -1).reduce((node, key) => node[key], single[stance]);
      parent[path.at(-1)] = { ...clip, frames: clip.frames.slice(0, 1) };
      const timeline = rigTimelines(body, single, row).find(({ name }) => name === gait[0].join('/'));
      assert.equal(timeline?.extras.baked.loop, true);
    });

  test(`the rigged ${id} has an animation for each clip, named by its path through the clips file`, () => {
    assert.deepEqual([...animations.keys()].sort(), clipPaths(clips));
  });

  // raylib keeps 31 characters of an animation's name.
  test(`every clip path of ${id} fits raylib's 31 characters`, () => {
    for (const path of clipPaths(clips)) assert.ok(path.length <= 31, `${path} is ${path.length} long`);
  });

  // A path that is a clip holds no clip, or a reader that plays it would hide what it holds from one that lists.
  test(`no clip of ${id}'s holds another clip, so each is at one path`, () => {
    for (const [path, clip] of clipEntries(clips))
      for (const [key, child] of Object.entries(clip))
        if (typeof child === 'object' && child !== null)
          assert.ok(!isClipNode(child), `${path.join('/')} holds a clip at ${key}`);
  });

  if (NAMES[id])
    test(`the rigged ${id}'s animations are named as its clips are known`, () => {
      assert.deepEqual([...animations.keys()].sort(), NAMES[id]);
    });

  // A consumer that switches to the rigged GLB keeps every vertex datum the plain one gave it, paint included.
  test(`the rigged ${id} carries the plain GLB's vertex data under its own names`, () => {
    const attributes = (glb) => {
      const gltf = glbJson(glb);
      const primitive = gltf.meshes[0].primitives[0];
      const node = gltf.nodes.find((candidate) => candidate.mesh === 0);
      const data = Object.fromEntries(
        Object.entries(primitive.attributes).map(([name, accessor]) => [name, glbAccessor(glb, gltf, accessor)]),
      );
      return { data, indices: glbAccessor(glb, gltf, primitive.indices), extras: node.extras };
    };
    const plain = attributes(baked.plain);
    const rig = attributes(rigged);
    const { COLOR_0, TEXCOORD_1, TEXCOORD_2, TEXCOORD_3, TEXCOORD_4, ...shared } = plain.data;
    const named = {
      ...shared,
      COLOR_0: COLOR_0.filter((_, i) => i % 4 !== 3),
      _EMISSIVE: COLOR_0.filter((_, i) => i % 4 === 3),
      _BONE: TEXCOORD_1,
      _CROWD_EMISSION: TEXCOORD_2,
      ...(TEXCOORD_3 ? { _CELL: TEXCOORD_3 } : {}),
      ...(TEXCOORD_4 ? { _PAINT: TEXCOORD_4 } : {}),
    };
    const { JOINTS_0, WEIGHTS_0, ...carried } = rig.data;
    assert.deepEqual(carried, named);
    assert.deepEqual(rig.indices, plain.indices);
    assert.deepEqual(rig.extras, plain.extras);
  });

  if (row.paint)
    test(`the painted ${id}'s rigged GLB names the areas its paint indices point at`, () => {
      const gltf = glbJson(rigged);
      const { paintAreas } = gltf.nodes[0].extras;
      assert.ok(paintAreas.length > 0);
      const paint = glbAccessor(rigged, gltf, gltf.meshes[0].primitives[0].attributes._PAINT);
      for (let v = 0; v < paint.length; v += 2) assert.ok(paint[v] <= paintAreas.length, `vertex ${v / 2}`);
      assert.deepEqual(body.paintable, paintAreas);
    });

  test(`the rigged ${id}'s vertices each hang wholly on one joint, weighed in bytes`, () => {
    const gltf = glbJson(rigged);
    const { WEIGHTS_0 } = gltf.meshes[0].primitives[0].attributes;
    const { componentType, normalized, type } = gltf.accessors[WEIGHTS_0];
    assert.deepEqual({ componentType, normalized, type }, { componentType: 5121, normalized: true, type: 'VEC4' });
    const weights = glbAccessor(rigged, gltf, WEIGHTS_0);
    for (let v = 0; v < weights.length; v += 4)
      assert.deepEqual(weights.slice(v, v + 4), [255, 0, 0, 0], `vertex ${v / 4} weighs ${weights.slice(v, v + 4)}`);
  });

  test(`the rigged ${id} has a joint per body bone, in body order, skinned at each bone`, () => {
    const gltf = glbJson(rigged);
    const joints = gltf.skins[0].joints.map((node) => gltf.nodes[node].name);
    assert.deepEqual(
      joints,
      body.bones.map((bone) => bone.id),
    );
  });

  // raylib reads the root joint's parent unasked, and a mesh under a joint would be moved twice.
  test(`the rigged ${id}'s joints hang from a node outside the skin, beside the mesh's`, () => {
    const gltf = glbJson(rigged);
    const joints = new Set(gltf.skins[0].joints);
    const parentOf = new Map(gltf.nodes.flatMap((node, index) => (node.children ?? []).map((child) => [child, index])));
    const jointAbove = (node) => {
      const parent = parentOf.get(node);
      return parent === undefined || joints.has(parent) ? parent : jointAbove(parent);
    };
    for (const joint of joints) {
      let node = joint;
      while (joints.has(node)) node = parentOf.get(node);
      assert.notEqual(node, undefined, `joint ${gltf.nodes[joint].name} reaches a scene root`);
    }
    const meshNode = gltf.nodes.findIndex((node) => node.mesh !== undefined);
    assert.equal(jointAbove(meshNode), undefined, 'the mesh hangs under no joint');
    const armature = parentOf.get(gltf.skins[0].joints[0]);
    assert.equal(gltf.skins[0].skeleton, armature, "the skin's skeleton is the root joint's armature");
    const { name, children, ...transform } = gltf.nodes[armature];
    assert.deepEqual(transform, {}, 'the armature never moves');
  });

  // A player reads a channel only between two key times, so every channel spans its whole animation.
  test(`every channel of the rigged ${id} is keyed from 0 to at or past its animation's stated end`, () => {
    const gltf = glbJson(rigged);
    for (const animation of gltf.animations) {
      const end = animation.extras.baked.durationSeconds;
      assert.ok(end > 0, `${animation.name} lasts ${end} s`);
      for (const { input } of animation.samplers) {
        const { min, max, count } = gltf.accessors[input];
        assert.ok(count >= 2, `${animation.name} has a channel of ${count} keys`);
        assert.equal(min[0], 0, `${animation.name} has a channel from ${min}`);
        assert.ok(max[0] >= Math.fround(end), `${animation.name} has a channel to ${max}, before ${end}`);
      }
    }
  });

  // raylib's GetPoseAtTimeGLTF takes a key only for a time before the next key's, and otherwise reads the first two
  // keys at their second. It resamples as many frames as its float arithmetic counts in the animation's last key time,
  // each at its own float time: 5.5 steps 17 ms, 5.6 takes 60 frames a second. Each frame from the stated end on must
  // show the closing pose.
  test(`raylib reads the rigged ${id}'s closing pose on every frame from its end`, () => {
    const gltf = glbJson(rigged);
    const raylibs = {
      5.5: {
        count: (duration) => Math.trunc(Math.fround(Math.fround(duration * 1000) / 17)) + 1,
        time: (j) => Math.fround(Math.fround(j * 17) / 1000),
      },
      5.6: { count: (duration) => Math.trunc(Math.fround(duration * 60)) + 1, time: (j) => Math.fround(j / 60) },
    };
    for (const animation of gltf.animations) {
      const end = Math.fround(animation.extras.baked.durationSeconds);
      const samplers = animation.samplers.map(({ input, output }) => ({
        times: glbAccessor(rigged, gltf, input),
        values: glbAccessor(rigged, gltf, output),
      }));
      const duration = Math.max(...samplers.map(({ times }) => times.at(-1)));
      for (const { times, values } of samplers) {
        const size = values.length / times.length;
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
      const error = (time) => {
        const expected = boneTransforms(body.bones, clipPose(baked, name, time, extras.baked));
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
