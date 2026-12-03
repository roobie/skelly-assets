// One fitted garment at rest on one doll, for the rest check (tools/restPoke.mjs). It reads only its task, so a worker
// thread runs it and the check's cache keeps what it returns, keyed by the code this module imports and no more: the
// driver's file, cache and pool code are no part of a probe.
import { restClearance } from '../site/clearance.mjs';
import { compareCodeUnits } from './codeUnitOrder.mjs';
import { coverGaps, dollRig, restMeshes } from './dollRig.mjs';
import { dollOf, modelMeshes, modelParts, wornSites } from './dress.mjs';

// One garment at rest, the unit a worker runs: `pokes`, the deepest poke of each body part out of each piece, as
// [{ bone, piece, depth }], and `gaps`, what its pieces declare they cover but do not enclose (tools/dollRig.mjs,
// `coverGaps`). Both read the same doll and pieces, so they are probed and kept together.
export function probeGarment({ garment, dressing, doll: figure, pieces }) {
  // A Buffer crosses to a worker thread as a plain Uint8Array, and the GLB readers take a Buffer.
  const glbs = new Map(
    [...Object.entries(figure), ...pieces.map((piece) => [piece.id, piece])].map(([id, { glb }]) => [
      id,
      Buffer.from(glb.buffer, glb.byteOffset, glb.byteLength),
    ]),
  );
  const doll = dollOf(
    dressing,
    Object.fromEntries(
      Object.entries(figure).map(([id, { anchors }]) => [id, { parts: modelParts(glbs.get(id)), anchors }]),
    ),
  );
  const rig = dollRig(doll, dressing);
  const meshes = new Map();
  // Only whole models are kept: the cover check picks a few primitives of a doll part, once each.
  const meshesOf = (id, keep) => {
    if (keep) return modelMeshes(glbs.get(id), keep);
    if (!meshes.has(id)) meshes.set(id, modelMeshes(glbs.get(id)));
    return meshes.get(id);
  };
  // A garment with pieces is placed by them alone, so it has no loose box or anchors to read.
  const loose = (id) => {
    throw new Error(`${garment}: ${id} is placed loose, not by its worn pieces`);
  };
  const sites = wornSites({ id: garment }, { dressing, doll, models: pieces, boxOf: loose, anchorsOf: loose });
  const deepest = new Map();
  for (const { bone, piece, depth } of restClearance(rig, restMeshes(rig, sites, meshesOf)).pokes) {
    const pair = `${bone}\0${piece}`;
    if (!(deepest.get(pair)?.depth >= depth)) deepest.set(pair, { bone, piece, depth });
  }
  const pokes = [...deepest.values()].sort(
    (a, b) => compareCodeUnits(a.bone, b.bone) || compareCodeUnits(a.piece, b.piece),
  );
  return { pokes, gaps: coverGaps(rig, sites, meshesOf) };
}
