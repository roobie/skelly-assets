// @ts-check
/** @import { SeededBody } from '../actorCompose.mjs' */
/** @import { BuiltClips, BuiltDelta, BuiltPose, IdleMotion } from '../plainClips.mjs' */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isFramedClip } from '../../site/clipFrames.mjs';
import { plainClips } from '../plainClips.mjs';

const FILE = 'pack/rig.clips.json';
const REST = { root: /** @type {const} */ ([0, 1, 0]), rotations: { a: /** @type {const} */ ([0, 0, 0, 1]) } };
/** @type {SeededBody} */
const body = {
  seed: 7,
  voxelSize: 1,
  extents: {},
  bones: [
    {
      id: 'a',
      parent: null,
      head: [0, 0, 0],
      tail: [0, 1, 0],
      frame: { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] },
      limits: { flex: [-90, 90], abduct: [-90, 90], twist: [-90, 90] },
      hull: [[0, 0, 0]],
    },
  ],
};
/** @type {BuiltPose} */
const idlePose = { kind: 'pose', loop: true, periodSimSeconds: 2, frames: [REST] };
/** @type {BuiltDelta} */
const delta = {
  kind: 'jointDelta',
  cursor: 'time',
  speedWeight: false,
  sideScalesZ: false,
  footSoleHold: false,
  durationSimSeconds: 1,
  frames: [{ angles: {} }, { angles: { a: [0, 0, 40] } }],
};
/** @type {IdleMotion} */
const motion = { base: REST, motion: [] };

/**
 * @param {ReturnType<typeof plainClips>} played
 * @param {string} name
 */
const clipNamed = (played, name) => {
  const clip = played[name];
  assert.ok(clip && isFramedClip(clip), `${name} is a clip of frames`);
  return clip;
};

test('a pose clip is played as it was baked', () => {
  /** @type {BuiltClips} */
  const clips = { idle: idlePose, wave: { kind: 'pose', loop: false, durationRealSeconds: 1, frames: [REST, REST] } };
  assert.deepEqual(plainClips(clips, body, FILE), clips);
});

test('a clips file with a stance for each of standing and crawling is composed for each', () => {
  const stances = plainClips({ standing: { idle: idlePose }, crawling: { idle: idlePose } }, body, FILE);
  assert.deepEqual(Object.keys(stances), ['standing', 'crawling']);
  assert.deepEqual(stances.standing, { idle: idlePose });
});

test('a joint-delta clip is baked into pose frames over the idle, each with the pose of its place in the clip', () => {
  const walk = clipNamed(plainClips({ idle: idlePose, walk: delta }, body, FILE), 'walk');
  assert.equal(walk.loop, false);
  assert.equal(walk.durationSimSeconds, 1);
  assert.equal(walk.frames.length, 2);
  const [first, last] = walk.frames;
  assert.ok(first && last);
  assert.deepEqual(first.rotations.a, [0, 0, 0, 1]);
  const [x = 0, y = 0, z = 1, w = 0] = last.rotations.a ?? [];
  assert.ok(Math.abs(x) < 1e-9 && Math.abs(y) < 1e-9, 'the angle is about z');
  assert.ok(Math.abs(z - Math.sin((40 * Math.PI) / 360)) < 1e-6, `a turn of 40 degrees, read ${z}`);
  assert.ok(Math.abs(w - Math.cos((40 * Math.PI) / 360)) < 1e-6, `a turn of 40 degrees, read ${w}`);
});

test('an idle of several motions is held as its base, and groups with no clip are left out', () => {
  /** @type {BuiltClips} */
  const clips = { idle: { slack: motion, aggravated: motion }, empty: { nothing: {} } };
  assert.deepEqual(plainClips(clips, body, FILE), { idle: { kind: 'pose', loop: false, frames: [REST] } });
});

test('a clip composed over an idle with no pose or motion is refused, naming its file and path', () => {
  assert.throws(() => plainClips({ standing: { fight: { hit: delta } } }, body, FILE), {
    message: `${FILE}: standing/fight/hit: a clip composed over the idle needs the set to hold a pose or a motion as its idle`,
  });
});

test('an idle that is a bare base and motion is refused, naming its file and path and where such an idle goes', () => {
  assert.throws(() => plainClips({ crawling: { idle: motion } }, body, FILE), {
    message: `${FILE}: crawling/idle: a clip that is an idle {base, motion} cannot be played; put it under idle/slack or idle/aggravated, or give the idle frames as a pose clip`,
  });
});

test('an idle of several clips that holds a pose is refused, since a pose has no base to hold still', () => {
  assert.throws(() => plainClips({ idle: { slack: idlePose } }, body, FILE), {
    message: `${FILE}: idle: an idle of several clips holds a pose, which has no base to hold still`,
  });
});
