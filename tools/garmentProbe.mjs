// @ts-check
// One fitted garment at rest on one doll, for the rest check (tools/restPoke.mjs). It reads only its task, so a worker
// thread runs it and the check's cache keeps what it returns, keyed by the code this module imports and no more: the
// driver's file, cache and pool code are no part of a probe.
/** @import { Poke } from '../site/clearance.mjs' */
/** @import { Vec3 } from './packages/construct/src/foundation/math.ts' */
/** @import { DollDressing, DressModel } from './dress.mjs' */
import { restClearance } from '../site/clearance.mjs';
import { compareCodeUnits } from './codeUnitOrder.mjs';
import { coverGaps, dollRig, restMeshes } from './dollRig.mjs';
import { dollOf, modelMeshes, modelParts, wornSites } from './dress.mjs';

/**
 * @typedef {object} GarmentTask
 * @property {string} garment
 * @property {DollDressing} dressing
 * @property {Readonly<Record<string, { glb: Uint8Array; anchors: Readonly<Record<string, Vec3>> }>>} doll
 * @property {readonly (DressModel & { glb: Uint8Array })[]} pieces
 */
/** @typedef {ReturnType<typeof probeGarment>} GarmentProbe */

// One garment at rest, the unit a worker runs: `pokes`, the deepest poke of each body part out of each piece, as
// [{ bone, piece, depth }], and `gaps`, what its pieces declare they cover but do not enclose (tools/dollRig.mjs,
// `coverGaps`). Both read the same doll and pieces, so they are probed and kept together.
/**
 * @param {GarmentTask} task
 */
export function probeGarment({ garment, dressing, doll: figure, pieces }) {
  // The GLB readers take a Buffer.
  /** @param {Uint8Array} glb */
  const buffered = (glb) => Buffer.from(glb.buffer, glb.byteOffset, glb.byteLength);
  /** @type {Map<string, Buffer>} */
  const glbs = new Map([
    ...Object.entries(figure).map(([id, { glb }]) => /** @type {const} */ ([id, buffered(glb)])),
    ...pieces.map(({ id, glb }) => /** @type {const} */ ([id, buffered(glb)])),
  ]);
  /** @param {string} id */
  const glbOf = (id) => {
    const glb = glbs.get(id);
    if (glb === undefined) throw new Error(`${garment}: no GLB of ${id}`);
    return glb;
  };
  const doll = dollOf(
    dressing,
    Object.fromEntries(
      Object.entries(figure).map(([id, { anchors }]) => [id, { parts: modelParts(glbOf(id)), anchors }]),
    ),
  );
  const rig = dollRig(doll, dressing);
  /** @type {Map<string, ReturnType<typeof modelMeshes>>} */
  const meshes = new Map();
  // Only whole models are kept: the cover check picks a few primitives of a doll part, once each.
  /**
   * @param {string} id
   * @param {Parameters<typeof modelMeshes>[1]} [keep]
   */
  const meshesOf = (id, keep) => {
    if (keep) return modelMeshes(glbOf(id), keep);
    let kept = meshes.get(id);
    if (kept === undefined) {
      kept = modelMeshes(glbOf(id));
      meshes.set(id, kept);
    }
    return kept;
  };
  // A garment with pieces is placed by them alone, so it has no loose box or anchors to read.
  /** @param {string} id @returns {never} */
  const loose = (id) => {
    throw new Error(`${garment}: ${id} is placed loose, not by its worn pieces`);
  };
  const sites = wornSites({ id: garment }, { dressing, doll, models: pieces, boxOf: loose, anchorsOf: loose });
  /** @type {Map<string, Omit<Poke, 'point'>>} */
  const deepest = new Map();
  for (const { bone, piece, depth } of restClearance(rig, restMeshes(rig, sites, meshesOf)).pokes) {
    const pair = `${bone}\0${piece}`;
    const known = deepest.get(pair);
    if (known === undefined || !(known.depth >= depth)) deepest.set(pair, { bone, piece, depth });
  }
  const pokes = [...deepest.values()].sort(
    (a, b) => compareCodeUnits(a.bone, b.bone) || compareCodeUnits(a.piece, b.piece),
  );
  return { pokes, gaps: coverGaps(rig, sites, meshesOf) };
}
