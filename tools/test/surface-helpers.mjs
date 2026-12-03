// @ts-check
// Targeted planar face checks, not an exposure/occlusion-aware model validator.
/** @import { AxisIndex, Vec3 } from '../packages/construct/src/foundation/math.ts' */
/** @import { Vec2 } from '../packages/construct/src/shapes/solid.ts' */
import { pointAt } from '../dress.mjs';
import { AXES, cross, dot, length, perAxis, sub } from '../packages/construct/src/foundation/math.ts';
import { meshForSolid } from '../packages/construct/src/shapes/mesh.ts';

/** @typedef {readonly [Vec3, Vec3, Vec3]} Corners */
/** @typedef {{ readonly points: Corners; readonly normal: Vec3 }} SurfaceTriangle A face of a solid's mesh and its unit normal. */

/**
 * The element of a closed outline after `i`, which is the first after the last.
 * @template T
 * @param {readonly T[]} outline
 * @param {number} i
 */
const after = (outline, i) => {
  const next = outline[(i + 1) % outline.length];
  if (next === undefined) throw new Error(`an outline of ${outline.length} points has none after ${i}`);
  return next;
};

// Sutherland–Hodgman clipping of convex, counter-clockwise 2D polygons.
/**
 * @param {Vec2} from
 * @param {Vec2} to
 * @param {Vec2} point
 */
const side2D = ([x, y], [nx, ny], [u, v]) => (nx - x) * (v - y) - (ny - y) * (u - x);
/**
 * @param {readonly Vec2[]} subject
 * @param {readonly Vec2[]} mask
 */
const intersectionArea = (subject, mask) => {
  const intersection = mask.reduce((poly, a, i) => {
    const b = after(mask, i);
    return poly.flatMap((p, j) => {
      const q = after(poly, j);
      const dp = side2D(a, b, p),
        dq = side2D(a, b, q);
      const insideP = dp >= 0,
        insideQ = dq >= 0;
      /** @type {Vec2[]} */
      const kept = insideP ? [p] : [];
      if (insideP !== insideQ)
        kept.push([p[0] + ((q[0] - p[0]) * dp) / (dp - dq), p[1] + ((q[1] - p[1]) * dp) / (dp - dq)]);
      return kept;
    });
  }, subject);
  return (
    Math.abs(
      intersection.reduce((sum, p, i, poly) => {
        const q = after(poly, i);
        return sum + p[0] * q[1] - p[1] * q[0];
      }, 0),
    ) / 2
  );
};

/**
 * The vertex a mesh's index list names at `at`.
 * @param {readonly number[]} indices
 * @param {number} at
 */
const vertexIndex = (indices, at) => {
  const vertex = indices[at];
  if (vertex === undefined) throw new Error(`a mesh of ${indices.length} indices has none at ${at}`);
  return vertex;
};

/** @param {Parameters<typeof meshForSolid>[0]} solid */
export function trianglesOf(solid) {
  const mesh = meshForSolid(solid, 0);
  const positions = Array.from(mesh.positions);
  const indices = Array.from(mesh.indices);
  /** @type {SurfaceTriangle[]} */
  const triangles = [];
  for (let i = 0; i < indices.length; i += 3) {
    const points = /** @type {const} */ ([
      pointAt(positions, vertexIndex(indices, i) * 3),
      pointAt(positions, vertexIndex(indices, i + 1) * 3),
      pointAt(positions, vertexIndex(indices, i + 2) * 3),
    ]);
    const normal = cross(sub(points[1], points[0]), sub(points[2], points[0]));
    const size = length(normal);
    if (size > 1e-10) triangles.push({ points, normal: perAxis((axis) => normal[axis] / size) });
  }
  return triangles;
}

/**
 * The two axes a face keeps when it is projected along each axis.
 * @type {Readonly<Record<AxisIndex, readonly [AxisIndex, AxisIndex]>>}
 */
const KEPT = { 0: [1, 2], 1: [0, 2], 2: [0, 1] };

/**
 * The corners projected along `axis`, counter-clockwise.
 * @param {Corners} corners
 * @param {AxisIndex} axis
 * @returns {readonly Vec2[]}
 */
const projected = ([a, b, c], axis) => {
  const [i, j] = KEPT[axis];
  /** @param {Vec3} point @returns {Vec2} */
  const drop = (point) => [point[i], point[j]];
  /** @type {readonly [Vec2, Vec2, Vec2]} */
  const flat = [drop(a), drop(b), drop(c)];
  const turn =
    (flat[1][0] - flat[0][0]) * (flat[2][1] - flat[0][1]) - (flat[1][1] - flat[0][1]) * (flat[2][0] - flat[0][0]);
  return turn < 0 ? flat.toReversed() : flat;
};

/**
 * The axis a normal points along most, the first of equals.
 * @param {Vec3} normal
 */
const dominantAxis = (normal) => {
  /** @type {AxisIndex} */
  let axis = 0;
  for (const i of AXES) if (Math.abs(normal[i]) > Math.abs(normal[axis])) axis = i;
  return axis;
};

// Both winding senses matter for transparent/double-sided panes. Float32 mesh coordinates need a tolerance.
// Returns projected area, sufficient to detect positive-area coincidence but not to measure world-space face area.
/**
 * @param {readonly SurfaceTriangle[]} a
 * @param {readonly SurfaceTriangle[]} b
 */
export function coplanarArea(a, b, tolerance = 5e-7) {
  let area = 0;
  for (const t of a) {
    const axis = dominantAxis(t.normal);
    for (const u of b) {
      if (Math.abs(dot(t.normal, u.normal)) < 1 - 1e-6) continue;
      if (!u.points.every((p) => Math.abs(dot(t.normal, sub(p, t.points[0]))) < tolerance)) continue;
      area += intersectionArea(projected(t.points, axis), projected(u.points, axis));
    }
  }
  return area;
}
