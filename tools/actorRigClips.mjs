// @ts-check
// Each of an actor's clips as one timed run of whole poses, for a player that knows nothing of clip kinds: the
// rigged GLB (tools/actorRig.mjs) keys its animations on them. A clip that is played over another pose (an overlay,
// joint deltas) or that runs on a live clock (an idle's motion) is composed here as tools/actorCompose.mjs composes
// it, over one stated base and with one stated side and speed, since a file of fixed keys can hold only one choice.
/** @import { Clip, Frame } from '../site/clipFrames.mjs' */
/** @import { FileBody, JointDeltaClip, OverlayClip, SeededBody } from './actorCompose.mjs' */
/** @import { Clips } from './actorFrame.mjs' */
/** @import { Pose } from './packages/mobgen/src/core/pose.ts' */
/** @import { IdleOscillator } from './packages/mobgen/src/mob/idle.ts' */
/** @import { MobRow } from './layout.mjs' */
/** @import { InferOutput } from 'valibot' */

import { array, boolean, number, optional, record, strictObject, string, unknown } from 'valibot';
import { clipEntries, cursorSpan, isClipNode, isMotionClip, requirePlaySeconds, slerp } from '../site/clipFrames.mjs';
import { applyJointDelta, applyMotion, applyOverlay, decodeFrame } from './actorCompose.mjs';
import { mat3ToQuat } from './packages/mobgen/src/core/math.ts';

/** @type {readonly [number, number, number, number]} */
const IDENTITY_Q = [0, 0, 0, 1];

/**
 * A clip as timed keys: the pose at each time, in seconds from its start, with what the bake chose to compose it.
 * A loop's last key is its first again, one span on.
 * @typedef {object} Timeline
 * @property {string} name the clip's path through the clips file, its keys joined by `/`
 * @property {readonly number[]} times
 * @property {readonly Frame[]} frames
 * @property {TimelineExtras} extras
 */

/**
 * What a timeline states beside its keys, which the rigged GLB carries as its animation's extras: the clip's own
 * facts, and what the bake chose to compose it (`base`, the path of the clip a composed clip runs over; `frameFields`,
 * each per-frame field a pose clip carries beside its root and rotations, one value for each key). A reader of a GLB
 * parses them with this schema.
 */
export const TimelineExtrasSchema = strictObject({
  clip: record(string(), unknown()),
  baked: strictObject({
    loop: boolean(),
    durationSeconds: number(),
    seed: optional(number()),
    base: optional(string()),
    side: optional(number()),
    walkSpeed: optional(number()),
    toleranceDeg: optional(number()),
    rootToleranceMetres: optional(number()),
    frameFields: optional(record(string(), array(unknown()))),
  }),
});
/** @typedef {InferOutput<typeof TimelineExtrasSchema>} TimelineExtras */

/** @typedef {Pick<MobRow, 'idle' | 'walk_speed'>} RigRow */

// A composed clip's side: the side a hit lands on, or a swing leads with, which mirrors its z angles.
const SIDE = 1;
// A composed clip is keyed densely enough that keys read in a straight line between them stray from the live
// composition by at most this many degrees at any joint, and the root by at most this many metres.
const TOLERANCE_DEG = 0.25;
const ROOT_TOLERANCE_METRES = 0.001;
// A clip of one frame holds it this long: any time serves a pose that never changes, but a player plays an animation
// only over time, and raylib 5.5 holds a joint at rest unless its keys span some.
const STILL_SECONDS = 1;
// What a timeline keyed by refinedKeys states it keeps to.
const REFINED = { toleranceDeg: TOLERANCE_DEG, rootToleranceMetres: ROOT_TOLERANCE_METRES };
// How many parts a gap between keys is judged at the ends of, and the share of the tolerance each end is held to
// (see strays).
const GAP_PARTS = 8;
const JUDGED_SHARE = 0.5;
// How many times a gap between keys may be halved to meet the tolerance. A composition that only bends meets it long
// before; one that jumps never does, and would otherwise be halved without end.
const REFINE_DEPTH = 16;
// An idle's motion is keyed over the whole time its oscillators take to all come round together, which may be no
// longer than this. A player that resamples at a fixed rate holds a pose per frame of the whole loop, and the idles'
// periods (tools/packages/mobgen/src/mob/idle.ts) are chosen to meet here; periods that stop meeting within it fail
// the build rather than make every mob's idles that much longer.
const IDLE_LOOP_LIMIT_SECONDS = 30;

/** @typedef {{ base: Frame; motion: readonly IdleOscillator[] }} MotionClip */

/**
 * What a clip states beside its frames, as the clips file has it.
 * @param {Readonly<Record<string, unknown>>} clip
 */
const clipFacts = (clip) =>
  Object.fromEntries(Object.entries(clip).filter(([key]) => !['frames', 'base', 'motion'].includes(key)));

/**
 * @param {Pose} pose
 * @returns {Frame}
 */
const frameOf = (pose) => ({
  root: [...pose.root],
  rotations: Object.fromEntries(Object.entries(pose.rotations).map(([id, r]) => [id, mat3ToQuat(r)])),
});

/**
 * Key times through `span` for `count` evenly placed frames, with a loop's closing key. A clip that does not loop
 * needs two frames to run through any time.
 * @param {number} count
 * @param {number} span
 * @param {boolean} loop
 */
function evenTimes(count, span, loop) {
  if (count < (loop ? 1 : 2)) throw new Error(`a clip of ${count} frames cannot run over ${span} s`);
  return Array.from({ length: loop ? count + 1 : count }, (_, k) => (span * k) / (loop ? count : count - 1));
}

/** @param {Pick<Clip, 'frames'>} clip */
const firstFrame = (clip) => {
  const frame = clip.frames[0];
  if (frame === undefined) throw new Error('a clip has no frames');
  return frame;
};

/**
 * The pose a clip rests in: an idle's motion its base, any other clip its first frame.
 * @param {Readonly<Record<string, unknown>>} clip
 */
const restPose = (clip) =>
  decodeFrame(isMotionClip(clip) ? clip.base : firstFrame(/** @type {Clip} */ (/** @type {unknown} */ (clip))));

/**
 * The shortest time after which every period has come round a whole number of times.
 * @param {readonly number[]} periods
 */
function commonPeriod(periods) {
  const longest = Math.max(...periods);
  for (let turns = 1; turns * longest <= IDLE_LOOP_LIMIT_SECONDS * (1 + 1e-9); turns++) {
    const span = turns * longest;
    if (periods.every((period) => Math.abs(span / period - Math.round(span / period)) < 1e-9 * (span / period)))
      return span;
  }
  throw new Error(`idle periods ${periods.join(', ')} do not come round together within ${IDLE_LOOP_LIMIT_SECONDS} s`);
}

/**
 * Keys `step` seconds apart bound the straight-line error of a sine of amplitude A and angular rate ω by
 * step² A ω² / 8; a bone turned by several oscillators strays by at most the sum of theirs.
 * @param {readonly IdleOscillator[]} motion
 */
function motionStep(motion) {
  /** @type {Map<string, number>} */
  const curvature = new Map();
  for (const { periodSimSeconds, amplitudeDeg, bones } of motion) {
    const rate = (2 * Math.PI) / periodSimSeconds;
    for (const { bone, scale } of bones)
      curvature.set(bone, (curvature.get(bone) ?? 0) + Math.abs(amplitudeDeg * scale) * rate * rate);
  }
  return Math.sqrt((8 * TOLERANCE_DEG) / Math.max(...curvature.values()));
}

/**
 * Whether keys `a` and `b`, read in a straight line, stray beyond the tolerance from the composition's `pose` a
 * fraction `w` of the way between them.
 * @param {Frame} a
 * @param {Frame} b
 * @param {number} w
 * @param {Frame} pose
 */
function straysAt(a, b, w, pose) {
  const root = pose.root.map((x, i) => x - ((a.root[i] ?? 0) + ((b.root[i] ?? 0) - (a.root[i] ?? 0)) * w));
  if (Math.hypot(...root) > ROOT_TOLERANCE_METRES * JUDGED_SHARE) return true;
  return Object.entries(pose.rotations).some(([id, q]) => {
    const line = slerp(a.rotations[id] ?? IDENTITY_Q, b.rotations[id] ?? IDENTITY_Q, w);
    const cos = Math.min(1, Math.abs(line.reduce((dot, x, i) => dot + x * (q[i] ?? 0), 0)));
    return (2 * Math.acos(cos) * 180) / Math.PI > TOLERANCE_DEG * JUDGED_SHARE;
  });
}

/**
 * Whether keys `a` and `b`, read in a straight line, may stray beyond the tolerance anywhere between them, as judged
 * at the ends of each of the gap's GAP_PARTS. No one point of a gap bounds the rest: a root lifted by whatever touches
 * the ground bends one way and back within a gap, its middle near the line while its quarters stray. Nor do the ends
 * of the parts bound what lies between them, where a hand coming down turns the root sharply, so each end is held to
 * a share of the tolerance and the rest is kept for the turns between. Each gap that strays is halved and judged
 * again, so the composition is judged ever more finely where it bends.
 * @param {{ time: number; frame: Frame }} a
 * @param {{ time: number; frame: Frame }} b
 * @param {readonly { time: number; frame: Frame }[]} inside the poses at the parts' inner ends
 */
const strays = (a, b, inside) => inside.some(({ frame }, k) => straysAt(a.frame, b.frame, (k + 1) / GAP_PARTS, frame));

/**
 * Keys at `times` and, wherever keys read in a straight line would stray from `frameAt` beyond the tolerance, keys
 * halfway between, until none does.
 * @param {readonly number[]} times
 * @param {(time: number) => Frame} frameAt
 */
function refinedKeys(times, frameAt) {
  const keys = times.map((time) => ({ time, frame: frameAt(time) }));
  /** @type {{ time: number; frame: Frame }[]} */
  const refined = [];
  /**
   * @param {{ time: number; frame: Frame }} a
   * @param {{ time: number; frame: Frame }} b
   * @param {number} depth
   */
  const fill = (a, b, depth) => {
    /** @param {number} k */
    const partEnd = (k) => {
      const time = a.time + ((b.time - a.time) * k) / GAP_PARTS;
      return { time, frame: frameAt(time) };
    };
    const mid = partEnd(GAP_PARTS / 2);
    const inside = Array.from({ length: GAP_PARTS - 1 }, (_, k) => (k + 1 === GAP_PARTS / 2 ? mid : partEnd(k + 1)));
    if (!strays(a, b, inside)) return;
    if (depth >= REFINE_DEPTH)
      throw new Error(`a composition jumps between ${a.time} s and ${b.time} s, where no keys can follow it`);
    fill(a, mid, depth + 1);
    refined.push(mid);
    fill(mid, b, depth + 1);
  };
  keys.forEach((key, k) => {
    const before = keys[k - 1];
    if (before) fill(before, key, 0);
    refined.push(key);
  });
  return { times: refined.map((key) => key.time), frames: refined.map((key) => key.frame) };
}

/**
 * The pose a stance's overlays and joint deltas are composed over: its idle standing still, the row's idle where
 * the stance has several.
 * @param {Readonly<Record<string, unknown>>} set
 * @param {string} stance
 * @param {RigRow} row
 * @returns {{ name: string; pose: Pose }}
 */
function stanceBase(set, stance, row) {
  const idle = /** @type {Readonly<Record<string, unknown>> | undefined} */ (set.idle);
  if (idle === undefined) throw new Error(`${stance} has no idle to compose its clips over`);
  if (isClipNode(idle)) return { name: `${stance}/idle`, pose: restPose(idle) };
  const chosen = /** @type {Readonly<Record<string, unknown>> | undefined} */ (idle[row.idle]);
  if (chosen === undefined || !isClipNode(chosen)) throw new Error(`${stance} has no idle ${row.idle}`);
  return { name: `${stance}/idle/${row.idle}`, pose: restPose(chosen) };
}

/**
 * A pose clip's own frames at their times. Frames placed or eased by the clip are refused, since no clip has them
 * and keys between them would need resampling. A clip of one frame is held still, whatever span it states.
 * @param {Clip & Readonly<Record<string, unknown>>} clip
 * @param {RigRow} row
 */
function poseTimeline(clip, row) {
  if (clip.keyPhases !== undefined || clip.easing !== undefined)
    throw new Error('a pose clip with key phases or easing cannot be keyed evenly');
  const still = clip.frames.length === 1;
  const loop = Boolean(clip.loop) && !still;
  const frames = loop || still ? [...clip.frames, firstFrame(clip)] : clip.frames;
  const fields = [...new Set(frames.flatMap((frame) => Object.keys(frame)))].filter(
    (key) => key !== 'root' && key !== 'rotations',
  );
  return {
    times: still
      ? [0, STILL_SECONDS]
      : evenTimes(clip.frames.length, requirePlaySeconds(clip, row.walk_speed, 'a pose clip'), loop),
    frames: frames.map(({ root, rotations }) => ({ root, rotations })),
    loop,
    baked: {
      ...(clip.strideMetres !== undefined && loop ? { walkSpeed: clip.speedMetresPerSecond ?? row.walk_speed } : {}),
      ...(fields.length > 0
        ? {
            frameFields: Object.fromEntries(
              fields.map((field) => [
                field,
                frames.map((frame) => /** @type {Record<string, unknown>} */ (frame)[field]),
              ]),
            ),
          }
        : {}),
    },
  };
}

/**
 * An idle's motion over the time its oscillators take to come round together.
 * @param {MotionClip} idle
 * @param {number} seed
 */
function motionTimeline(idle, seed) {
  const span = commonPeriod(idle.motion.map((oscillator) => oscillator.periodSimSeconds));
  const count = Math.ceil(span / motionStep(idle.motion));
  const base = decodeFrame(idle.base);
  const times = evenTimes(count, span, true);
  const frames = times.map((time, k) => frameOf(applyMotion(base, idle.motion, k === count ? 0 : time, seed)));
  return { times, frames, loop: true, baked: { seed, toleranceDeg: TOLERANCE_DEG } };
}

/**
 * An overlay over the stance's base, at its own frames' times. An overlay runs once over its duration, so one that
 * loops is refused rather than keyed as if it did not.
 * @param {FileBody} body
 * @param {OverlayClip & { loop?: boolean }} clip
 * @param {string} stance
 * @param {{ name: string; pose: Pose }} base
 */
function overlayTimeline(body, clip, stance, base) {
  if (clip.loop) throw new Error('an overlay cannot loop');
  return {
    ...refinedKeys(evenTimes(clip.frames.length, clip.durationSimSeconds, false), (time) =>
      frameOf(applyOverlay(body, base.pose, clip, time, SIDE, stance)),
    ),
    loop: false,
    baked: { base: base.name, side: SIDE, ...REFINED },
  };
}

/**
 * Joint deltas over the stance's base at their own frames' places: a gait's through its stride at the row's walk
 * speed, which also weights it, a timed clip's through its seconds, and a progress clip's through its progress taken
 * as seconds. A clip loops as any clip does, by its `loop`, and only a gait's cursor runs round to meet it.
 * @param {FileBody} body
 * @param {JointDeltaClip & { loop?: boolean }} clip
 * @param {{ name: string; pose: Pose }} base
 * @param {RigRow} row
 */
function jointDeltaTimeline(body, clip, base, row) {
  const loop = Boolean(clip.loop);
  if (loop !== (clip.cursor === 'gaitPhase'))
    throw new Error(`a ${clip.cursor} cursor cannot run a clip whose loop is ${loop}`);
  const span = loop ? requirePlaySeconds(clip, row.walk_speed, 'a gait clip') : cursorSpan(clip);
  const live = { speed: row.walk_speed, side: SIDE };
  return {
    ...refinedKeys(evenTimes(clip.frames.length, span, loop), (time) =>
      frameOf(applyJointDelta(body, base.pose, clip, loop ? (2 * Math.PI * time) / span : time, live)),
    ),
    loop,
    baked: { base: base.name, side: SIDE, walkSpeed: row.walk_speed, ...REFINED },
  };
}

/**
 * Every clip of the actor as a timeline, named by its path through the clips file.
 * @param {SeededBody} body
 * @param {Clips} clips
 * @param {RigRow} row
 * @returns {Timeline[]}
 */
export function rigTimelines(body, clips, row) {
  const sets = /** @type {Readonly<Record<string, Readonly<Record<string, unknown>>>>} */ (clips);
  /** @type {Map<string, { name: string; pose: Pose }>} */
  const bases = new Map();
  /** @param {string} stance */
  const baseOf = (stance) => {
    const known = bases.get(stance);
    if (known) return known;
    const base = stanceBase(sets[stance] ?? {}, stance, row);
    bases.set(stance, base);
    return base;
  };
  /**
   * @param {Readonly<Record<string, unknown>>} node
   * @param {string} stance
   */
  const timelineOf = (node, stance) => {
    if (isMotionClip(node)) return motionTimeline(/** @type {MotionClip} */ (node), body.seed);
    switch (node.kind) {
      case 'pose':
        return poseTimeline(/** @type {Clip & Readonly<Record<string, unknown>>} */ (node), row);
      case 'overlay':
        return overlayTimeline(
          body,
          /** @type {OverlayClip} */ (/** @type {unknown} */ (node)),
          stance,
          baseOf(stance),
        );
      case 'jointDelta':
        return jointDeltaTimeline(
          body,
          /** @type {JointDeltaClip} */ (/** @type {unknown} */ (node)),
          baseOf(stance),
          row,
        );
      default:
        throw new Error(`${node.kind} is no clip kind a rig can key`);
    }
  };
  return [...clipEntries(sets)].map(([path, node]) => {
    const name = path.join('/');
    /** @type {ReturnType<typeof timelineOf>} */
    let timeline;
    try {
      timeline = timelineOf(node, path[0] ?? '');
    } catch (error) {
      throw new Error(`${name}: ${error instanceof Error ? error.message : error}`, { cause: error });
    }
    const { baked, loop, ...keys } = timeline;
    const durationSeconds = keys.times.at(-1);
    // Every timeline keys at least two times, so this only narrows the type.
    if (durationSeconds === undefined) throw new Error(`${name} has no keys`);
    return {
      name,
      ...keys,
      extras: { clip: clipFacts(node), baked: { loop, durationSeconds, ...baked } },
    };
  });
}
