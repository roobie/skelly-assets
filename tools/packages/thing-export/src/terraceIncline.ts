// The incline a terraced solid was authored with, for the level treads its voxel copy draws. The copy's steps fix which
// voxels fill, but a walker slides by the slope the solid was authored with, so each exposed tread cell is read by the
// authored face beside it (see `voxelSourceOf`, `src/glb.ts`). A cap can span sides of different slope, so the face is
// chosen per cell, at the cell's own position, not once per triangle.

import { cross, dot, type Vec3 } from '@skelly/construct/foundation/math.ts';
import type { ConvexPolyhedron, TriangleMesh } from '@skelly/construct/shapes/shapeTypes.ts';

/** A face of the authored solid, as a triangle that keeps its winding and its slope. */
export type InclineTriangle = readonly [Vec3, Vec3, Vec3];

/** The triangle to read the slope of tread `id` off for the cell at `near`, or none where the tread reads as drawn. */
export type TerraceIncline = (id: number, near: Vec3) => InclineTriangle | undefined;

const minus = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

const normalOfTriangle = ([p, q, r]: InclineTriangle): Vec3 => cross(minus(q, p), minus(r, p));

/** Of a unit normal: below it a face counts as level. */
const LEVEL = 1e-6;
/**
 * Of a coordinate, how far a float32 copy of it may stray from the authored one and still be at the same height: the
 * mesh holds float32 positions, the authored faces doubles.
 */
const HEIGHT_SLACK = 2 ** -20;

/** The largest triangle of the face's fan, so a long thin corner never stands for the face. */
const widestTriangle = (shape: ConvexPolyhedron, face: readonly number[]): InclineTriangle => {
  let best: InclineTriangle | undefined;
  let area = -1;
  for (let corner = 1; corner + 1 < face.length; corner += 1) {
    const triangle: InclineTriangle = [
      shape.vertices[face[0]!]!,
      shape.vertices[face[corner]!]!,
      shape.vertices[face[corner + 1]!]!,
    ];
    const size = Math.hypot(...normalOfTriangle(triangle));
    if (size > area) {
      [best, area] = [triangle, size];
    }
  }
  return best!;
};

/**
 * For each level tread of `terraced` and a cell at `near`, the authored face of `shape` that faces the way the tread does
 * and whose line at the tread's height lies nearest `near`; a level face counts only at its own height. A triangle that
 * is not level, or that no authored face faces alike, reads as drawn.
 */
export const terraceInclines = (shape: ConvexPolyhedron, terraced: TriangleMesh): TerraceIncline => {
  const faces = shape.faces.map((face) => widestTriangle(shape, face));
  /** A level triangle's facing and height, or none for any other. */
  const treads = new Map<number, { facing: number; height: number } | undefined>();
  const treadOf = (id: number) => {
    if (!treads.has(id)) {
      const corners = [0, 1, 2].map((corner) => {
        const at = terraced.indices[id * 3 + corner]! * 3;
        return [terraced.positions[at]!, terraced.positions[at + 1]!, terraced.positions[at + 2]!] as Vec3;
      }) as unknown as InclineTriangle;
      const normal = normalOfTriangle(corners);
      const level = normal[1] !== 0 && Math.hypot(normal[0], normal[2]) <= 1e-9 * Math.abs(normal[1]);
      treads.set(
        id,
        level ? { facing: normal[1], height: (corners[0][1] + corners[1][1] + corners[2][1]) / 3 } : undefined,
      );
    }
    return treads.get(id);
  };
  return (id, near) => {
    const tread = treadOf(id);
    if (!tread) {
      return undefined;
    }
    const at: Vec3 = [near[0], tread.height, near[2]];
    const slack = HEIGHT_SLACK * Math.max(1, Math.abs(tread.height));
    let nearest: { triangle: InclineTriangle; gap: number } | undefined;
    for (const triangle of faces) {
      const face = normalOfTriangle(triangle);
      if (face[1] * tread.facing <= 0) {
        continue;
      }
      // How far, across the level, the face's own line at this height lies from the cell: a face that never reaches
      // the height (a roof above it) is no neighbour, however far its plane happens to run under the cell.
      const size = Math.hypot(...face);
      const across = Math.hypot(face[0], face[2]) / size;
      const offPlane = Math.abs(dot(face, minus(at, triangle[0]))) / size;
      const gap = across <= LEVEL ? (offPlane <= slack ? 0 : Number.POSITIVE_INFINITY) : offPlane / across;
      if (!nearest || gap < nearest.gap) {
        nearest = { triangle, gap };
      }
    }
    return nearest?.triangle;
  };
};
