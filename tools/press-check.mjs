// @ts-check
// The press check's pose files (models/poses/press-*.json) from their key frames (models/poses/press-check.libsonnet).
// A frame places the rifle against the posed figure (the stance moves the shoulder and the ground lift moves the whole
// figure), so its pose file states world points that would drift from the frames if written by hand.
// Usage: node tools/press-check.mjs [--built built]
/** @import { HandShape, Hold } from '../site/fingers.mjs' */
/** @import { Mover } from '../site/heldMotion.mjs' */
/** @import { Angles } from '../site/kinematics.mjs' */
/** @import { PoseFile } from '../site/poseFile.mjs' */
/** @import { BuiltRig } from './dollRig.mjs' */
/** @import { Vec3 } from './packages/construct/src/foundation/math.ts' */
/** @import { Anchor, HandSpec, PlacedHold } from './wieldBake.mjs' */
/** @import { HeldWeapon, Manifest, Sidecar } from './wields.mjs' */
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { gunMovers, partOfNode } from '../site/heldMotion.mjs';
import { add, mat3ToQuat, mulMM, mulMV, rotX, rotY, rotZ, sub } from '../site/kinematics.mjs';
import { lookup } from '../site/lookup.mjs';
import { compareNumbered } from './codeUnitOrder.mjs';
import { dollRig } from './dollRig.mjs';
import { dollDressing, PLAYER } from './dress.mjs';
import { readDoll, readDressing } from './dressingFiles.mjs';
import { evaluateJsonnet } from './jsonnet/index.mjs';
import { lookAt, poseJson, r4, shoulderPoints, standing } from './keyFrames.mjs';
import { posePoint } from './packages/motion/src/motion.ts';
import { anchorPoint, graspOf, mapValues } from './wieldBake.mjs';
import { handSocket, heldItems, heldWeapon } from './wields.mjs';

const repo = resolve(import.meta.dirname, '..');
const POSES = 'models/poses';

/** @typedef {Anchor & { on?: string }} RiflePoint A point of the rifle, carried by the moving part it is `on`. */
/**
 * @typedef {Pick<Hold, 'grip' | 'slant' | 'close'> & {
 *   socket: string | { at: RiflePoint; into: Vec3; axis: Vec3 };
 *   pole: Vec3;
 *   beneath?: boolean;
 *   pinch?: Readonly<Record<string, RiflePoint>>;
 * }} LeftHold The left hand's hold, its `socket` one of the check's `sockets` or one the frame states.
 */
/**
 * @typedef {object} PressFrame One key frame of the check.
 * @property {{ pitch: number; yaw: number; roll: number }} carry How the frame turns the rifle, in degrees.
 * @property {Vec3} gripPole
 * @property {RiflePoint} look
 * @property {number} [tilt]
 * @property {{ hold: LeftHold; hands: string | HandShape }} left
 * @property {Readonly<Record<string, number>>} [moved] Each moving part's clock.
 * @property {number} [into] The seconds the move into the frame takes.
 * @property {number} [hold] The seconds the frame stays before the next move.
 */
/**
 * @typedef {object} PressCheck
 * @property {string} rifle
 * @property {Readonly<Record<string, Angles>>} stance
 * @property {Anchor} butt
 * @property {Vec3} pocket
 * @property {Readonly<Record<string, HandSpec>> & { grip: HandSpec }} sockets
 * @property {string} easing
 * @property {Readonly<Record<string, PressFrame>>} frames
 */
/** @typedef {PoseFile & { hold: Record<'hand.R' | 'hand.L', PlacedHold> }} PressPose A pose file of the check, which holds the rifle in both hands. */

/**
 * @param {string} [root]
 * @returns {PressCheck}
 */
export const readPressCheck = (root = repo) =>
  JSON.parse(evaluateJsonnet(`import '${POSES}/press-check.libsonnet'`, root));

/**
 * Each part of a gun its sidecar moves, its motion keyed by the part.
 * @param {Sidecar} entry
 * @returns {Map<string, Mover['motion']>}
 */
export const partMotions = ({ gun = {} }) =>
  new Map(gunMovers(gun).map(({ node, motion }) => [partOfNode(node), motion]));

/**
 * The press check as a clip of its pose files: each key a fixture and the seconds from the start at which the figure
 * stands in it, the frames in their names' numbered order, a held frame keyed where it arrives and where it leaves.
 * @param {Pick<PressCheck, 'frames' | 'easing'>} check
 */
export function pressCheckClip(check) {
  const names = Object.keys(check.frames).sort((a, b) => compareNumbered(a, b));
  /** @type {{ fixture: string; at: number }[]} */
  const keys = [];
  let at = 0;
  for (const [k, name] of names.entries()) {
    const { into, hold = 0 } = lookup(check.frames, name, 'press check frame');
    if (k > 0 && !((into ?? 0) > 0)) throw new Error(`press check ${name}: into must be seconds above 0`);
    if (k === 0 && into !== undefined)
      throw new Error(`press check ${name}: the first frame has nothing to move in from`);
    if (!(hold >= 0)) throw new Error(`press check ${name}: hold must be seconds, 0 or more`);
    at += into ?? 0;
    keys.push({ fixture: name, at });
    if (hold > 0) {
      at += hold;
      keys.push({ fixture: name, at });
    }
  }
  return { keys, easing: check.easing };
}

/**
 * The press check's pose files by name, for `rig`, from `check` (`readPressCheck`), the rifle as `heldWeapon` gives it
 * and the motions of its moving parts (`partMotions`). Each rifle point the check names is read off the rifle's
 * anchors, and one `on` a moving part is carried by that part's motion as far as the frame's `moved` stands it; a
 * frame's hold naming a socket takes that one of the check's `sockets`.
 * @param {BuiltRig} rig
 * @param {PressCheck} check
 * @param {HeldWeapon} rifle
 * @param {ReadonlyMap<string, Mover['motion']>} motions
 * @returns {Record<string, PressPose>}
 */
export function pressCheckPoses(rig, check, rifle, motions) {
  const pocket = shoulderPoints(rig, check.stance)('hand.R', check.pocket);
  /** @param {Anchor} named */
  const restPoint = (named) => anchorPoint(rifle, named);
  const sockets = mapValues(check.sockets, (hand) => handSocket(rifle, hand));
  const butt = restPoint(check.butt);

  // The rifle turned by its carry, yaw then pitch then roll about its own bore, its butt pad in the pocket.
  /** @param {PressFrame['carry']} carry */
  const placed = ({ pitch, yaw, roll }) => {
    const turn = [rotY(yaw), rotX(pitch), rotZ(roll)].reduce(mulMM);
    return { turn, at: sub(pocket, mulMV(turn, butt)) };
  };
  /**
   * @param {ReturnType<typeof placed>} place
   * @param {Vec3} p
   */
  const inWorld = (place, p) => add(mulMV(place.turn, p), place.at);

  /** @param {PressFrame} frame */
  const poseOf = ({ carry, gripPole, look, tilt = 0, left, moved }) => {
    /** @param {RiflePoint} named */
    const point = (named) => {
      if (named.on === undefined) return restPoint(named);
      const motion = motions.get(named.on);
      if (!motion) throw new Error(`press check: ${check.rifle} has no moving ${named.on}`);
      return posePoint(motion, restPoint(named), moved?.[named.on] ?? 0);
    };
    const place = placed(carry);
    const held = { model: check.rifle, at: r4(place.at), turn: r4(mat3ToQuat(place.turn)) };
    const { grip, slant, beneath, pole, pinch, close } = left.hold;
    const socket =
      typeof left.hold.socket === 'string'
        ? lookup(sockets, left.hold.socket, 'press check socket')
        : { ...left.hold.socket, at: point(left.hold.socket.at) };
    const unroll = beneath ? rotZ(-carry.roll) : rotZ(0);
    return {
      ...standing(rig),
      angles: { ...check.stance, ...lookAt(rig, check.stance, inWorld(place, point(look)), { tilt }) },
      hands: { 'hand.R': check.sockets.grip.hands, 'hand.L': left.hands },
      hold: {
        'hand.R': {
          ...held,
          pole: gripPole,
          socket: lookup(sockets, 'grip', 'press check socket'),
          ...graspOf(check.sockets.grip),
        },
        'hand.L': {
          ...held,
          pole,
          socket: {
            at: r4(mulMV(unroll, socket.at)),
            into: r4(mulMV(unroll, socket.into)),
            axis: r4(mulMV(unroll, socket.axis)),
          },
          ...(grip !== undefined ? { grip } : {}),
          ...(slant !== undefined ? { slant } : {}),
          ...(pinch ? { pinch: mapValues(pinch, (p) => r4(point(p))) } : {}),
          ...(close === false ? { close } : {}),
        },
      },
      ...(moved ? { moved: { [check.rifle]: moved } } : {}),
    };
  };
  return mapValues(check.frames, (frame) => poseOf(frame));
}

if (import.meta.main) {
  const { values } = parseArgs({ options: { built: { type: 'string', default: join(repo, 'built') } } });
  const built = resolve(values.built);
  /** @type {Manifest} */
  const manifest = JSON.parse(readFileSync(join(built, 'manifest.json'), 'utf8'));
  const dressing = dollDressing(readDressing(repo), PLAYER);
  const rig = dollRig(readDoll(built, manifest, dressing), dressing);
  const check = readPressCheck(repo);
  const { meshOf, entryOf } = heldItems(built, manifest);
  const rifle = heldWeapon(entryOf(check.rifle), meshOf(check.rifle));
  const poses = pressCheckPoses(rig, check, rifle, partMotions(entryOf(check.rifle)));
  for (const [name, file] of Object.entries(poses))
    writeFileSync(join(repo, POSES, `${name}.json`), `${poseJson(file)}\n`);
  console.log(`${Object.keys(poses).length} press-check poses -> ${POSES}`);
}
