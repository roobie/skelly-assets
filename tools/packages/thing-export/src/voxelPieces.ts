// Convex pieces that cover a part's drawn voxels. A piece is the hull of the corners of some cells, taken whole only
// while it leaves the outside as it found it: it may not swallow an opening (an empty cell the outside reaches), and
// where it stands off the solid it does so by at most one cell. A cell set that fails is cut on a lattice plane and each
// half tried again; past the depth cap it becomes boxes of its own cells, which are convex and cover nothing else.
// A sealed hollow no outside cell reaches may fill.
//
// Every decision is made on integer lattice coordinates (see `latticeHull.ts`), so the pieces depend on the cells alone.

import type { Vec3 } from '@skelly/construct/foundation/math.ts';
import { convexHull, crossOf, dotOf, type Int3, type LatticeHull, type LatticePlane, subtract } from './latticeHull.ts';
import { Occupancy } from './occupancy.ts';

/** A convex piece in lattice coordinates; `steep` marks a box standing in for a continuous steep face, see `steepBoxes`. */
export interface LatticePiece {
  readonly hull: LatticeHull;
  readonly steep: boolean;
  /** Whether the piece is a box of cells because its cells reached the depth cap. */
  readonly fallback: boolean;
}

export interface PieceParams {
  /** How many times a cell set may be cut before it becomes boxes. */
  readonly maxDepth: number;
  /** The steepest an upward face may be and still be floor; steeper ones need `steep` where boxes stand in for them. */
  readonly walkableSlopeDegrees: number;
}

export interface VoxelPieces {
  readonly occupancy: Occupancy;
  readonly pieces: readonly LatticePiece[];
}

/** A tolerance on the walkable slope only; no hull is decided with it. */
const SLOPE_TOLERANCE = 1e-9;

/** The cells a piece holds, as indices into the occupancy arrays, ascending. */
type Cells = readonly number[];

const componentsOf = (occupancy: Occupancy, cells: Cells): number[][] => {
  const members = new Set(cells);
  const seen = new Set<number>();
  const components: number[][] = [];
  for (const start of cells) {
    if (seen.has(start)) {
      continue;
    }
    const component = [start];
    seen.add(start);
    for (let at = 0; at < component.length; at += 1) {
      for (const step of occupancy.steps) {
        const next = component[at]! + step;
        if (members.has(next) && !seen.has(next)) {
          seen.add(next);
          component.push(next);
        }
      }
    }
    components.push(component.sort((a, b) => a - b));
  }
  return components;
};

/**
 * The corners that can be vertices of the hull of the cells: along each lattice line parallel to x only the two
 * outermost corners count, which keeps the hull's input to the surface rather than every corner of every cell.
 */
const cornersOf = (occupancy: Occupancy, cells: Cells): Int3[] => {
  const rows = new Map<number, { y: number; z: number; low: number; high: number }>();
  for (const index of cells) {
    const [x, y, z] = occupancy.cellOf(index);
    for (const [dy, dz] of [
      [0, 0],
      [1, 0],
      [0, 1],
      [1, 1],
    ] as const) {
      const key = (y + dy - occupancy.low[1]) * occupancy.size[2] + (z + dz - occupancy.low[2]);
      const row = rows.get(key) ?? { y: y + dy, z: z + dz, low: Infinity, high: -Infinity };
      row.low = Math.min(row.low, x);
      row.high = Math.max(row.high, x + 1);
      rows.set(key, row);
    }
  }
  return [...rows.values()].flatMap(({ y, z, low, high }): Int3[] => [
    [low, y, z],
    [high, y, z],
  ]);
};

const boundsOf = (hull: LatticeHull): { low: Int3; high: Int3 } => {
  const low: [number, number, number] = [Infinity, Infinity, Infinity];
  const high: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (const vertex of hull.vertices) {
    for (const axis of [0, 1, 2] as const) {
      low[axis] = Math.min(low[axis], vertex[axis]);
      high[axis] = Math.max(high[axis], vertex[axis]);
    }
  }
  return { low, high };
};

/** Per axis along which a separating plane could run between a hull and a cell without being a face of either. */
const edgeAxesOf = (hull: LatticeHull): { readonly axis: Int3; readonly low: number; readonly high: number }[] => {
  const edges = new Map<string, Int3>();
  for (const face of hull.faces) {
    for (const [position, from] of face.entries()) {
      const to = face[(position + 1) % face.length]!;
      edges.set(from < to ? `${from} ${to}` : `${to} ${from}`, subtract(hull.vertices[to]!, hull.vertices[from]!));
    }
  }
  const axes = new Map<string, { axis: Int3; low: number; high: number }>();
  for (const edge of edges.values()) {
    for (const unit of [
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, 1],
    ] as const) {
      const axis = crossOf(edge, unit);
      if (axis.every((x) => x === 0) || axes.has(axis.join(' '))) {
        continue;
      }
      const projected = hull.vertices.map((vertex) => dotOf(axis, vertex));
      axes.set(axis.join(' '), { axis, low: Math.min(...projected), high: Math.max(...projected) });
    }
  }
  return [...axes.values()];
};

interface Overreach {
  readonly count: number;
  /** The bounds, in cells, of the cells counted. */
  readonly low: Int3;
  readonly high: Int3;
}

/**
 * The cells the hull reaches that it may not: empty cells the outside reaches that it wholly contains, and those it
 * enters without a solid cell to hold it a face away, which stand more than one cell off the solid. Counting stops at
 * `limit`.
 *
 * A cell not wholly inside and beside a solid one is at most one cell from it, since the point of it farthest from that
 * neighbour is a cell's width away; so the second rule is what bounds the stand-off to one cell, and it is exact: a cell
 * is entered when no face plane or edge-and-axis plane of the hull and the cell keeps them apart.
 */
const overreachOf = (occupancy: Occupancy, hull: LatticeHull, limit: number): Overreach => {
  const { low, high } = boundsOf(hull);
  const planes = hull.planes;
  const lows = planes.map(({ normal }) => Math.min(0, normal[0]) + Math.min(0, normal[1]) + Math.min(0, normal[2]));
  const highs = planes.map(({ normal }) => Math.max(0, normal[0]) + Math.max(0, normal[1]) + Math.max(0, normal[2]));
  let edgeAxes: ReturnType<typeof edgeAxesOf> | undefined;
  const apartByEdges = (x: number, y: number, z: number): boolean => {
    edgeAxes ??= edgeAxesOf(hull);
    return edgeAxes.some(({ axis, low: hullLow, high: hullHigh }) => {
      const base = axis[0] * x + axis[1] * y + axis[2] * z;
      const cellLow = base + Math.min(0, axis[0]) + Math.min(0, axis[1]) + Math.min(0, axis[2]);
      const cellHigh = base + Math.max(0, axis[0]) + Math.max(0, axis[1]) + Math.max(0, axis[2]);
      return cellLow >= hullHigh || cellHigh <= hullLow;
    });
  };
  let count = 0;
  const first: [number, number, number] = [Infinity, Infinity, Infinity];
  const last: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (let x = low[0]; x < high[0] && count < limit; x += 1) {
    for (let y = low[1]; y < high[1] && count < limit; y += 1) {
      for (let z = low[2]; z < high[2] && count < limit; z += 1) {
        const index = occupancy.indexOf(x, y, z);
        if (occupancy.exterior[index] === 0) {
          continue;
        }
        let apart = false;
        let inside = true;
        for (const [at, { normal, offset }] of planes.entries()) {
          const base = normal[0] * x + normal[1] * y + normal[2] * z;
          if (base + lows[at]! >= offset) {
            apart = true;
            break;
          }
          if (base + highs[at]! > offset) {
            inside = false;
          }
        }
        if (apart || !(inside || (!occupancy.touchesSolid(index) && !apartByEdges(x, y, z)))) {
          continue;
        }
        count += 1;
        for (const [axis, at] of [x, y, z].entries()) {
          first[axis] = Math.min(first[axis]!, at);
          last[axis] = Math.max(last[axis]!, at);
        }
      }
    }
  }
  return { count, low: first, high: last };
};

const hullOfCells = (occupancy: Occupancy, cells: Cells): LatticeHull | undefined =>
  convexHull(cornersOf(occupancy, cells));

const OPEN_ENDED = Number.MAX_SAFE_INTEGER;

/** The cells of `cells` below the lattice plane at `at` along `axis`, and the rest. */
const cutOf = (occupancy: Occupancy, cells: Cells, axis: number, at: number): [number[], number[]] => {
  const below: number[] = [];
  const above: number[] = [];
  for (const index of cells) {
    (occupancy.cellOf(index)[axis]! < at ? below : above).push(index);
  }
  return [below, above];
};

/** How many cells the hulls of the halves a cut leaves reach that they may not. */
const halvesOverreach = (occupancy: Occupancy, halves: readonly Cells[]): number =>
  halves
    .flatMap((half) => componentsOf(occupancy, half))
    .reduce((sum, component) => {
      const hull = hullOfCells(occupancy, component);
      return sum + (hull ? overreachOf(occupancy, hull, OPEN_ENDED).count : 0);
    }, 0);

/**
 * The lattice plane to cut a cell set on: of the planes at the edges of what the hull overreaches, and halfway along
 * each axis, the one that leaves the halves overreaching least; the first of equals in axis and position order.
 */
const cutFor = (occupancy: Occupancy, cells: Cells, over: Overreach): { axis: number; at: number } => {
  const extent = [0, 1, 2].map((axis) => {
    const values = cells.map((index) => occupancy.cellOf(index)[axis]!);
    return { low: Math.min(...values), high: Math.max(...values) };
  });
  let best: { axis: number; at: number; score: number } | undefined;
  for (const axis of [0, 1, 2]) {
    const { low, high } = extent[axis]!;
    const candidates = new Set(
      [over.low[axis]!, over.high[axis]! + 1, Math.floor((low + high + 1) / 2)].filter((at) => at > low && at <= high),
    );
    for (const at of [...candidates].sort((a, b) => a - b)) {
      const score = halvesOverreach(occupancy, cutOf(occupancy, cells, axis, at));
      if (best === undefined || score < best.score) {
        best = { axis, at, score };
      }
    }
  }
  if (!best) {
    throw new Error('A cell set that overreaches has no plane to cut on');
  }
  return best;
};

interface CellBox {
  readonly low: Int3;
  readonly high: Int3;
}

/** The cells from `from` up to, not including, `to`. */
const cellsIn = (occupancy: Occupancy, from: Int3, to: Int3): number[] => {
  const indices: number[] = [];
  for (let x = from[0]; x < to[0]; x += 1) {
    for (let y = from[1]; y < to[1]; y += 1) {
      for (let z = from[2]; z < to[2]; z += 1) {
        indices.push(occupancy.indexOf(x, y, z));
      }
    }
  }
  return indices;
};

/** The greedy boxes of `cells`: each, in cell order, grows along z, then y, then x while its cells stay free. */
const boxesOf = (occupancy: Occupancy, cells: Cells): CellBox[] => {
  const free = new Set(cells);
  const boxes: CellBox[] = [];
  for (const start of cells) {
    if (!free.has(start)) {
      continue;
    }
    const low = occupancy.cellOf(start);
    const high: [number, number, number] = [low[0] + 1, low[1] + 1, low[2] + 1];
    const open = (from: Int3, to: Int3): boolean => cellsIn(occupancy, from, to).every((index) => free.has(index));
    while (open([low[0], low[1], high[2]], [high[0], high[1], high[2] + 1])) {
      high[2] += 1;
    }
    while (open([low[0], high[1], low[2]], [high[0], high[1] + 1, high[2]])) {
      high[1] += 1;
    }
    while (open([high[0], low[1], low[2]], [high[0] + 1, high[1], high[2]])) {
      high[0] += 1;
    }
    for (const index of cellsIn(occupancy, low, high)) {
      free.delete(index);
    }
    boxes.push({ low, high });
  }
  return boxes;
};

const boxHull = (low: Int3, high: Int3): LatticeHull =>
  convexHull(
    [0, 1, 2, 3, 4, 5, 6, 7].map(
      (corner): Int3 => [corner & 1 ? high[0] : low[0], corner & 2 ? high[1] : low[1], corner & 4 ? high[2] : low[2]],
    ),
  )!;

/**
 * Where the boxes' flat steps stand in for a continuous face. The convex hulls of the cells they replace show the
 * continuous faces: a box is a step when it has exposed top cells (solid below, empty above) and every one lies at
 * most a cell from a face, and two cells from its polygon, that rises more steeply than the walkable slope: hulls of
 * stairs quantize the slope, so a step's own piece may read gentler than the face it belongs to and its neighbour's
 * must speak for it, and a steep face is long in the cells it spans. `up` is the model's up in the lattice's frame.
 */
const steepBoxes = (
  occupancy: Occupancy,
  hulls: readonly LatticeHull[],
  boxes: readonly CellBox[],
  { walkableSlopeDegrees }: PieceParams,
  up: Vec3,
): boolean[] => {
  const floor = Math.cos((walkableSlopeDegrees * Math.PI) / 180);
  const steep = hulls.flatMap((hull) =>
    hull.planes.flatMap((plane, face) => {
      const lift = dotOf(plane.normal, up) / Math.hypot(...plane.normal);
      return lift > SLOPE_TOLERANCE && lift < floor - SLOPE_TOLERANCE
        ? [{ plane, corners: hull.faces[face]!.map((vertex) => hull.vertices[vertex]!) }]
        : [];
    }),
  );
  const axis = [0, 1, 2].reduce((best, candidate) =>
    Math.abs(up[candidate]!) > Math.abs(up[best]!) ? candidate : best,
  );
  const sign = Math.sign(up[axis]!);
  const stride = [occupancy.size[1] * occupancy.size[2], occupancy.size[2], 1][axis]! * sign;
  const underSteepFace = (cell: Int3): boolean => {
    // Twice the centre of the cell's top face, so every coordinate stays an integer.
    const centre = cell.map((x, at) => (at === axis ? 2 * (sign > 0 ? x + 1 : x) : 2 * x + 1)) as unknown as Int3;
    return steep.some(({ plane: { normal, offset }, corners }) => {
      const normalSquared = dotOf(normal, normal);
      const apart = 2 * offset - dotOf(normal, centre);
      return (
        apart * apart <= 4 * normalSquared &&
        corners.every((corner, at) => {
          const doubled = corner.map((x) => 2 * x) as unknown as Int3;
          const next = corners[(at + 1) % corners.length]!.map((x) => 2 * x) as unknown as Int3;
          const edge = subtract(next, doubled);
          const beyond = dotOf(crossOf(edge, subtract(centre, doubled)), normal);
          return beyond >= 0 || beyond * beyond <= 16 * dotOf(edge, edge) * normalSquared;
        })
      );
    });
  };
  return boxes.map(({ low, high }) => {
    const layer = sign > 0 ? high[axis]! - 1 : low[axis]!;
    const from: [number, number, number] = [low[0], low[1], low[2]];
    const to: [number, number, number] = [high[0], high[1], high[2]];
    from[axis] = layer;
    to[axis] = layer + 1;
    const exposed = cellsIn(occupancy, from, to).filter((index) => occupancy.solid[index + stride] === 0);
    return exposed.length > 0 && exposed.every((index) => underSteepFace(occupancy.cellOf(index)));
  });
};

interface Decomposition {
  readonly occupancy: Occupancy;
  readonly params: PieceParams;
  readonly up: Vec3;
}

const decompose = (context: Decomposition, cells: Cells, depth: number): LatticePiece[] =>
  componentsOf(context.occupancy, cells).flatMap((component) => {
    const { occupancy, params } = context;
    const hull = hullOfCells(occupancy, component);
    if (hull === undefined) {
      throw new Error('A connected set of cells has no volume to hull');
    }
    const over = overreachOf(occupancy, hull, 1);
    if (over.count === 0) {
      return [{ hull, steep: false, fallback: false }];
    }
    if (depth >= params.maxDepth) {
      const boxes = boxesOf(occupancy, component);
      // The component is concave, so its own hull bridges its openings: the continuous faces are those of the
      // pieces it would cut into without a depth cap.
      const uncapped = decompose({ ...context, params: { ...params, maxDepth: Infinity } }, component, depth);
      const steep = steepBoxes(
        occupancy,
        uncapped.map((piece) => piece.hull),
        boxes,
        params,
        context.up,
      );
      return boxes.map(({ low, high }, at) => ({ hull: boxHull(low, high), steep: steep[at]!, fallback: true }));
    }
    const { axis, at } = cutFor(occupancy, component, overreachOf(occupancy, hull, OPEN_ENDED));
    return cutOf(occupancy, component, axis, at).flatMap((half) => decompose(context, half, depth + 1));
  });

const compareVertices = (a: LatticeHull, b: LatticeHull): number => {
  for (let at = 0; at < Math.min(a.vertices.length, b.vertices.length); at += 1) {
    const [p, q] = [a.vertices[at]!, b.vertices[at]!];
    const difference = p[0] - q[0] || p[1] - q[1] || p[2] - q[2];
    if (difference !== 0) {
      return difference;
    }
  }
  return a.vertices.length - b.vertices.length;
};

/**
 * The convex pieces that cover `cells` (lattice cell indices), as `up`, the model's up in the lattice's frame, sees
 * them. The pieces come in the order of their vertices, so the same cells always give the same pieces.
 */
export const voxelPieces = (cells: readonly Int3[], params: PieceParams, up: Vec3): VoxelPieces => {
  const occupancy = new Occupancy(cells);
  const solid = cells.map(([x, y, z]) => occupancy.indexOf(x, y, z)).sort((a, b) => a - b);
  const pieces = decompose({ occupancy, params, up }, solid, 0).sort((a, b) => compareVertices(a.hull, b.hull));
  return { occupancy, pieces };
};

/** What a set of pieces leaves of the fit it must keep; see `auditFit`. */
export interface FitAudit {
  /** Solid cells not wholly inside any piece. */
  readonly uncovered: number;
  /** Empty cells the outside reaches that a piece wholly contains or enters with no solid cell beside them. */
  readonly overreach: number;
  /** The farthest, in cells, that sampled points of the pieces' surfaces stand from the solid. */
  readonly standOff: number;
}

const planeContainsCell = ({ normal, offset }: LatticePlane, [x, y, z]: Int3): boolean =>
  normal[0] * x +
    normal[1] * y +
    normal[2] * z +
    Math.max(0, normal[0]) +
    Math.max(0, normal[1]) +
    Math.max(0, normal[2]) <=
  offset;

const distanceToSolid = (occupancy: Occupancy, [x, y, z]: readonly [number, number, number]): number => {
  let nearest = Infinity;
  const reach = 2;
  for (let cx = Math.floor(x) - reach; cx <= Math.floor(x) + reach; cx += 1) {
    for (let cy = Math.floor(y) - reach; cy <= Math.floor(y) + reach; cy += 1) {
      for (let cz = Math.floor(z) - reach; cz <= Math.floor(z) + reach; cz += 1) {
        const inside =
          cx >= occupancy.low[0] &&
          cy >= occupancy.low[1] &&
          cz >= occupancy.low[2] &&
          cx < occupancy.low[0] + occupancy.size[0] &&
          cy < occupancy.low[1] + occupancy.size[1] &&
          cz < occupancy.low[2] + occupancy.size[2];
        if (inside && occupancy.solid[occupancy.indexOf(cx, cy, cz)] === 1) {
          nearest = Math.min(
            nearest,
            Math.hypot(
              Math.max(cx - x, 0, x - cx - 1),
              Math.max(cy - y, 0, y - cy - 1),
              Math.max(cz - z, 0, z - cz - 1),
            ),
          );
        }
      }
    }
  }
  return nearest;
};

/**
 * Checks pieces against the cells they cover, apart from how they were made: every solid cell lies wholly in some piece,
 * no piece swallows an opening or stands off the solid by more than a cell, and the farthest sampled surface point of
 * any piece (its face centres and edge midpoints) is reported in cells.
 */
export const auditFit = ({ occupancy, pieces }: VoxelPieces): FitAudit => {
  const covered = new Uint8Array(occupancy.solid.length);
  let overreach = 0;
  let standOff = 0;
  for (const { hull } of pieces) {
    const { low, high } = boundsOf(hull);
    for (let x = low[0]; x < high[0]; x += 1) {
      for (let y = low[1]; y < high[1]; y += 1) {
        for (let z = low[2]; z < high[2]; z += 1) {
          const index = occupancy.indexOf(x, y, z);
          if (occupancy.solid[index] === 1 && hull.planes.every((plane) => planeContainsCell(plane, [x, y, z]))) {
            covered[index] = 1;
          }
        }
      }
    }
    overreach += overreachOf(occupancy, hull, OPEN_ENDED).count;
    for (const face of hull.faces) {
      const corners = face.map((vertex) => hull.vertices[vertex]!);
      const samples = [
        [0, 1, 2].map((axis) => corners.reduce((sum, corner) => sum + corner[axis]!, 0) / corners.length),
        ...corners.map((corner, at) => {
          const next = corners[(at + 1) % corners.length]!;
          return [0, 1, 2].map((axis) => (corner[axis]! + next[axis]!) / 2);
        }),
      ] as [number, number, number][];
      for (const sample of samples) {
        standOff = Math.max(standOff, distanceToSolid(occupancy, sample));
      }
    }
  }
  const uncovered = occupancy.solid.reduce(
    (sum, solid, index) => sum + (solid === 1 && covered[index] === 0 ? 1 : 0),
    0,
  );
  return { uncovered, overreach, standOff };
};
