// @ts-check
// What a fitted garment bares at the knee, the elbow and the neck as the UAL doll plays the mannequin's gaits, judged
// for a camera straight above: rog1 draws its figures from there, 25 px tall at its default zoom and 50 px at its
// closest (docs/decisions/0023-ual-doll.md). A rigid piece rides one bone, so where two meet over a joint they part as
// it bends, and the rest check (docs/decisions/0019-garment-rest-check.md) cannot see it. This is a report, not a gate:
// what reads at that size is judged by eye, and the numbers say where to look.
/** @import { Transform, Vec3 } from './packages/construct/src/foundation/math.ts' */
/** @import { Rest } from '../site/clearance.mjs' */
/** @import { BuiltRig } from './dollRig.mjs' */
/** @import { Manifest } from './manifest.mjs' */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { coveredSurface, shownSkin } from '../site/clearance.mjs';
import { boneOf, distance } from '../site/kinematics.mjs';
import { dollRig, restMeshes } from './dollRig.mjs';
import { treeMeshes } from './dollRigExport.mjs';
import { dollDressing, wornSites } from './dress.mjs';
import { readDoll, readDressing } from './dressingFiles.mjs';
import { boneMoves, ualClips } from './ualClip.mjs';

/** The doll the report is of: the one that stands on the skeleton the gaits are clips of. */
export const DOLL = 'ual';

/** The gaits, by the mannequin's clip. */
export const GAITS = { walk: 'Walk_Loop', jog: 'Jog_Fwd_Loop', sprint: 'Sprint_Loop' };
// The figure's height, UAL's, and the heights rog1 draws it at, in pixels.
const FIGURE = 1.83;
export const ZOOMS = [25, 50];
// A joint by the doll part of the bone below it: the skin within `REACH` of the joint on that bone and its parent
// belongs to it. The neck is its own part, all of it.
const HINGES = { knee: 'calf', elbow: 'lowerarm' };
const NECK = 'neck_01';
const REACH = 0.12;
/** @type {Vec3} */
const UP = [0, 1, 0];

/** @typedef {{ joint: string; at: string; bones: readonly string[] }} Joint */
/** @typedef {{ shown: number; seen: number }} Showing What bares at a joint: its area of skin shown, and of that seen. */
/**
 * A joint's worst key of a gait: the key, its `shownCm2` and `seenCm2`, and `px`, the pixels the seen skin fills at
 * each zoom.
 * @typedef {{ key: number; shownCm2: number; seenCm2: number; px: Record<number, number> }} Worst
 */

/** A pixel's area on the figure at a zoom, in square metres. @param {number} zoom */
const pixel = (zoom) => (FIGURE / zoom) ** 2;

/**
 * The joints of a rig the report reads: each hinge once per side, as { joint, at, bones }, the bone whose head is the
 * joint and the bones whose skin meets there, and the neck.
 * @param {BuiltRig} rig
 * @returns {Joint[]}
 */
export function jointsOf(rig) {
  const hinges = Object.entries(HINGES).flatMap(([joint, part]) =>
    rig.bones
      .filter(({ bind }) => bind.part === part)
      .map(({ id, parent }) => ({ joint, at: id, bones: parent === null ? [id] : [parent, id] })),
  );
  const neck = rig.bones
    .filter(({ bind }) => bind.part === NECK)
    .map(({ id }) => ({ joint: 'neck', at: id, bones: [id] }));
  return [...hinges, ...neck];
}

/**
 * A probe of one garment worn on the doll at rest (tools/dollRig.mjs, `restMeshes`): given the node tree of one key
 * of a clip (tools/ualClip.mjs), what shows at each joint, by joint name with the sides summed, as { shown, seen }:
 * the area of skin that shows there, in square metres, and how much of it a camera straight above sees, as the area
 * it fills in the picture. At a hinge only skin a piece is meant to cover counts, since a garment that stops short of
 * a joint bares it by design; the neck counts whole, as nothing fitted is meant to cover it and the question is how
 * much of it a collar leaves.
 * @param {BuiltRig} rig
 * @param {Rest} rest
 */
export function jointProbe(rig, rest) {
  const joints = jointsOf(rig);
  const bones = new Map(rig.bones.map((bone) => [bone.id, bone]));
  // A joint's skin lies on the bones that meet there, so how far a point of theirs lies from it never changes: the
  // skin of each joint is chosen at rest. A hinge's is what a piece is meant to cover; the neck's is all of it.
  /**
   * @param {Joint} joint
   * @param {string} bone
   * @param {Vec3} point
   */
  const holds = ({ joint, at, bones: meeting }, bone, point) =>
    meeting.includes(bone) && (joint === 'neck' || distance(point, boneOf(bones, at).head) <= REACH);
  const probe = shownSkin(rest, coveredSurface(rig, rest), {
    watched: (bone, point) => joints.some((joint) => holds(joint, bone, point)),
    toward: UP,
  });
  return (/** @type {ReadonlyMap<string, Transform>} */ nodes) => {
    const shown = probe(boneMoves(rig, nodes));
    /** @type {Record<string, Showing>} */
    const totals = {};
    for (const joint of joints) {
      const total = totals[joint.joint] ?? { shown: 0, seen: 0 };
      totals[joint.joint] = total;
      for (const { bone, piece, rest: point, normal, area, seen } of shown) {
        if (!holds(joint, bone, point) || (joint.joint !== 'neck' && piece === undefined)) continue;
        total.shown += area;
        if (seen) total.seen += area * normal[1];
      }
    }
    return totals;
  };
}

/**
 * The showing at `joint` of one key of a gait.
 * @param {Readonly<Record<string, Showing>>} key
 * @param {string} joint
 */
const showingAt = (key, joint) => {
  const showing = key[joint];
  if (showing === undefined) throw new Error(`a key of the gait shows nothing at the ${joint}`);
  return showing;
};

/**
 * A gait's worst key at each joint: the one that shows the most from above.
 * @param {readonly Readonly<Record<string, Showing>>[]} keys the gait's keys in order
 * @returns {Record<string, Worst>}
 */
function worstPerJoint([first, ...later]) {
  /** @type {Record<string, Worst>} */
  const worst = {};
  if (first === undefined) return worst;
  for (const joint of Object.keys(first)) {
    let best = { key: 0, ...showingAt(first, joint) };
    for (const [index, key] of later.entries()) {
      const { shown, seen } = showingAt(key, joint);
      if (seen > best.seen || (seen === best.seen && shown > best.shown)) best = { key: index + 1, shown, seen };
    }
    worst[joint] = {
      key: best.key,
      shownCm2: Math.round(best.shown * 1e5) / 10,
      seenCm2: Math.round(best.seen * 1e5) / 10,
      px: Object.fromEntries(
        ZOOMS.map(
          /** @returns {[number, number]} */ (zoom) => [zoom, Math.round((best.seen / pixel(zoom)) * 100) / 100],
        ),
      ),
    };
  }
  return worst;
}

/**
 * One garment's row of the report from what each key of each gait bares: per gait and joint, the key that shows the
 * most from above, with `shownCm2`, `seenCm2` and `px`, the pixels the seen skin fills at each zoom.
 * @param {Readonly<Record<string, readonly Readonly<Record<string, Showing>>[]>>} byGait each gait's keys in order
 */
export function worstKeys(byGait) {
  return Object.fromEntries(
    Object.entries(byGait).map(
      /** @returns {[string, Record<string, Worst>]} */ ([gait, keys]) => [gait, worstPerJoint(keys)],
    ),
  );
}

/**
 * One garment's row, the unit a worker runs: the garment of the built tree `built` worn on the UAL doll, probed at
 * rest and at every `step`th key of each gait, with `collared`, whether a piece of it rides the neck or a bone next to
 * it.
 * @param {{ built: string; garment: string; step: number }} task
 */
export function garmentRow({ built, garment, step }) {
  /** @type {Manifest} */
  const manifest = JSON.parse(readFileSync(join(built, 'manifest.json'), 'utf8'));
  const dressing = dollDressing(readDressing(), DOLL);
  const doll = readDoll(built, manifest, dressing);
  const rig = dollRig(doll, dressing);
  // A garment with pieces is placed by them alone, so it has no loose box or anchors to read.
  const loose = (/** @type {string} */ id) => {
    throw new Error(`${garment}: ${id} is placed loose, not by its worn pieces`);
  };
  const sites = wornSites({ id: garment }, { dressing, doll, models: manifest.models, boxOf: loose, anchorsOf: loose });
  const rest = restMeshes(rig, sites, treeMeshes(built, manifest));
  const probe = jointProbe(rig, rest);
  // Nothing fitted is meant to cover the neck, so its skin is the garment's to answer for only when a piece of it
  // rides the neck or a bone across its joints, where a collar would; under any other garment the neck is as bare as
  // the doll's own, which the report gives once.
  const bones = new Map(rig.bones.map((bone) => [bone.id, bone]));
  const collar = jointsOf(rig)
    .filter(({ joint }) => joint === 'neck')
    .flatMap(({ at }) =>
      rig.bones.filter(({ id, parent }) => id === at || parent === at || id === boneOf(bones, at).parent),
    )
    .map(({ id }) => id);
  const collared = rest.pieces.some(({ bone }) => collar.includes(bone));
  const clips = ualClips();
  const keysOf = (/** @type {string} */ clip) =>
    Array.from({ length: Math.ceil(clips.keys(clip) / step) }, (_, i) => probe(clips.nodes(clip, i * step)));
  const gaits = worstKeys(
    Object.fromEntries(
      Object.entries(GAITS).map(
        /** @returns {[string, Record<string, Showing>[]]} */ ([gait, clip]) => [gait, keysOf(clip)],
      ),
    ),
  );
  // A key's place in its clip, not among the keys probed.
  for (const joints of Object.values(gaits)) for (const joint of Object.values(joints)) joint.key *= step;
  return { garment, collared, rest: worstPerJoint([probe(clips.nodes(null, 0))]), gaits };
}
