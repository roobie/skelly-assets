// A doll's rig from its record's rig content (models/dolls/<id>/rig.libsonnet) and the built doll (tools/dress.mjs,
// `dollOf`): a bone per doll part copy in mobgen's bone shape (id, parent, head, tail, frame, limits, parents first),
// with a `bind` naming the part copy it moves, the model that draws it and where it rests in the bone's node, so
// mobgen's joint and pose maths pose the doll as they pose a mob. Also the doll's rest meshes per bone, which the
// clearance probe (site/clearance.mjs) compares in a pose, and the check that a worn piece encloses what it hides. The
// export of each doll's rig for a game is tools/dollRigExport.mjs.
/** @import { Mat3, Transform, Vec3 } from './packages/construct/src/foundation/math.ts' */
/** @import { Angles, Quat } from '../site/kinematics.mjs' */
/** @import { Bone } from './packages/mobgen/src/core/body.ts' */
/** @import { HandShape } from '../site/fingers.mjs' */
/** @import { Rest, RestPiece } from '../site/clearance.mjs' */
/** @import { Box, Doll, DollDressing, DollSite, PartMesh, PieceSite, Quaternion, Worn, WornSite } from './dress.mjs' */
import { COINCIDENT, coveredSurface, posedSolid, runAlong, signedDepth } from '../site/clearance.mjs';
import { hides } from '../site/hiding.mjs';
import {
  add,
  applyPoint,
  boundBox,
  dot,
  frameAbout,
  IDENTITY_M,
  intoNode,
  mat3ToQuat,
  mulMM,
  mulMV,
  normalize,
  quatToMat3,
  scale,
  sub,
} from '../site/kinematics.mjs';
import { corners, exactBound, isPieceSite, pointAt, wornCopies } from './dress.mjs';
import { boneIn, r4, unitQuat } from './keyFrames.mjs';

/** @typedef {NonNullable<Bone['limits']>} Limits A bone's range in degrees [min, max] on each joint axis. */
/**
 * A bone of a doll's rig content, written for the reference side (models/dolls/<id>/rig.libsonnet).
 * @typedef {object} BoneSpec
 * @property {string} part the doll part it moves
 * @property {string | null | Readonly<Record<string, string>>} parent the bone it hangs from, by side if it differs
 * @property {'origin' | { anchor: string }} pivot
 * @property {Vec3} along
 * @property {Vec3} [flexAxis] the joint frame's x in the part's frame, [1, 0, 0] if not given
 * @property {boolean} [sided]
 * @property {Limits} limits
 * @property {Quaternion | Readonly<Record<string, Quaternion>>} nodeRotation the node's rest rotation, by side if it differs
 * @property {{ pole: Vec3 }} [reach]
 * @property {string} [digit]
 * @property {number} [spread]
 * @property {readonly string[]} [absorbs]
 * @property {boolean} [pronates]
 * @property {number} [grip]
 * @property {number} [gripSlant]
 */
/** @typedef {Readonly<Record<string, { parent: string | null; head: Vec3; rotation: Quaternion }>>} Skeleton */
/**
 * A point the figure looks from, on the bone that carries it: `at` runs from the bone's joint, along the model's axes.
 * @typedef {object} Eye
 * @property {string} bone
 * @property {Vec3} at
 */
/**
 * A doll's rig content, models/dolls/<id>/rig.libsonnet.
 * @typedef {object} RigContent
 * @property {string} id
 * @property {number} revision
 * @property {string} root
 * @property {string} reference the side the limits are written for
 * @property {string} clips
 * @property {Eye} [eye] where the figure looks from
 * @property {Readonly<Record<string, BoneSpec>>} bones
 * @property {Skeleton} [skeleton]
 * @property {Readonly<Record<string, HandShape>>} [presets]
 */
/**
 * A bone bound to its part copy, before its tail and node frame are known.
 * @typedef {object} BoneDraft
 * @property {string} id
 * @property {string | null} parent
 * @property {Vec3} head
 * @property {Vec3} along
 * @property {Vec3} flexAxis
 * @property {Limits} limits
 * @property {Vec3} sense
 * @property {Quaternion} nodeRotation
 * @property {{ model: string; part: string; side: string; site: number; box: Box; mirror: boolean; turn?: Quaternion; bound?: ReturnType<typeof exactBound> }} bind
 * @property {Vec3} at
 * @property {Worn} worn
 * @property {Vec3} [pole]
 * @property {string} [digit]
 * @property {number} [spread]
 * @property {readonly string[]} [absorbs]
 * @property {boolean} [pronates]
 * @property {number} [grip]
 * @property {number} [gripSlant]
 */
/** @typedef {{ side: string; along: Vec3; flexAxis: Vec3; sense: Vec3 }} SideCopy A sided bone's copy on one side, as it is turned in the doll. */
/** @typedef {ReturnType<typeof dollRig>} BuiltRig */
/** @typedef {BuiltRig['bones'][number]} BuiltBone */
/** @typedef {{ bones: readonly (Bone & { bind: Pick<BuiltBone['bind'], 'part' | 'side'> })[] }} PartBoundRig What the cover checks read of a rig: each bone's skeleton fields and the part copy it moves. */
/** @typedef {(id: string, keep?: (part: string, piece: string | undefined) => boolean) => readonly PartMesh[]} MeshesOf */

const AXES = /** @type {const} */ (['flex', 'twist', 'abduct']);
/**
 * @param {readonly [number, number]} range
 * @returns {[number, number]}
 */
const mirrorRange = ([min, max]) => [-max, -min];
/**
 * The limits of a bone's side whose angles run `sense` off the reference side's.
 * @param {Limits} limits
 * @param {Vec3} sense
 * @returns {Limits}
 */
const senseLimits = (limits, sense) => ({
  flex: sense[0] < 0 ? mirrorRange(limits.flex) : limits.flex,
  twist: sense[1] < 0 ? mirrorRange(limits.twist) : limits.twist,
  abduct: sense[2] < 0 ? mirrorRange(limits.abduct) : limits.abduct,
});

// Parents before children, in the content's order otherwise; a missing parent or a cycle is refused.
/**
 * @template {{ id: string; parent: string | null }} T
 * @param {readonly T[]} bones
 * @returns {T[]}
 */
function parentsFirst(bones) {
  const byId = new Map(bones.map((bone) => [bone.id, bone]));
  /** @type {Set<string>} */
  const placed = new Set();
  /** @type {Set<string>} */
  const visiting = new Set();
  /** @type {T[]} */
  const out = [];
  /** @param {T} bone */
  const place = (bone) => {
    if (placed.has(bone.id)) return;
    if (visiting.has(bone.id)) throw new Error(`rig: bone ${bone.id} hangs from itself through its parents`);
    visiting.add(bone.id);
    if (bone.parent !== null) {
      const parent = byId.get(bone.parent);
      if (!parent) throw new Error(`rig: bone ${bone.id} hangs from ${bone.parent}, which the rig has not`);
      place(parent);
    }
    placed.add(bone.id);
    out.push(bone);
  };
  bones.forEach(place);
  return out;
}

/**
 * @param {string} name
 * @param {Limits} limits
 */
function checkLimits(name, limits) {
  for (const axis of AXES) {
    const range = limits?.[axis];
    if (!Array.isArray(range) || range.length !== 2 || !range.every(Number.isFinite) || range[0] > range[1]) {
      throw new Error(`rig: bone ${name} needs ${axis} limits [min, max] in degrees, min no more than max`);
    }
  }
}

// The `sense` of a sided bone's angles off the reference side, per joint axis. That side's joint frame is the
// reference's mirrored across x but for the flex axis, which is kept, and a turn mirrored runs the other way about
// the mirrored axis. The bone is mirrored, so twist reverses whichever way the bone runs. A flex axis in the mirror
// plane is its own mirror image, so flex reverses; one along x is its mirror image reversed, so flex keeps; the third
// axis, square to both, does the opposite of flex. A flex axis neither in the plane nor along x has no mirror image
// on the other side's frame, so the sides could not share limits, and is refused.
/**
 * @param {Vec3} flexAxis
 * @param {string} name
 * @returns {Vec3}
 */
const mirroredSense = (flexAxis, name) => {
  const [x, y, z] = flexAxis;
  if (Math.abs(x) < 1e-9) return [-1, -1, 1];
  if (Math.hypot(y, z) < 1e-9) return [1, -1, -1];
  throw new Error(
    `rig: bone ${name} flexes about ${flexAxis.map((a) => a.toFixed(3)).join(',')}, neither along x nor square to it, so its mirrored copy cannot share its limits`,
  );
};

/**
 * `angles` mirrored across the figure's middle: each bone turned as its counterpart across the figure was, mirrored. A
 * sided copy's angles run by its `sense` off the reference side's, so they carry across by both copies' senses. A bone
 * in the middle is its own counterpart, and its joint frame mirrored is its own as a sided copy's is the reference's,
 * so it takes the sense `mirroredSense` gives its flex axis in the doll.
 * @param {BuiltRig} rig
 * @param {Readonly<Record<string, Angles>>} angles
 * @returns {Record<string, Angles>}
 */
export const mirroredAngles = (rig, angles) =>
  Object.fromEntries(
    Object.entries(angles).map(([id, turn]) => {
      const [bone, other] = [boneIn(rig, id), boneIn(rig, otherSide(rig, id))];
      const [flex, twist, abduct] =
        bone === other
          ? mirroredSense(bone.frame.x, id)
          : [bone.sense[0] * other.sense[0], bone.sense[1] * other.sense[1], bone.sense[2] * other.sense[2]];
      /** @type {Angles} */
      const mirrored = [turn[0] * flex, turn[1] * twist, turn[2] * abduct];
      return [other.id, mirrored];
    }),
  );

/**
 * The bone across the figure from `id`, named by the suffixes the rig names its sides by: `id` itself for one in the
 * middle.
 * @param {BuiltRig} rig
 * @param {string} id
 */
export const otherSide = (rig, id) => {
  const { side } = boneIn(rig, id).bind;
  const suffix = rig.boneSuffix[side];
  if (suffix === undefined) return id;
  const others = Object.entries(rig.boneSuffix).filter(([name]) => name !== side);
  const [other] = others;
  if (!other || others.length > 1) throw new Error(`rig: ${id} has no one side across the figure from it`);
  if (!id.endsWith(suffix)) throw new Error(`rig: ${id} is on the ${side} but does not end in ${suffix}`);
  return boneIn(rig, `${id.slice(0, id.length - suffix.length)}${other[1]}`).id;
};

// A bone runs along a direction its flex axis leaves a joint frame about: not nothing, and not the flex axis itself.
/**
 * @param {string} name
 * @param {Vec3} along
 * @param {Vec3} flexAxis
 */
function checkAlong(name, along, flexAxis) {
  const size = Math.hypot(...along);
  if (!(size > 1e-9)) throw new Error(`rig: bone ${name} runs along no direction`);
  const x = normalize(flexAxis);
  if (Math.hypot(...sub(along, scale(x, dot(along, x)))) < 1e-6 * size)
    throw new Error(`rig: bone ${name} runs along its flex axis, which leaves it no joint frame`);
}

// The sides of a sided bone are mirror images in the doll: its other copy's direction is the reference's mirrored
// across x, and its flex axis the reference's mirrored, reversed where flex keeps its sense. A site turned otherwise
// would pose the two sides apart under limits written for one.
/**
 * @param {string} name
 * @param {SideCopy} reference
 * @param {SideCopy} other
 */
function checkMirrored(name, reference, other) {
  /** @type {(v: Vec3) => Vec3} */
  const mirror = ([x, y, z]) => [-x, y, z];
  /** @type {(a: Vec3, b: Vec3) => boolean} */
  const apart = (a, b) => Math.hypot(...sub(a, b)) > 1e-6;
  if (
    apart(other.along, mirror(reference.along)) ||
    apart(other.flexAxis, scale(mirror(reference.flexAxis), -other.sense[0]))
  )
    throw new Error(`rig: bone ${name}'s ${other.side} copy is turned no mirror image of its ${reference.side} one`);
}

// The rest rotation of a bone's node on a side, a quaternion [x, y, z, w] of the node's axes in the model's, which the
// bone's content states for every side or each (models/dolls/player/rig.libsonnet, `nodeRotation`).
/**
 * @param {string} name
 * @param {Pick<BoneSpec, 'nodeRotation'>} spec
 * @param {string} side
 * @returns {Quaternion}
 */
function nodeRotationOf(name, { nodeRotation }, side) {
  const rotation = Array.isArray(nodeRotation) ? nodeRotation : nodeRotation?.[side];
  if (rotation?.length !== 4 || !rotation.every(Number.isFinite))
    throw new Error(`rig: bone ${name} needs a nodeRotation [x, y, z, w] for the ${side}`);
  return rotation;
}

// The bone a bone hangs from on a side: one named for every side, the sided one taking the side's suffix, or one per
// side, as a limb hangs from a paired bust part that is a bone of its own on each side (models/dolls/ual/rig.libsonnet).
/**
 * @param {string} name
 * @param {Pick<BoneSpec, 'parent'>} spec
 * @param {string} side
 * @param {(id: string, side: string) => string} sided
 * @returns {string | null}
 */
function parentOf(name, { parent }, side, sided) {
  if (parent === null) return null;
  if (typeof parent === 'string') return sided(parent, side);
  if (typeof parent?.[side] !== 'string') throw new Error(`rig: bone ${name} hangs from no bone on the ${side}`);
  return parent[side];
}

/**
 * Where a part copy's own model frame sits in its bone's node frame at rest, so a consumer seats a piece drawn in the
 * part's frame on the bone's node with this one constant: a point `q` of the part's model lands at
 * `rotation * (scale * q) + translation` in the node. The node frame is the one a game's joint node has and a clip
 * turns: origin at the bone's head, axes `nodeRotation`. It is not the bone's `frame`, the joint-limit frame the angles
 * of a pose are read in. `rotation` is the node's rest rotation inverted, a quaternion [x, y, z, w], so the offset is
 * general for a node turned off the model's axes. A rotation alone cannot mirror, so a mirrored copy's reflection is the
 * `scale` [-1, 1, 1], applied to the part's own coordinates before the rotation, as the copy is drawn mirrored in the
 * part's frame; an unmirrored copy's is [1, 1, 1]. A copy turned at its site (tools/dress.mjs, `turn`) is turned after
 * that reflection, so the rotation is the node's inverse after the turn. Values are rounded as a held seat's are.
 * @param {{ at: Vec3; mirror?: boolean | undefined; turn?: Quaternion | undefined }} site
 * @param {Vec3} head
 * @param {Readonly<Quaternion>} nodeRotation
 * @returns {{ translation: Vec3; rotation: Quat; scale: Vec3 }}
 */
export function restOffset({ at, mirror, turn }, head, nodeRotation) {
  const node = intoNode(head, nodeRotation);
  const seat = turn ? mulMM(node.r, quatToMat3(turn)) : node.r;
  return {
    translation: r4(applyPoint(node, at)),
    rotation: unitQuat(r4(mat3ToQuat(seat))),
    scale: [mirror ? -1 : 1, 1, 1],
  };
}

/**
 * The eye as a game seats it: a point under the bone's node, in the node's own frame (`intoNode`), as `bind.rest` is,
 * so a camera node child of the bone's node takes it as its translation. The authored eye already runs from the bone's
 * head, so only the node's turn carries it: it runs along the model's axes, which a node turned off them does not share.
 * Rounded as a seat is.
 * @param {Eye} eye
 * @param {Pick<BuiltBone, 'head' | 'node'>} on the eye's bone
 * @returns {Eye}
 */
export const eyeInNode = ({ bone, at }, { head, node }) => ({
  bone,
  at: r4(mulMV(intoNode(head, node.rotation).r, at)),
});

// How far a doll measured off a skeleton may seat a part or turn a node from the skeleton's rest: its rounding. The
// derivation is exact, so a miss is a bug, which half a voxel would hide.
const SKELETON_TOLERANCE = 1e-4;

/**
 * Each bone's node at rest in the model frame, from a skeleton's local rotations (models/dolls/ual/skeleton.json), its
 * root's included: the skeleton's heads are in the frame its root turns upright.
 * @param {Skeleton} skeleton
 * @returns {(name: string) => Mat3}
 */
function skeletonRotations(skeleton) {
  /** @type {Map<string, Mat3>} */
  const world = new Map();
  /** @type {(name: string) => Mat3} */
  const of = (name) => {
    const known = world.get(name);
    if (known) return known;
    const joint = skeleton[name];
    if (!joint) throw new Error(`rig: the skeleton has no bone ${name}`);
    const local = quatToMat3(joint.rotation);
    const rotation = joint.parent === null ? local : mulMM(of(joint.parent), local);
    world.set(name, rotation);
    return rotation;
  };
  return of;
}

// A doll measured off a skeleton (its rig content's `skeleton`) seats each part copy's origin on its bone's head there,
// and rests each node turned as the skeleton's is, so a game playing the skeleton's clips moves the doll's parts with
// the joints they were measured from. Each bone hangs from the skeleton's parent too, since a clip turns a node about
// its parent's, but the rig's root, which hangs from nothing whatever the skeleton holds above it. Rotations are
// compared as matrices, which a quaternion's sign does not change.
/**
 * @param {readonly BoneDraft[]} bones
 * @param {Skeleton} skeleton
 */
function checkSkeleton(bones, skeleton) {
  const rotationOf = skeletonRotations(skeleton);
  for (const { id, parent, at, nodeRotation } of bones) {
    const joint = skeleton[id];
    if (!joint) throw new Error(`rig: bone ${id} is no bone of the skeleton it is measured off`);
    if (parent !== null && parent !== joint.parent)
      throw new Error(`rig: ${id} hangs from ${parent}, not ${joint.parent} as in the skeleton`);
    const miss = Math.hypot(...sub(at, joint.head));
    if (miss > SKELETON_TOLERANCE)
      throw new Error(`rig: ${id}'s part lies ${miss.toFixed(5)} m from the skeleton's head, ${joint.head}`);
    const want = rotationOf(id);
    const given = quatToMat3(nodeRotation);
    // A matrix is nine long, so a missing component is a miss.
    const missed = (/** @type {number} */ c, /** @type {number} */ i) => {
      const component = given[i];
      return component === undefined || Math.abs(c - component) > SKELETON_TOLERANCE;
    };
    if (want.some(missed))
      throw new Error(`rig: ${id}'s node rests turned ${nodeRotation}, not ${mat3ToQuat(want)} as the skeleton's`);
  }
}

// The box a part copy fills exactly, `bound`, where its doll-frame box would bound more air than part: a copy its site
// turns is boxed in its own axes before the turn. Contact is read off the faces of this box, so a fist closes on the
// digit rather than on the corners of its turned box. The box lies in the doll frame turned about the bone's head,
// `about`.
/**
 * @param {{ turn?: Quaternion | undefined; points: readonly Vec3[] }} copy
 * @param {Vec3} about
 */
const boundOf = ({ turn, points }, about) => (turn ? { bound: exactBound(points, turn, about) } : {});

/**
 * The site at `index` of a doll's sites.
 * @template T
 * @param {readonly T[]} sites
 * @param {number} index
 * @returns {T}
 */
const siteAt = (sites, index) => {
  const site = sites[index];
  if (site === undefined) throw new Error(`rig: the doll has no site ${index}`);
  return site;
};

/**
 * The bones a two-bone IK reach bone turns: its grandparent, then its parent.
 * @param {Pick<BoneDraft, 'id' | 'parent'>} bone
 * @param {ReadonlyMap<string, Pick<BoneDraft, 'parent'>>} byId
 * @returns {readonly [string, string]}
 */
const reachChain = ({ id, parent }, byId) => {
  const grandparent = parent === null ? undefined : byId.get(parent)?.parent;
  if (!parent || !grandparent)
    throw new Error(`rig: ${id} reaches by two-bone IK, so it needs a parent and a grandparent`);
  return [grandparent, parent];
};

// Each bone of the content, once per side when sided, bound to its part copy in the doll. A bone's `along` and
// `flexAxis` are written in its part's own frame, which the copy's mirror and site turn carry into the doll's, so a
// limb rested off the way its model hangs has the same content on each side. `along` is a direction in the part, any
// way the part's flesh runs, so a mirrored copy's is mirrored as the copy's flesh is; `flexAxis` is an axis of
// rotation, which a mirror does not flip across x, so it is kept and turned alone, and the `sense` tells the two sides'
// angles apart. A sided bone off the reference side mirrors the limits of the axes its sense reverses and its reach
// pole across x, and carries the `sense` each angle takes there, 1 or -1 per axis, so a pose written for the reference
// side is mirrored by multiplying. The sense is asked of the flex axis as written in the part, since the two sides'
// turns are mirror images, which each bone's two copies are checked to be.
/**
 * @param {Doll} doll
 * @param {DollDressing} dressing
 */
export function dollRig(doll, dressing) {
  const { sides, rig: content, boneSuffix } = dressing;
  if (!sides.includes(content.reference))
    throw new Error(`rig: limits are written for the ${content.reference}, which the doll has no side of`);
  /** @type {(id: string, side: string) => string} */
  const sided = (id, side) => (content.bones[id]?.sided ? `${id}${boneSuffix[side]}` : id);
  /** @type {BoneDraft[]} */
  const bones = [];
  const worn = wornCopies(doll, dressing);
  for (const [name, spec] of Object.entries(content.bones)) {
    checkLimits(name, spec.limits);
    const flexInPart = spec.flexAxis ?? [1, 0, 0];
    checkAlong(name, spec.along, flexInPart);
    /** @type {SideCopy[]} */
    const copies = [];
    for (const side of spec.sided ? sides : ['centre']) {
      const copy = doll.parts.get(spec.part)?.find((c) => c.side === side);
      if (!copy) throw new Error(`rig: the doll has no ${spec.part} on the ${side}`);
      const head = spec.pivot === 'origin' ? copy.at : doll.anchors[spec.pivot?.anchor];
      if (!head) throw new Error(`rig: no pivot for ${name}: ${JSON.stringify(spec.pivot)}`);
      const mirrored = spec.sided && side !== content.reference;
      const turning = copy.turn && quatToMat3(copy.turn);
      /** @type {(axis: Vec3) => Vec3} */
      const intoDoll = (axis) => (turning ? mulMV(turning, axis) : axis);
      const inPart = normalize(copy.mirror ? [-spec.along[0], spec.along[1], spec.along[2]] : spec.along);
      const along = intoDoll(inPart);
      const flexAxis = intoDoll(flexInPart);
      /** @type {Vec3} */
      const sense = mirrored ? mirroredSense(flexInPart, name) : [1, 1, 1];
      const limits = senseLimits(spec.limits, sense);
      copies.push({ side, along, flexAxis, sense });
      bones.push({
        id: sided(name, side),
        parent: parentOf(name, spec, side, sided),
        head,
        along,
        flexAxis,
        limits,
        sense,
        nodeRotation: nodeRotationOf(name, spec, side),
        bind: {
          model: siteAt(doll.sites, copy.site).model,
          part: spec.part,
          side,
          site: copy.site,
          box: copy.box,
          mirror: Boolean(copy.mirror),
          ...(copy.turn ? { turn: copy.turn } : {}),
          ...boundOf(copy, head),
        },
        at: copy.at,
        worn: worn.get(`${copy.part}/${copy.side}`) ?? {
          part: spec.part,
          at: copy.at,
          mirror: Boolean(copy.mirror),
          hides: {},
        },
        ...(spec.reach
          ? { pole: mirrored ? [-spec.reach.pole[0], spec.reach.pole[1], spec.reach.pole[2]] : spec.reach.pole }
          : {}),
        ...(spec.digit ? { digit: spec.digit } : {}),
        ...(spec.spread !== undefined ? { spread: spec.spread } : {}),
        ...(spec.absorbs ? { absorbs: spec.absorbs } : {}),
        ...(spec.pronates ? { pronates: true } : {}),
        ...(spec.grip !== undefined ? { grip: spec.grip } : {}),
        ...(spec.gripSlant !== undefined ? { gripSlant: spec.gripSlant } : {}),
      });
    }
    if (spec.sided) {
      const reference = copies.find(({ side }) => side === content.reference);
      if (!reference) throw new Error(`rig: bone ${name} has no copy on the ${content.reference}`);
      for (const other of copies.filter((copy) => copy !== reference)) checkMirrored(name, reference, other);
    }
  }
  const ordered = parentsFirst(bones);
  if (content.skeleton) checkSkeleton(ordered, content.skeleton);
  const byId = new Map(ordered.map((bone) => [bone.id, bone]));
  if (content.eye && !byId.has(content.eye.bone))
    throw new Error(`rig: the eye is on ${content.eye.bone}, which is no bone`);
  return {
    id: content.id,
    revision: content.revision,
    root: content.root,
    clips: content.clips,
    eye: content.eye,
    presets: content.presets ?? {},
    boneSuffix,
    bones: ordered.map(({ along, flexAxis, pole, at, worn: wearing, nodeRotation, ...bone }) => {
      // A bone with one child ends at that child's joint; otherwise it runs along its rest direction to its part's far face.
      const own = ordered.filter((other) => other.parent === bone.id);
      const [only] = own;
      const exact = boundBox(bone.bind);
      const reach = Math.max(
        ...corners(exact.box).map((corner) => dot(sub(applyPoint(exact.rest, corner), bone.head), along)),
      );
      const tail = own.length === 1 && only ? only.head : add(bone.head, scale(along, reach));
      const reaching = pole ? { reach: { chain: reachChain(bone, byId), pole } } : {};
      const frame = frameAbout(bone.head, tail, flexAxis);
      const { turn } = bone.bind;
      const rest = restOffset({ at, mirror: bone.bind.mirror, turn }, bone.head, nodeRotation);
      const wears = {
        part: wearing.part,
        rest: restOffset({ at: wearing.at, mirror: wearing.mirror, turn }, bone.head, nodeRotation),
        hides: wearing.hides,
      };
      const bind = { ...bone.bind, rest, wears };
      return { ...bone, node: { rotation: nodeRotation }, bind, tail, frame, ...reaching };
    }),
  };
}

// ---- rest meshes ----

/** @type {Transform} */
const STILL = { r: IDENTITY_M, t: [0, 0, 0] };
/** @param {readonly number[]} positions */
const mirrorX = (positions) => positions.map((x, i) => (i % 3 === 0 ? -x : x));
/**
 * @param {Quaternion} turn
 * @param {readonly number[]} positions
 */
const turnedBy = (turn, positions) => {
  const r = quatToMat3(turn);
  /** @type {number[]} */
  const out = [];
  for (let i = 0; i < positions.length; i += 3) out.push(...mulMV(r, pointAt(positions, i)));
  return out;
};
// A mesh in its model frame placed as a site places it: mirrored, then turned, then moved.
/**
 * @param {Pick<PartMesh, 'positions' | 'indices'> & { pieces?: PartMesh['pieces'] }} mesh
 * @param {DollSite} site
 */
const placed = (mesh, { at, mirror, turn }) => {
  const flipped = mirror ? mirrorX(mesh.positions) : mesh.positions;
  const turned = turn ? turnedBy(turn, flipped) : flipped;
  /** @type {number[]} */
  const positions = [];
  for (let i = 0; i < turned.length; i += 3) positions.push(...add(pointAt(turned, i), at));
  return { positions, indices: mesh.indices, ...(mesh.pieces && { pieces: mesh.pieces }) };
};
/** @param {readonly PartMesh[]} meshes */
const wholeModel = (meshes) => {
  /** @type {number[]} */
  const positions = [];
  /** @type {number[]} */
  const indices = [];
  for (const mesh of meshes) {
    const base = positions.length / 3;
    // Looped, as a spread passes each element as an argument and a robe's thigh overflows the stack.
    for (const coordinate of mesh.positions) positions.push(coordinate);
    for (const index of mesh.indices) indices.push(base + index);
  }
  return { positions, indices };
};

/**
 * The doll's meshes at rest in the doll frame, as the clearance probe takes them: `body`, each bone's part copy, and
 * `pieces`, each worn piece site (tools/dress.mjs, `wornSites`) with the bone of the part copy it is drawn in. `meshesOf`
 * gives a model's part meshes (tools/dress.mjs, `modelMeshes`). A site no bone carries, such as a wearable placed whole,
 * has no part to ride and is left out.
 * @param {BuiltRig} rig
 * @param {readonly WornSite[]} sites
 * @param {MeshesOf} meshesOf
 * @returns {Rest}
 */
export function restMeshes(rig, sites, meshesOf) {
  const body = rig.bones.map((bone) => {
    const site = siteAt(sites, bone.bind.site);
    const mesh = meshesOf(site.model).find(({ part }) => part === bone.bind.part);
    if (!mesh) throw new Error(`rig: ${site.model} has no part ${bone.bind.part} for ${bone.id}`);
    return { bone: bone.id, part: bone.bind.part, mesh: placed(mesh, site) };
  });
  const pieces = sites.filter(isPieceSite).map((site) => ({
    piece: site.model,
    bone: boneOf(rig, site).id,
    covers: site.covers,
    ...(site.bare ? { bare: site.bare } : {}),
    mesh: placed(wholeModel(meshesOf(site.model)), site),
  }));
  return { body, pieces };
}

/**
 * The bone that moves the part copy a piece site draws a piece in.
 * @param {PartBoundRig} rig
 * @param {Pick<PieceSite, 'model' | 'part' | 'side'>} site
 */
const boneOf = (rig, { model, part, side }) => {
  const bone = rig.bones.find(({ bind }) => bind.part === part && bind.side === side);
  if (!bone) throw new Error(`rig: no bone moves the ${side} ${part} that ${model} is drawn in`);
  return bone;
};

/**
 * @typedef {{ piece: string; side: string; name: string }} Declaration
 * @typedef {(Declaration & { open: 'nothing'; at?: undefined }) | (Declaration & { open: number; at: Vec3 })} CoverGap
 */

/**
 * What a wearable's worn pieces would open to view by hiding it: for each piece site of `sites` (tools/dress.mjs,
 * `wornSites`) and each name it covers (site/hiding.mjs), { piece, side, name, open, at } when `open` of the named
 * surface's samples, the first at `at`, are not wholly covered at rest by the wearable's pieces drawn on the same doll
 * part copy, or { piece, side, name, open: 'nothing' } when the name hides nothing of the copy. Only the pieces riding
 * that copy count, since only they move with it in every pose. `meshesOf(id, keep?)` gives a model's part meshes
 * (tools/dress.mjs, `modelMeshes`) of the primitives `keep(part, piece)` picks.
 * @param {PartBoundRig} rig
 * @param {readonly WornSite[]} sites
 * @param {MeshesOf} meshesOf
 * @returns {CoverGap[]}
 */
export function coverGaps(rig, sites, meshesOf) {
  return declaredSurfaces(rig, sites, meshesOf).flatMap(
    /** @returns {CoverGap[]} */
    ({ declaration, samples }) => {
      if (!samples) return [{ ...declaration, open: 'nothing' }];
      const open = samples.filter(({ whole }) => !whole);
      const [first] = open;
      return first ? [{ ...declaration, open: open.length, at: first.point }] : [];
    },
  );
}

/**
 * How near each declaration of `sites` comes to failing `coverGaps`: { piece, side, name, samples, open, beneath,
 * margin, at, end, endAt }. A sample of the named surface lies `depth` beneath the riding pieces: how far it could move
 * out along its face's normal and stay enclosed, so a body change that swells that skin by more, or a shell change that
 * draws in by more, opens it; zero where it lies flush, and negative, by how far it stands proud of every piece, where
 * it passes only because a piece runs beneath it (site/clearance.mjs, `coverage`), as a yoke beneath a deltoid.
 * `margin` and `at` are the least depth among the samples facing across the bone and where it is; `end` and `endAt`
 * the same along the bone, where a piece cut as its part ends meets the part's end face flush, so a longer part opens
 * it. `beneath` counts the samples that pass beneath alone, `open` those that fail. A declaration that names nothing of
 * its copy has samples 0.
 * @param {PartBoundRig} rig
 * @param {readonly WornSite[]} sites
 * @param {MeshesOf} meshesOf
 */
export function coverMargins(rig, sites, meshesOf) {
  return declaredSurfaces(rig, sites, meshesOf).map(({ declaration, samples, pieces, bone }) => {
    if (!samples)
      return {
        ...declaration,
        samples: 0,
        open: 0,
        beneath: 0,
        margin: -Infinity,
        at: null,
        end: -Infinity,
        endAt: null,
      };
    const solids = pieces.map(({ mesh }) => posedSolid(mesh, STILL));
    /**
     * @param {Vec3} point
     * @param {Vec3} normal
     */
    const depth = (point, normal) =>
      Math.max(
        ...solids.map((solid) => {
          const inside = -signedDepth(solid, point);
          return inside > COINCIDENT ? runAlong(solid, point, normal) : inside;
        }),
      );
    const axis = sub(bone.tail, bone.head);
    /** @type {Record<'across' | 'along', { depth: number; at: Vec3 | null }>} */
    const least = { across: { depth: Infinity, at: null }, along: { depth: Infinity, at: null } };
    let beneath = 0;
    for (const { point, normal, whole } of samples) {
      const d = depth(point, normal);
      if (whole && d < -COINCIDENT) beneath++;
      // Across or along the bone as the probe tells them apart (site/clearance.mjs, `coverage`).
      const facing = Math.abs(dot(normal, axis)) >= Math.SQRT1_2 * Math.hypot(...axis) ? least.along : least.across;
      if (d < facing.depth) Object.assign(facing, { depth: d, at: point });
    }
    return {
      ...declaration,
      samples: samples.length,
      open: samples.filter(({ whole }) => !whole).length,
      beneath,
      margin: least.across.depth,
      at: least.across.at,
      end: least.along.depth,
      endAt: least.along.at,
    };
  });
}

// Each declaration of `sites`' worn pieces, { declaration: { piece, side, name }, samples, pieces, bone }: the samples of the
// doll surface it names on its part copy, with whether each is wholly covered (site/clearance.mjs, `coveredSurface`), or
// none when the name hides nothing of the copy, and the pieces riding that copy, which alone count since only they move
// with it in every pose, and the bone that moves the copy.
/**
 * @param {PartBoundRig} rig
 * @param {readonly WornSite[]} sites
 * @param {MeshesOf} meshesOf
 */
function declaredSurfaces(rig, sites, meshesOf) {
  const pieceSites = sites.filter(isPieceSite);
  /** @param {PieceSite} site */
  const riding = (site) => pieceSites.filter((other) => other.part === site.part && other.side === site.side);
  return pieceSites.flatMap((site) => {
    const { covers, bodySite } = site;
    if (!covers) return [];
    const bone = boneOf(rig, site);
    const doll = siteAt(sites, bodySite);
    /** @type {RestPiece[]} */
    const pieces = riding(site).map((other) => ({
      piece: other.model,
      bone: bone.id,
      covers: other.covers,
      mesh: placed(wholeModel(meshesOf(other.model)), other),
    }));
    return covers.map((name) => {
      const [hidden] = meshesOf(doll.model, (part, piece) => part === site.part && hides([name], part, piece));
      const declaration = { piece: site.model, side: site.side, name };
      if (!hidden) return { declaration, samples: null, pieces, bone };
      const [surface] = coveredSurface(
        rig,
        { body: [{ bone: bone.id, part: site.part, mesh: placed(hidden, doll) }], pieces },
        { whole: true },
      );
      if (!surface) throw new Error(`rig: no surface of the ${site.side} ${site.part} that ${site.model} covers`);
      return { declaration, samples: surface.samples, pieces, bone };
    });
  });
}
