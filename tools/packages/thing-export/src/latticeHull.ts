// The convex hull of integer points, decided by exact integer predicates: a lattice is small enough (a few thousand
// cells a side) for every product below to stay far inside the doubles' exact integers, so no hull edge or face depends
// on a tolerance and the same points always give the same hull.

export type Int3 = readonly [number, number, number];

/** The half-space `normal · p <= offset`; `normal` is outward and reduced to its smallest integer multiple. */
export interface LatticePlane {
  readonly normal: Int3;
  readonly offset: number;
}

export interface LatticeHull {
  /** Sorted by x, then y, then z. */
  readonly vertices: readonly Int3[];
  /** Each face lists vertex indices counter-clockwise seen from outside, from its lowest index; faces are in index order. */
  readonly faces: readonly (readonly number[])[];
  /** The plane of each face. */
  readonly planes: readonly LatticePlane[];
}

export const subtract = (a: Int3, b: Int3): Int3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const crossOf = (a: Int3, b: Int3): Int3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const dotOf = (a: Int3, b: Int3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** Positive when `d` lies on the side of the plane through `a`, `b`, `c` that their counter-clockwise normal faces. */
const orient = (a: Int3, b: Int3, c: Int3, d: Int3): number =>
  dotOf(crossOf(subtract(b, a), subtract(c, a)), subtract(d, a));

const compare = (a: Int3, b: Int3): number => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];

const gcd = (a: number, b: number): number => (b === 0 ? Math.abs(a) : gcd(b, a % b));

type Triangle = readonly [number, number, number];

const sortedUnique = (points: readonly Int3[]): Int3[] => {
  const sorted = [...points].sort(compare);
  return sorted.filter((point, index) => index === 0 || compare(point, sorted[index - 1]!) !== 0);
};

/** Four points no plane holds, or none when all the points are flat. */
const seedOf = (points: readonly Int3[]): [number, number, number, number] | undefined => {
  const a = 0;
  const b = 1;
  const c = points.findIndex(
    (point, index) =>
      index > b && crossOf(subtract(points[b]!, points[a]!), subtract(point, points[a]!)).some((x) => x !== 0),
  );
  if (c < 0) {
    return undefined;
  }
  const d = points.findIndex((point, index) => index > c && orient(points[a]!, points[b]!, points[c]!, point) !== 0);
  return d < 0 ? undefined : [a, b, c, d];
};

/** The hull's triangles, outward counter-clockwise, grown one point at a time over the faces each new point sees. */
const triangulate = (points: readonly Int3[], seed: readonly [number, number, number, number]): Triangle[] => {
  const outward = (face: Triangle, inside: number): Triangle =>
    orient(points[face[0]]!, points[face[1]]!, points[face[2]]!, points[inside]!) > 0
      ? [face[0], face[2], face[1]]
      : face;
  const [a, b, c, d] = seed;
  let faces: Triangle[] = [outward([a, b, c], d), outward([a, b, d], c), outward([a, c, d], b), outward([b, c, d], a)];
  const seeded = new Set(seed);
  for (const [index, point] of points.entries()) {
    if (seeded.has(index)) {
      continue;
    }
    // A point outside the hull lies strictly beyond some face; one on a face's plane but past its edge is seen by the
    // neighbour, so no tolerance is needed to find the faces it sees.
    const seen = faces.filter(([p, q, r]) => orient(points[p]!, points[q]!, points[r]!, point) > 0);
    if (seen.length === 0) {
      continue;
    }
    const edges = new Map<string, readonly [number, number]>();
    for (const [p, q, r] of seen) {
      for (const [u, v] of [
        [p, q],
        [q, r],
        [r, p],
      ] as const) {
        edges.set(`${u} ${v}`, [u, v]);
      }
    }
    const horizon = [...edges.values()].filter(([u, v]) => !edges.has(`${v} ${u}`));
    const kept = new Set(seen);
    faces = [...faces.filter((face) => !kept.has(face)), ...horizon.map(([u, v]): Triangle => [u, v, index])];
  }
  return faces;
};

const reduced = (normal: Int3): Int3 => {
  const divisor = gcd(gcd(normal[0], normal[1]), normal[2]);
  return [normal[0] / divisor, normal[1] / divisor, normal[2] / divisor];
};

/** The corners of the polygon the coplanar `triangles` tile, counter-clockwise from outside, without collinear ones. */
const polygonOf = (triangles: readonly Triangle[], points: readonly Int3[]): number[] => {
  const next = new Map<number, number>();
  const directed = new Set(triangles.flatMap(([p, q, r]) => [`${p} ${q}`, `${q} ${r}`, `${r} ${p}`]));
  for (const [p, q, r] of triangles) {
    for (const [u, v] of [
      [p, q],
      [q, r],
      [r, p],
    ] as const) {
      if (!directed.has(`${v} ${u}`)) {
        next.set(u, v);
      }
    }
  }
  const start = Math.min(...next.keys());
  const cycle = [start];
  for (let at = next.get(start)!; at !== start; at = next.get(at)!) {
    cycle.push(at);
  }
  const straight = (before: number, at: number, after: number): boolean => {
    const turn = crossOf(subtract(points[at]!, points[before]!), subtract(points[after]!, points[at]!));
    return turn.every((x) => x === 0);
  };
  const corners: number[] = [];
  for (const [position, at] of cycle.entries()) {
    const before = corners.at(-1) ?? cycle.at(-1)!;
    if (!straight(before, at, cycle[(position + 1) % cycle.length]!)) {
      corners.push(at);
    }
  }
  return corners;
};

/**
 * The convex hull of `points`, or none for points a plane holds. Coplanar triangles join into one polygonal face, and
 * vertices, faces and their order depend on the point set alone, not on the order it came in.
 */
export const convexHull = (given: readonly Int3[]): LatticeHull | undefined => {
  const points = sortedUnique(given);
  const seed = points.length < 4 ? undefined : seedOf(points);
  if (!seed) {
    return undefined;
  }
  const groups = new Map<string, { plane: LatticePlane; triangles: Triangle[] }>();
  for (const triangle of triangulate(points, seed)) {
    const [p, q, r] = triangle.map((index) => points[index]!) as [Int3, Int3, Int3];
    const normal = reduced(crossOf(subtract(q, p), subtract(r, p)));
    const key = `${normal.join(' ')} ${dotOf(normal, p)}`;
    const group = groups.get(key) ?? { plane: { normal, offset: dotOf(normal, p) }, triangles: [] };
    group.triangles.push(triangle);
    groups.set(key, group);
  }
  const polygons = [...groups.values()].map(({ plane, triangles }) => ({
    plane,
    corners: polygonOf(triangles, points),
  }));
  const used = [...new Set(polygons.flatMap(({ corners }) => corners))].sort((a, b) => a - b);
  const renumber = new Map(used.map((old, index) => [old, index]));
  const faces = polygons
    .map(({ plane, corners }) => {
      const cycle = corners.map((old) => renumber.get(old)!);
      const first = cycle.indexOf(Math.min(...cycle));
      return { plane, face: [...cycle.slice(first), ...cycle.slice(0, first)] };
    })
    .sort((a, b) => {
      for (let i = 0; i < Math.min(a.face.length, b.face.length); i += 1) {
        if (a.face[i] !== b.face[i]) {
          return a.face[i]! - b.face[i]!;
        }
      }
      return a.face.length - b.face.length;
    });
  return {
    vertices: used.map((old) => points[old]!),
    faces: faces.map(({ face }) => face),
    planes: faces.map(({ plane }) => plane),
  };
};
