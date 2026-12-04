import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clipPlaySeconds, requirePlaySeconds, sampleClip, slerp } from '../../site/clipFrames.mjs';

test('sampling reads a bone missing from one frame as identity and hands the weight to the supplied slerp', () => {
  const clip = {
    loop: false,
    durationRealSeconds: 2,
    frames: [
      { root: [0, 0, 0], rotations: { a: [0, 0, 0, 1] } },
      { root: [2, 4, 6], rotations: {} },
    ],
  };
  const seen = [];
  const sample = sampleClip(clip, 0.5, (a, b, w) => {
    seen.push([a, b, w]);
    return a;
  });
  assert.deepEqual(sample.root, [0.5, 1, 1.5]);
  assert.deepEqual(seen, [[[0, 0, 0, 1], [0, 0, 0, 1], 0.25]]);
});

test('a clip with key phases stands in each key frame at its own time and eases between them', () => {
  const at = (x) => ({ root: [x, 0, 0], rotations: {} });
  const clip = {
    loop: false,
    durationRealSeconds: 4,
    keyPhases: [0, 0.75, 1],
    easing: 'minimum-jerk',
    frames: [at(0), at(1), at(2)],
  };
  const x = (seconds) => sampleClip(clip, seconds, (a) => a).root[0];
  assert.equal(x(3), 1);
  assert.equal(x(1.5), 0.5);
  assert.ok(x(0.75) < 0.25, 'eased: a quarter of the way in time is less than a quarter of the way along');
  assert.equal(x(3.5), 1.5);
});

test('a clip listing an easing per move eases each move by its own', () => {
  const at = (x) => ({ root: [x, 0, 0], rotations: {} });
  const clip = {
    loop: false,
    durationRealSeconds: 2,
    keyPhases: [0, 0.5, 1],
    easing: ['ease-in', 'ease-out'],
    frames: [at(0), at(1), at(2)],
  };
  const x = (seconds) => sampleClip(clip, seconds, (a) => a).root[0];
  assert.equal(x(0.5), 0.25);
  assert.equal(x(1.5), 1.75);
  assert.throws(() => sampleClip({ ...clip, easing: ['ease-in', 'lurch'] }, 1.5, (a) => a), /lurch is none of/);
});

test('a finite clip plays over its span or progress, one frame over none, and several frames need a span', () => {
  const at = (x) => ({ root: [x, 0, 0], rotations: {} });
  const two = { loop: false, frames: [at(0), at(1)] };
  assert.equal(clipPlaySeconds({ ...two, durationSimSeconds: 3 }, 1), 3);
  assert.equal(clipPlaySeconds({ ...two, cursor: 'progress' }, 1), 1);
  assert.equal(clipPlaySeconds({ loop: false, frames: [at(0)] }, 1), 0);
  assert.throws(() => clipPlaySeconds(two, 1), /exactly one of durationSimSeconds or durationRealSeconds/);
  assert.throws(() => clipPlaySeconds({ ...two, cursor: 'progress', durationSimSeconds: 3 }, 1), /by its progress/);
  assert.equal(sampleClip({ ...two, cursor: 'progress' }, 0.25, (a) => a).root[0], 0.25);
});

test('a clip that must play names itself when it states no length', () => {
  const frames = [{ root: [0, 0, 0], rotations: {} }];
  assert.equal(requirePlaySeconds({ loop: true, frames, periodSimSeconds: 2 }, 1, 'walk'), 2);
  assert.equal(requirePlaySeconds({ loop: true, frames, strideMetres: 2 }, 4, 'walk'), 0.5);
  assert.throws(
    () => requirePlaySeconds({ loop: true, frames }, 1, 'standing/walk'),
    /^Error: standing\/walk: a looping clip states its period, or its stride and speed$/,
    'the refusal names the clip it was asked for',
  );
});

test('slerp matches three.js at the endpoints, across the shorter-arc flip and in the near-identical lerp case', async () => {
  const THREE = await import('three');
  const unit = (q) => new THREE.Quaternion(...q).normalize().toArray();
  const a = unit([0.1, 0.7, -0.2, 0.6]);
  const far = unit([-0.5, 0.2, 0.4, -0.7]);
  const near = unit([0.1, 0.7, -0.2 + 1e-5, 0.6]);
  const oracle = (p, q, w) => new THREE.Quaternion(...p).slerp(new THREE.Quaternion(...q), w).toArray();
  const close = (got, want) => got.forEach((x, k) => assert.ok(Math.abs(x - want[k]) < 1e-9, `${got} is not ${want}`));
  close(slerp(a, far, 0), a);
  close(slerp(a, far, 1), oracle(a, far, 1));
  for (const [p, q] of [
    [a, far],
    [a, near],
    [a, a],
  ]) {
    for (const w of [0.25, 0.5, 0.9]) {
      const got = slerp(p, q, w);
      close(got, oracle(p, q, w));
      assert.ok(Math.abs(Math.hypot(...got) - 1) < 1e-9);
    }
  }
});

test('sampleClip blends rotations with its own slerp unless handed another', () => {
  const clip = {
    loop: false,
    durationRealSeconds: 1,
    frames: [
      { root: [0, 0, 0], rotations: { a: [0, 0, 0, 1] } },
      { root: [0, 0, 0], rotations: { a: [0, 1, 0, 0] } },
    ],
  };
  const [x, y, z, w] = sampleClip(clip, 0.5).rotations.a;
  assert.ok(Math.abs(y - Math.SQRT1_2) < 1e-9 && Math.abs(w - Math.SQRT1_2) < 1e-9 && x === 0 && z === 0);
});
