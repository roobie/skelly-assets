// The doll's gait as angles: the arithmetic of a walk, from the rig and the gait's numbers (models/poses/
// locomotion.libsonnet) alone. It reads no file and imports no plumbing, so a module that keys its cache by what it
// imports can include it without keying by how the gait is read. The gait is arpg1's avatar gait as ahg3's FigureGait carries it, whose look its owner judged
// there; see docs/decisions/0021-doll-locomotion.md.
/** @import { Angles } from '../site/kinematics.mjs' */
/** @import { Vec3 } from './packages/construct/src/foundation/math.ts' */
/** @import { BuiltRig } from './dollRig.mjs' */
/**
 * @typedef {object} Walk One walk of the gait: a loop of `frames` poses, as models/poses/locomotion.libsonnet gives it.
 * @property {number} frames
 * @property {number} speedMetresPerSecond
 * @property {number} swingDeg
 * @property {number} bendDeg
 * @property {number} kneeDeg
 * @property {number} armShare
 * @property {number} elbowDeg
 * @property {number} elbowFollow
 * @property {number} leanDeg
 */
/** @typedef {{ legs: readonly string[]; knees: readonly string[]; feet: readonly string[]; arms: readonly string[]; elbows: readonly string[]; lean: readonly string[] }} GaitBones The bones each side of the body swings, left then right. */
/** @typedef {{ bones: GaitBones; walks: Readonly<Record<string, Walk>> }} Gait What the walk's arithmetic reads of the gait. */
import { add, cross, dot, length, mulMV, scale, sub } from '../site/kinematics.mjs';
import { boneIn, r4, round4 } from './keyFrames.mjs';
import { clampJointAngles, jointRotation } from './packages/mobgen/src/core/joints.ts';

const DEG = Math.PI / 180;
/** @type {Vec3} */
const DOWN = [0, -1, 0];

/** @param {Readonly<Record<string, Angles>>} angles */
const rounded = (angles) => Object.fromEntries(Object.entries(angles).map(([id, turn]) => [id, r4(turn)]));

/**
 * The first bone of `rig` hung from `parent`, refused by name when it has none.
 * @param {BuiltRig} rig
 * @param {string} parent
 */
const childOf = (rig, parent) => {
  const child = rig.bones.find((bone) => bone.parent === parent);
  if (!child) throw new Error(`the rig has no bone hung from ${parent}`);
  return child;
};

/**
 * The bone `side` of `list`, one of the gait's left-then-right lists, refused by name when it lists none.
 * @param {readonly string[]} list
 * @param {number} side
 */
const sideOf = (list, side) => {
  const id = list[side];
  if (id === undefined) throw new Error(`the gait names no bone for side ${side}`);
  return id;
};

/**
 * The leg `thigh` hangs with its knee bent `bendDeg` from rest: `upright`, the thigh's flex that stands the ankle under
 * the hip, and `reach`, the hip to the ankle. A gait swings this hip-to-ankle line, so the knee's bend never moves the
 * foot. Each joint bends about its own flex axis, and the leg's bones need not stand in one line at rest: a knee and an
 * ankle may stand behind the hip, the shin raking back.
 * @param {BuiltRig} rig
 * @param {string} thigh
 * @param {number} bendDeg
 */
export function legAt(rig, thigh, bendDeg) {
  const hip = boneIn(rig, thigh);
  const shin = childOf(rig, thigh);
  const foot = childOf(rig, shin.id);
  const line = add(sub(shin.head, hip.head), mulMV(jointRotation(shin, [bendDeg, 0, 0]), sub(foot.head, shin.head)));
  // The thigh's flex turns only the line's part square to its axis, so that part is what it stands upright and swings.
  const axis = hip.frame.x;
  const swung = sub(line, scale(axis, dot(line, axis)));
  return { upright: Math.atan2(dot(axis, cross(swung, DOWN)), dot(swung, DOWN)) / DEG, reach: length(swung) };
}

/**
 * The ground a loop of `walk` covers, both feet: each foot, planted, sweeps back twice its leg's reach by the swing.
 * @param {BuiltRig} rig
 * @param {Gait} gait
 * @param {Walk} walk
 */
export const strideMetres = (rig, gait, walk) =>
  4 * legAt(rig, sideOf(gait.bones.legs, 0), walk.bendDeg).reach * Math.sin(walk.swingDeg * DEG);

/**
 * The lean shared down `bones` in order, each taking what its flex allows of what is left.
 * @param {BuiltRig} rig
 * @param {readonly string[]} bones
 * @param {number} leanDeg
 */
function leanAngles(rig, bones, leanDeg) {
  /** @type {Record<string, Angles>} */
  const angles = {};
  let left = leanDeg;
  for (const id of bones) {
    const [taken] = clampJointAngles(boneIn(rig, id), [left, 0, 0]);
    angles[id] = [taken, 0, 0];
    left -= taken;
  }
  return angles;
}

/**
 * Where side `side` (the index of `gait.bones`' left-then-right lists) is in its own loop at `phase`: a leg plants at 0.
 * @param {number} phase
 * @param {number} side
 */
const sidePhase = (phase, side) => (phase + Math.PI * side) % (2 * Math.PI);

/**
 * How far the arm of side `side` swings forward of hanging at `phase` of `walk`, in degrees: against its leg, by the
 * walk's share of the thigh's swing.
 * @param {Walk} walk
 * @param {number} phase
 * @param {number} side
 */
export const armSwing = (walk, phase, side) => Math.cos(sidePhase(phase, side)) * walk.swingDeg * walk.armShare;

/**
 * The rig's angles for `walk` at `phase` (radians through one loop): each leg planted through half the loop, its
 * hip-to-ankle line turning so the ankle runs back at a steady pace, then swinging forward with the knee lifting it
 * clear; each arm swinging against its leg, its elbow bending as it comes forward; the body leaning. The thighs are
 * turned in the world's terms, so a lean taken at the hips leaves the feet where they fall.
 * @param {BuiltRig} rig
 * @param {Gait} gait
 * @param {Walk} walk
 * @param {number} phase
 * @returns {Record<string, Angles>}
 */
export function gaitAngles(rig, gait, walk, phase) {
  const { legs, knees, arms, elbows, lean } = gait.bones;
  const angles = leanAngles(rig, lean, walk.leanDeg);
  const sway = Math.sin(walk.swingDeg * DEG);
  legs.forEach((thigh, side) => {
    const at = sidePhase(phase, side);
    const planted = at < Math.PI;
    // Where the ankle stands from forward (-1) to back (+1) of the hip: at a steady pace while planted.
    const back = planted ? (at * 2) / Math.PI - 1 : Math.cos(at - Math.PI);
    const { parent } = boneIn(rig, thigh);
    const tilt = parent === null ? 0 : (angles[parent]?.[0] ?? 0);
    const { upright } = legAt(rig, thigh, walk.bendDeg);
    const forward = armSwing(walk, phase, side);
    angles[thigh] = [upright - Math.asin(back * sway) / DEG + tilt, 0, 0];
    angles[sideOf(knees, side)] = [walk.bendDeg + (planted ? 0 : Math.sin(at - Math.PI) * walk.kneeDeg), 0, 0];
    angles[sideOf(arms, side)] = [-forward, 0, 0];
    angles[sideOf(elbows, side)] = [walk.elbowDeg + walk.elbowFollow * Math.max(0, -forward), 0, 0];
  });
  return angles;
}

/**
 * Where frame `k` of `walk`'s loop falls, in radians: the frames stand evenly through one loop.
 * @param {Walk} walk
 * @param {number} k
 */
export const framePhase = (walk, k) => (2 * Math.PI * k) / walk.frames;

/**
 * Frame `k` of `walk`'s loop as a pose file gives its angles, rounded as pose files are written.
 * @param {BuiltRig} rig
 * @param {Gait} gait
 * @param {Walk} walk
 * @param {number} k
 */
export const walkAngles = (rig, gait, walk, k) => rounded(gaitAngles(rig, gait, walk, framePhase(walk, k)));

/**
 * What a clip of `walk` says beside its frames: a loop in place, both feet once over the frames, the ground it covers
 * and the pace it was drawn for. Every clip of a walk, empty-handed or holding something, says the same, since its legs
 * are the walk's.
 * @param {BuiltRig} rig
 * @param {Gait} gait
 * @param {Walk} walk
 */
export const walkLoop = (rig, gait, walk) => ({
  kind: 'pose',
  loop: true,
  strideMetres: round4(strideMetres(rig, gait, walk)),
  cycles: 1,
  speedMetresPerSecond: walk.speedMetresPerSecond,
});

/**
 * Of the joints compiling pose file `file` held at the rig's limits (`compilePose`'s `report.clamped`), those the file
 * asked past them. A foot held level (`standing`) stops where its ankle does, as the gait means it to: the crouch walk's
 * planted foot lifts at its ankle's limit.
 * @template {{ bone: string }} T
 * @param {{ level?: readonly string[]; angles?: Readonly<Record<string, unknown>> }} file
 * @param {readonly T[]} clamped
 * @returns {T[]}
 */
export const askedClamps = (file, clamped) =>
  clamped.filter(({ bone }) => !(file.level?.includes(bone) && !file.angles?.[bone]));
