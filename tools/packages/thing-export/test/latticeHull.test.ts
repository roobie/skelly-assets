import { describe, expect, it } from 'vitest';
import { convexHull, dotOf, type Int3 } from '../src/latticeHull.ts';

/** A repeatable stream of numbers in [0, 1), so a failing set replays. */
const streamFrom = (start: number) => {
  let state = start;
  return (): number => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
};

/** The lattice points whose distance from the origin lies in the last unit under `radius`. */
const shell = (radius: number): Int3[] => {
  const points: Int3[] = [];
  for (let x = -radius; x <= radius; x += 1) {
    for (let y = -radius; y <= radius; y += 1) {
      for (let z = -radius; z <= radius; z += 1) {
        const distance = x * x + y * y + z * z;
        if (distance <= radius * radius && distance >= (radius - 1) ** 2) {
          points.push([x, y, z]);
        }
      }
    }
  }
  return points;
};

const random = (seed: number, size: number, count: number): Int3[] => {
  const next = streamFrom(seed);
  return Array.from({ length: count }, () => [
    Math.floor(next() * size),
    Math.floor(next() * size),
    Math.floor(next() * size),
  ]);
};

describe('convexHull', () => {
  // Whatever the point set, the planes bound every point, each face's corners lie on its plane, and the faces close
  // into a polyhedron: its vertices, edges and faces satisfy Euler's formula.
  it.each([
    ['a shell of lattice points, most of them hull vertices', shell(10)],
    ['points that fall on shared planes', random(7, 4, 80)],
    ['points of a looser box', random(11, 9, 120)],
  ])('bounds every point of %s by closed faces', (_, points) => {
    const hull = convexHull(points)!;
    expect(hull).toBeDefined();
    for (const { normal, offset } of hull.planes) {
      expect(points.every((point) => dotOf(normal, point) <= offset)).toBe(true);
    }
    hull.faces.forEach((face, at) => {
      const { normal, offset } = hull.planes[at]!;
      expect(face.every((corner) => dotOf(normal, hull.vertices[corner]!) === offset)).toBe(true);
    });
    const edges = hull.faces.reduce((sum, face) => sum + face.length, 0) / 2;
    expect(hull.vertices.length - edges + hull.faces.length).toBe(2);
  });
});
