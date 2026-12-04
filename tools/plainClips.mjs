// @ts-check
// The clips a model's page plays, composed in Node: the browser cannot import actorCompose (it reaches mobgen TypeScript
// and Jsonnet source installation, while the dependency-free site has no bundler), so a clip that is composed over the
// idle or a live clock is baked here into pose frames, and the page only plays frames (site/clipFrames.mjs, which this
// and the pages read).
/** @import { JointDeltaClip, OverlayClip, SeededBody } from './actorCompose.mjs' */
/** @import { Clip, ClipSpans, ClipTimings, Frame } from '../site/clipFrames.mjs' */
/** @import { IdleOscillator } from './packages/mobgen/src/mob/idle.ts' */
import { cursorSpan, isClipNode } from '../site/clipFrames.mjs';
import { poseFrame } from './actorClips.mjs';
import { applyJointDelta, applyMotion, applyOverlay, decodeFrame, sampleClip } from './actorCompose.mjs';

/**
 * A clips file by the shape its writer gives it: a clip of type `Leaf`, or groups of them under keys.
 * @template {Readonly<Record<string, unknown>>} Leaf
 * @typedef {Leaf | { readonly [key: string]: ClipTreeOf<Leaf> }} ClipTreeOf
 */

/**
 * Whether a node of a clips file is one of its clips; a file typed as `ClipTreeOf<Leaf>` states that each is a `Leaf`.
 * @template {Readonly<Record<string, unknown>>} Leaf
 * @param {ClipTreeOf<Leaf>} node
 * @returns {node is Leaf}
 */
export const isClipOf = (node) => isClipNode(node);

/**
 * Whether a node holds a clip, itself or under its keys.
 * @template {Readonly<Record<string, unknown>>} Leaf
 * @param {ClipTreeOf<Leaf>} node
 * @returns {boolean}
 */
const holdsClip = (node) => isClipOf(node) || Object.values(node).some(holdsClip);

// The shapes of a clips file as the bake writes it (tools/actorClips.mjs), which this reads by annotation.
/**
 * @typedef {Omit<Clip, 'frames'> & {
 *   readonly kind: 'pose';
 *   readonly hitAtSimSeconds?: number;
 *   readonly peakAtSimSeconds?: number;
 *   readonly takeoffAtSimSeconds?: number;
 *   readonly landAtSimSeconds?: number;
 *   readonly idleBlendSpeed?: number;
 *   readonly heavyRounds?: readonly string[];
 *   readonly frames: readonly (Frame & { readonly charge?: number })[];
 * }} BuiltPose A pose clip, with the moments, the rounds and the per-frame charge a mob's own clips state.
 */
/** @typedef {ClipTimings & ClipSpans & OverlayClip & { readonly kind: 'overlay'; readonly hitAtSimSeconds?: number; readonly peakAtSimSeconds?: number }} BuiltOverlay An attack states its strike, a flinch its peak. */
/** @typedef {ClipTimings & ClipSpans & JointDeltaClip & { readonly kind: 'jointDelta' }} BuiltDelta */
/** @typedef {{ readonly kind?: undefined; readonly base: Frame; readonly motion: readonly IdleOscillator[] }} IdleMotion An idle that moves its base by oscillators rather than by frames. */
/** @typedef {BuiltPose | BuiltOverlay | BuiltDelta | IdleMotion} BuiltLeaf */
/** @typedef {{ readonly [key: string]: ClipTreeOf<BuiltLeaf> }} BuiltSet The clips of one stance, or of a model with one. */
/** @typedef {BuiltSet & { readonly standing?: BuiltSet; readonly crawling?: BuiltSet }} BuiltClips A clips file: the clips of a set, or of each stance. */
/** @typedef {ReturnType<typeof plainClip>} ShippedClip */
/** @typedef {ShippedClip | { readonly [key: string]: ShippedNode }} ShippedNode */

/**
 * The idle a clip is composed over, which a set has as its own `idle` or, when it has several, as its slack or else its
 * aggravated one.
 * @param {BuiltSet} set
 * @param {string} where the clip that needs it, as its file and path name it
 * @returns {BuiltPose | IdleMotion}
 */
const idleOf = (set, where) => {
  const idle = set.idle;
  const kept = idle !== undefined && !isClipOf(idle) ? (idle.slack ?? idle.aggravated) : idle;
  if (kept === undefined || !isClipOf(kept) || kept.kind === 'overlay' || kept.kind === 'jointDelta')
    throw new Error(`${where}: a clip composed over the idle needs the set to hold a pose or a motion as its idle`);
  return kept;
};

/**
 * @param {BuiltSet} set
 * @param {SeededBody} body
 * @param {number} time
 * @param {string} where
 */
const idleAt = (set, body, time, where) => {
  const idle = idleOf(set, where);
  if (idle.kind === 'pose')
    return decodeFrame(sampleClip(idle, idle.loop ? time : time * (idle.durationSimSeconds ?? 1)));
  return applyMotion(decodeFrame(idle.base), idle.motion, time, body.seed);
};

/**
 * @param {BuiltLeaf} clip
 * @param {BuiltSet} set
 * @param {SeededBody} body
 * @param {string} stance
 * @param {string} where
 */
function plainClip(clip, set, body, stance, where) {
  if (clip.kind === 'pose') return clip;
  if (clip.kind === undefined)
    throw new Error(
      `${where}: a clip that is an idle {base, motion} cannot be played; put it under idle/slack or idle/aggravated, or give the idle frames as a pose clip`,
    );
  const frames = clip.frames.map((_, i) => {
    const normalized = clip.loop ? i / clip.frames.length : i / (clip.frames.length - 1);
    const time = clip.loop ? normalized : normalized * cursorSpan(clip);
    const base = idleAt(set, body, normalized, where);
    const pose =
      clip.kind === 'overlay'
        ? applyOverlay(body, base, clip, time, 1, stance)
        : applyJointDelta(body, base, clip, clip.cursor === 'gaitPhase' ? normalized * 2 * Math.PI : time, {
            speed: 1,
            side: 0,
          });
    return poseFrame(pose);
  });
  return {
    kind: /** @type {const} */ ('pose'),
    loop: Boolean(clip.loop),
    ...(clip.periodSimSeconds === undefined ? {} : { periodSimSeconds: clip.periodSimSeconds }),
    ...(clip.strideMetres === undefined ? {} : { strideMetres: clip.strideMetres }),
    ...(clip.cursor === 'progress' ? { cursor: clip.cursor } : {}),
    ...(clip.durationSimSeconds === undefined ? {} : { durationSimSeconds: clip.durationSimSeconds }),
    ...(clip.durationRealSeconds === undefined ? {} : { durationRealSeconds: clip.durationRealSeconds }),
    ...(clip.cycles === undefined ? {} : { cycles: clip.cycles }),
    frames,
  };
}

/**
 * An idle of several motions shows as its slack base held still, so the set has one idle to choose.
 * @param {BuiltSet} set
 * @param {string} where
 */
const heldIdle = (set, where) => {
  const idle = idleOf(set, where);
  if (idle.kind === 'pose')
    throw new Error(`${where}: an idle of several clips holds a pose, which has no base to hold still`);
  return /** @type {const} */ ({ kind: 'pose', loop: false, frames: [idle.base] });
};

/**
 * @param {BuiltSet} set
 * @param {SeededBody} body
 * @param {string} stance
 * @param {(path: readonly string[]) => string} locate a path of keys in the set, as its file and the keys name it
 * @returns {{ readonly [key: string]: ShippedNode }}
 */
function plainSet(set, body, stance, locate) {
  /**
   * @param {ClipTreeOf<BuiltLeaf>} node
   * @param {readonly string[]} path
   * @returns {ShippedNode | undefined} nothing for a group that holds no clip
   */
  const plainNode = (node, path) => {
    if (isClipOf(node)) return plainClip(node, set, body, stance, locate(path));
    /** @type {[string, ShippedNode][]} */
    const kept = [];
    for (const [key, child] of Object.entries(node)) {
      const plain = plainNode(child, [...path, key]);
      if (plain !== undefined) kept.push([key, plain]);
    }
    return kept.length === 0 ? undefined : Object.fromEntries(kept);
  };
  /** @type {[string, ShippedNode][]} */
  const kept = [];
  for (const [key, child] of Object.entries(set)) {
    const motionIdle = key === 'idle' && !isClipOf(child) && holdsClip(child);
    const plain = motionIdle ? heldIdle(set, locate([key])) : plainNode(child, [key]);
    if (plain !== undefined) kept.push([key, plain]);
  }
  return Object.fromEntries(kept);
}

/**
 * A clips file as a browser plays it: every clip a pose clip of frames.
 * @param {BuiltClips} clips
 * @param {SeededBody} body
 * @param {string} file the clips file, which a refusal names with the clip it is about
 * @returns {{ readonly [key: string]: ShippedNode }}
 */
export const plainClips = (clips, body, file) => {
  /** @param {readonly string[]} prefix */
  const within = (prefix) => (/** @type {readonly string[]} */ path) => `${file}: ${[...prefix, ...path].join('/')}`;
  return {
    ...(clips.standing ? { standing: plainSet(clips.standing, body, 'standing', within(['standing'])) } : {}),
    ...(clips.crawling ? { crawling: plainSet(clips.crawling, body, 'crawling', within(['crawling'])) } : {}),
    ...(!clips.standing && !clips.crawling ? plainSet(clips, body, 'standing', within([])) : {}),
  };
};
