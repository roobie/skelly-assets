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

/** A triangle of the growing hull, with its plane and the points not yet inside the hull that lie beyond it. */
interface HullFace {
  readonly triangle: Triangle;
  readonly normal: Int3;
  readonly offset: number;
  /** Indices of the points strictly beyond this face that no other face holds. */
  readonly beyond: number[];
  alive: boolean;
}

/**
 * The hull's triangles, outward counter-clockwise, by quickhull: each point waits in the list of one face it lies
 * strictly beyond, and a face's farthest point is the next one added, over the faces that see it. Only the points of the
 * faces it replaces are tested against the new ones, so a point inside the hull costs a few tests, not one per face.
 * A point on a face's plane but past its edge is strictly beyond the neighbour, so no tolerance is needed.
 */
const triangulate = (points: readonly Int3[], seed: readonly [number, number, number, number]): Triangle[] => {
  const faceOf = (triangle: Triangle): HullFace => {
    const [p, q, r] = triangle.map((index) => points[index]!) as [Int3, Int3, Int3];
    const normal = crossOf(subtract(q, p), subtract(r, p));
    return { triangle, normal, offset: dotOf(normal, p), beyond: [], alive: true };
  };
  const heightOver = (face: HullFace, index: number): number => dotOf(face.normal, points[index]!) - face.offset;
  const outward = (triangle: Triangle, inside: number): Triangle =>
    orient(points[triangle[0]]!, points[triangle[1]]!, points[triangle[2]]!, points[inside]!) > 0
      ? [triangle[0], triangle[2], triangle[1]]
      : triangle;
  const [a, b, c, d] = seed;
  const stride = points.length;
  /** The live face that owns each directed edge `from * stride + to`. */
  const owner = new Map<number, HullFace>();
  const own = (face: HullFace): void => {
    const [p, q, r] = face.triangle;
    owner.set(p * stride + q, face);
    owner.set(q * stride + r, face);
    owner.set(r * stride + p, face);
  };
  const first = [outward([a, b, c], d), outward([a, b, d], c), outward([a, c, d], b), outward([b, c, d], a)].map(
    faceOf,
  );
  first.forEach(own);
  const seeded = new Set(seed);
  for (const index of points.keys()) {
    const holder = seeded.has(index) ? undefined : first.find((face) => heightOver(face, index) > 0);
    holder?.beyond.push(index);
  }
  const pending = first.filter((face) => face.beyond.length > 0);
  const all = [...first];
  while (pending.length > 0) {
    const face = pending.pop()!;
    if (!face.alive) {
      continue;
    }
    let far = face.beyond[0]!;
    for (const index of face.beyond) {
      if (heightOver(face, index) > heightOver(face, far)) {
        far = index;
      }
    }
    // The faces the point sees are joined, so a walk from the face that holds it finds them all.
    const seen = [face];
    const marked = new Set<HullFace>(seen);
    for (let at = 0; at < seen.length; at += 1) {
      const [p, q, r] = seen[at]!.triangle;
      for (const [u, v] of [
        [p, q],
        [q, r],
        [r, p],
      ] as const) {
        const next = owner.get(v * stride + u)!;
        if (!marked.has(next) && heightOver(next, far) > 0) {
          marked.add(next);
          seen.push(next);
        }
      }
    }
    const horizon: (readonly [number, number])[] = [];
    for (const { triangle } of seen) {
      const [p, q, r] = triangle;
      for (const [u, v] of [
        [p, q],
        [q, r],
        [r, p],
      ] as const) {
        if (!marked.has(owner.get(v * stride + u)!)) {
          horizon.push([u, v]);
        }
      }
    }
    for (const gone of seen) {
      gone.alive = false;
      const [p, q, r] = gone.triangle;
      owner.delete(p * stride + q);
      owner.delete(q * stride + r);
      owner.delete(r * stride + p);
    }
    const made = horizon.map(([u, v]) => faceOf([u, v, far]));
    made.forEach(own);
    for (const gone of seen) {
      for (const index of gone.beyond) {
        if (index !== far) {
          made.find((fresh) => heightOver(fresh, index) > 0)?.beyond.push(index);
        }
      }
    }
    pending.push(...made.filter((fresh) => fresh.beyond.length > 0));
    all.push(...made);
  }
  return all.filter((face) => face.alive).map(({ triangle }) => triangle);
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
