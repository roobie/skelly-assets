import { describe, expect, it } from 'vitest';
import { clippedExtrudedPolygonPolyhedron, distanceFieldConvex } from '../src/shapes/geometry.ts';

// A unit cube along z with its top far edge cut off by a 45-degree plane through (0, 1, 0.5) and (0, 0.5, 1).
const cut = clippedExtrudedPolygonPolyhedron({
  id: 'cube',
  kind: 'extruded-polygon',
  axis: 'z',
  profile: [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  ],
  z: [0, 1],
  clip: [{ normal: [0, 1, 1], offset: 1.5 }],
});
if (!cut) {
  throw new Error('the cube clipped to nothing');
}
const distance = distanceFieldConvex(cut);

describe('convex distance field', () => {
  it('is how deep the nearest face lies inside the solid', () => {
    expect(distance([0.5, 0.5, 0.5])).toBeCloseTo(-Math.SQRT1_2 / 2, 12);
    expect(distance([0.5, 0.1, 0.3])).toBeCloseTo(-0.1, 12);
  });

  it('is nought on a face', () => {
    expect(distance([0.5, 0, 0.5])).toBeCloseTo(0, 12);
  });

  it('is the distance to the nearest face, edge or corner outside the solid', () => {
    expect(distance([0.5, -2, 0.5])).toBeCloseTo(2, 12);
    expect(distance([2, -1, 0.5])).toBeCloseTo(Math.SQRT2, 12);
    expect(distance([2, -1, -1])).toBeCloseTo(Math.sqrt(3), 12);
    // Square over the cut face, past it by the cut's own reach.
    expect(distance([0.5, 1.25, 1.25])).toBeCloseTo((2.5 - 1.5) / Math.SQRT2, 12);
  });

  it('is not the farthest plane past which a point stands, off a corner of the cut', () => {
    // Off the cut face's corner at (1, 1, 0.5), outside the cut and the side x = 1 both.
    expect(distance([2, 2, 0.5])).toBeCloseTo(Math.SQRT2, 12);
  });
});
