// @ts-check
// How a kit's drawn pieces compare and meet, for the tests of kits that fit one thing in more than one way.
/** @import { compoundPieces } from '../packages/thing-authoring-tool/src/families/compound.ts' */
/** @import { Piece, SlottedPiece } from '../pieceSolid.mjs' */
/** @typedef {ReturnType<typeof compoundPieces>[number]} Authored A piece as a compound part's params author it. */
/** @typedef {Extract<Authored, { kind: 'box' }>} AuthoredBox */
/** @typedef {Extract<Authored, { kind: 'prism' }>} AuthoredPrism */

import { lookup } from '../../site/lookup.mjs';
import { AXES, perAxis } from '../packages/construct/src/foundation/math.ts';
import { solid } from '../pieceSolid.mjs';

/** @typedef {{ readonly pieces: readonly SlottedPiece[]; readonly finish: Readonly<Record<string, string>> }} DrawnPieces A drawn part: its pieces and the finish of each piece's slot. */
/** @typedef {DrawnPieces & { readonly site: string; readonly mass: number }} FittedPart A drawn part as its site places it, and what it weighs. */

/**
 * Whether a piece as authored is a prism.
 * @param {Authored} piece
 * @returns {piece is AuthoredPrism}
 */
export const isPrism = (piece) => piece.kind === 'prism';

/**
 * A piece the test expects to be a box.
 * @param {Authored} piece
 * @returns {AuthoredBox}
 */
export const boxOf = (piece) => {
  if (piece.kind !== 'box') throw new Error(`piece ${piece.id} is a ${piece.kind}, not a box`);
  return piece;
};

/**
 * A piece the test expects to be a prism.
 * @param {Authored} piece
 * @returns {AuthoredPrism}
 */
export const prismOf = (piece) => {
  if (piece.kind !== 'prism') throw new Error(`piece ${piece.id} is a ${piece.kind}, not a prism`);
  return piece;
};

/**
 * The clipping planes of a piece, which the test expects to be a clipped prism.
 * @param {Authored} piece
 */
export const clipOf = (piece) => {
  const { id, clip } = prismOf(piece);
  if (clip === undefined) throw new Error(`piece ${id} is not clipped`);
  return clip;
};

/**
 * A piece's shape and material, ignoring the id and slot names, which a fused row may prefix with a part's site.
 * @param {SlottedPiece} piece
 * @param {DrawnPieces['finish']} finish
 */
const shape = (piece, finish) => {
  const { id, slot, ...geometry } = piece;
  return JSON.stringify({ geometry, material: lookup(finish, slot, 'finish') }, (_key, value) =>
    typeof value === 'number' ? Math.round(value * 1e9) / 1e9 : value,
  );
};
/**
 * Every shape that drawn parts draw, as a sorted list, so two fittings drawing the same things compare equal.
 * @param {readonly DrawnPieces[]} drawn
 */
export const shapes = (drawn) => drawn.flatMap((d) => d.pieces.map((p) => shape(p, d.finish))).sort();

/**
 * Whether two drawn parts, sampled every `step` m, hold a point where `found(dp, dq)`, given each piece's distance
 * there, stopping at the first. Each pair of pieces is sampled on one grid from the corner of their boxes' meeting
 * grown by a step, whatever is asked, so every question sees the same points; it visits only the points within `reach`
 * m of both boxes, as a point further off lies further than that from one of the pieces.
 * @param {readonly Piece[]} a
 * @param {readonly Piece[]} b
 * @param {number} step
 * @param {number} reach
 * @param {(dp: number, dq: number) => boolean} found
 */
function holds(a, b, step, reach, found) {
  const bs = b.map(solid);
  for (const p of a.map(solid)) {
    for (const q of bs) {
      const lo = perAxis((i) => Math.max(p.min[i], q.min[i]) - step);
      const from = perAxis((i) => Math.max(p.min[i], q.min[i]) - reach);
      const hi = perAxis((i) => Math.min(p.max[i], q.max[i]) + reach);
      if (AXES.some((i) => from[i] > hi[i])) continue;
      for (let x = lo[0]; x <= hi[0]; x += step) {
        if (x < from[0]) continue;
        for (let y = lo[1]; y <= hi[1]; y += step) {
          if (y < from[1]) continue;
          for (let z = lo[2]; z <= hi[2]; z += step) {
            if (z >= from[2] && found(p.distance([x, y, z]), q.distance([x, y, z]))) return true;
          }
        }
      }
    }
  }
  return false;
}

/**
 * Whether two drawn parts come within a step of each other, sampled every `step` m. Parts as big as a truck's wheel
 * take a coarser step to keep the sampling quick.
 * @param {readonly Piece[]} a
 * @param {readonly Piece[]} b
 */
export const touches = (a, b, step = 0.002) => holds(a, b, step, step, (dp, dq) => dp <= step && dq <= step);

// Whether two drawn parts share any space deeper than `DEPTH` m, which faces that only abut never do, sampled every
// `step` m. A piece's distance is negative only inside its box, so only the boxes' meeting need be sampled.
const DEPTH = 0.0005;
/**
 * @param {readonly Piece[]} a
 * @param {readonly Piece[]} b
 */
export const overlaps = (a, b, step = 0.002) => holds(a, b, step, 0, (dp, dq) => dp < -DEPTH && dq < -DEPTH);

/**
 * The pairs among drawn parts that share space, as [i, j] with i < j, from `{ parts, step }`: one fitting's whole scan
 * as a task, so a test can spread its fittings over a worker pool (tools/workerPool.mjs).
 * @param {object} task
 * @param {readonly Pick<DrawnPieces, 'pieces'>[]} task.parts
 * @param {number} task.step
 * @returns {[number, number][]}
 */
export const overlappingPairs = ({ parts, step }) =>
  parts.flatMap((a, i) =>
    parts.slice(i + 1).flatMap((b, k) => (overlaps(a.pieces, b.pieces, step) ? [[i, i + 1 + k]] : [])),
  );

/**
 * Both of how two drawn parts meet, for a test that asks both.
 * @param {readonly Piece[]} a
 * @param {readonly Piece[]} b
 */
export const meeting = (a, b, step = 0.002) => ({ touches: touches(a, b, step), overlaps: overlaps(a, b, step) });
