// A part's baked collision as convex pieces in the model frame: the voxels the file draws, cut into hulls by
// `voxelPieces.ts`, and each solid it draws from its authored mesh as the one convex shape the solid kinds are. The
// pieces are what the file draws, not the boxes around its solids (see `physical.ts`, `collisionBoxes`).

import { applyPoint, scale, type Transform, type Vec3 } from '@skelly/construct/foundation/math.ts';
import { obbPolyhedron, worldSolid } from '@skelly/construct/shapes/geometry.ts';
import type { ModelPiece } from '@skelly/thing-core/schema';
import { gtValue, integer, ltValue, minValue, number, pipe, strictObject } from 'valibot';
import { onAxes } from './drawn.ts';
import type { DrawnPart } from './exportTypes.ts';
import { type LatticePiece, type PieceParams, voxelPieces } from './voxelPieces.ts';

export type { PieceParams };

/** How a part's voxels are cut into pieces: content, since the right depth and slope are the game's to want. */
export const PieceParamsSchema = strictObject({
  maxDepth: pipe(number(), integer(), minValue(0)),
  walkableSlopeDegrees: pipe(number(), gtValue(0), ltValue(90)),
  slopeRadius: pipe(number(), integer(), minValue(1)),
});

const determinant = ({ r }: Transform): number =>
  r[0] * (r[4] * r[8] - r[5] * r[7]) - r[1] * (r[3] * r[8] - r[5] * r[6]) + r[2] * (r[3] * r[7] - r[4] * r[6]);

/** A piece with its faces turned about when the placement mirrors it, so they still read counter-clockwise from outside. */
const framed = (
  piece: { vertices: readonly Vec3[]; faces: readonly (readonly number[])[]; steep?: true },
  placed: Transform,
): ModelPiece => ({
  vertices: piece.vertices,
  faces: determinant(placed) < 0 ? piece.faces.map((face) => [...face].reverse()) : piece.faces,
  ...(piece.steep ? { steep: true as const } : {}),
});

/** The model's up, +y, in the part's own frame: the row of its rotation that gives the model's y. */
const upInPart = ({ r }: Transform): Vec3 => [r[3], r[4], r[5]];

const latticePieceIn = (
  { hull, steep }: LatticePiece,
  { grain, origin }: NonNullable<DrawnPart['voxels']>,
  inMetres: Transform,
): { vertices: Vec3[]; faces: readonly (readonly number[])[]; steep?: true } => ({
  vertices: hull.vertices.map((vertex) =>
    applyPoint(inMetres, [
      vertex[0] * grain + origin[0]!,
      vertex[1] * grain + origin[1]!,
      vertex[2] * grain + origin[2]!,
    ]),
  ),
  faces: hull.faces,
  ...(steep ? { steep: true as const } : {}),
});

/**
 * The convex pieces of a part as `drawn` says the file draws it, `placed` (in the part's units) once, in metres. Voxels
 * come first, in the order of their vertices; then one piece per solid drawn from its authored mesh, in the order it is
 * drawn. A prism's profile is convex and a turned solid's hull ignores its hollows, as collision always has.
 */
export const collisionPieces = (
  part: string,
  drawn: DrawnPart,
  placed: Transform,
  metresPerUnit: number,
  params: PieceParams,
): ModelPiece[] => {
  const inMetres: Transform = { r: placed.r, t: scale(placed.t, metresPerUnit) };
  const { voxels } = drawn;
  // The pieces and the slope of their tops are read along a lattice axis, which is up only for a part turned by quarter
  // turns; a hull needing no fallback is checked too, so a tilted part never bakes by luck.
  if (voxels && !onAxes(placed)) {
    throw new Error(`${part} is turned off the model's axes, so its voxels have no up to read collision slopes along`);
  }
  const fromVoxels = voxels
    ? voxelPieces(
        voxels.cells.keys().map((key) => voxels.cells.voxelOf(key)),
        params,
        upInPart(placed),
      ).pieces.map((piece) => framed(latticePieceIn(piece, voxels, inMetres), placed))
    : [];
  const fromSolids = drawn.smooth.map((solid) => {
    const shape = worldSolid(placed, solid);
    const { vertices, faces } = 'vertices' in shape ? shape : obbPolyhedron(shape);
    return framed({ vertices: vertices.map((vertex) => scale(vertex, metresPerUnit)), faces }, placed);
  });
  return [...fromVoxels, ...fromSolids];
};
