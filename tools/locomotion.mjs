// The doll's locomotion baked into clips (models/poses/locomotion.libsonnet holds its numbers): a stand, an idle over it,
// walk loops, still poses and keyed clips, each frame a pose file compiled as the posing page compiles one. The walks
// are a gait rather than key frames, because a planted foot keeps pace with the ground only for the legs it was worked
// out on, and the doll's legs are measured off its built parts (tools/gait.mjs). A jump keeps no foot pacing the
// ground, so it is keyed.
/** @import { Clip } from '../site/clipFrames.mjs' */
/** @import { Angles } from '../site/kinematics.mjs' */
/** @import { PoseFile } from '../site/poseFile.mjs' */
/** @import { MotionClip } from './actorRigClips.mjs' */
/** @import { BuiltRig } from './dollRig.mjs' */
/** @import { Gait } from './gait.mjs' */
/** @import { Vec3 } from './packages/construct/src/foundation/math.ts' */
/** @import { IdleOscillator } from './packages/mobgen/src/mob/idle.ts' */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { lookup } from '../site/lookup.mjs';
import { compilePose, frameAngles } from '../site/poseFile.mjs';
import { dollRig, mirroredAngles } from './dollRig.mjs';
import { dollDressing, PLAYER } from './dress.mjs';
import { readDoll, readDressing } from './dressingFiles.mjs';
import { askedClamps, walkAngles, walkLoop } from './gait.mjs';
import { evaluateJsonnet } from './jsonnet/index.mjs';
import { boneIn, frameShares, keyedFrames, keysAbout, lerpV, round4, roundedClips, standing } from './keyFrames.mjs';
import { outputPath } from './layout.mjs';
import { clampJointAngles } from './packages/mobgen/src/core/joints.ts';

const repo = resolve(import.meta.dirname, '..');

/**
 * @typedef {object} Key A key pose of a keyed clip, as models/poses/locomotion.libsonnet gives it.
 * @property {number} at
 * @property {string} [easing]
 * @property {boolean} [airborne]
 * @property {Readonly<Record<string, Angles>>} angles
 */
/** @typedef {{ clip: string; frame: number }} FrameOf A frame of a clip: the clip's name and the frame's index. */
/**
 * @typedef {object} Keyed A clip moved through key poses, as models/poses/locomotion.libsonnet gives it.
 * @property {number} seconds
 * @property {boolean} [loop]
 * @property {FrameOf} [from]
 * @property {FrameOf & { easing?: string }} [into]
 * @property {readonly Key[]} keys
 */
/**
 * @typedef {object} Mirrored A keyed clip that is another mirrored, as models/poses/locomotion.libsonnet gives it.
 * @property {string} mirrors The keyed clip it mirrors.
 * @property {FrameOf} [from]
 * @property {FrameOf & { easing?: string }} [into]
 */
/** @typedef {Gait & { stand: { elbowDeg: number; motion: readonly IdleOscillator[] }; poses: Readonly<Record<string, Readonly<Record<string, Angles>>>>; framesPerSecond: number; keyed: Readonly<Record<string, Keyed | Mirrored>> }} Locomotion The gait of models/poses/locomotion.libsonnet, with its stand, held poses and keyed clips. */

/** @typedef {[number, number]} Span From and to, in Sim seconds. */
/** @typedef {Clip & { kind: string; from?: FrameOf; into?: FrameOf; airborneSimSeconds?: Span[]; launchMetresPerSecond?: number }} PosedClip A clip of pose frames, as the clips file has it. */
/** @typedef {ReturnType<typeof compiled>} Compiled */
/**
 * @typedef {object} KeyPose A key of a keyed clip compiled on the rig (`keyPose`).
 * @property {number} at
 * @property {string | undefined} easing
 * @property {boolean} airborne
 * @property {readonly string[]} level The feet the key levels.
 * @property {Record<string, Angles>} angles What it blends with its neighbours by: its own, and each levelled foot's
 *   turn as the levelling left it.
 * @property {number} root Its hips' height stood on the ground.
 */

/**
 * @param {string} [root]
 * @returns {Locomotion}
 */
export const readLocomotion = (root = repo) =>
  JSON.parse(evaluateJsonnet("import 'models/poses/locomotion.libsonnet'", root));

/**
 * A pose compiled for a clip: its frame, and the joints it asked past the rig's limits (`askedClamps`).
 * @param {BuiltRig} rig
 * @param {PoseFile} file
 */
function compiled(rig, file) {
  const { frame, report } = compilePose(rig, file);
  return { frame, clamped: askedClamps(file, report.clamped) };
}

/**
 * A key of a keyed clip compiled on `rig` (`KeyPose`): on the ground its feet are levelled unless it turns them, and in
 * the air none is.
 * @param {BuiltRig} rig
 * @param {Locomotion} gait
 * @param {Omit<Key, 'easing'> & { easing?: string | undefined }} key
 * @returns {KeyPose}
 */
function keyPose(rig, gait, { at, easing, airborne = false, angles }) {
  const level = airborne ? [] : gait.bones.feet.filter((id) => !angles[id]);
  const { frame } = compiled(rig, { ...standing(rig), angles, level });
  const levelled = frameAngles(rig, frame);
  /** @type {Record<string, Angles>} */
  const blended = { ...angles };
  for (const id of level) blended[id] = clampJointAngles(boneIn(rig, id), lookup(levelled, id, 'levelled foot'));
  return { at, easing, airborne, level, angles: blended, root: frame.root[1] };
}

/**
 * The pose `w` of the way from key `a` to `b`: in the air if either is, each joint turned between their angles, and on
 * the ground the feet both keys level levelled again rather than turned. A joint a key leaves unturned is at rest.
 * @param {KeyPose} a
 * @param {KeyPose} b
 * @param {number} w
 */
function blendKeys(a, b, w) {
  const airborne = a.airborne || b.airborne;
  const level = airborne ? [] : a.level.filter((id) => b.level.includes(id));
  /** @type {Record<string, Angles>} */
  const angles = {};
  for (const id of new Set([...Object.keys(a.angles), ...Object.keys(b.angles)]))
    if (!level.includes(id)) angles[id] = lerpV(a.angles[id] ?? [0, 0, 0], b.angles[id] ?? [0, 0, 0], w);
  return { airborne, level, angles };
}

/**
 * Where a keyed clip is off the ground, in Sim seconds: each run of moves to or from a key in the air, a loop's last
 * move running on to its span's end.
 * @param {Keyed} spec
 * @param {readonly KeyPose[]} keys
 * @returns {Span[]}
 */
function airborneSpans({ seconds, loop = false }, keys) {
  /** @type {Span[]} */
  const spans = [];
  keys.forEach((key, k) => {
    const next = keys[k + 1];
    if (!next && !loop) return;
    if (!key.airborne && !(next ?? keys[0])?.airborne) return;
    const [from, to] = [round4(key.at * seconds), round4((next?.at ?? 1) * seconds)];
    const last = spans.at(-1);
    if (last && last[1] === from) last[1] = to;
    else spans.push([from, to]);
  });
  return spans;
}

/**
 * The keyed clips of `gait` by name, each that mirrors another made from it: its span and its keys, each key's angles
 * mirrored (`mirroredAngles`), between the frames it starts from and ends in itself, as the frames of other clips it
 * meets are not mirrored.
 * @param {BuiltRig} rig
 * @param {Locomotion} gait
 * @returns {Record<string, Keyed>}
 */
function keyedSpecs(rig, gait) {
  return Object.fromEntries(
    Object.entries(gait.keyed).map(([name, spec]) => {
      if (!('mirrors' in spec)) return [name, spec];
      const source = lookup(gait.keyed, spec.mirrors, 'keyed clip to mirror');
      if ('mirrors' in source) throw new Error(`${name} mirrors ${spec.mirrors}, itself a mirror`);
      const { mirrors, ...ends } = spec;
      const keys = source.keys.map((key) => ({ ...key, angles: mirroredAngles(rig, key.angles) }));
      return [
        name,
        { seconds: source.seconds, ...(source.loop !== undefined && { loop: source.loop }), ...ends, keys },
      ];
    }),
  );
}

/**
 * The keyed clips of `gait` baked on `rig` from their keys (`keyPose`), by name, with what each frame asked past the
 * rig's limits. A clip's first key is the frame it starts from, `from`, and its last the frame it ends in, `into`, so
 * it meets them by construction. Frames stand evenly through the span (`keyedFrames`), each joint turning from one
 * key's angles to the next's by the easing of the move. A frame between two keys on the ground stands on it. In the air
 * the hips ride at one height for every clip, the highest that any key at the edge of the air leaves them, so a clip
 * in the air hands over to the next without a jump and the legs drawn up from a take-off clear the ground; a frame
 * between the ground and the air stands its root where the keys' roots blend, and none sinks below the ground. A clip
 * states where it is off the ground (`airborneSpans`) and, where it leaves the ground, how fast its hips rise over the
 * frame before, so a game launches its figure at that speed.
 * @param {BuiltRig} rig
 * @param {Locomotion} gait
 */
function keyedClips(rig, gait) {
  const specs = keyedSpecs(rig, gait);
  /** @type {Map<string, KeyPose[]>} */
  const resolved = new Map();
  /**
   * The keys of keyed clip `name`, its first and last taken from the frames it starts from and ends in.
   * @param {string} name
   * @param {readonly string[]} seen The keyed clips that wait on this one's keys.
   * @returns {KeyPose[]}
   */
  const keysOf = (name, seen = []) => {
    const done = resolved.get(name);
    if (done) return done;
    if (seen.includes(name)) throw new Error(`keyed clips start or end in each other: ${[...seen, name].join(', ')}`);
    const { loop = false, from, into, keys } = lookup(specs, name, 'keyed clip');
    const ends = [...seen, name];
    const poses = [
      ...(from ? [{ at: 0, ...frameKey(from, ends) }] : []),
      ...keys,
      ...(into ? [{ at: 1, easing: into.easing, ...frameKey(into, ends) }] : []),
    ].map((key) => keyPose(rig, gait, key));
    const places = poses.map(({ at }) => at);
    const last = places.at(-1) ?? NaN;
    const rising = places.every((at, k) => (k === 0 ? at === 0 : at > (places[k - 1] ?? 1)));
    if (!rising || !(loop ? last < 1 : last === 1))
      throw new Error(`${name}: its keys stand at [${places}], not rising from 0 to ${loop ? 'below 1' : '1'}`);
    resolved.set(name, poses);
    return poses;
  };
  /**
   * The pose frame `frame` of clip `clip` is posed by, as a key: its angles but those of the feet it levels, and
   * whether it is in the air.
   * @param {FrameOf} of
   * @param {readonly string[]} seen
   * @returns {{ angles: Record<string, Angles>; airborne: boolean }}
   */
  const frameKey = ({ clip, frame }, seen) => {
    const spec = specs[clip];
    if (spec) {
      const at = frameShares(spec, gait.framesPerSecond)[frame];
      if (at === undefined) throw new Error(`${clip} has no frame ${frame}`);
      const { from, to, w } = keysAbout(keysOf(clip, seen), spec.loop ?? false, at);
      return blendKeys(from, to, w);
    }
    const walk = gait.walks[clip];
    if (walk) {
      if (!(frame >= 0 && frame < walk.frames)) throw new Error(`${clip} has no frame ${frame}`);
      return { angles: walkAngles(rig, gait, walk, frame), airborne: false };
    }
    if (clip === 'stand' && frame === 0) return { angles: standAngles(gait), airborne: false };
    throw new Error(`no frame ${frame} of a clip ${clip} to start from or end in`);
  };
  const keyed = Object.entries(specs).map(([name, spec]) => ({ name, spec, keys: keysOf(name) }));
  // The keys on the ground that a move into or out of the air starts or ends at.
  const edges = keyed.flatMap(({ spec: { loop = false }, keys }) =>
    keys.filter((key, k) => {
      const [before, after] = [
        keys[k - 1] ?? (loop ? keys.at(-1) : undefined),
        keys[k + 1] ?? (loop ? keys[0] : undefined),
      ];
      return !key.airborne && (before?.airborne || after?.airborne);
    }),
  );
  const airRoot = Math.max(...edges.map(({ root }) => root));
  /**
   * The frame `w` of the way from key `a` to `b`, stood on the ground or held in the air.
   * @param {KeyPose} a
   * @param {KeyPose} b
   * @param {number} w
   */
  const between = (a, b, w) => {
    const { airborne, level, angles } = blendKeys(a, b, w);
    const pose = compiled(rig, { ...standing(rig), angles, level });
    if (!airborne) return pose;
    if (!Number.isFinite(airRoot)) throw new Error('a keyed clip is in the air, but none leaves or meets the ground');
    const rootOf = (/** @type {KeyPose} */ key) => (key.airborne ? airRoot : key.root);
    const [x, onGround, z] = pose.frame.root;
    const root = Math.max(onGround, rootOf(a) + (rootOf(b) - rootOf(a)) * w);
    return { ...pose, frame: { ...pose.frame, root: /** @type {Vec3} */ ([x, root, z]) } };
  };
  return keyed.map(({ name, spec, keys }) => {
    const { seconds, loop = false, from, into } = spec;
    const baked = keyedFrames(spec, gait.framesPerSecond, keys, between);
    const airborne = airborneSpans(spec, keys);
    const launches = airborne.filter(([start]) => start > 0);
    if (launches.length > 1) throw new Error(`${name} leaves the ground more than once`);
    // A game plays the frames, so the hips leave the ground at the speed they rise over the frame before, and a figure
    // launched at it flies on without a kink; a take-off between frames would have no frame to start the flight from.
    const times = frameShares(spec, gait.framesPerSecond).map((share) => share * seconds);
    const launch = launches.map(([start]) => {
      const k = times.findIndex((at) => Math.abs(at - start) < SPAN_ROUNDING / 2);
      const [before, at] = [baked[k - 1], baked[k]];
      if (!before || !at) throw new Error(`${name} leaves the ground at ${start} s, on no frame after its first`);
      return (at.frame.root[1] - before.frame.root[1]) / ((times[k] ?? NaN) - (times[k - 1] ?? NaN));
    });
    /** @type {PosedClip} */
    const clip = {
      kind: 'pose',
      loop,
      ...(loop ? { periodSimSeconds: round4(seconds) } : { durationSimSeconds: round4(seconds) }),
      ...(from && { from: { clip: from.clip, frame: from.frame } }),
      ...(into && { into: { clip: into.clip, frame: into.frame } }),
      ...(airborne.length > 0 && { airborneSimSeconds: airborne }),
      ...(launch[0] !== undefined && { launchMetresPerSecond: round4(launch[0]) }),
      frames: baked.map(({ frame }) => frame),
    };
    return { name, clip, reports: baked.map(({ clamped }) => clamped) };
  });
}

// The clips file rounds a span's Sim seconds to four places (`round4`), so a frame within half that of a span's edge
// stands at it.
const SPAN_ROUNDING = 1e-4;

/**
 * The stand's angles: its elbows' bend, the rest at rest.
 * @param {Locomotion} gait
 * @returns {Record<string, Angles>}
 */
const standAngles = (gait) => Object.fromEntries(gait.bones.elbows.map((id) => [id, [gait.stand.elbowDeg, 0, 0]]));

/**
 * The clips of `gait` (readLocomotion) on `rig`, by name: `stand`, `idle` (the stand with the gait's sway, as an
 * actor's idle carries its motion), each walk a loop in place stating its stride, each still pose and each keyed clip.
 * Returns them and, by clip, what each frame asked past the rig's limits, for a caller that checks them.
 * @param {BuiltRig} rig
 * @param {Locomotion} gait
 */
export function locomotionClips(rig, gait) {
  /** @type {Record<string, PosedClip | MotionClip>} */
  const clips = {};
  /** @type {Record<string, Compiled['clamped'][]>} */
  const reports = {};
  /**
   * @param {string} name
   * @param {Omit<PosedClip, 'frames'>} clip
   * @param {readonly Compiled[]} poses
   */
  const add = (name, clip, poses) => {
    clips[name] = { ...clip, frames: poses.map(({ frame }) => frame) };
    reports[name] = poses.map(({ clamped }) => clamped);
  };
  const stand = compiled(rig, { ...standing(rig), angles: standAngles(gait) });
  add('stand', { kind: 'pose', loop: false }, [stand]);
  clips.idle = { base: stand.frame, motion: gait.stand.motion };
  for (const [name, walk] of Object.entries(gait.walks)) {
    const poses = Array.from({ length: walk.frames }, (_, k) =>
      compiled(rig, { ...standing(rig), angles: walkAngles(rig, gait, walk, k) }),
    );
    add(name, walkLoop(rig, gait, walk), poses);
  }
  for (const [name, angles] of Object.entries(gait.poses))
    add(name, { kind: 'pose', loop: false }, [compiled(rig, { rig: standing(rig).rig, ground: true, angles })]);
  for (const keyed of keyedClips(rig, gait)) {
    clips[keyed.name] = keyed.clip;
    reports[keyed.name] = keyed.reports;
  }
  return { clips, reports };
}

/**
 * What the reports of `locomotionClips` show wrong, one line each. A game plays the frames as they are, so none may stand.
 * @param {ReturnType<typeof locomotionClips>['reports']} reports
 */
export const locomotionProblems = (reports) =>
  Object.entries(reports).flatMap(([clip, frames]) =>
    frames.flatMap((clamped, k) => clamped.map(({ bone }) => `${clip} frame ${k}: ${bone} asks past a limit`)),
  );

const MOTIONS = { id: 'doll_locomotion', path: 'motions/doll.locomotion.json' };
const CLIPS_DOC =
  "The doll's locomotion clips by name, posing the rig the manifest's motions entry names, as doll.melee.json's do: a frame turns each bone it names from its rest by a quaternion [x, y, z, w] and stands the doll barefoot on the ground, so a game adds the soleLift of what a figure wears to the root's height. stand: standing still; idle: the stand as base, with motion oscillators a game layers over it on Sim seconds (periodSimSeconds, amplitudeDeg about a bone's axis, a salt to offset each oscillator's phase by the figure's seed). sneak, walk, run, crouch_walk: loops in place, both feet once over the frames; a game advances a loop by the ground travelled over strideMetres, so the planted foot keeps pace with the ground, and speedMetresPerSecond is the pace each was drawn for. crouch, prone, downed, dead: poses held still. jump, fall, land, run_jump_left, run_jump_right, run_land: played in place while a game moves the figure through the air; jump leaves the stand, run_jump_left the run off its left foot and run_jump_right off its right, each into fall, and land and run_land meet the ground from fall, land into the stand and run_land into the run. run_jump_left, run_jump_right and run_land keep pace on the ground at the run's speedMetresPerSecond. A clip played once has its frames evenly over durationSimSeconds, its first at the start and its last at the end; a loop has them evenly over periodSimSeconds, its last a frame's step short of the end, moving on to its first. from and into: the frame of another clip ({clip, frame}) that a clip's first frame is, or its last, so a game plays run_jump_left or run_jump_right as the run reaches that frame, whichever comes first, and goes on into the run from that frame after run_land. airborneSimSeconds: where a clip is off the ground, from its last contact to its next; in the air the hips rise to one height in every clip, so fall hands over to land or run_land from any of its frames, its legs holding still and its arms and back moving a few degrees; a game starts land or run_land the span's length before touchdown. launchMetresPerSecond: how fast the hips rise over the frame before a clip leaves the ground, so a game launches its figure upward at that speed where the clip's span starts.";

/**
 * Writes the player's locomotion into the built tree `out`, whose models `manifest` lists, for the rig exportDollRigs
 * writes. Returns the file written, under its pack, and the manifest's motions entry for it.
 * @param {string} out
 * @param {Parameters<typeof readDoll>[1]} manifest
 */
export function exportLocomotion(out, manifest, root = repo) {
  const dressing = dollDressing(readDressing(root), PLAYER);
  const rig = dollRig(readDoll(out, manifest, dressing), dressing);
  const { clips, reports } = locomotionClips(rig, readLocomotion(root));
  const problems = locomotionProblems(reports);
  if (problems.length > 0) throw new Error(`baked locomotion: ${problems.join('; ')}`);
  const file = outputPath(dressing.pack, MOTIONS.path);
  mkdirSync(dirname(join(out, file)), { recursive: true });
  writeFileSync(
    join(out, file),
    `${JSON.stringify({ _doc: CLIPS_DOC, rig: { id: rig.id, revision: rig.revision }, clips: roundedClips(clips) })}\n`,
  );
  return { files: [file], motions: [{ ...MOTIONS, pack: dressing.pack, rig: dressing.rigPath }] };
}
