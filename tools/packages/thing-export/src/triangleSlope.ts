// Whether the triangle a voxel was sampled from is steeper than the walkable slope, with the error its float32 vertices
// allow for. The test squares everything: the slope's tangent is a ratio of normal components, never an angle.

import type { SampledTriangle } from './voxelize.ts';

/** The lattice axis the model's up lies along, and whether up is towards its greater coordinates. */
export interface UpAxis {
  readonly axis: number;
  readonly sign: 1 | -1;
}

/** `steep`, `walkable`, or `absent` where the triangle is vertical or too thin to say. */
export type SlopeVerdict = 'steep' | 'walkable' | 'absent';

const FLOAT32_EPSILON = 2 ** -24;

/**
 * How many float32 roundings a sampled vertex has been through: the drawn solids scaled to metres, the file's scaling to
 * the part's metres, and the lattice origin taken off. The bound is a tolerance on sampled geometry, not a proof.
 */
export const FLOAT32_ROUNDINGS = 3;

/** A triangle whose normal might err by more than this many degrees tells nothing of the surface it sits on. */
const EVIDENCE_DEGREES = 0.25;
const RADIANS = Math.PI / 180;
const BUCKET = 0.01 * RADIANS;

type Vec = SampledTriangle[number];

const minus = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

const normalOf = ([p, q, r]: SampledTriangle): Vec => {
  const [a, b] = [minus(q, p), minus(r, p)];
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
};

/** Whether the triangle's winding-outward normal points up. */
export const facesUp = (triangle: SampledTriangle, { axis, sign }: UpAxis): boolean =>
  normalOf(triangle)[axis]! * sign > 0;

/**
 * The verdict of one triangle against `walkableDegrees`, a function of the triangle and the axis up lies along. Each
 * coordinate errs by `e = ROUNDINGS * 2^-24 * m`, m the largest absolute coordinate of the triangle, so the normal's
 * direction errs by at most `4e / altitude`, with the triangle's smallest altitude: the triangle is steep only past the
 * walkable angle plus that error, and past 0.25 degrees of error it says nothing.
 */
export const slopeVerdicts = (walkableDegrees: number): ((triangle: SampledTriangle, axis: number) => SlopeVerdict) => {
  const limits = new Map<number, number>();
  /** The squared tangent of the walkable angle plus `bucket` buckets of error; every angle from 90 degrees up is no limit. */
  const limitOf = (bucket: number): number => {
    let limit = limits.get(bucket);
    if (limit === undefined) {
      const angle = walkableDegrees * RADIANS + bucket * BUCKET;
      limit = angle >= Math.PI / 2 ? Number.POSITIVE_INFINITY : Math.tan(angle) ** 2;
      limits.set(bucket, limit);
    }
    return limit;
  };
  return (triangle, axis) => {
    const normal = normalOf(triangle);
    const along = normal[axis]!;
    const length = Math.hypot(...normal);
    const longest = Math.max(
      ...[0, 1, 2].map((corner) => Math.hypot(...minus(triangle[(corner + 1) % 3]!, triangle[corner]!))),
    );
    if (along === 0 || length === 0) {
      return 'absent';
    }
    const largest = Math.max(...triangle.flatMap((vertex) => vertex.map(Math.abs)));
    const error = FLOAT32_ROUNDINGS * FLOAT32_EPSILON * largest;
    const direction = (4 * error * longest) / length;
    if (direction > EVIDENCE_DEGREES * RADIANS) {
      return 'absent';
    }
    const across = normal.reduce((sum, component, at) => (at === axis ? sum : sum + component * component), 0);
    return across / (along * along) > limitOf(Math.ceil(direction / BUCKET)) ? 'steep' : 'walkable';
  };
};
