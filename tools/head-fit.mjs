// Check that each rigid shell the game seats round the head clears the built player bust's head there
// (models/head-seats.libsonnet). The game draws both from these models, so a shell that dips into the hair here lets
// the hair show through it in the game; the consumer holds the worn shells to the same rule:
// https://github.com/roobie/skelly, `packages/deadvox/test/playerFigure.test.ts`, `wearOnFigure`.
// And check that each piece drawn to hold the head (models/head-meets.libsonnet) meets it as that list says, clearing
// or hiding it, seated by its brow anchor as the showcase dresses it; a piece seated so that no list names it would go
// unchecked, so that is a finding too.
/** @import { Vec3 } from './packages/construct/src/foundation/math.ts' */
/** @import { Mesh } from '../site/clearance.mjs' */
/** @import { BuiltModel, HeadFrame, HeadSeat } from './strap-fit.mjs' */
/** @import { WornOn } from './dress.mjs' */
import { resolve } from 'node:path';
import { COINCIDENT, meshProbe, sampledSurface } from '../site/clearance.mjs';
import { modelMeshes, pointAt } from './dress.mjs';
import { evaluateJsonnet } from './jsonnet/index.mjs';
import { perAxis } from './packages/construct/src/foundation/math.ts';
import { at, builtModels, millimetres, placed, readBandFit } from './strap-fit.mjs';

const repo = resolve(import.meta.dirname, '..');

/**
 * @param {string} root
 * @returns {Readonly<Record<string, HeadSeat>>}
 */
export const readSeats = (root) => JSON.parse(evaluateJsonnet("import 'models/head-seats.libsonnet'", root));
/** @typedef {'clear' | 'hide' | 'cap'} Meets How a head piece meets the head (models/head-meets.libsonnet). */
/**
 * A head piece's entry in models/head-meets.libsonnet: how it meets the head, alone or with the slots of the parts it
 * hangs below the hairline that must clear the head too, as a cap's chin strap does.
 * @typedef {Meets | { meets: Meets, clear: readonly string[] }} MeetsEntry
 */
/**
 * @param {string} root
 * @returns {Readonly<Record<string, MeetsEntry>>}
 */
export const readMeets = (root) => JSON.parse(evaluateJsonnet("import 'models/head-meets.libsonnet'", root));

// A face's corners and the centroids of its sampled patches, so a face dipping in between its corners is caught.
/**
 * @param {Mesh} mesh
 * @returns {Vec3[]}
 */
const surfacePoints = (mesh) => [
  ...Array.from({ length: mesh.positions.length / 3 }, (_, i) => pointAt(mesh.positions, 3 * i)),
  ...sampledSurface(mesh).map(({ point }) => point),
];

/**
 * The ways a shell fails to clear `head`, a closed mesh in the bust model frame. `meshes` are the shell's closed
 * meshes in its model frame; the game wears it `worn.at` above the head frame and turned `worn.turn` in it, the frame
 * standing `frame.height` up the bust and turned `frame.turn`.
 * @param {object} fit
 * @param {Mesh} fit.head
 * @param {readonly Mesh[]} fit.meshes
 * @param {HeadFrame} fit.frame
 * @param {HeadSeat} fit.worn
 * @param {string} fit.model
 */
export function seatFindings({ head, meshes, frame, worn, model }) {
  const points = meshes
    .map((mesh) => placed(mesh, frame.turn + worn.turn, frame.height + worn.at))
    .flatMap(surfacePoints);
  return sunkFindings(head, points, model);
}

/**
 * The ways the surface points `points` of a shell, in the bust model frame, fail to clear `head`.
 * @param {Mesh} head
 * @param {readonly Vec3[]} points
 * @param {string} model
 */
function sunkFindings(head, points, model) {
  const onHead = meshProbe(head);
  const sunk = points
    .map((point) => ({ point, depth: onHead.depth(point) }))
    .filter(({ depth }) => depth < -COINCIDENT);
  if (sunk.length === 0) return [];
  const deepest = sunk.reduce((worst, sample) => (sample.depth < worst.depth ? sample : worst));
  return [
    `${model}: ${sunk.length} of ${points.length} points of its surface lie inside the head, ` +
      `${millimetres(-deepest.depth)} deep at ${at(deepest.point)}`,
  ];
}

/**
 * The seat findings of every seated shell in a built tree, whose manifest is `manifest`; `seats` is where the game
 * wears each. An empty table is a finding, so the check never passes having checked nothing.
 * @param {string} built
 * @param {{ models: readonly BuiltModel[] }} manifest
 * @param {string} [root]
 * @param {Readonly<Record<string, HeadSeat>>} [seats]
 */
export function treeSeatFindings(built, manifest, root = repo, seats = readSeats(root)) {
  if (Object.keys(seats).length === 0) return ['models/head-seats.libsonnet seats no shell'];
  const { frame } = readBandFit(root);
  const { glbOf, head } = builtModels(built, manifest);
  return Object.entries(seats).flatMap(([model, worn]) =>
    seatFindings({ head, meshes: modelMeshes(glbOf(model)), frame, worn, model }),
  );
}

// The ways out a ray takes from a point a helmet hides: along the axes and the plan's and the height's diagonals.
/**
 * @param {number} x
 * @param {number} y
 * @param {number} z
 * @returns {Vec3}
 */
const vec = (x, y, z) => [x, y, z];
const LOOKS = [-1, 0, 1]
  .flatMap((x) => [-1, 0, 1].flatMap((y) => [-1, 0, 1].map((z) => vec(x, y, z))))
  .filter((dir) => dir.some((value) => value !== 0))
  .map((dir) => perAxis((k) => dir[k] / Math.hypot(...dir)));

/**
 * The ways a solid head piece fails to hide `head`, a closed mesh in the bust model frame, when its `brow` anchor is
 * seated at the bust's, `headBrow`. `meshes` are the piece's closed meshes in its model frame. A point of the head
 * shows where it lies outside every mesh and a ray from it gets out past them all; one in a hollow the piece closes
 * round, as under a crown cap, does not. Only the head above `above` is held, as a cap leaves the face open below the
 * hairline.
 * @param {object} fit
 * @param {Mesh} fit.head
 * @param {Vec3} fit.headBrow
 * @param {readonly Mesh[]} fit.meshes
 * @param {Vec3} fit.brow
 * @param {string} fit.model
 * @param {number} [fit.above]
 */
export function hideFindings({ head, headBrow, meshes, brow, model, above = -Infinity }) {
  const probes = meshes.map(meshProbe);
  const seat = perAxis((k) => brow[k] - headBrow[k]);
  const shown = surfacePoints(head)
    .filter((point) => point[1] > above)
    .map((point) => perAxis((k) => point[k] + seat[k]))
    .filter((point) => probes.every((probe) => probe.depth(point) > COINCIDENT))
    .filter((point) => LOOKS.some((dir) => probes.every((probe) => probe.reach(point, dir) === Infinity)));
  if (shown.length === 0) return [];
  const highest = shown.reduce((top, point) => (point[1] > top[1] ? point : top));
  return [`${model}: ${shown.length} points of the head show outside it, the highest at ${at(highest)}`];
}

/**
 * The ways a head piece fails to meet `head`, a closed mesh in the bust model frame, as `meets` says it does, when its
 * `brow` anchor is seated at the bust's, `headBrow`: a 'clear' shell keeps all its surface out of the head, a 'hide'
 * piece hides all the head and a 'cap' the head above the hairline. `meshes` are its closed meshes in its model frame.
 * @param {object} fit
 * @param {Mesh} fit.head
 * @param {Vec3} fit.headBrow
 * @param {readonly Mesh[]} fit.meshes
 * @param {Vec3} fit.brow
 * @param {Meets} fit.meets
 * @param {string} fit.model
 */
export function meetsFindings({ head, headBrow, meshes, brow, meets, model }) {
  if (meets === 'clear') {
    const seat = perAxis((k) => headBrow[k] - brow[k]);
    const points = meshes.flatMap(surfacePoints).map((point) => perAxis((k) => point[k] + seat[k]));
    return sunkFindings(head, points, model);
  }
  const above = meets === 'cap' ? headBrow[1] : -Infinity;
  return hideFindings({ head, headBrow, meshes, brow, model, above });
}

/**
 * The ways the head pieces a tree seats by their brow anchor and the lists that say how each meets the head disagree:
 * a model worn by its brow anchor (`models`, the manifest's) that has one and that `named` (every list's ids) leaves
 * out would go unchecked, and a piece `listed` names that has no brow anchor cannot be seated. A model worn by its
 * brow anchor that has none goes unseen here by design: nothing seats it by its brow, so nothing says it meets the
 * head, and keeping an anchor on every piece drawn to hold the head is the authoring's to keep.
 * @param {readonly { id: string; wornOn?: WornOn | undefined }[]} models
 * @param {(id: string) => { brow?: Vec3 | undefined }} anchorsOf
 * @param {readonly string[]} listed
 * @param {ReadonlySet<string>} named
 */
export function listingFindings(models, anchorsOf, listed, named) {
  const unnamed = [
    ...new Set(
      models
        .filter(({ id, wornOn }) => wornOn?.anchor === 'brow' && !named.has(id) && anchorsOf(id).brow)
        .map(({ id }) => id),
    ),
  ].map((id) => `${id}: seated by its brow anchor, but models/head-meets.libsonnet does not say how it meets the head`);
  const unanchored = listed
    .filter((id) => !anchorsOf(id).brow)
    .map((id) => `${id}: models/head-meets.libsonnet names it, but it has no brow anchor to seat it by`);
  return [...unnamed, ...unanchored];
}

/**
 * The meets findings of every head piece in a built tree, whose manifest is `manifest`; `entries` says how each meets
 * the head, and the parts of each whose slots it names under `clear` must clear the head as well. The lists'
 * disagreements with the tree (`listingFindings`) are findings, as is an empty list, so the check never passes having
 * checked nothing.
 * @param {string} built
 * @param {{ models: readonly (BuiltModel & { wornOn?: WornOn | undefined })[] }} manifest
 * @param {string} [root]
 * @param {Readonly<Record<string, MeetsEntry>>} [entries]
 * @param {Readonly<Record<string, HeadSeat>>} [seats]
 */
export function treeMeetsFindings(built, manifest, root = repo, entries = readMeets(root), seats = readSeats(root)) {
  if (Object.keys(entries).length === 0) return ['models/head-meets.libsonnet lists no head piece'];
  const { glbOf, anchorsOf, head, headBrow } = builtModels(built, manifest);
  if (!headBrow) throw new Error('the built player bust has no brow anchor');
  const named = new Set([...Object.keys(entries), ...Object.keys(seats)]);
  return [
    ...listingFindings(manifest.models, anchorsOf, Object.keys(entries), named),
    ...Object.entries(entries).flatMap(([model, entry]) => {
      const { brow } = anchorsOf(model);
      if (!brow) return [];
      const glb = glbOf(model);
      /** @type {(slot: string) => readonly Mesh[]} */
      const slotMeshes = (slot) => modelMeshes(glb, (_part, _piece, own) => own === slot);
      return entryFindings({ head, headBrow, meshes: modelMeshes(glb), slotMeshes, brow, entry, model });
    }),
  ];
}

/**
 * The ways a head piece fails to meet `head` as its `entry` says, seated as `meetsFindings` seats it: the whole piece
 * (`meshes`) meets the head as the entry says, and the parts in each slot it names under `clear` (`slotMeshes`) must
 * keep out of the head; a named slot the piece draws nothing in is a finding.
 * @param {object} fit
 * @param {Mesh} fit.head
 * @param {Vec3} fit.headBrow
 * @param {readonly Mesh[]} fit.meshes
 * @param {(slot: string) => readonly Mesh[]} fit.slotMeshes
 * @param {Vec3} fit.brow
 * @param {MeetsEntry} fit.entry
 * @param {string} fit.model
 */
export function entryFindings({ head, headBrow, meshes, slotMeshes, brow, entry, model }) {
  const { meets, clear } = typeof entry === 'string' ? { meets: entry, clear: [] } : entry;
  return [
    ...meetsFindings({ head, headBrow, meshes, brow, meets, model }),
    ...clear.flatMap((slot) => {
      const hung = slotMeshes(slot);
      return hung.length === 0
        ? [`${model}: models/head-meets.libsonnet names its ${slot} parts, but it draws none`]
        : meetsFindings({ head, headBrow, meshes: hung, brow, meets: 'clear', model: `${model} ${slot}` });
    }),
  ];
}
