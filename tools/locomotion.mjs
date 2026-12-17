// The doll's locomotion baked into clips (models/poses/locomotion.libsonnet holds its numbers): a stand, an idle over it,
// walk loops and still poses, each frame a pose file compiled as the posing page compiles one. The walks are a gait
// rather than key frames, because a planted foot keeps pace with the ground only for the legs it was worked out on, and
// the doll's legs are measured off its built parts (tools/gait.mjs).
/** @import { Clip } from '../site/clipFrames.mjs' */
/** @import { Angles } from '../site/kinematics.mjs' */
/** @import { PoseFile } from '../site/poseFile.mjs' */
/** @import { MotionClip } from './actorRigClips.mjs' */
/** @import { BuiltRig } from './dollRig.mjs' */
/** @import { Gait } from './gait.mjs' */
/** @import { IdleOscillator } from './packages/mobgen/src/mob/idle.ts' */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { compilePose } from '../site/poseFile.mjs';
import { dollRig } from './dollRig.mjs';
import { dollDressing, PLAYER } from './dress.mjs';
import { readDoll, readDressing } from './dressingFiles.mjs';
import { askedClamps, walkAngles, walkLoop } from './gait.mjs';
import { evaluateJsonnet } from './jsonnet/index.mjs';
import { roundedClips, standing } from './keyFrames.mjs';
import { outputPath } from './layout.mjs';

const repo = resolve(import.meta.dirname, '..');

/** @typedef {Gait & { stand: { elbowDeg: number; motion: readonly IdleOscillator[] }; poses: Readonly<Record<string, Readonly<Record<string, Angles>>>> }} Locomotion The gait of models/poses/locomotion.libsonnet, with its stand and held poses. */

/** @typedef {Clip & { kind: string }} PosedClip A clip of pose frames, as the clips file has it. */
/** @typedef {ReturnType<typeof compiled>} Compiled */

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
 * The clips of `gait` (readLocomotion) on `rig`, by name: `stand`, `idle` (the stand with the gait's sway, as an
 * actor's idle carries its motion), each walk a loop in place stating its stride, and each still pose. Returns them and,
 * by clip, what each frame asked past the rig's limits, for a caller that checks them.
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
  const { elbows } = gait.bones;
  const stand = compiled(rig, {
    ...standing(rig),
    angles: Object.fromEntries(elbows.map((id) => [id, [gait.stand.elbowDeg, 0, 0]])),
  });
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
  "The doll's locomotion clips by name, posing the rig the manifest's motions entry names, as doll.melee.json's do: a frame turns each bone it names from its rest by a quaternion [x, y, z, w] and stands the doll barefoot on the ground, so a game adds the soleLift of what a figure wears to the root's height. stand: standing still; idle: the stand as base, with motion oscillators a game layers over it on Sim seconds (periodSimSeconds, amplitudeDeg about a bone's axis, a salt to offset each oscillator's phase by the figure's seed). sneak, walk, run, crouch_walk: loops in place, both feet once over the frames; a game advances a loop by the ground travelled over strideMetres, so the planted foot keeps pace with the ground, and speedMetresPerSecond is the pace each was drawn for. crouch, prone, downed, dead: poses held still.";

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
