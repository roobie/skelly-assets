// @ts-check
// The compute of the doll's wields (tools/wields.mjs): a class's key frames compiled and blended into clips, and what
// the frames' reports show wrong. It reads only what it is given, so a worker thread can run it and the wield cache
// keep what it returns, keyed by the code this module imports and no more: the driver's files, cache and pool code are
// no part of a bake.
/** @import { Transform, Vec3 } from './packages/construct/src/foundation/math.ts' */
/** @import { Mesh } from '../site/clearance.mjs' */
/** @import { Clip, Frame } from '../site/clipFrames.mjs' */
/** @import { Hold } from '../site/fingers.mjs' */
/** @import { Angles, Quat } from '../site/kinematics.mjs' */
/** @import { BuiltRig } from './dollRig.mjs' */
/** @import { Gait, Walk } from './gait.mjs' */
/** @import { Sockets, Weapon } from './wields.mjs' */
import { decodeFrame, easingOf } from '../site/clipFrames.mjs';
import {
  AXES,
  add,
  applyPoint,
  boneTransforms,
  clampJointAngles,
  mat3ToQuat,
  mulMM,
  mulMV,
  normalize,
  quatToMat3,
  rotAxis,
  rotX,
  rotY,
  rotZ,
  scale,
  sub,
  transformOf,
  transpose,
} from '../site/kinematics.mjs';
import { compilePose, frameAngles } from '../site/poseFile.mjs';
import { armSwing, askedClamps, framePhase, walkAngles, walkLoop } from './gait.mjs';
import { boneIn, lookAt, posedAt, r4, round4, shoulderOf, shoulderPoints, standing, unitQuat } from './keyFrames.mjs';

// What the wields' content files give (models/poses/wields, models/poses/guns), as the bake reads it.

/** A strike's phases in the order it passes through them; the hit lands where `strike` ends. */
export const PHASES = /** @type {const} */ (['windup', 'strike', 'follow', 'recovery']);
/** @typedef {(typeof PHASES)[number]} Phase */
/** @typedef {'windup' | 'hit' | 'follow' | 'drawn'} KeyName The key frames of a strike. */
/** @typedef {Readonly<Record<string, Angles>>} Body The turn of each bone a key frame turns. */
/** @typedef {{ aim: { pitch: number; yaw: number; roll: number }; poles: Readonly<Record<string, Vec3>> }} WeaponAim A held weapon turned at a key frame, and where each holding elbow points. */
/** @typedef {WeaponAim & ({ at: Vec3; pocket?: undefined } | { pocket: Vec3; at?: undefined })} WeaponKey The weapon's grip point or its butt placed from the leading shoulder. */
/** @typedef {{ at: Vec3; pole: Vec3; twist?: number; wrist?: readonly [number, number] }} FreeKey An empty hand at a key frame. */
/**
 * @typedef {object} KeyFrame
 * @property {Body} body
 * @property {WeaponKey} [weapon]
 * @property {Readonly<Record<string, FreeKey>>} [free]
 * @property {{ tilt?: number; jut?: number; lean?: number }} [sight]
 */
/**
 * @typedef {object} Strike
 * @property {number} seconds
 * @property {Readonly<Partial<Record<Phase, number>>>} [shares]
 * @property {Readonly<Partial<Record<Phase, string>>>} [easing]
 * @property {KeyFrame} windup
 * @property {KeyFrame} hit
 * @property {KeyFrame} follow
 * @property {KeyFrame} [drawn]
 */
/** @typedef {{ from: string; offset?: Vec3 }} Anchor A named point of the weapon, moved. */
/** @typedef {Anchor & { into: Vec3; axis: Vec3; seat?: undefined }} Pressed A hand's socket pressed onto the weapon at an anchor. */
/** @typedef {{ seat: number; into: Vec3; from?: undefined }} Seated A hand's socket a seat along the handle. */
/** @typedef {{ hands: string; grip?: number; slant?: number }} Closing How a hand closes on its socket. */
/** @typedef {Closing & (Pressed | Seated)} HandSpec A hand on the weapon: where its socket lies, and how the hand closes on it. */
/** @typedef {{ model: string; lead: string; butt?: Anchor; hands: Readonly<Record<string, HandSpec>> }} ClassWeapon */
/** @typedef {{ arms: string; lean?: number; sway?: number; swayLimitDeg?: number }} Carry How a walk carries the arms. */
/**
 * @typedef {object} WieldClass
 * @property {Vec3} look
 * @property {ClassWeapon} [weapon]
 * @property {Readonly<Record<string, { hands: string }>>} [free]
 * @property {Readonly<Record<string, KeyFrame>>} stances
 * @property {Readonly<Record<string, Carry>>} [walks]
 * @property {Readonly<Record<string, Strike>>} [strikes]
 */
/** @typedef {{ framesPerSecond: number; easing: Readonly<Record<Phase, string>>; classes: Readonly<Record<string, WieldClass>> }} Wields */

/** @typedef {{ weapon?: Weapon | undefined; sockets?: Sockets | undefined }} Carried What a class holds, none of either for a class that holds nothing. */

// What the bake makes.

/** @typedef {Hold & { at: Vec3; turn: Quat; pole: Vec3 }} PlacedHold A held weapon placed, as the elbow's pole is swung about it. */
/**
 * A pose file as `poseOf` writes it: a part with nothing in it is left out.
 * @typedef {ReturnType<typeof standing> & {
 *   angles: Record<string, Angles>;
 *   hands?: Record<string, string>;
 *   reach?: Record<string, { target: Vec3; pole: Vec3; twist: number }>;
 *   hold?: Record<string, PlacedHold>;
 * }} KeyPose
 */
/** @typedef {ReturnType<typeof compilePose>['report']} Report What compiling a pose shows of the limits it asked past, the reaches it fell short of and the grips it closed. */
/** @typedef {{ bone: string; at: Vec3; turn: Quat }} HeldSeat A weapon's grip point and held axes in its leading hand's rest frame. */
/** @typedef {Clip & { kind: string; held?: HeldSeat; hitAtSimSeconds?: number; phases?: { phase: Phase; endsAtSimSeconds: number }[] }} BakedClip */
/** @typedef {{ clips: Record<string, BakedClip>; reports: Record<string, Report[]> }} Baked */
/** @typedef {{ frame: Frame; report: Report; angles: Record<string, Angles>; poles: Record<string, Vec3>; item: Transform | undefined }} Compiled A key frame compiled. */
/** @typedef {{ key?: undefined; at: number; easing?: undefined }} GuardMove The strike's start, the guard, which no move leads into. */
/** @typedef {{ key?: KeyName | undefined; at: number; easing: string }} EasedMove */
/** @typedef {readonly [GuardMove, ...EasedMove[]]} Moves */

/**
 * The entry `id` of `record`, refused by name when it has none.
 * @template T
 * @param {Readonly<Record<string, T>>} record
 * @param {string} id
 * @param {string} kind
 * @returns {T}
 */
export const lookup = (record, id, kind) => {
  const found = record[id];
  if (found === undefined) throw new Error(`no ${kind} named ${id}`);
  return found;
};

/**
 * The key frame `key` of a strike, refused by name when it names none.
 * @param {Strike} spec
 * @param {KeyName} key
 */
export const keyOf = (spec, key) => {
  const frame = spec[key];
  if (!frame) throw new Error(`a strike names no ${key} key`);
  return frame;
};

/**
 * What a class that holds a weapon is given of it, refused by name when it is given none.
 * @param {ClassWeapon} spec
 * @param {Carried} carried
 * @returns {{ weapon: Weapon; sockets: Sockets }}
 */
const carriedOf = (spec, { weapon, sockets }) => {
  if (!weapon || !sockets) throw new Error(`the class holds ${spec.model} but is given no weapon`);
  return { weapon, sockets };
};

/**
 * The point of the weapon its butt pad is, refused by name when the class names none.
 * @param {ClassWeapon} spec
 */
const buttOf = ({ butt, model }) => {
  if (!butt) throw new Error(`${model} is shouldered but names no butt`);
  return butt;
};

// The key frame each phase but the last ends in; the last returns to the guard it began from.
/** @type {Readonly<Partial<Record<Phase, KeyName>>>} */
const ENDS = { windup: 'windup', strike: 'hit', follow: 'follow' };

/**
 * A clip's name: its class, its action (`stance`, `strike` or a walk of the gait) and which of them.
 * @param {string} cls
 * @param {string} action
 * @param {string} kind
 */
export const clipName = (cls, action, kind) => `${cls}_${action}_${kind}`;
/**
 * @param {string} clip
 * @param {string} key
 */
export const keyName = (clip, key) => `${clip}-${key}`;

/**
 * A strike's phases as shares of its span, each `{ phase, from, to }` in `PHASES` order, from its `shares`, the
 * percentage each phase takes; the shares must be positive and sum to 100, so the phases meet end to end.
 * @param {Pick<Strike, 'shares'>} strike
 */
export function strikePhases(strike) {
  const shares = PHASES.map((phase) => ({ phase, share: strike.shares?.[phase] ?? 0 }));
  if (!shares.every(({ share }) => share > 0))
    throw new Error(`a strike gives each of ${PHASES.join(', ')} a positive share`);
  const total = shares.reduce((sum, { share }) => sum + share, 0);
  if (Math.abs(total - 100) > 1e-9) throw new Error(`a strike's shares sum to 100, not ${total}`);
  let from = 0;
  return shares.map(({ phase, share }) => {
    const to = from + share;
    const span = { phase, from: from / 100, to: to / 100 };
    from = to;
    return span;
  });
}

/**
 * A strike's timing as its clip carries it, in Sim seconds: its span, its hit and where each phase ends.
 * @param {Pick<Strike, 'shares' | 'seconds'>} strike
 */
export function strikeTiming(strike) {
  const phases = strikePhases(strike);
  const hit = phases.find(({ phase }) => phase === 'strike');
  if (!hit) throw new Error('a strike has no strike phase');
  /** @param {number} share */
  const seconds = (share) => round4(share * strike.seconds);
  return {
    durationSimSeconds: seconds(1),
    hitAtSimSeconds: seconds(hit.to),
    phases: phases.map(({ phase, to }) => ({ phase, endsAtSimSeconds: seconds(to) })),
  };
}

/**
 * The anchor `from` of the weapon (`heldWeapon`'s `anchors`) moved by `offset` (held axes, metres), in its file.
 * @param {Pick<Weapon, 'anchors' | 'held'>} weapon
 * @param {Anchor} anchor
 * @returns {Vec3}
 */
export function anchorPoint(weapon, { from, offset = [0, 0, 0] }) {
  const anchor = weapon.anchors[from];
  if (!anchor) throw new Error(`the weapon has no ${from} anchor`);
  return add(anchor, mulMV(transpose(weapon.held), offset));
}

// What of a hand's spec its hold passes to the pose file: how deep the item seats in the palm and how it slants across.
/** @param {Pick<HandSpec, 'grip' | 'slant'>} hand */
export const graspOf = ({ grip, slant }) => ({
  ...(grip === undefined ? {} : { grip }),
  ...(slant === undefined ? {} : { slant }),
});

// ---- key frames ----

/**
 * @param {Vec3} a
 * @param {Vec3} b
 * @param {number} w
 * @returns {Vec3}
 */
const lerpV = (a, b, w) => [a[0] + (b[0] - a[0]) * w, a[1] + (b[1] - a[1]) * w, a[2] + (b[2] - a[2]) * w];
/**
 * @template V, R
 * @param {Readonly<Record<string, V>>} object
 * @param {(value: V, key: string) => R} f
 * @returns {Record<string, R>}
 */
export const mapValues = (object, f) =>
  Object.fromEntries(Object.entries(object).map(([key, value]) => [key, f(value, key)]));

// How far ahead of a gun's sight the eyes look down it, far enough that the line they look along is the sight's.
const SIGHT_RANGE = 10;
// The figure's right, the axis a swing forward turns about (models/poses/wields/wields.libsonnet).
/** @type {Vec3} */
const RIGHT = [-1, 0, 0];

/**
 * The pose file of key frame `key` of class `cls` (`readWields().classes`), for `rig`, the weapon (`heldWeapon`) and its
 * hands' sockets (`handSocket`) given when the class wields one. Points are read off the figure as its body angles
 * stand it, from the shoulder of the hand they belong to (`shoulderPoints`). A weapon stands with its grip point at
 * the key's `at`, from the leading hand's shoulder, or, shouldered, with its butt (the class's `butt`, `anchorPoint`)
 * at the key's `pocket`, from the same shoulder. The eyes look at the class's `look`, or down the gun's sight when the
 * key has them `sight` along it, the head carried as `sight` bears it (`lookAt`) to lay the cheek on the stock.
 *
 * Walking, the figure stands in `body` rather than the key's own (`walkingBody`) and its points are read off it, so the
 * weapon rides the walk's lean and bob; but the weapon is turned as the key's own body turns the chest, tipped forward
 * only `lean` degrees of the walk's lean about the point the key places, and then swung `sway` degrees forward about the
 * leading shoulder, turn and point alike.
 * @param {BuiltRig} rig
 * @param {WieldClass} cls
 * @param {KeyFrame} key
 * @param {Weapon} [weapon]
 * @param {Sockets} [sockets]
 * @param {{ body?: Body; lean?: number; sway?: number }} [options]
 * @returns {KeyPose}
 */
export function poseOf(rig, cls, key, weapon, sockets, { body = key.body, lean = 0, sway = 0 } = {}) {
  const chest = transformOf(posedAt(rig, key.body), 'spine');
  const inChest = shoulderPoints(rig, body);
  /** @type {Record<string, Angles>} */
  const angles = { ...body };
  /** @type {Record<string, string>} */
  const hands = {};
  /** @type {Record<string, { target: Vec3; pole: Vec3; twist: number }>} */
  const reach = {};
  /** @type {Record<string, PlacedHold>} */
  const hold = {};
  let look = cls.look;
  if (cls.weapon) {
    const carried = carriedOf(cls.weapon, { weapon, sockets });
    const placed = key.weapon;
    if (!placed) throw new Error(`the key of a class that holds ${cls.weapon.model} places no weapon`);
    const { lead } = cls.weapon;
    const { pitch, yaw, roll } = placed.aim;
    const swing = rotAxis(RIGHT, sway);
    const shoulder = inChest(lead, [0, 0, 0]);
    /** @param {Vec3} p */
    const swung = (p) => add(shoulder, mulMV(swing, sub(p, shoulder)));
    // Turned about the right axis, as a lean forward turns the chest, a forward lean tips the working end down.
    const tip = rotAxis(RIGHT, -lean);
    const r = [swing, tip, chest.r, rotY(yaw), rotX(pitch), rotZ(roll), carried.weapon.held].reduce(mulMM);
    const at = placed.pocket
      ? sub(swung(inChest(lead, placed.pocket)), mulMV(r, anchorPoint(carried.weapon, buttOf(cls.weapon))))
      : sub(swung(inChest(lead, placed.at)), mulMV(r, carried.weapon.at));
    if (key.sight) {
      const { sight } = carried.weapon;
      if (!sight) throw new Error(`${cls.weapon.model} has no sight to look down`);
      look = add(add(at, mulMV(r, sight.eye)), scale(mulMV(r, sight.direction), SIGHT_RANGE));
    }
    for (const [hand, spec] of Object.entries(cls.weapon.hands)) {
      hands[hand] = spec.hands;
      hold[hand] = {
        model: cls.weapon.model,
        at: r4(at),
        turn: r4(mat3ToQuat(r)),
        pole: lookup(placed.poles, hand, 'pole'),
        socket: lookup(carried.sockets, hand, 'socket'),
        ...graspOf(spec),
      };
    }
  }
  Object.assign(angles, lookAt(rig, body, look, key.sight));
  for (const [hand, { hands: shape }] of Object.entries(cls.free ?? {})) {
    const { at, pole, twist = 0, wrist = [0, 0] } = lookup(key.free ?? {}, hand, 'free hand');
    hands[hand] = shape;
    angles[hand] = [wrist[0], 0, wrist[1]];
    reach[hand] = { target: r4(inChest(hand, at)), pole, twist };
  }
  return {
    ...standing(rig),
    angles,
    ...(Object.keys(hands).length > 0 && { hands }),
    ...(Object.keys(reach).length > 0 && { reach }),
    ...(Object.keys(hold).length > 0 && { hold }),
  };
}

// A phase's easing, the wields' own unless the strike names one.
/**
 * @param {Pick<Wields, 'easing'>} wields
 * @param {Pick<Strike, 'easing'>} strike
 * @param {Phase} phase
 */
const easingOfPhase = (wields, strike, phase) => strike.easing?.[phase] ?? wields.easing[phase];

/**
 * The key frames a strike moves through from its guard, in turn, each `{ key, at, easing }`: the key's name in the
 * strike, none for the guard; where it falls, as a share of the strike's span; and how the move into it eases. Each
 * phase but the last ends in its key (`ENDS`) and the recovery in the guard. A strike that names a `drawn` key recovers
 * through it, halfway through the recovery: from the follow's rest it gathers speed into the drawn key and slows from
 * there into the guard, so a guard held high takes the weapon back by where the strike draws it rather than swinging
 * its end out past the hit.
 * @param {Pick<Wields, 'easing'>} wields
 * @param {Pick<Strike, 'shares' | 'easing' | 'drawn'>} spec
 * @returns {Moves}
 */
export function strikeMoves(wields, spec) {
  return [
    { at: 0 },
    ...strikePhases(spec).flatMap(
      /** @returns {EasedMove[]} */
      ({ phase, from, to }) =>
        phase === 'recovery' && spec.drawn
          ? [
              { key: 'drawn', at: (from + to) / 2, easing: 'ease-in' },
              { at: to, easing: 'ease-out' },
            ]
          : [{ key: ENDS[phase], at: to, easing: easingOfPhase(wields, spec, phase) }],
    ),
  ];
}

// How far an elbow may swing from its pole, in degrees, nearest first.
const SWINGS = [0, ...Array.from({ length: 6 }, (_, i) => 10 * (i + 1)).flatMap((swing) => [swing, -swing])];

// Bone `id` and every bone below it. Parents come first in the rig.
/**
 * @param {BuiltRig} rig
 * @param {string} id
 */
const limbFrom = (rig, id) => {
  const ids = new Set([id]);
  for (const bone of rig.bones) if (bone.parent !== null && ids.has(bone.parent)) ids.add(bone.id);
  return ids;
};

// The bones that move a hand to a hold: its arm from the shoulder down, the digits too.
/**
 * @param {BuiltRig} rig
 * @param {string} hand
 */
const armBones = (rig, hand) => limbFrom(rig, shoulderOf(rig, hand).id);

// The digits of `hand`: every bone below it.
/**
 * @param {BuiltRig} rig
 * @param {string} hand
 */
const digitsOf = (rig, hand) => [...limbFrom(rig, hand)].filter((id) => id !== hand);

/**
 * The holds of a pose file (`hold`) with each elbow's pole swung `swing` degrees about the line from its shoulder, as
 * `stood` (bone transforms) stands it, to its socket on the item, which moves the elbow and leaves the hand where it is.
 * @param {BuiltRig} rig
 * @param {Readonly<Record<string, PlacedHold>>} hold
 * @param {ReadonlyMap<string, Transform>} stood
 * @param {number} swing
 */
const swungHolds = (rig, hold, stood, swing) =>
  mapValues(hold, (entry, id) => {
    const shoulder = shoulderOf(rig, id);
    const item = { r: quatToMat3(entry.turn), t: entry.at };
    const reach = sub(applyPoint(item, entry.socket.at), applyPoint(transformOf(stood, shoulder.id), shoulder.head));
    return { ...entry, pole: mulMV(rotAxis(normalize(reach), swing), entry.pole) };
  });

// How far a compiled pose's joints were asked past their limits, in degrees summed.
/** @param {{ report: Report }} compiled */
const bent = ({ report }) =>
  report.clamped.reduce(
    (sum, { asked, held }) => sum + AXES.map((i) => Math.abs(asked[i] - held[i])).reduce((s, x) => s + x, 0),
    0,
  );

/**
 * The pose `compileAt(swing)` compiles with its elbows swung by the least of `SWINGS` that holds every joint within its
 * limits, else the one asking least past them: poles that hold a wrist within its limits in one pose do not in every
 * pose near it, and swinging the elbow about the line from shoulder to grip turns the wrist without moving the hand.
 * @template {{ report: Report }} T
 * @param {(swing: number) => T} compileAt
 * @returns {T}
 */
function leastBent(compileAt) {
  /** @type {T | undefined} */
  let best;
  for (const swing of SWINGS) {
    const compiled = compileAt(swing);
    if (bent(compiled) === 0) return compiled;
    if (!best || bent(compiled) < bent(best)) best = compiled;
  }
  if (!best) throw new Error('an elbow has no swing to try');
  return best;
}

/**
 * The body of a key (`key.body`) as frame `step` of a walk (`walkAngles`) carries it: the gait's legs, knees and lean,
 * the key's trunk turned on top, a bone both turn (the spine) turned by both. The key's legs give way to the gait's, and
 * the gait's arms are left out for the hands to carry to the weapon; the feet stand level.
 * @param {Gait} gait
 * @param {Body} body
 * @param {Readonly<Record<string, Angles>>} step
 */
function walkingBody(gait, body, step) {
  const { legs, knees, feet, arms, elbows, lean } = gait.bones;
  const walked = new Set([...legs, ...knees, ...feet, ...arms, ...elbows]);
  /** @type {Record<string, Angles>} */
  const angles = Object.fromEntries(Object.entries(body).filter(([id]) => !walked.has(id)));
  for (const id of [...legs, ...knees, ...lean])
    angles[id] = add(angles[id] ?? [0, 0, 0], lookup(step, id, 'walk angle'));
  return angles;
}

/**
 * Where the weapon rides on its leading hand: the transform `{ r, t }` that carries the weapon's file into the hand
 * bone's rest frame, read off a compiled frame and the weapon's world transform in it. The palm sits on its socket in
 * every key frame, so one seat serves the class.
 * @param {BuiltRig} rig
 * @param {Frame} frame
 * @param {Transform | undefined} item
 * @param {string} lead
 * @returns {Transform}
 */
function seatOn(rig, frame, item, lead) {
  if (!item) throw new Error(`the frame holds nothing in ${lead}`);
  const hand = transformOf(boneTransforms(rig.bones, decodeFrame(frame)), lead);
  const back = transpose(hand.r);
  return { r: mulMM(back, item.r), t: mulMV(back, sub(item.t, hand.t)) };
}

/**
 * The seat as a game reads it: the leading hand's bone, and the weapon's grip point and held axes (working end +z, up
 * +y) in that bone's rest frame, so the bone's transform carries them and a game seats any weapon of the class by its
 * own grip. The turn is unit length as written, so a game checks it as strictly as any other rotation.
 * @param {Transform} seat
 * @param {Weapon} weapon
 * @param {string} lead
 * @returns {HeldSeat}
 */
const heldSeat = (seat, weapon, lead) => ({
  bone: lead,
  at: r4(add(mulMV(seat.r, weapon.at), seat.t)),
  turn: unitQuat(r4(mat3ToQuat(mulMM(seat.r, transpose(weapon.held))))),
});

/**
 * Every wield baked for a game: stances as one-frame clips, and strikes as clips of frames evenly through their span.
 * Between key frames each joint turns from one key's angles to the next's by its phase's easing, as the pose page blends
 * them, so a swing sweeps an arc and no joint passes its limits. The weapon rides the leading hand; any other hand on it
 * takes it again by its socket in every frame, its elbow swung as far as its wrist needs. A strike carries its phases'
 * ends and its hit in Sim seconds; a weapon class's clips carry the held seat (`heldSeat`). Each walk of `gait`
 * (readLocomotion) is baked in each stance its class walks in (`walkClips`). Returns the clips by name and each frame's
 * pose report by clip, for a caller that checks them. `set` is one of `wieldModels`' sets: `{ wields, weapons, gait }`.
 * @param {BuiltRig} rig
 * @param {{ wields: Wields; weapons: Readonly<Record<string, Carried>>; gait: Gait }} set
 * @param {(model: string) => Mesh} meshOf
 * @returns {Baked}
 */
export function wieldClips(rig, { wields, weapons, gait }, meshOf) {
  const baked = Object.entries(wields.classes).map(([name, cls]) =>
    classClips(rig, wields, gait, name, cls, lookup(weapons, name, 'weapons of a class'), meshOf),
  );
  return {
    clips: Object.fromEntries(baked.flatMap(({ clips }) => Object.entries(clips))),
    reports: Object.fromEntries(baked.flatMap(({ reports }) => Object.entries(reports))),
  };
}

// One class's clips and their frames' reports, as `wieldClips` bakes them. A class reads nothing of another, so each
// is the unit the bake caches.
/**
 * @param {BuiltRig} rig
 * @param {Pick<Wields, 'easing' | 'framesPerSecond'>} wields
 * @param {Gait} gait
 * @param {string} name
 * @param {WieldClass} cls
 * @param {Carried} carried
 * @param {(model: string) => Mesh} meshOf
 * @returns {Baked}
 */
function classClips(rig, wields, gait, name, cls, carried, meshOf) {
  const { weapon, sockets } = carried;
  /** @type {Record<string, BakedClip>} */
  const clips = {};
  /** @type {Record<string, Report[]>} */
  const reports = {};
  const header = standing(rig);
  /**
   * @param {KeyFrame} key
   * @returns {Compiled}
   */
  const compileKey = (key) => {
    const file = poseOf(rig, cls, key, weapon, sockets);
    const { frame, report, held } = compilePose(rig, file, { meshOf });
    // Read back within the limits the frame was posed to, past rounding, so a blend of two keys stays inside them.
    const angles = mapValues(frameAngles(rig, frame), (turn, id) => clampJointAngles(boneIn(rig, id), turn));
    return {
      frame,
      report,
      angles,
      poles: mapValues(file.hold ?? {}, ({ pole }) => pole),
      item: cls.weapon ? held[cls.weapon.lead] : undefined,
    };
  };
  const stances = mapValues(cls.stances, compileKey);
  const guard = lookup(stances, 'guard', 'stance');
  const armed = cls.weapon && { spec: cls.weapon, ...carriedOf(cls.weapon, carried) };
  const grip = armed && { ...armed, seat: seatOn(rig, guard.frame, guard.item, armed.spec.lead) };
  const held = grip ? { held: heldSeat(grip.seat, grip.weapon, grip.spec.lead) } : {};
  const others = grip ? Object.keys(grip.spec.hands).filter((hand) => hand !== grip.spec.lead) : [];
  const regripped = new Set(others.flatMap((hand) => [...armBones(rig, hand)]));
  // The frame `w` of the way from compiled key `a` to `b`.
  /**
   * @param {Compiled} a
   * @param {Compiled} b
   * @param {number} w
   */
  const between = (a, b, w) => {
    const ids = [...new Set([...Object.keys(a.angles), ...Object.keys(b.angles)])].filter((id) => !regripped.has(id));
    /** @type {Record<string, Angles>} */
    const angles = Object.fromEntries(
      ids.map((id) => [id, lerpV(a.angles[id] ?? [0, 0, 0], b.angles[id] ?? [0, 0, 0], w)]),
    );
    const posed = compilePose(rig, { ...header, angles });
    if (!grip || others.length === 0) return posed;
    const stood = boneTransforms(rig.bones, decodeFrame(posed.frame));
    const hand = transformOf(stood, grip.spec.lead);
    const item = { r: mulMM(hand.r, grip.seat.r), t: add(mulMV(hand.r, grip.seat.t), hand.t) };
    /** @type {Record<string, string>} */
    const hands = Object.fromEntries(others.map((id) => [id, lookup(grip.spec.hands, id, 'hand').hands]));
    /** @type {Record<string, PlacedHold>} */
    const hold = Object.fromEntries(
      others.map((id) => [
        id,
        {
          model: grip.spec.model,
          at: item.t,
          turn: mat3ToQuat(item.r),
          pole: normalize(lerpV(normalize(lookup(a.poles, id, 'pole')), normalize(lookup(b.poles, id, 'pole')), w)),
          socket: lookup(grip.sockets, id, 'socket'),
          ...graspOf(lookup(grip.spec.hands, id, 'hand')),
        },
      ]),
    );
    // The keys' poles hold the wrist within its limits at the keys, not always between them.
    return leastBent((swing) =>
      compilePose(rig, { ...header, angles, hands, hold: swungHolds(rig, hold, stood, swing) }, { meshOf }),
    );
  };
  for (const [stance, { frame, report }] of Object.entries(stances)) {
    clips[clipName(name, 'stance', stance)] = { kind: 'pose', loop: false, ...held, frames: [frame] };
    reports[clipName(name, 'stance', stance)] = [report];
  }
  for (const [strike, spec] of Object.entries(cls.strikes ?? {})) {
    const clip = clipName(name, 'strike', strike);
    const moves = strikeMoves(wields, spec);
    const keys = moves.map(({ key }) => (key ? compileKey(keyOf(spec, key)) : guard));
    const count = Math.max(2, Math.round(spec.seconds * wields.framesPerSecond) + 1);
    const baked = Array.from({ length: count }, (_, k) => {
      const at = k / (count - 1);
      const i = moves.slice(0, -1).findLastIndex(({ at: from }) => from <= at);
      const [from, to, a, b] = [moves[i], moves[i + 1], keys[i], keys[i + 1]];
      if (!from || !to || !a || !b) throw new Error(`${clip}: no key frames about ${at} of the strike`);
      return between(a, b, easingOf(to.easing, i)((at - from.at) / (to.at - from.at)));
    });
    clips[clip] = {
      kind: 'pose',
      loop: false,
      ...strikeTiming(spec),
      ...held,
      frames: baked.map(({ frame }) => frame),
    };
    reports[clip] = baked.map(({ report }) => report);
  }
  const walks = walkClips(rig, gait, name, cls, carried, stances, held, meshOf);
  return { clips: { ...clips, ...walks.clips }, reports: { ...reports, ...walks.reports } };
}

/**
 * What `bakeClass` is given: all that `classClips` reads of a class, as plain data, so a cache can key it as JSON and a
 * worker be posted it. `weapon` and `sockets` are the class's weapon and its hands' sockets; a class with no weapon has
 * an empty `weapon` and no `sockets`. `mesh` is the class's weapon's model at rest, null for a class with none.
 * @typedef {{
 *   rig: BuiltRig;
 *   easing: Wields['easing'];
 *   framesPerSecond: number;
 *   gait: Gait;
 *   name: string;
 *   cls: WieldClass;
 *   mesh: Mesh | null;
 * } & ({ weapon: Weapon; sockets: Sockets } | { weapon: Record<string, never>; sockets?: undefined })} BakeTask
 */

/**
 * One class's clips and the problems its frames show (`wieldProblems`), from the task alone. A class keeps its problems
 * rather than its reports, which the cache could not carry whole.
 * @param {BakeTask} task
 */
export function bakeClass(task) {
  const { rig, easing, framesPerSecond, gait, name, cls, mesh } = task;
  const { clips, reports } = classClips(
    rig,
    { easing, framesPerSecond },
    gait,
    name,
    cls,
    task.sockets ? { weapon: task.weapon, sockets: task.sockets } : {},
    () => {
      if (!mesh) throw new Error(`${name} holds no model to pose a hand on`);
      return mesh;
    },
  );
  return { clips, problems: wieldProblems(reports) };
}

/**
 * The held walks of class `name`, as `classClips` bakes them: each walk of `gait` in each stance the class walks in
 * (`cls.walks`), named `<class>_<walk>_<stance>`, shaped as the empty walk (`walkLoop`) with the class's `held` seat, and
 * their frames' reports. The arms carry as the stance's `arms` says (models/poses/wields/wields.libsonnet). `stances`
 * are the class's stances compiled. A walk frame stands its feet level, so where a planted foot stops at its ankle's
 * limit, as the gait means it to, its report leaves the stop out (`askedClamps`).
 * @param {BuiltRig} rig
 * @param {Gait} gait
 * @param {string} name
 * @param {WieldClass} cls
 * @param {Carried} carried
 * @param {Readonly<Record<string, Compiled>>} stances
 * @param {{ held?: HeldSeat }} held
 * @param {(model: string) => Mesh} meshOf
 * @returns {Baked}
 */
function walkClips(rig, gait, name, cls, { weapon, sockets }, stances, held, meshOf) {
  const lead = cls.weapon?.lead;
  // Which of the gait's arms (left then right) is the leading hand's.
  /** @param {string} hand */
  const leadSide = (hand) => {
    const side = gait.bones.arms.indexOf(shoulderOf(rig, hand).id);
    if (side < 0) throw new Error(`${name}: the gait swings no arm of ${hand}`);
    return side;
  };
  /** @param {Omit<KeyPose, 'hands'>} file */
  const compileStep = (file) => {
    const { frame, report } = compilePose(rig, file, { meshOf });
    const clamped = askedClamps(file, report.clamped);
    return { frame, report: { ...report, clamped } };
  };
  // The digits of `hands` as the compiled stance angles `closed` stand them, a digit it leaves at rest open.
  /**
   * @param {readonly string[]} hands
   * @param {Readonly<Record<string, Angles>>} closed
   * @returns {Record<string, Angles>}
   */
  const closedDigits = (hands, closed) =>
    Object.fromEntries(hands.flatMap((hand) => digitsOf(rig, hand).map((id) => [id, closed[id] ?? [0, 0, 0]])));
  /** @type {Readonly<Record<string, (stance: string, carry: Carry, walk: Walk, k: number) => { frame: Frame; report: Report }>>} */
  const carries = {
    // The stance's hands kept on the weapon over the walking body (`walkingBody`), the weapon placed by the key
    // (`poseOf`), tipped by `lean`, that share of the walk's lean, and swayed by `sway`, that share of the leading arm's
    // swing, never past `swayLimitDeg` either way; each hand taking its socket by reach, its elbow swung as far as its
    // wrist needs (`leastBent`), the head aimed again. The palms stand on the stance's sockets, so the digits close as
    // the stance's did rather than closing again by contact, most of a bake's cost.
    held: (stance, { lean = 0, sway = 0, swayLimitDeg = Infinity }, walk, k) => {
      const key = lookup(cls.stances, stance, 'stance');
      const body = walkingBody(gait, key.body, walkAngles(rig, gait, walk, k));
      const swing = lead ? sway * armSwing(walk, framePhase(walk, k), leadSide(lead)) : 0;
      const {
        hands = {},
        hold,
        ...file
      } = poseOf(rig, cls, key, weapon, sockets, {
        body,
        lean: lean * walk.leanDeg,
        sway: Math.max(-swayLimitDeg, Math.min(swayLimitDeg, swing)),
      });
      file.angles = { ...file.angles, ...closedDigits(Object.keys(hands), lookup(stances, stance, 'stance').angles) };
      if (!hold) return compileStep(file);
      const open = mapValues(hold, (entry) => ({ ...entry, close: false }));
      const stood = posedAt(rig, body);
      return leastBent((turn) => compileStep({ ...file, hold: swungHolds(rig, open, stood, turn) }));
    },
    // The arms swinging as in the empty walk, each hand the class closes (the leading hand, any free hand) turned and
    // closed as the stance's, the leading forearm twisted as the stance's, so the weapon hangs from the hand as there;
    // a second hand on the weapon lets go, open.
    swing: (stance, _carry, walk, k) => {
      const closed = lookup(stances, stance, 'stance').angles;
      /** @type {Record<string, Angles>} */
      const angles = walkAngles(rig, gait, walk, k);
      for (const hand of [...(lead ? [lead] : []), ...Object.keys(cls.free ?? {})]) {
        angles[hand] = closed[hand] ?? [0, 0, 0];
        Object.assign(angles, closedDigits([hand], closed));
      }
      if (lead) {
        const forearm = boneIn(rig, lead).parent;
        const turn = forearm === null ? undefined : angles[forearm];
        if (forearm === null || !turn) throw new Error(`${name}: the gait swings no forearm of ${lead}`);
        const [flex, , abduct] = turn;
        angles[forearm] = [flex, closed[forearm]?.[1] ?? 0, abduct];
      }
      return compileStep({ ...standing(rig), angles });
    },
  };
  /** @type {Record<string, BakedClip>} */
  const clips = {};
  /** @type {Record<string, Report[]>} */
  const reports = {};
  for (const [stance, carry] of Object.entries(cls.walks ?? {})) {
    const step = carries[carry.arms];
    if (!step) throw new Error(`${name}: walks ${stance} with its arms ${carry.arms}, not held or swing`);
    for (const [walkName, walk] of Object.entries(gait.walks)) {
      const baked = Array.from({ length: walk.frames }, (_, k) => step(stance, carry, walk, k));
      const clip = clipName(name, walkName, stance);
      clips[clip] = { ...walkLoop(rig, gait, walk), ...held, frames: baked.map(({ frame }) => frame) };
      reports[clip] = baked.map(({ report }) => report);
    }
  }
  return { clips, reports };
}

/**
 * What the pose reports of baked frames (`wieldClips`) show wrong, one line each: a joint asked past its limit, a reach
 * short of its target, a digit's pinch off its point. A game plays the frames as they are, so none may stand.
 * @param {Readonly<Record<string, readonly Report[]>>} reports
 */
export function wieldProblems(reports) {
  return Object.entries(reports).flatMap(([clip, frames]) =>
    frames.flatMap(({ clamped, residuals, grips = {} }, k) => [
      ...clamped.map(({ bone }) => `${clip} frame ${k}: ${bone} asks past a limit`),
      ...Object.entries(residuals)
        .filter(([, left]) => !(left < 1e-6))
        .map(([id, left]) => `${clip} frame ${k}: ${id} falls ${left} m short`),
      ...Object.entries(grips).flatMap(([hand, digits]) =>
        // Only a pinched digit has a point to be off.
        Object.entries(digits).flatMap(([digit, grip]) =>
          grip.residual !== undefined && grip.residual > 1e-3
            ? [`${clip} frame ${k}: ${hand} ${digit} pinches ${grip.residual} m off`]
            : [],
        ),
      ),
    ]),
  );
}
