// Check that each rigid shell the game seats round the head clears the built player bust's head there
// (models/head-seats.libsonnet). The game draws both from these models, so a shell that dips into the hair here lets
// the hair show through it in the game; the consumer holds the worn shells to the same rule:
// https://github.com/roobie/skelly, `packages/deadvox/test/playerFigure.test.ts`, `wearOnFigure`.
// And check that each solid helmet (models/head-helmets.libsonnet) hides the head it is drawn round, and each catalogue
// piece closing round the head (models/head-closures.libsonnet) clears or hides it, seated by its brow anchor as the
// showcase dresses it; a piece seated so that no list names it would go unchecked, so that is a finding too.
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
/**
 * @param {string} root
 * @returns {string[]}
 */
export const readHelmets = (root) => JSON.parse(evaluateJsonnet("import 'models/head-helmets.libsonnet'", root));
/** @typedef {'clear' | 'hide' | 'cap'} Closure How a head piece meets the head (models/head-closures.libsonnet). */
/**
 * How a head piece meets the head: its closure, or its closure and the slots of the parts it hangs below the hairline
 * that must clear the head too, as a cap's chin strap does (models/head-closures.libsonnet).
 * @typedef {Closure | { meets: Closure, clear: readonly string[] }} ClosureEntry
 */
/**
 * @param {string} root
 * @returns {Readonly<Record<string, ClosureEntry>>}
 */
export const readClosures = (root) => JSON.parse(evaluateJsonnet("import 'models/head-closures.libsonnet'", root));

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
 * The seat findings of every seated shell in a built tree, whose manifest is `manifest`; `seats` is where the game wears
 * each. An empty table is a finding, so the check never passes having checked nothing.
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
 * The ways a solid helmet fails to hide `head`, a closed mesh in the bust model frame, when its `brow` anchor is seated
 * at the bust's, `headBrow`. `meshes` are the helmet's closed meshes in its model frame. A point of the head shows where
 * it lies outside every mesh and a ray from it gets out past them all; one in a hollow the helmet closes round, as
 * under a crown cap, does not. Only the head above `above` is held, as a cap leaves the face open below the hairline.
 * @param {object} fit
 * @param {Mesh} fit.head
 * @param {Vec3} fit.headBrow
 * @param {readonly Mesh[]} fit.meshes
 * @param {Vec3} fit.brow
 * @param {string} fit.model
 * @param {number} [fit.above]
 */
export function helmetFindings({ head, headBrow, meshes, brow, model, above = -Infinity }) {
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
 * The helmet findings of every solid helmet in a built tree, whose manifest is `manifest`; `helmets` are their ids. An
 * empty list is a finding, so the check never passes having checked nothing.
 * @param {string} built
 * @param {{ models: readonly BuiltModel[] }} manifest
 * @param {string} [root]
 * @param {readonly string[]} [helmets]
 */
export function treeHelmetFindings(built, manifest, root = repo, helmets = readHelmets(root)) {
  if (helmets.length === 0) return ['models/head-helmets.libsonnet lists no helmet'];
  const { glbOf, anchorsOf, head, headBrow } = builtModels(built, manifest);
  if (!headBrow) throw new Error('the built player bust has no brow anchor');
  return helmets.flatMap((model) => {
    const { brow } = anchorsOf(model);
    if (!brow) throw new Error(`${model} has no brow anchor`);
    return helmetFindings({ head, headBrow, meshes: modelMeshes(glbOf(model)), brow, model });
  });
}

/**
 * The ways a head piece fails to meet `head`, a closed mesh in the bust model frame, as `closure` says it does, when its
 * `brow` anchor is seated at the bust's, `headBrow`: a 'clear' shell keeps all its surface out of the head, a 'hide'
 * piece hides all the head and a 'cap' the head above the hairline. `meshes` are its closed meshes in its model frame.
 * @param {object} fit
 * @param {Mesh} fit.head
 * @param {Vec3} fit.headBrow
 * @param {readonly Mesh[]} fit.meshes
 * @param {Vec3} fit.brow
 * @param {Closure} fit.closure
 * @param {string} fit.model
 */
export function closureFindings({ head, headBrow, meshes, brow, closure, model }) {
  if (closure === 'clear') {
    const seat = perAxis((k) => headBrow[k] - brow[k]);
    const points = meshes.flatMap(surfacePoints).map((point) => perAxis((k) => point[k] + seat[k]));
    return sunkFindings(head, points, model);
  }
  const above = closure === 'cap' ? headBrow[1] : -Infinity;
  return helmetFindings({ head, headBrow, meshes, brow, model, above });
}

/**
 * The ways the head pieces a tree seats by their brow anchor and the lists that say how each meets the head disagree:
 * a model worn by its brow anchor (`models`, the manifest's) that has one and that `named` (every list's ids) leaves
 * out would go unchecked, and a piece `closures` names that has no brow anchor cannot be seated. A model worn by its
 * brow anchor that has none goes unseen here by design: nothing seats it by its brow, so nothing says it meets the
 * head, and keeping an anchor on every piece that closes round the head is the authoring's to keep.
 * @param {readonly { id: string; wornOn?: WornOn | undefined }[]} models
 * @param {(id: string) => { brow?: Vec3 | undefined }} anchorsOf
 * @param {readonly string[]} closures
 * @param {ReadonlySet<string>} named
 */
export function listingFindings(models, anchorsOf, closures, named) {
  const unnamed = [
    ...new Set(
      models
        .filter(({ id, wornOn }) => wornOn?.anchor === 'brow' && !named.has(id) && anchorsOf(id).brow)
        .map(({ id }) => id),
    ),
  ].map(
    (id) => `${id}: seated by its brow anchor, but models/head-closures.libsonnet does not say how it meets the head`,
  );
  const unanchored = closures
    .filter((id) => !anchorsOf(id).brow)
    .map((id) => `${id}: models/head-closures.libsonnet names it, but it has no brow anchor to seat it by`);
  return [...unnamed, ...unanchored];
}

/**
 * The closure findings of every head piece in a built tree, whose manifest is `manifest`; `closures` says how each
 * meets the head, and the parts of each whose slots it names under `clear` must clear the head as well. The lists'
 * disagreements with the tree (`listingFindings`) are findings, as is an empty table, so the check never passes having
 * checked nothing.
 * @param {string} built
 * @param {{ models: readonly (BuiltModel & { wornOn?: WornOn | undefined })[] }} manifest
 * @param {string} [root]
 * @param {Readonly<Record<string, ClosureEntry>>} [closures]
 * @param {readonly string[]} [helmets]
 * @param {Readonly<Record<string, HeadSeat>>} [seats]
 */
export function treeClosureFindings(
  built,
  manifest,
  root = repo,
  closures = readClosures(root),
  helmets = readHelmets(root),
  seats = readSeats(root),
) {
  if (Object.keys(closures).length === 0) return ['models/head-closures.libsonnet lists no head piece'];
  const { glbOf, anchorsOf, head, headBrow } = builtModels(built, manifest);
  if (!headBrow) throw new Error('the built player bust has no brow anchor');
  const named = new Set([...Object.keys(closures), ...helmets, ...Object.keys(seats)]);
  return [
    ...listingFindings(manifest.models, anchorsOf, Object.keys(closures), named),
    ...Object.entries(closures).flatMap(([model, entry]) => {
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
 * The ways a head piece fails to meet `head` as its closure table `entry` says, seated as `closureFindings` seats it:
 * the whole piece (`meshes`) meets the head as the entry's closure says, and the parts in each slot it names under
 * `clear` (`slotMeshes`) must keep out of the head; a named slot the piece draws nothing in is a finding.
 * @param {object} fit
 * @param {Mesh} fit.head
 * @param {Vec3} fit.headBrow
 * @param {readonly Mesh[]} fit.meshes
 * @param {(slot: string) => readonly Mesh[]} fit.slotMeshes
 * @param {Vec3} fit.brow
 * @param {ClosureEntry} fit.entry
 * @param {string} fit.model
 */
export function entryFindings({ head, headBrow, meshes, slotMeshes, brow, entry, model }) {
  const { meets, clear } = typeof entry === 'string' ? { meets: entry, clear: [] } : entry;
  return [
    ...closureFindings({ head, headBrow, meshes, brow, closure: meets, model }),
    ...clear.flatMap((slot) => {
      const hung = slotMeshes(slot);
      return hung.length === 0
        ? [`${model}: models/head-closures.libsonnet names its ${slot} parts, but it draws none`]
        : closureFindings({ head, headBrow, meshes: hung, brow, closure: 'clear', model: `${model} ${slot}` });
    }),
  ];
}
