// Clip frames, as a clip stores them: sampling a clip and decoding a frame into matrices. Loaded as is by the browser
// and by Node, because the browser cannot reach tools/actorCompose.mjs (mobgen TypeScript, Jsonnet source). That
// module re-exports it. Nothing here imports three.js, so the decode path stays free of the renderer.
/** @import { Vec3 } from '../tools/packages/construct/src/foundation/math.ts' */
/** @import { Quat } from './kinematics.mjs' */
/** @import { Pose } from '../tools/packages/mobgen/src/core/pose.ts' */
import { quatToMat3 } from './kinematics.mjs';

/** @typedef {{ root: Vec3; rotations: Readonly<Record<string, Quat>> }} Frame A pose as a clip stores it. */
/** @typedef {(w: number) => number} Easing */
/** What a clip's cursor counts along: the gait's phase, a clock, or the game's own measure of progress. */
export const CLIP_CURSORS = /** @type {const} */ (['gaitPhase', 'time', 'progress']);
/** The numbers a clip states its span, period or pace in. */
export const CLIP_SPANS = /** @type {const} */ ([
  'durationSimSeconds',
  'durationRealSeconds',
  'periodSimSeconds',
  'strideMetres',
  'cycles',
  'speedMetresPerSecond',
]);
/**
 * @typedef {object} ClipTimings
 * @property {boolean} [loop]
 * @property {(typeof CLIP_CURSORS)[number]} [cursor]
 * @property {readonly number[]} [keyPhases]
 * @property {string | readonly string[]} [easing]
 */
/** @typedef {{ [Key in (typeof CLIP_SPANS)[number]]?: number }} ClipSpans */
/** @typedef {ClipTimings & ClipSpans & { frames: readonly Frame[] }} Clip */

/**
 * A finite clip carries exactly one span key, named for the clock its caller samples it on; never guess.
 * @param {Pick<Clip, 'durationSimSeconds' | 'durationRealSeconds'>} clip
 */
export function clipSpanSeconds(clip) {
  const span = clip.durationSimSeconds ?? clip.durationRealSeconds;
  if (span === undefined || (clip.durationSimSeconds !== undefined && clip.durationRealSeconds !== undefined)) {
    throw new RangeError('finite clip must carry exactly one of durationSimSeconds or durationRealSeconds');
  }
  return span;
}

/**
 * What a finite clip's cursor runs over to its end: a progress clip's is its whole progress, 1, since the game moves
 * it on by a measure of its own and no clock; any other's is its span.
 * @param {Pick<Clip, 'cursor' | 'durationSimSeconds' | 'durationRealSeconds'>} clip
 */
export function cursorSpan(clip) {
  if (clip.cursor !== 'progress') return clipSpanSeconds(clip);
  if (clip.durationSimSeconds !== undefined || clip.durationRealSeconds !== undefined)
    throw new RangeError('a progress clip runs by its progress, not over seconds');
  return 1;
}

/**
 * The seconds a clip plays over once: a walk by its strides at the pace it was drawn for, or else at `walkSpeed`, any
 * other loop by its period, a finite clip by its cursor's span, its progress taken as seconds. A loop that states
 * neither has none, and a finite clip of one frame none to play, as its cursor never moves it.
 * @param {Omit<Clip, 'frames'> & { frames: readonly unknown[] }} clip
 * @param {number} walkSpeed
 * @returns {number | undefined}
 */
export function clipPlaySeconds(clip, walkSpeed) {
  if (!clip.loop) return clip.frames.length === 1 ? 0 : cursorSpan(clip);
  if (clip.strideMetres !== undefined)
    return (clip.strideMetres * (clip.cycles ?? 1)) / (clip.speedMetresPerSecond ?? walkSpeed);
  return clip.periodSimSeconds;
}

/**
 * The seconds a clip plays over once, for a caller that cannot play one that states none. `where` names the clip, so
 * the refusal says which one.
 * @param {Omit<Clip, 'frames'> & { frames: readonly unknown[] }} clip
 * @param {number} walkSpeed
 * @param {string} where
 * @returns {number}
 */
export function requirePlaySeconds(clip, walkSpeed, where) {
  const seconds = clipPlaySeconds(clip, walkSpeed);
  if (seconds === undefined) throw new Error(`${where}: a looping clip states its period, or its stride and speed`);
  return seconds;
}

/**
 * Whether a clip is an idle's motion, which states the oscillators that turn its base rather than frames.
 * @param {Readonly<Record<string, unknown>>} node
 * @returns {node is { base: Frame; motion: readonly unknown[] }}
 */
export const isMotionClip = (node) => Array.isArray(node.motion);

/**
 * Whether a clip stores frames, as every clip but an idle's motion does. The frames' shape is the exporter's to keep.
 * @param {Readonly<Record<string, unknown>>} node
 * @returns {node is Clip}
 */
export const isFramedClip = (node) => Array.isArray(node.frames);

/**
 * Whether a node of a clips file is a clip: one of a kind, or an idle's motion. Any other node groups clips under its
 * keys.
 * @param {Readonly<Record<string, unknown>>} node
 */
export const isClipNode = (node) => typeof node.kind === 'string' || isMotionClip(node);

/**
 * The node at `path` of keys under `tree`, which is a clip or a group of them; a path that leaves the tree, or runs
 * into a clip before its end, has none.
 * @param {Readonly<Record<string, unknown>>} tree
 * @param {readonly string[]} path
 * @returns {Readonly<Record<string, unknown>> | undefined}
 */
export function nodeAt(tree, path) {
  /** @type {Readonly<Record<string, unknown>> | undefined} */
  let node = tree;
  for (const key of path) {
    /** @type {unknown} */
    const child = node && !isClipNode(node) ? node[key] : undefined;
    node =
      typeof child === 'object' && child !== null
        ? /** @type {Readonly<Record<string, unknown>>} */ (child)
        : undefined;
  }
  return node;
}

/**
 * Every clip at or under `node`, in the file's order, with its path of keys from `node`.
 * @param {Readonly<Record<string, unknown>>} node
 * @param {readonly string[]} [path]
 * @returns {Generator<[readonly string[], Readonly<Record<string, unknown>>]>}
 */
export function* clipEntries(node, path = []) {
  if (isClipNode(node)) {
    yield [path, node];
    return;
  }
  for (const [key, child] of Object.entries(node))
    yield* clipEntries(/** @type {Readonly<Record<string, unknown>>} */ (child), [...path, key]);
}

// How a clip moves between two key frames, by the weight of the later one. Minimum jerk is how a practised hand moves
// from one place to the next: from rest to rest, fastest midway. A blow does not stop where it lands: it speeds up into
// the hit from rest (`ease-in`) and slows to rest after it (`ease-out`), each leaving or meeting the other at speed.
/** @type {Readonly<Record<string, Easing>>} */
export const EASINGS = {
  'minimum-jerk': (w) => w * w * w * (10 - 15 * w + 6 * w * w),
  'ease-in': (w) => w * w,
  'ease-out': (w) => w * (2 - w),
};

// The easing of the move from key frame `i`: one named for every move, or a list naming each move's own.
/**
 * @param {Clip['easing']} easing
 * @param {number} i
 * @returns {Easing}
 */
export function easingOf(easing, i) {
  const name = typeof easing === 'string' ? easing : easing?.[i];
  if (name === undefined) return (w) => w;
  const ease = EASINGS[name];
  if (!ease) throw new RangeError(`clip easing ${name} is none of ${Object.keys(EASINGS).join(', ')}`);
  return ease;
}

/**
 * The two stored frames a cursor falls between, `i` and `j`, and the weight `w` of `j`, so what rides along with a
 * clip's frames is blended at the same place as the frames. Frames stand evenly through the span unless the clip
 * states each one's place, `keyPhases` (0 for the first, rising, and 1 for the last of a finite clip); a loop's last
 * frame moves on to its first over the rest of the span. `easing` names how it moves between them, evenly if unnamed,
 * or lists a name for each move in turn.
 * @param {Clip} clip
 * @param {number} cursor
 */
export function clipKeys(clip, cursor) {
  const count = clip.frames.length;
  if (!count) throw new RangeError('clip has no frames');
  if (count === 1) return { i: 0, j: 0, w: 0 };
  const phases = clip.keyPhases ?? clip.frames.map((_, k) => k / (clip.loop ? count : count - 1));
  /** @param {number} k */
  const phaseOf = (k) => {
    const at = phases[k];
    if (at === undefined) throw new RangeError(`clip has no key phase ${k}`);
    return at;
  };
  if (phases.length !== count || phases[0] !== 0 || phases.some((at, k) => k > 0 && !(at > phaseOf(k - 1)))) {
    throw new RangeError(`clip key phases [${phases}] are not ${count} rising places from 0`);
  }
  if (!clip.loop && phases[count - 1] !== 1) throw new RangeError("a finite clip's last key phase is 1");
  const phase = clip.loop ? ((cursor % 1) + 1) % 1 : Math.max(0, Math.min(1, cursor / cursorSpan(clip)));
  const i = phases.findLastIndex((at) => at <= phase);
  if (!clip.loop && i === count - 1) return { i, j: i, w: 0 };
  const j = (i + 1) % count;
  const end = j === 0 ? 1 : phaseOf(j);
  return { i, j, w: easingOf(clip.easing, i)((phase - phaseOf(i)) / (end - phaseOf(i))) };
}

/**
 * The unit quaternion `weight` of the way from `a` to `b` along the shorter arc, as [x, y, z, w]. Nearly parallel
 * quaternions are lerped and normalised, because the spherical weights divide by a sine that vanishes there.
 * @param {Quat} a
 * @param {Quat} b
 * @param {number} weight
 * @returns {Quat}
 */
export function slerp(a, b, weight) {
  let [bx, by, bz, bw] = b;
  let cos = a[0] * bx + a[1] * by + a[2] * bz + a[3] * bw;
  if (cos < 0) {
    cos = -cos;
    bx = -bx;
    by = -by;
    bz = -bz;
    bw = -bw;
  }
  if (cos > 0.9995) {
    const x = a[0] + (bx - a[0]) * weight,
      y = a[1] + (by - a[1]) * weight;
    const z = a[2] + (bz - a[2]) * weight,
      w = a[3] + (bw - a[3]) * weight;
    const n = Math.hypot(x, y, z, w) || 1;
    return [x / n, y / n, z / n, w / n];
  }
  const half = Math.acos(cos);
  const sin = Math.sin(half);
  const wa = Math.sin((1 - weight) * half) / sin;
  const wb = Math.sin(weight * half) / sin;
  return [a[0] * wa + bx * wb, a[1] * wa + by * wb, a[2] * wa + bz * wb, a[3] * wa + bw * wb];
}

/**
 * Returns a stored frame unchanged at exact frame cursors, including finite endpoints; rotations blend with `slerpRotation`.
 * @param {Clip} clip
 * @param {number} cursor
 * @param {typeof slerp} [slerpRotation]
 * @returns {Frame}
 */
export function sampleClip(clip, cursor, slerpRotation = slerp) {
  const { i, j, w } = clipKeys(clip, cursor);
  const a = clip.frames[i];
  const b = clip.frames[j];
  if (a === undefined || b === undefined) throw new RangeError(`clip has no frames ${i} and ${j}`);
  if (w === 0) return a;
  const ids = new Set([...Object.keys(a.rotations), ...Object.keys(b.rotations)]);
  return {
    root: [
      a.root[0] + (b.root[0] - a.root[0]) * w,
      a.root[1] + (b.root[1] - a.root[1]) * w,
      a.root[2] + (b.root[2] - a.root[2]) * w,
    ],
    rotations: Object.fromEntries(
      [...ids].map((id) => [id, slerpRotation(a.rotations[id] ?? [0, 0, 0, 1], b.rotations[id] ?? [0, 0, 0, 1], w)]),
    ),
  };
}

/**
 * A stored frame as the pose kinematics composes: each rotation a matrix.
 * @param {Frame} frame
 * @returns {Pose}
 */
export const decodeFrame = (frame) => ({
  root: [...frame.root],
  rotations: Object.fromEntries(Object.entries(frame.rotations).map(([id, q]) => [id, quatToMat3(q)])),
});
