// The incline a terraced solid was authored with, for the triangles its voxel copy draws as level treads. The copy's
// steps fix which voxels fill, but a walker slides by the slope the solid was authored with, so each tread is read by the
// authored face standing over it (see `voxelSourceOf`, `src/glb.ts`).

import { cross, dot, type Vec3 } from '@skelly/construct/foundation/math.ts';
import type { ConvexPolyhedron, TriangleMesh } from '@skelly/construct/shapes/shapeTypes.ts';

/** A face of the authored solid, as a triangle that keeps its winding and its slope. */
export type InclineTriangle = readonly [Vec3, Vec3, Vec3];

const minus = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

const normalOfTriangle = ([p, q, r]: InclineTriangle): Vec3 => cross(minus(q, p), minus(r, p));

/** Relative to a face's normal: below it a face counts as level, and a point as on its plane. */
const LEVEL = 1e-6;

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
 * For each level triangle of `terraced`, the authored face of `shape` that faces the way it does and whose line at the
 * triangle's height lies nearest its centre; a level face counts only at its own height. Triangles that are not level, and level ones no authored face faces alike, read as drawn.
 */
export const terraceInclines = (shape: ConvexPolyhedron, terraced: TriangleMesh): Map<number, InclineTriangle> => {
  const faces = shape.faces.map((face) => widestTriangle(shape, face));
  const inclines = new Map<number, InclineTriangle>();
  for (let id = 0; id < terraced.triangleCount; id += 1) {
    const corners = [0, 1, 2].map((corner) => {
      const at = terraced.indices[id * 3 + corner]! * 3;
      return [terraced.positions[at]!, terraced.positions[at + 1]!, terraced.positions[at + 2]!] as Vec3;
    }) as unknown as InclineTriangle;
    const normal = normalOfTriangle(corners);
    if (normal[1] === 0 || Math.hypot(normal[0], normal[2]) > 1e-9 * Math.abs(normal[1])) {
      continue;
    }
    const centre = corners.reduce<Vec3>(
      (sum, corner) => [sum[0] + corner[0] / 3, sum[1] + corner[1] / 3, sum[2] + corner[2] / 3],
      [0, 0, 0],
    );
    let nearest: { triangle: InclineTriangle; gap: number } | undefined;
    for (const triangle of faces) {
      const face = normalOfTriangle(triangle);
      if (face[1] * normal[1] <= 0) {
        continue;
      }
      // How far, across the level, the face's own line at this height lies from the tread: a face that never reaches
      // the height (a roof above it) is no neighbour, however far its plane happens to run under the tread's centre.
      const size = Math.hypot(...face);
      const across = Math.hypot(face[0], face[2]) / size;
      const offPlane = Math.abs(dot(face, minus(centre, triangle[0]))) / size;
      const gap = across <= LEVEL ? (offPlane <= LEVEL ? 0 : Number.POSITIVE_INFINITY) : offPlane / across;
      if (!nearest || gap < nearest.gap) {
        nearest = { triangle, gap };
      }
    }
    if (nearest) {
      inclines.set(id, nearest.triangle);
    }
  }
  return inclines;
};
