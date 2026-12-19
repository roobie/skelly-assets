/** @import { Frame } from '../../site/clipFrames.mjs' */
/** @import { Angles } from '../../site/kinematics.mjs' */
/** @import { PosedClip } from '../locomotion.mjs' */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { decodeFrame } from '../../site/clipFrames.mjs';
import { applyPoint, boneTransforms } from '../../site/kinematics.mjs';
import { clipIssues, frameAngles, posedCorners } from '../../site/poseFile.mjs';
import { mirroredAngles, otherSide } from '../dollRig.mjs';
import { exportDollRigs } from '../dollRigExport.mjs';
import { gaitAngles, walkAngles } from '../gait.mjs';
import { boneIn, posedAt } from '../keyFrames.mjs';
import { exportLocomotion, locomotionClips, locomotionProblems, readLocomotion } from '../locomotion.mjs';
import { dollTree, repo } from './doll-tree.mjs';
import { assertUnitRotations } from './unitRotations.mjs';

// The doll alone, so the gait is checked on the legs it ships with, and every other doll's parts for the rig export.
const { built, manifest, rig } = dollTree({ everyDoll: true });
const gait = readLocomotion(repo);
const { clips, reports } = locomotionClips(rig, gait);

/**
 * The pose clip `name`, which every clip but the idle is.
 * @param {string} name
 */
const posedClip = (name) => {
  const clip = clips[name];
  assert.ok(clip && 'frames' in clip, `${name} is not a pose clip`);
  return clip;
};
/** The idle, the one clip that is a base and its motion. */
const idleClip = () => {
  const { idle } = clips;
  assert.ok(idle && 'motion' in idle, 'the locomotion has no idle');
  return idle;
};
/**
 * Where the `foot` bone's ankle stands in frame `k` of `frames`, `k` counted round the loop.
 * @param {readonly Frame[]} frames
 * @param {number} k
 * @param {string} foot
 */
const ankle = (frames, k, foot) => {
  const frame = frames[k % frames.length];
  assert.ok(frame, `no frame ${k}`);
  const transform = boneTransforms(rig.bones, decodeFrame(frame)).get(foot);
  assert.ok(transform, `${foot} is not posed`);
  return applyPoint(transform, boneIn(rig, foot).head);
};

test('no baked frame asks a joint past its limit, the feet aside, which the gait holds as level as they go', () => {
  assert.deepEqual(locomotionProblems(reports), []);
});

/**
 * The lowest point of the barefoot doll in `frame`.
 * @param {Frame} frame
 */
const lowest = (frame) => Math.min(...posedCorners(rig, decodeFrame(frame)).map((p) => p[1]));

/**
 * The tip of the toes bone `toe` in `frame`: the lowest of its box's front corners, where a foot meets the ground.
 * @param {Frame} frame
 * @param {string} toe
 */
const toeTip = (frame, toe) => {
  // posedCorners gives each bone's eight corners in the rig's order.
  const i = rig.bones.findIndex(({ id }) => id === toe);
  const front = posedCorners(rig, decodeFrame(frame))
    .slice(i * 8, i * 8 + 8)
    .toSorted((a, b) => b[2] - a[2])
    .slice(0, 4);
  return front.reduce((low, p) => (p[1] < low[1] ? p : low));
};

/**
 * The Sim second frame `k` of a clip stands at: evenly through its span, a loop's last a frame short of its end.
 * @param {PosedClip} clip
 * @param {number} k
 */
const frameSeconds = ({ loop, frames, durationSimSeconds, periodSimSeconds }, k) =>
  loop ? (k * (periodSimSeconds ?? NaN)) / frames.length : (k * (durationSimSeconds ?? NaN)) / (frames.length - 1);

/**
 * The span clip `name` states it is off the ground, its only one.
 * @param {string} name
 */
const onlySpan = (name) => {
  const spans = posedClip(name).airborneSimSeconds ?? [];
  assert.equal(spans.length, 1, `${name} states ${JSON.stringify(spans)} off the ground`);
  const [span = [NaN, NaN]] = spans;
  return span;
};

// The clips file gives a span's Sim seconds to four places.
const SPAN_ROUNDING = 1e-4;

/**
 * Whether a span's `edge`, as the clips file rounds it, is Sim second `at`.
 * @param {number} at
 * @param {number} edge
 */
const isEdge = (at, edge) => Math.abs(at - edge) < SPAN_ROUNDING / 2;

// A game carries its figure up through the air on top of a clip, so a frame in the air need only stand clear of the
// ground, by more than a frame's rounding, rather than as high as the flight goes.
const CLEAR_METRES = 1e-4;

test('every clip poses the rig, each frame on the ground stands the doll on it, and each in the air clears it', () => {
  for (const [name, clip] of Object.entries(clips)) {
    const poseClip = 'base' in clip ? { kind: 'pose', frames: [clip.base] } : clip;
    assert.deepEqual(clipIssues(rig, poseClip), [], name);
    if (!('airborneSimSeconds' in poseClip)) {
      for (const frame of poseClip.frames) assert.ok(Math.abs(lowest(frame)) < 1e-9, `${name} stands off the ground`);
      continue;
    }
    const spans = poseClip.airborneSimSeconds ?? [];
    const length = poseClip.durationSimSeconds ?? poseClip.periodSimSeconds ?? NaN;
    // A span's edge inside the clip is where the toes meet the ground; at the clip's ends the doll is in the air still.
    const contacts = spans.flat().filter((edge) => edge > 1e-9 && edge < length - 1e-9);
    const seconds = poseClip.frames.map((_, k) => frameSeconds(poseClip, k));
    for (const contact of contacts)
      assert.ok(
        seconds.some((at) => isEdge(at, contact)),
        `${name}: no frame at its contact, ${contact} s`,
      );
    poseClip.frames.forEach((frame, k) => {
      const [low, at = NaN] = [lowest(frame), seconds[k]];
      const touching = contacts.some((contact) => isEdge(at, contact));
      const flying = !touching && spans.some(([from, to]) => at > from - SPAN_ROUNDING && at < to + SPAN_ROUNDING);
      if (flying) assert.ok(low > CLEAR_METRES, `${name} frame ${k}: in the air, the lowest point stands at ${low}`);
      else assert.ok(Math.abs(low) < 1e-9, `${name} frame ${k}: the lowest point stands at ${low}`);
    });
  }
});

const TAKE_OFFS = ['jump', 'run_jump_left', 'run_jump_right'];
const LANDINGS = ['land', 'run_land'];

test('the take-offs leave the ground once into the fall, which stays up, and the landings meet it once', () => {
  assert.deepEqual(posedClip('fall').airborneSimSeconds, [[0, posedClip('fall').periodSimSeconds]]);
  for (const name of TAKE_OFFS) {
    const [from, to] = onlySpan(name);
    assert.equal(to, posedClip(name).durationSimSeconds, `${name} comes down before its end`);
    // Leaving the ground a tenth of a second in reads as an answer to the press; later reads as lag.
    assert.ok(from >= 0.1 - 1e-9 && from <= 0.15 + 1e-9, `${name} leaves the ground ${from} s in`);
  }
  for (const name of LANDINGS) {
    assert.equal(onlySpan(name)[0], 0, `${name} starts on the ground, not in the air`);
    assert.equal(posedClip(name).launchMetresPerSecond, undefined, `${name} states a launch`);
  }
});

/**
 * The frame of clip `name` at Sim second `at`, and its index.
 * @param {string} name
 * @param {number} at
 */
const frameAt = (name, at) => {
  const clip = posedClip(name);
  const k = clip.frames.findIndex((_, i) => isEdge(frameSeconds(clip, i), at));
  const frame = clip.frames[k];
  assert.ok(frame, `${name} has no frame at ${at} s`);
  return { k, frame };
};

test('each take-off launches the hips at the speed they rise over its last frame, speeding up into it', () => {
  for (const name of TAKE_OFFS) {
    const clip = posedClip(name);
    const { k } = frameAt(name, onlySpan(name)[0]);
    const rise = (/** @type {number} */ i) =>
      ((clip.frames[i]?.root[1] ?? NaN) - (clip.frames[i - 1]?.root[1] ?? NaN)) /
      (frameSeconds(clip, i) - frameSeconds(clip, i - 1));
    const launch = clip.launchMetresPerSecond ?? NaN;
    assert.ok(Math.abs(launch - rise(k)) < 1e-4, `${name} launches at ${launch} m/s, its hips rising at ${rise(k)}`);
    // Hips slowing into the take-off would push off from nothing; a figure leaves the ground at its fastest.
    assert.ok(rise(k) > rise(k - 1), `${name}'s hips rise at ${rise(k - 1)} then ${rise(k)} m/s into the take-off`);
  }
});

test('the fall holds its hips at the height the highest take-off or landing on the ground leaves them', () => {
  const heights = posedClip('fall').frames.map(({ root }) => root[1]);
  const [first = NaN] = heights;
  for (const height of heights) assert.ok(Math.abs(height - first) < 1e-9, `the fall's hips ride at ${heights}`);
  // Each clip's frame at the edge of its air stands on the ground, the highest of them at the fall's height: the run
  // jumps' take-off, straight-legged on the toes, sets it.
  const edges = [...TAKE_OFFS, ...LANDINGS].map((name) => {
    const [from, to] = onlySpan(name);
    const { frame } = frameAt(name, from > 0 ? from : to);
    return { name, hips: frame.root[1] };
  });
  const highest = Math.max(...edges.map(({ hips }) => hips));
  assert.ok(
    Math.abs(highest - first) < 1e-9,
    `the fall's hips ride at ${first}, the edges at ${JSON.stringify(edges)}`,
  );
  const setting = edges.filter(({ hips }) => Math.abs(hips - first) < 1e-9).map(({ name }) => name);
  assert.deepEqual(setting, ['run_jump_left', 'run_jump_right']);
});

// A landing whose hips drop further than this in the frame the toes meet the ground reads as the figure falling
// through the frame rather than meeting the ground.
const CONTACT_DROP_METRES = 0.05;

test('each landing meets the ground with the hips near the height they flew at, falling on into the give', () => {
  for (const name of LANDINGS) {
    const clip = posedClip(name);
    const { k, frame } = frameAt(name, onlySpan(name)[1]);
    const [flying, giving] = [clip.frames[k - 1], clip.frames[k + 1]];
    assert.ok(flying && giving, `${name} meets the ground on its first or last frame`);
    const drop = flying.root[1] - frame.root[1];
    assert.ok(drop <= CONTACT_DROP_METRES, `${name}'s hips drop ${drop} m into the frame it meets the ground`);
    // Hips that stop at the ground, or bounce off it, read as the figure landing on a spring rather than its legs.
    assert.ok(
      giving.root[1] < frame.root[1],
      `${name}'s hips rise from ${frame.root[1]} to ${giving.root[1]} m in the frame after it meets the ground`,
    );
  }
});

// A planted foot that slips further than this over a frame reads as skating rather than running.
const PACE_SLIP_METRES = 0.02;

test("the run's jumps and landing keep the planted toes at the run's pace on the ground", () => {
  const { run } = gait.walks;
  assert.ok(run, 'the gait has no run');
  const pace = run.speedMetresPerSecond / gait.framesPerSecond;
  const planted = { run_jump_left: 'ball.L', run_jump_right: 'ball.R', run_land: 'ball.L' };
  for (const [name, toe] of Object.entries(planted)) {
    const clip = posedClip(name);
    const [from, to] = onlySpan(name);
    const grounded = clip.frames.filter((_, k) => {
      const at = frameSeconds(clip, k);
      return from > 0 ? at < from + SPAN_ROUNDING : at > to - SPAN_ROUNDING;
    });
    const tips = grounded.map((frame) => toeTip(frame, toe)[2]);
    tips.slice(1).forEach((tip, k) => {
      const step = (tips[k] ?? NaN) - tip;
      assert.ok(
        Math.abs(step - pace) <= PACE_SLIP_METRES,
        `${name}: ${toe} runs back ${step} m a frame, the run ${pace}`,
      );
    });
  }
});

test('the jump crouches before take-off, the land drops the hips, and each landing gives at the knee', () => {
  const [stand] = posedClip('stand').frames;
  assert.ok(stand, 'the stand has no frame');
  const jump = posedClip('jump');
  const [leaves] = onlySpan('jump');
  const before = jump.frames.filter((_, k) => frameSeconds(jump, k) < leaves);
  const dip = (/** @type {readonly Frame[]} */ frames) =>
    stand.root[1] - Math.min(...frames.map(({ root }) => root[1]));
  // A tenth of a metre is a crouch a player sees at a game's distance; a quiver of the hips is not one.
  assert.ok(dip(before) > 0.1, `the jump's hips drop ${dip(before)} m before it leaves the ground`);
  const land = posedClip('land');
  assert.ok(dip(land.frames) > 0.1, `the land's hips drop ${dip(land.frames)} m`);
  // The knees of the feet that meet the ground: both from the fall to the stand, the left that the run plants.
  const giving = { land: gait.bones.knees, run_land: ['shin.L'] };
  for (const [name, knees] of Object.entries(giving)) {
    const clip = posedClip(name);
    const [, meets] = onlySpan(name);
    const after = clip.frames.filter((_, k) => frameSeconds(clip, k) > meets);
    const { frame: touchdown } = frameAt(name, meets);
    for (const knee of knees) {
      const bend = (/** @type {Frame} */ frame) => frameAngles(rig, frame)[knee]?.[0] ?? 0;
      const deepest = Math.max(...after.map(bend));
      assert.ok(deepest > bend(touchdown) + 5, `${name}: ${knee} bends to ${deepest}° from ${bend(touchdown)}°`);
    }
  }
});

/**
 * The largest difference of any joint's angles among `bones` (every joint if none), in degrees, between two frames,
 * and the joint.
 * @param {Frame} a
 * @param {Frame} b
 * @param {readonly string[]} [bones]
 */
const seam = (a, b, bones) => {
  const [x, y] = [frameAngles(rig, a), frameAngles(rig, b)];
  let worst = { degrees: 0, bone: '' };
  for (const bone of bones ?? new Set([...Object.keys(x), ...Object.keys(y)])) {
    const [p, q] = [x[bone] ?? [0, 0, 0], y[bone] ?? [0, 0, 0]];
    const degrees = Math.max(...p.map((angle, i) => Math.abs(angle - (q[i] ?? 0))));
    if (degrees > worst.degrees) worst = { degrees, bone };
  }
  return worst;
};

/**
 * Frame `frame` of clip `clip`.
 * @param {{ clip: string; frame: number }} of
 */
const frameOf = ({ clip, frame }) => {
  const found = posedClip(clip).frames[frame];
  assert.ok(found, `${clip} has no frame ${frame}`);
  return found;
};

test('a keyed clip starts in the frame it comes from and ends in the frame it goes into', () => {
  for (const name of Object.keys(gait.keyed)) {
    const { frames, from, into } = posedClip(name);
    const ends = [
      ...(from === undefined ? [] : [{ at: 'first', frame: frames[0], other: from }]),
      ...(into === undefined ? [] : [{ at: 'last', frame: frames.at(-1), other: into }]),
    ];
    for (const { at, frame, other } of ends) {
      const theirs = frameOf(other);
      assert.ok(frame, `${name} has no frames`);
      const { degrees, bone } = seam(frame, theirs);
      const named = `${other.clip}[${other.frame}]`;
      assert.ok(degrees < 0.01, `${name}'s ${at} frame is ${degrees}° off ${named} at ${bone}`);
      assert.ok(
        Math.abs(frame.root[1] - theirs.root[1]) < 1e-6,
        `${name}'s ${at} frame stands its hips off ${named}'s`,
      );
    }
  }
});

// Within this a blend over a frame or two hides the handover; past it a limb visibly jumps.
const HANDOVER_DEGREES = 10;

test('a landing taken from any frame of the fall starts within a small turn of every joint', () => {
  const fall = posedClip('fall');
  for (const name of LANDINGS) {
    const [first] = posedClip(name).frames;
    assert.ok(first, `${name} has no frames`);
    fall.frames.forEach((frame, k) => {
      const { degrees, bone } = seam(frame, first);
      assert.ok(degrees < HANDOVER_DEGREES, `${name} entered from fall frame ${k} turns ${bone} ${degrees}°`);
    });
  }
});

// A hand swung faster than this, two turns a second, reads as a snap rather than a swing.
const ARM_DEGREES_PER_SECOND = 600;

test('the keyed clips swing the arms no faster than a swing reads', () => {
  const arms = [...gait.bones.arms, ...gait.bones.elbows];
  for (const name of Object.keys(gait.keyed)) {
    const { frames } = posedClip(name);
    frames.slice(1).forEach((frame, k) => {
      const before = frames[k];
      assert.ok(before, `${name} frame ${k}`);
      const { degrees, bone } = seam(before, frame, arms);
      const speed = degrees * gait.framesPerSecond;
      assert.ok(speed <= ARM_DEGREES_PER_SECOND, `${name} frame ${k + 1}: ${bone} swings at ${speed}°/s`);
    });
  }
});

test("a pose mirrored stands each joint at its counterpart's mirror image, as the run's second half its first", () => {
  const { run } = gait.walks;
  assert.ok(run, 'the gait has no run');
  const [frame, opposite] = [2, 2 + run.frames / 2];
  const mirrored = mirroredAngles(rig, walkAngles(rig, gait, run, frame));
  const theirs = walkAngles(rig, gait, run, opposite);
  assert.deepEqual(Object.keys(mirrored).sort(), Object.keys(theirs).sort());
  for (const [id, angles] of Object.entries(mirrored))
    angles.forEach((angle, i) => assert.ok(Math.abs(angle - (theirs[id]?.[i] ?? NaN)) < 1e-9, `${id} ${angles}`));
  // The mirror holds of the posed figure, not only of the run's angles: a pose twisted and bent sideways stands each
  // joint where its counterpart's mirror image stands, the arm's bones that flex about another axis than the leg's
  // among them.
  /** @type {Record<string, Angles>} */
  const pose = {
    pelvis: [10, 15, 5],
    spine: [5, -10, 8],
    'thigh.L': [40, 10, 6],
    'shin.L': [30, 0, 0],
    'clavicle.L': [8, 6, -10],
    'hand.L': [20, 10, 15],
    'index_01.L': [30, 5, 10],
  };
  const flippedPose = mirroredAngles(rig, pose);
  // Worked by hand from the rig's frames, not from the senses the mirror reads: a leg keeps its flex and turns its
  // twist and sideways bend, while a clavicle, hand or finger, flexing about another axis, turns its flex and twist and
  // keeps its sideways bend. Index_01's twist moves no joint below it, so the positions further on cannot see it.
  /** @type {Record<string, Angles>} */
  const byHand = {
    'thigh.R': [40, -10, -6],
    'clavicle.R': [-8, -6, -10],
    'hand.R': [-20, -10, 15],
    'index_01.R': [-30, -5, 10],
  };
  for (const [id, expected] of Object.entries(byHand))
    expected.forEach((angle, i) => {
      const got = flippedPose[id]?.[i] ?? NaN;
      assert.ok(Math.abs(got - angle) < 1e-9, `${id} mirrored to ${flippedPose[id]}, not ${expected}`);
    });
  const [posed, flipped] = [posedAt(rig, pose), posedAt(rig, flippedPose)];
  const joint = (/** @type {typeof posed} */ figure, /** @type {string} */ id) => {
    const transform = figure.get(id);
    assert.ok(transform, `${id} is not posed`);
    return applyPoint(transform, boneIn(rig, id).head);
  };
  for (const { id } of rig.bones) {
    const [x, y, z] = joint(posed, id);
    const other = joint(flipped, otherSide(rig, id));
    assert.ok(Math.hypot(other[0] + x, other[1] - y, other[2] - z) < 1e-9, `${id} stands at ${[x, y, z]}, ${other}`);
  }
});

test('the idle sways the stand by oscillators on the rig, on Sim seconds', () => {
  const idle = idleClip();
  assert.deepEqual(idle.base, posedClip('stand').frames[0]);
  const bones = new Set(rig.bones.map((bone) => bone.id));
  for (const oscillator of idle.motion) {
    assert.ok(oscillator.periodSimSeconds > 0);
    for (const { bone } of oscillator.bones) assert.ok(bones.has(bone), bone);
  }
});

test("each walk's planted foot runs back at a steady pace, half the stride over its half of the loop", () => {
  for (const name of Object.keys(gait.walks)) {
    const { frames, strideMetres, loop } = posedClip(name);
    assert.equal(loop, true);
    assert.ok(strideMetres !== undefined, `${name} states no stride`);
    const half = frames.length / 2;
    gait.bones.feet.forEach((foot, side) => {
      // The left foot plants at the loop's start, the right half a loop on.
      const planted = Array.from({ length: half + 1 }, (_, k) => ankle(frames, k + side * half, foot));
      const [start] = planted;
      assert.ok(start, `${name} ${foot} is never planted`);
      const step = strideMetres / 2 / half;
      planted.slice(1).forEach((at, k) => {
        const before = planted[k];
        assert.ok(before, `${name} ${foot} frame ${k}`);
        const moved = before[2] - at[2];
        assert.ok(Math.abs(moved - step) < 1e-5, `${name} ${foot} frame ${k}: moved ${moved} m, a steady step ${step}`);
        assert.ok(Math.abs(at[0] - start[0]) < 1e-6, `${name} ${foot}: drifts sideways`);
      });
    });
  }
});

test('each walk loop closes: the pose a loop on is the first', () => {
  for (const walk of Object.values(gait.walks))
    assert.deepEqual(
      Object.entries(gaitAngles(rig, gait, walk, 2 * Math.PI)).map(([id, turn]) => [id, turn.map((a) => a.toFixed(6))]),
      Object.entries(gaitAngles(rig, gait, walk, 0)).map(([id, turn]) => [id, turn.map((a) => a.toFixed(6))]),
    );
});

test("a lean is taken at the hips first, so the run's back swing stays within the hip's extension", () => {
  const { run } = gait.walks;
  assert.ok(run, 'the gait has no run');
  const { pelvis, spine, 'thigh.L': thigh } = gaitAngles(rig, gait, run, Math.PI);
  assert.ok(pelvis && spine && thigh, 'the run leaves the pelvis, spine or thigh unturned');
  assert.equal(pelvis[0], run.leanDeg);
  assert.equal(spine[0], 0);
  const [extension] = boneIn(rig, 'thigh.L').limits.flex;
  assert.ok(thigh[0] >= extension - 1e-9, `thigh.L flexes ${thigh[0]}`);
});

test("each doll's rig is written at its record's path, the player's with the site of each of its models", () => {
  const { files, dolls } = exportDollRigs(built, manifest, repo);
  assert.deepEqual(files, ['skelly.body/motions/doll.rig.json', 'skelly.body/dolls/ual.rig.json']);
  assert.deepEqual(dolls, [
    {
      id: 'player',
      pack: 'skelly.body',
      rig: 'motions/doll.rig.json',
      models: {
        bust: 'player_bust',
        arm: 'player_arm',
        leg: 'player_leg',
        clavicle: 'player_clavicle',
        thumb: 'player_thumb',
      },
    },
    {
      id: 'ual',
      pack: 'skelly.body',
      rig: 'dolls/ual.rig.json',
      models: { bust: 'ual_bust', arm: 'ual_arm', leg: 'ual_leg', thumb: 'ual_thumb' },
    },
  ]);
  const [file] = files;
  assert.ok(file, 'no rig file written');
  /** @type {{ id: string; doll: readonly { model: string }[] }} */
  const written = JSON.parse(readFileSync(join(built, file), 'utf8'));
  assert.equal(written.id, rig.id);
  assert.deepEqual(
    written.doll.map(({ model }) => model),
    [
      'player_bust',
      'player_arm',
      'player_arm',
      'player_leg',
      'player_leg',
      'player_clavicle',
      'player_clavicle',
      'player_thumb',
      'player_thumb',
    ],
  );
});

test('the export writes the clips beside the rig, naming its revision, and the motions entry for the manifest', () => {
  const { files, motions } = exportLocomotion(built, manifest, repo);
  assert.deepEqual(motions, [
    {
      id: 'doll_locomotion',
      pack: 'skelly.body',
      rig: 'motions/doll.rig.json',
      path: 'motions/doll.locomotion.json',
    },
  ]);
  assert.deepEqual(files, ['skelly.body/motions/doll.locomotion.json']);
  const [file] = files;
  assert.ok(file, 'no clips file written');
  /** @type {{ rig: unknown; clips: Record<string, { frames?: readonly Frame[]; base?: Frame }> }} */
  const written = JSON.parse(readFileSync(join(built, file), 'utf8'));
  assert.deepEqual(written.rig, { id: rig.id, revision: rig.revision });
  assert.deepEqual(Object.keys(written.clips).sort(), Object.keys(clips).sort());
  assertUnitRotations(written.clips);
});
