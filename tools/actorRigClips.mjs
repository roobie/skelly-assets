// @ts-check
// Each of an actor's clips as one timed run of whole poses, for a player that knows nothing of clip kinds: the
// rigged GLB (tools/actorRig.mjs) keys its animations on them. A clip that is played over another pose (an overlay,
// joint deltas) or that runs on a live clock (an idle's motion) is composed here as tools/actorCompose.mjs composes
// it, over one stated base and with one stated side and speed, since a file of fixed keys can hold only one choice.
/** @import { Clip, Frame } from '../site/clipFrames.mjs' */
/** @import { FileBody, JointDeltaClip, OverlayClip } from './actorCompose.mjs' */
/** @import { Clips } from './actorFrame.mjs' */
/** @import { Pose } from './packages/mobgen/src/core/pose.ts' */
/** @import { IdleOscillator } from './packages/mobgen/src/mob/idle.ts' */
/** @import { MobRow } from './layout.mjs' */

import { slerp } from '../site/clipFrames.mjs';
import { applyJointDelta, applyMotion, applyOverlay, clipSpanSeconds, decodeFrame } from './actorCompose.mjs';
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
 * @property {Record<string, unknown>} extras
 */

/** @typedef {Pick<MobRow, 'idle' | 'walk_speed'>} RigRow */

// A composed clip's side: the side a hit lands on, or a swing leads with, which mirrors its z angles.
const SIDE = 1;
// A composed clip is keyed densely enough that keys read in a straight line between them stray from the live
// composition by at most this many degrees at any joint, and the root by at most this many metres.
const TOLERANCE_DEG = 0.25;
const ROOT_TOLERANCE_METRES = 0.001;
// How many times a gap between keys may be halved to meet the tolerance, which a composition that jumps never does.
const REFINE_DEPTH = 6;
// An idle's motion is keyed over the whole time its oscillators take to all come round together.
const MOTION_LOOP_LIMIT_SECONDS = 600;

/**
 * @param {Readonly<Record<string, unknown>>} node
 * @returns {node is Readonly<Record<string, unknown>> & { kind: string }}
 */
const isKinded = (node) => typeof node.kind === 'string';
/**
 * @param {Readonly<Record<string, unknown>>} node
 * @returns {node is { base: Frame; motion: readonly IdleOscillator[] }}
 */
const isMotion = (node) => node.base !== undefined && Array.isArray(node.motion);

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
 * Key times through `span` for `count` evenly placed frames, with a loop's closing key.
 * @param {number} count
 * @param {number} span
 * @param {boolean} loop
 */
const evenTimes = (count, span, loop) =>
  count === 1
    ? [0]
    : Array.from({ length: loop ? count + 1 : count }, (_, k) => (span * k) / (loop ? count : count - 1));

/**
 * A stride's speed: the clip's own, or the row's walk speed.
 * @param {Readonly<Record<string, unknown>>} clip
 * @param {RigRow} row
 */
const strideSpeed = (clip, row) =>
  typeof clip.speedMetresPerSecond === 'number' ? clip.speedMetresPerSecond : row.walk_speed;

/**
 * The seconds a loop takes: its strides' at their speed, or its stated period.
 * @param {Readonly<Record<string, unknown>>} clip
 * @param {RigRow} row
 */
function loopSeconds(clip, row) {
  const { strideMetres, cycles = 1, periodSimSeconds } = clip;
  if (typeof strideMetres === 'number' && typeof cycles === 'number')
    return (strideMetres * cycles) / strideSpeed(clip, row);
  if (typeof periodSimSeconds === 'number') return periodSimSeconds;
  throw new Error('a loop needs a stride or a period');
}

/** @param {Pick<Clip, 'frames'>} clip */
const firstFrame = (clip) => {
  const frame = clip.frames[0];
  if (frame === undefined) throw new Error('a clip has no frames');
  return frame;
};

/**
 * Whether the timeline runs round: an idle's motion, a gait, or a loop of more than one frame.
 * @param {Readonly<Record<string, unknown>>} node
 */
const isLooped = (node) =>
  isMotion(node) ||
  node.cursor === 'gaitPhase' ||
  (node.loop === true && Array.isArray(node.frames) && node.frames.length > 1);

/**
 * The shortest time after which every period has come round a whole number of times.
 * @param {readonly number[]} periods
 */
export function commonPeriod(periods) {
  const longest = Math.max(...periods);
  for (let turns = 1; turns * longest <= MOTION_LOOP_LIMIT_SECONDS; turns++) {
    const span = turns * longest;
    if (periods.every((period) => Math.abs(span / period - Math.round(span / period)) < 1e-9 * (span / period)))
      return span;
  }
  throw new Error(`idle periods ${periods.join(', ')} come round together only after ${MOTION_LOOP_LIMIT_SECONDS} s`);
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
 * Whether the pose halfway between keys `a` and `b`, read in a straight line, strays from `mid` beyond the tolerance.
 * @param {Frame} a
 * @param {Frame} b
 * @param {Frame} mid
 */
function strays(a, b, mid) {
  const root = mid.root.map((x, i) => x - ((a.root[i] ?? 0) + (b.root[i] ?? 0)) / 2);
  if (Math.hypot(...root) > ROOT_TOLERANCE_METRES) return true;
  return Object.entries(mid.rotations).some(([id, q]) => {
    const line = slerp(a.rotations[id] ?? IDENTITY_Q, b.rotations[id] ?? IDENTITY_Q, 0.5);
    const cos = Math.min(1, Math.abs(line.reduce((dot, x, i) => dot + x * (q[i] ?? 0), 0)));
    return (2 * Math.acos(cos) * 180) / Math.PI > TOLERANCE_DEG;
  });
}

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
    const time = (a.time + b.time) / 2;
    const mid = { time, frame: frameAt(time) };
    if (depth >= REFINE_DEPTH || !strays(a.frame, b.frame, mid.frame)) return;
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
  if (isKinded(idle))
    return {
      name: `${stance}/idle`,
      pose: decodeFrame(firstFrame(/** @type {Clip} */ (/** @type {unknown} */ (idle)))),
    };
  const chosen = /** @type {Readonly<Record<string, unknown>> | undefined} */ (idle[row.idle]);
  if (chosen === undefined || !isMotion(chosen)) throw new Error(`${stance} has no idle ${row.idle}`);
  return { name: `${stance}/idle/${row.idle}`, pose: decodeFrame(chosen.base) };
}

/**
 * A pose clip's own frames at their times. Frames placed or eased by the clip are refused, since no clip has them
 * and keys between them would need resampling.
 * @param {Clip & Readonly<Record<string, unknown>>} clip
 * @param {RigRow} row
 */
function poseTimeline(clip, row) {
  if (clip.keyPhases !== undefined || clip.easing !== undefined)
    throw new Error('a pose clip with key phases or easing cannot be keyed evenly');
  const loop = Boolean(clip.loop);
  const span = clip.frames.length === 1 ? 0 : loop ? loopSeconds(clip, row) : clipSpanSeconds(clip);
  const frames = loop && clip.frames.length > 1 ? [...clip.frames, firstFrame(clip)] : clip.frames;
  const fields = [...new Set(frames.flatMap((frame) => Object.keys(frame)))].filter(
    (key) => key !== 'root' && key !== 'rotations',
  );
  return {
    times: evenTimes(clip.frames.length, span, loop),
    frames: frames.map(({ root, rotations }) => ({ root, rotations })),
    baked: {
      ...(typeof clip.strideMetres === 'number' && loop ? { walkSpeed: strideSpeed(clip, row) } : {}),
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
 * @param {{ base: Frame; motion: readonly IdleOscillator[] }} idle
 * @param {number} seed
 */
function motionTimeline(idle, seed) {
  const span = commonPeriod(idle.motion.map((oscillator) => oscillator.periodSimSeconds));
  const count = Math.ceil(span / motionStep(idle.motion));
  const base = decodeFrame(idle.base);
  const times = evenTimes(count, span, true);
  const frames = times.map((time, k) => frameOf(applyMotion(base, idle.motion, k === count ? 0 : time, seed)));
  return { times, frames, baked: { seed, toleranceDeg: TOLERANCE_DEG } };
}

/**
 * An overlay over the stance's base, at its own frames' times.
 * @param {FileBody} body
 * @param {OverlayClip} clip
 * @param {string} stance
 * @param {{ name: string; pose: Pose }} base
 */
function overlayTimeline(body, clip, stance, base) {
  return {
    ...refinedKeys(evenTimes(clip.frames.length, clip.durationSimSeconds, false), (time) =>
      frameOf(applyOverlay(body, base.pose, clip, time, SIDE, stance)),
    ),
    baked: { base: base.name, side: SIDE, toleranceDeg: TOLERANCE_DEG },
  };
}

/**
 * Joint deltas over the stance's base at their own frames' places: a gait's through its stride at the row's walk
 * speed, which also weights it, and a timed or progress clip's through its seconds, one where it states none.
 * @param {FileBody} body
 * @param {JointDeltaClip & { loop?: boolean }} clip
 * @param {{ name: string; pose: Pose }} base
 * @param {RigRow} row
 */
function jointDeltaTimeline(body, clip, base, row) {
  const loop = clip.cursor === 'gaitPhase';
  const span = loop ? loopSeconds(clip, row) : (clip.durationSimSeconds ?? 1);
  const live = { speed: row.walk_speed, side: SIDE };
  return {
    ...refinedKeys(evenTimes(clip.frames.length, span, loop), (time) =>
      frameOf(applyJointDelta(body, base.pose, clip, loop ? (2 * Math.PI * time) / span : time, live)),
    ),
    baked: { base: base.name, side: SIDE, walkSpeed: row.walk_speed, toleranceDeg: TOLERANCE_DEG },
  };
}

/**
 * Every clip of the actor as a timeline, named by its path through the clips file.
 * @param {FileBody & { seed: number }} body
 * @param {Clips} clips
 * @param {RigRow} row
 * @returns {Timeline[]}
 */
export function rigTimelines(body, clips, row) {
  /** @type {Timeline[]} */
  const timelines = [];
  for (const [stance, set] of Object.entries(
    /** @type {Readonly<Record<string, Readonly<Record<string, unknown>>>>} */ (clips),
  )) {
    /** @type {{ name: string; pose: Pose } | undefined} */
    let base;
    const baseOf = () => {
      base ??= stanceBase(set, stance, row);
      return base;
    };
    /**
     * @param {Readonly<Record<string, unknown>>} node
     * @param {string} name
     */
    const visit = (node, name) => {
      if (!isKinded(node) && !isMotion(node)) {
        for (const [key, child] of Object.entries(node))
          visit(/** @type {Readonly<Record<string, unknown>>} */ (child), `${name}/${key}`);
        return;
      }
      const { baked, ...keys } = timelineOf(node);
      timelines.push({ name, ...keys, extras: { clip: clipFacts(node), baked: { loop: isLooped(node), ...baked } } });
    };
    /** @param {Readonly<Record<string, unknown>>} node */
    const timelineOf = (node) => {
      if (isMotion(node)) return motionTimeline(node, body.seed);
      switch (node.kind) {
        case 'pose':
          return poseTimeline(/** @type {Clip & Readonly<Record<string, unknown>>} */ (node), row);
        case 'overlay':
          return overlayTimeline(body, /** @type {OverlayClip} */ (/** @type {unknown} */ (node)), stance, baseOf());
        case 'jointDelta':
          return jointDeltaTimeline(body, /** @type {JointDeltaClip} */ (/** @type {unknown} */ (node)), baseOf(), row);
        default:
          throw new Error(`${node.kind} is no clip kind a rig can key`);
      }
    };
    visit(set, stance);
  }
  return timelines;
}
