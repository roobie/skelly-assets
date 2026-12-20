// What the generators of key-frame pose files share (tools/press-check.mjs, tools/wields.mjs, tools/locomotion.mjs):
// how a pose file stands the figure and the figure so stood, so a frame's points are read off the figure as the pose
// file will stand it, the head turned to look at a point, how a clip's frames are spaced between its key frames, and
// the layout pose files are written in; and the rounding that pose files and the clips files a game downloads are both
// written with.
/** @import { Transform, Vec3 } from './packages/construct/src/foundation/math.ts' */
/** @import { BuiltRig } from './dollRig.mjs' */
/** @import { Frame } from '../site/clipFrames.mjs' */
/** @import { Angles, Quat } from '../site/kinematics.mjs' */
import { decodeFrame, easingOf } from '../site/clipFrames.mjs';
import { add, applyPoint, mulMV, sub, transformOf } from '../site/kinematics.mjs';
import { compilePose } from '../site/poseFile.mjs';
import { boneTransforms } from './packages/mobgen/src/core/pose.ts';

const DEG = Math.PI / 180;
/** @param {number} places */
export const roundTo = (places) => (/** @type {number} */ x) => Math.round(x * 10 ** places) / 10 ** places || 0;
export const round4 = roundTo(4);
/** The decimal places a clip frame's root and rotations are written to. */
export const CLIP_PLACES = 7;
/**
 * A vector or quaternion with each component rounded as pose files are written.
 * @overload
 * @param {Vec3} v
 * @returns {Vec3}
 */
/**
 * @overload
 * @param {Quat} v
 * @returns {Quat}
 */
/**
 * @param {readonly number[]} v
 * @returns {readonly number[]}
 */
export function r4(v) {
  return v.map(round4);
}
/**
 * A clip frame with its root and rotations rounded to `places`. A rounded quaternion is off unit length by the rounding
 * alone. A game (skelly) checks every frame rotation is unit length within 1e-6 (packages/engine/src/core/schema/
 * actors.ts, `UNIT_TOLERANCE`, `UnitQuatSchema`, `PoseFrameSchema`) and its `quatToMat3` (boneMath.ts) does not divide by
 * the length. A rounded component is off by at most half a unit of the last place and a unit quaternion's components
 * sum in magnitude to at most 2, so the length is off by at most 10^-places: six places reach the 1e-6 exactly, and
 * seven is the fewest inside it.
 * @param {Frame} frame
 * @param {number} [places]
 * @returns {Frame}
 */
export const roundFrame = ({ root, rotations }, places = CLIP_PLACES) => {
  const round = roundTo(places);
  return {
    root: [round(root[0]), round(root[1]), round(root[2])],
    rotations: Object.fromEntries(
      Object.entries(rotations).map(([id, [x, y, z, w]]) => [id, [round(x), round(y), round(z), round(w)]]),
    ),
  };
};
/**
 * The clips as a clips file a game downloads holds them: every frame, and an idle's base frame, rounded. The bake works
 * on exact frames and rounds once, here, at the write.
 * @template {{ frames?: readonly Frame[]; base?: Frame }} C
 * @param {Readonly<Record<string, C>>} clips
 * @param {number} [places]
 * @returns {Record<string, C>}
 */
export const roundedClips = (clips, places = CLIP_PLACES) =>
  Object.fromEntries(
    Object.entries(clips).map(([name, clip]) => [
      name,
      {
        ...clip,
        ...(clip.frames && { frames: clip.frames.map((frame) => roundFrame(frame, places)) }),
        ...(clip.base && { base: roundFrame(clip.base, places) }),
      },
    ]),
  );
/**
 * A rounded quaternion scaled back to unit length.
 * @param {Quat} q
 * @returns {Quat}
 */
export const unitQuat = (q) => {
  const n = Math.hypot(...q);
  const [x, y, z, w] = q;
  return [x / n, y / n, z / n, w / n];
};

/**
 * The vector `w` of the way from `a` to `b`.
 * @param {Vec3} a
 * @param {Vec3} b
 * @param {number} w
 * @returns {Vec3}
 */
export const lerpV = (a, b, w) => [a[0] + (b[0] - a[0]) * w, a[1] + (b[1] - a[1]) * w, a[2] + (b[2] - a[2]) * w];

/**
 * @typedef {object} KeyMove A key frame's place in its clip and how the clip moves into it.
 * @property {number} at Its share of the clip's span: the first at 0, a finite clip's last at 1, a loop's last moving
 *   on to its first over the rest of the span.
 * @property {string | undefined} [easing] How the clip moves into it from the key before (`EASINGS`), evenly if
 *   unnamed.
 */
/**
 * @typedef {object} KeySpan A clip's span: once over `seconds`, or a loop every `seconds`.
 * @property {number} seconds
 * @property {boolean} [loop]
 */

/**
 * Where each frame of a clip falls, as a share of its span: evenly at `framesPerSecond`, a finite clip's first at its
 * start and its last at its end, a loop's last a frame short of its end, as it moves on to its first.
 * @param {KeySpan} span
 * @param {number} framesPerSecond
 * @returns {number[]}
 */
export function frameShares({ seconds, loop = false }, framesPerSecond) {
  const steps = Math.round(seconds * framesPerSecond);
  const count = Math.max(2, loop ? steps : steps + 1);
  return Array.from({ length: count }, (_, k) => k / (loop ? count : count - 1));
}

/**
 * The two keys a share `at` of a clip's span falls between, `from` and `to`, and how far it has moved from one to the
 * other, `w`, by the easing of the move into `to`.
 * @template {KeyMove} K
 * @param {readonly K[]} keys
 * @param {boolean} loop
 * @param {number} at
 */
export function keysAbout(keys, loop, at) {
  const i = (loop ? keys : keys.slice(0, -1)).findLastIndex(({ at: start }) => start <= at);
  const j = loop ? (i + 1) % keys.length : i + 1;
  const [from, to] = [keys[i], keys[j]];
  if (!from || !to) throw new RangeError(`no key frames about ${at} of the clip`);
  const end = j === 0 ? 1 : to.at;
  return { from, to, w: easingOf(to.easing, i)((at - from.at) / (end - from.at)) };
}

/**
 * A clip's frames from its key frames: one at each of its `frameShares`, made by `between` from the keys it falls
 * between and how far it has moved from one to the other (`keysAbout`). What a frame is, and how it stands, is the
 * caller's.
 * @template {KeyMove} K
 * @template F
 * @param {KeySpan} span
 * @param {number} framesPerSecond
 * @param {readonly K[]} keys
 * @param {(from: K, to: K, w: number) => F} between
 * @returns {F[]}
 */
export const keyedFrames = (span, framesPerSecond, keys, between) =>
  frameShares(span, framesPerSecond).map((at) => {
    const { from, to, w } = keysAbout(keys, span.loop ?? false, at);
    return between(from, to, w);
  });

/**
 * The head of a generated pose file for `rig`: the figure stood on the ground on level feet. The feet are the player
 * doll's bones, as the generators that use this (wields, press check) are the player's.
 * @param {Pick<BuiltRig, 'id' | 'revision'>} rig
 */
export const standing = (rig) => ({
  rig: { id: rig.id, revision: rig.revision },
  ground: true,
  level: ['foot.R', 'foot.L'],
});

/**
 * The rig posed by `angles` and stood as `standing` stands it: the world transform of each bone by id.
 * @param {BuiltRig} rig
 * @param {Readonly<Record<string, Angles>>} angles
 * @returns {Map<string, Transform>}
 */
export const posedAt = (rig, angles) =>
  boneTransforms(rig.bones, decodeFrame(compilePose(rig, { ...standing(rig), angles }).frame));

/**
 * The bone `id` of a rig, refused by name when it has none.
 * @param {BuiltRig} rig
 * @param {string} id
 */
export const boneIn = (rig, id) => {
  const bone = rig.bones.find((b) => b.id === id);
  if (!bone) throw new Error(`the rig has no bone ${id}`);
  return bone;
};

/**
 * The first bone of the chain that reaches `hand`: its shoulder.
 * @param {BuiltRig} rig
 * @param {string} hand
 */
export const shoulderOf = (rig, hand) => {
  const { reach } = boneIn(rig, hand);
  if (!reach) throw new Error(`${hand} is no reach bone`);
  return boneIn(rig, reach.chain[0]);
};

/**
 * Where a point a key frame gives from the shoulder of `hand`, in the chest's frame, stands in the world as `angles`
 * stand the figure: `(hand, p) => point`. Key frames give points so, as a twisting or leaning chest carries the hands
 * and a shouldered stock round with it.
 * @param {BuiltRig} rig
 * @param {Readonly<Record<string, Angles>>} angles
 * @returns {(hand: string, p: Vec3) => Vec3}
 */
export function shoulderPoints(rig, angles) {
  const chest = transformOf(posedAt(rig, angles), 'spine');
  return (hand, p) => applyPoint(chest, add(shoulderOf(rig, hand).head, p));
}

/** @typedef {{ neck: Angles; head: Angles }} Look The neck and head angles of a head turned to look at a point. */

// A look is turned again until its face misses by less than this many degrees on every axis, or for at most so many
// passes, as one held past a joint's limit never closes. A head bowed and tilted at once overshoots each pass by a
// little less than it did the last, so it closes slowly.
const LOOK_TOLERANCE = 0.01;
const LOOK_PASSES = 96;

// One axis of a look shared between two joints in proportion to how far each turns that way, past what each already
// turns (`fromA`, `fromB`), so a neck jutted forward keeps less of its forward bend for the look.
/**
 * @param {number} angle
 * @param {readonly [number, number]} limitsA
 * @param {readonly [number, number]} limitsB
 * @param {number} [fromA]
 * @param {number} [fromB]
 * @returns {[number, number]}
 */
const share = (angle, limitsA, limitsB, fromA = 0, fromB = 0) => {
  const [lowA, highA] = limitsA,
    [lowB, highB] = limitsB;
  const a = angle >= 0 ? highA - fromA : -(lowA - fromA),
    b = angle >= 0 ? highB - fromB : -(lowB - fromB);
  return [(angle * a) / (a + b), (angle * b) / (a + b)];
};

/**
 * The neck and head angles that bring the eyes (the rig's `eye`, on the head, along the model's axes) onto `target` past
 * the trunk's own lean and twist, as `bearing` carries the head: tilted `tilt` degrees toward the figure's right, jutted forward by
 * the neck bending `jut` degrees forward and the head as far back, and leant `lean` degrees forward of the line the
 * eyes look along, as a head bowed over a stock looks out from under the brow. The tilt and lean are the face's own,
 * against the world's upright: each pass measures the posed face's heading, pitch and tilt and turns the look by what
 * they miss, since the neck's and head's tilt is taken about the trunk's forward axis, and once the trunk twists away
 * from the target, a tilt about that axis lifts the face and leans the head back. Turning the head moves the eyes, so
 * the aim is taken again from where they end. A look that never settles throws, so a target out of the neck's and
 * head's reach fails the pose rather than writing a head left wherever the last pass turned it.
 * @param {BuiltRig} rig
 * @param {Readonly<Record<string, Angles>>} angles
 * @param {Vec3} target
 * @param {{ tilt?: number; jut?: number; lean?: number }} [bearing]
 * @returns {Look}
 */
export function lookAt(rig, angles, target, { tilt = 0, jut = 0, lean = 0 } = {}) {
  if (rig.eye?.bone !== 'head')
    throw new Error(
      `rig: a look aims an eye on a bone named head, and this doll's eye is ${rig.eye ? `on ${rig.eye.bone}` : 'missing'}`,
    );
  const eyeAt = rig.eye.at;
  const { limits: neckLimits } = boneIn(rig, 'neck');
  const { limits: headLimits, head: headJoint } = boneIn(rig, 'head');
  let pitch = 0,
    twist = 0,
    roll = tilt;
  /** @type {Look | undefined} */
  let look;
  for (let pass = 0; pass < LOOK_PASSES; pass++) {
    const [neckPitch, headPitch] = share(pitch, neckLimits.flex, headLimits.flex, jut, lean - jut);
    const [neckTwist, headTwist] = share(twist, neckLimits.twist, headLimits.twist);
    const [neckTilt, headTilt] = share(roll, neckLimits.abduct, headLimits.abduct);
    look = {
      neck: r4([neckPitch + jut, neckTwist, neckTilt]),
      head: r4([headPitch - jut + lean, headTwist, headTilt]),
    };
    const head = transformOf(posedAt(rig, { ...angles, ...look }), 'head');
    const d = sub(target, applyPoint(head, add(headJoint, eyeAt)));
    const [x, y, z] = mulMV(head.r, [0, 0, 1]);
    const up = mulMV(head.r, [0, 1, 0]);
    /** @type {Vec3} */
    const miss = [
      -Math.atan2(d[1], Math.hypot(d[0], d[2])) / DEG + lean + Math.asin(y) / DEG,
      (Math.atan2(d[0], d[2]) - Math.atan2(x, z)) / DEG,
      tilt - Math.asin((x * up[2] - z * up[0]) / Math.hypot(x, z)) / DEG,
    ];
    if (miss.every((m) => Math.abs(m) < LOOK_TOLERANCE)) return look;
    pitch += miss[0];
    twist += miss[1];
    roll += miss[2];
  }
  throw new Error(`the eyes do not settle on [${target}] in ${LOOK_PASSES} passes, the look ${JSON.stringify(look)}`);
}

/**
 * A pose file's JSON laid out as the hand-written ones are: one key per line, each value on its key's line while it fits.
 * @param {unknown} value
 * @returns {string}
 */
const inline = (value) => {
  if (Array.isArray(value)) return `[${value.map(inline).join(', ')}]`;
  if (typeof value !== 'object' || value === null) return JSON.stringify(value);
  const entries = Object.entries(value).map(([key, v]) => `${JSON.stringify(key)}: ${inline(v)}`);
  return entries.length ? `{ ${entries.join(', ')} }` : '{}';
};
/**
 * @param {unknown} value
 * @param {string} [indent]
 * @returns {string}
 */
export function poseJson(value, indent = '') {
  const flat = inline(value);
  if (typeof value !== 'object' || value === null || Array.isArray(value) || indent.length + flat.length <= 100)
    return flat;
  const inner = `${indent}  `;
  return `{\n${Object.entries(value)
    .map(([key, v]) => `${inner}${JSON.stringify(key)}: ${poseJson(v, inner)}`)
    .join(',\n')}\n${indent}}`;
}
