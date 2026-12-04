// @ts-check
// Source probes over a compound row's pieces, for ranking the catalogue rows a reviewer has not yet looked at: runs of
// pieces that draw one pipe, wire or rail in a way the voxel grain breaks up. Like the shape probes (shapeProbe.mjs)
// they rank a review queue rather than fail a build; see ../docs/decisions/0018-review-probes.md.
/** @import { Vec3 } from './packages/construct/src/foundation/math.ts' */
/** @import { SlottedPiece, Solid } from './pieceSolid.mjs' */
import { AXES, perAxis, sub } from './packages/construct/src/foundation/math.ts';
import { solid } from './pieceSolid.mjs';

/**
 * A run of pieces `P`: the pieces of one slot and kind named `<prefix>-<n>`, in the order of n.
 * @template {SlottedPiece} P
 * @typedef {{ prefix: string; slot: string; kind: P['kind']; pieces: P[] }} RunOf
 */
/** @typedef {SlottedPiece extends infer P ? (P extends SlottedPiece ? RunOf<P> : never) : never} Run A run of one kind. */
/** @typedef {{ prefix: string; slot: string; pieces: number }} StairRun A staircase run and how many pieces it holds. */
/** @typedef {StairRun & { thin: number }} ThinRun A thin run, with how many of its pieces are thinner than the grain. */

// A run is the pieces of one slot and kind named `<prefix>-<n>`, in the order of n, which is how a row lays out a
// repeated piece along a path.
const RUN_ID = /^(.+)-(\d+)$/;
/**
 * The runs among pieces of one kind, each with where the input first holds one of its pieces.
 * @template {SlottedPiece} P
 * @param {readonly (readonly [P, number])[]} pieces each with its place in the input
 * @returns {{ first: number; run: RunOf<P> }[]}
 */
function runsAmong(pieces) {
  /** @type {Map<string, { first: number; prefix: string; slot: string; kind: P['kind']; members: { at: number; piece: P }[] }>} */
  const named = new Map();
  for (const [piece, place] of pieces) {
    const [, prefix, at] = RUN_ID.exec(piece.id) ?? [];
    if (prefix === undefined || at === undefined) continue;
    const name = `${prefix} ${piece.slot}`;
    let seen = named.get(name);
    if (seen === undefined) {
      seen = { first: place, prefix, slot: piece.slot, kind: piece.kind, members: [] };
      named.set(name, seen);
    }
    seen.members.push({ at: Number(at), piece });
  }
  return [...named.values()]
    .map(({ first, prefix, slot, kind, members }) => ({
      first,
      run: { prefix, slot, kind, pieces: members.sort((a, b) => a.at - b.at).map(({ piece }) => piece) },
    }))
    .filter(({ run }) => run.pieces.length >= 3);
}

/**
 * The runs among pieces, in the order the input first holds each.
 * @param {readonly SlottedPiece[]} pieces
 * @returns {Run[]}
 */
export function runsOf(pieces) {
  /** @type {[Extract<SlottedPiece, { kind: 'box' }>, number][]} */
  const boxes = [];
  /** @type {[Extract<SlottedPiece, { kind: 'prism' }>, number][]} */
  const prisms = [];
  /** @type {[Extract<SlottedPiece, { kind: 'turned' }>, number][]} */
  const turned = [];
  pieces.forEach((piece, place) => {
    switch (piece.kind) {
      case 'box':
        boxes.push([piece, place]);
        break;
      case 'prism':
        prisms.push([piece, place]);
        break;
      case 'turned':
        turned.push([piece, place]);
        break;
      default:
        /** @satisfies {never} A kind of piece this switch leaves out is a type error. */ (piece);
    }
  });
  return [...runsAmong(boxes), ...runsAmong(prisms), ...runsAmong(turned)]
    .sort((a, b) => a.first - b.first)
    .map(({ run }) => run);
}

/** @param {Solid} box */
const middle = ({ min, max }) => perAxis((a) => (min[a] + max[a]) / 2);
/**
 * @param {Solid} a
 * @param {Solid} b
 * @param {number} slack
 */
const meet = (a, b, slack) => AXES.every((k) => a.min[k] - slack <= b.max[k] && b.min[k] - slack <= a.max[k]);

// Whether each piece of a run touches the next, within `slack`: a run that draws one path rather than a row of like
// pieces apart, such as a violin's strings.
/**
 * @param {readonly Solid[]} boxes
 * @param {number} slack
 */
const joined = (boxes, slack) =>
  boxes.every((box, n) => {
    const before = boxes[n - 1];
    return before === undefined || meet(box, before, slack);
  });

// Runs of square-cut pieces (boxes and turned pieces, which keep the model's axes) that step by one slanted step, each
// touching the next: a staircase where the row means one slanted pipe or rail. A step along one axis, such as a
// ladder's rungs or a coil's turns, is a plain stack, and steps that change, such as fingers of different lengths side
// by side, are not one path; neither is reported. `grain` is the slack within which two pieces touch and two steps
// are the same.
/**
 * @param {readonly SlottedPiece[]} pieces
 * @param {number} grain
 * @returns {StairRun[]}
 */
export function stairRuns(pieces, grain) {
  return runsOf(pieces)
    .filter(({ kind }) => kind === 'box' || kind === 'turned')
    .flatMap(({ prefix, slot, pieces: list }) => {
      const boxes = list.map(solid);
      /** @type {Vec3[]} */
      const steps = boxes.flatMap((box, n) => {
        const before = boxes[n - 1];
        return before === undefined ? [] : [sub(middle(box), middle(before))];
      });
      const [first] = steps;
      if (first === undefined) throw new Error(`the run ${prefix} of ${slot} has no step`);
      const slanted = first.filter((d) => Math.abs(d) > grain / 2).length >= 2;
      const even = steps.every((step) => AXES.every((a) => Math.abs(step[a] - first[a]) <= grain / 2));
      return slanted && even && joined(boxes, grain / 2) ? [{ prefix, slot, pieces: list.length }] : [];
    });
}

/**
 * The edges of a closed polygon, each from one corner to the next.
 * @param {readonly (readonly [number, number])[]} points
 * @returns {Generator<[readonly [number, number], readonly [number, number]]>}
 */
function* edgesOf(points) {
  let previous = points.at(-1);
  if (previous === undefined) return;
  for (const next of points) {
    yield [previous, next];
    previous = next;
  }
}

// The least width of a convex polygon: the least, over its edges, of how far its corners reach from that edge's line.
/** @param {readonly (readonly [number, number])[]} points */
function polygonWidth(points) {
  let least = Infinity;
  for (const [[ax, ay], [bx, by]] of edgesOf(points)) {
    const length = Math.hypot(bx - ax, by - ay);
    if (length === 0) continue;
    const reach = Math.max(...points.map(([x, y]) => Math.abs((bx - ax) * (y - ay) - (by - ay) * (x - ax)) / length));
    least = Math.min(least, reach);
  }
  return least;
}

// The share of the grain a prism may fall short of it and still count one grain thick: a curve drawn one grain thick
// comes out a few percent thinner across each flat facet than at its corners, and the lattice still draws it whole.
const ONE_GRAIN_SLACK = 0.05;

// Runs of slanted prisms thinner than the grain, across their section or along their extrusion, each touching the
// next: a wire bent through short straight runs, which the voxel sampling turns into a jagged line of single cells rather than the curve it
// follows. A prism whose section keeps the model's axes is a plain bar and is not reported.
/**
 * @param {readonly SlottedPiece[]} pieces
 * @param {number} grain
 * @returns {ThinRun[]}
 */
export function thinRuns(pieces, grain) {
  return runsOf(pieces).flatMap((run) => {
    if (run.kind !== 'prism') return [];
    const { prefix, slot, pieces: prisms } = run;
    const thin = prisms.filter(({ profile, start, end }) => {
      const slanted = [...edgesOf(profile)].some(([[ax, ay], [bx, by]]) => ax !== bx && ay !== by);
      return slanted && Math.min(polygonWidth(profile), end - start) < grain * (1 - ONE_GRAIN_SLACK);
    });
    return thin.length >= 3 && joined(prisms.map(solid), grain / 2)
      ? [{ prefix, slot, pieces: prisms.length, thin: thin.length }]
      : [];
  });
}
