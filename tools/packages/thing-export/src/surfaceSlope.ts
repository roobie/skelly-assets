// How steeply the drawn surface rises where a cell is exposed to the sky, read off the cells themselves. Stairs of any
// mix of one- and two-cell steps hull into facets that quantize the slope they stand for, and a slope a degree or two
// over the limit differs from the limit by one extra step in a long run, so the slope is fitted to the heights of the
// exposed tops over a window of columns, as wide as the content says.

import type { Vec3 } from '@skelly/construct/foundation/math.ts';
import type { Int3 } from './latticeHull.ts';
import type { Occupancy } from './occupancy.ts';

/**
 * The most a column's top may rise or fall from the next, 72 degrees: steeper is a wall, not a step in a slope. The
 * point of a ramp rounds up a cell beyond the 63 degrees of two cells a column.
 */
const STEP = 3;

/** The eight lattice directions a half window opens towards. */
const DIRECTIONS: readonly (readonly [number, number])[] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];

type Sample = readonly [run: number, rise: number];

export class SurfaceSlope {
  readonly #occupancy: Occupancy;
  readonly #radius: number;
  readonly #across: readonly [number, number];
  /** The columns of cells along up, each with the heights of its exposed tops: `heights` from `starts[column]`. */
  readonly #starts: Int32Array;
  readonly #heights: Int32Array;
  /** The axis the model's up lies along in the lattice, and whether up is towards its greater cells. */
  readonly up: { readonly axis: number; readonly sign: number };

  constructor(occupancy: Occupancy, up: Vec3, radius: number) {
    this.#occupancy = occupancy;
    this.#radius = radius;
    const axis = [0, 1, 2].reduce((best, candidate) =>
      Math.abs(up[candidate]!) > Math.abs(up[best]!) ? candidate : best,
    );
    this.up = { axis, sign: Math.sign(up[axis]!) };
    this.#across = [0, 1, 2].filter((candidate) => candidate !== axis) as unknown as [number, number];
    const columns = this.#across.map((candidate) => occupancy.size[candidate]!);
    const starts = new Int32Array(columns[0]! * columns[1]! + 1);
    const tops: { column: number; height: number }[] = [];
    for (let index = 0; index < occupancy.solid.length; index += 1) {
      if (occupancy.solid[index] === 1 && this.isExposed(index)) {
        const cell = occupancy.cellOf(index);
        const column = this.#columnOf(cell[this.#across[0]]!, cell[this.#across[1]]!)!;
        tops.push({ column, height: this.#heightOf(cell) });
        starts[column + 1]! += 1;
      }
    }
    for (let column = 0; column < columns[0]! * columns[1]!; column += 1) {
      starts[column + 1]! += starts[column]!;
    }
    const filled = starts.slice(0, -1);
    this.#heights = new Int32Array(tops.length);
    for (const { column, height } of tops) {
      this.#heights[filled[column]!] = height;
      filled[column]! += 1;
    }
    this.#starts = starts;
  }

  /** Whether a solid cell has an empty one above it. */
  isExposed(index: number): boolean {
    const { axis, sign } = this.up;
    const stride = [this.#occupancy.size[1] * this.#occupancy.size[2], this.#occupancy.size[2], 1][axis]! * sign;
    return this.#occupancy.solid[index + stride] === 0;
  }

  /**
   * The steepest rise over run of the line that best fits the exposed tops along each of the eight lattice directions
   * from a cell's column, taking from each column the top nearest the last. A line runs uphill or downhill, so a cell at
   * the foot or the crest of a slope reads the slope, not the flat it meets, and a ledge beside the slope adds nothing
   * to it; `undefined` where no line holds three tops.
   */
  slopeAt(index: number): number | undefined {
    const cell = this.#occupancy.cellOf(index);
    const [a, b] = [cell[this.#across[0]]!, cell[this.#across[1]]!];
    const height = this.#heightOf(cell);
    let steepest: number | undefined;
    for (const direction of DIRECTIONS) {
      const slope = lineSlope(this.#profile(a, b, height, direction));
      if (slope !== undefined) {
        steepest = Math.max(steepest ?? 0, Math.abs(slope));
      }
    }
    return steepest;
  }

  /** The column holding lattice coordinates `a` and `b` across, or `undefined` outside the lattice. */
  #columnOf(a: number, b: number): number | undefined {
    const [ia, ib] = [a - this.#occupancy.low[this.#across[0]]!, b - this.#occupancy.low[this.#across[1]]!];
    const [sa, sb] = [this.#occupancy.size[this.#across[0]]!, this.#occupancy.size[this.#across[1]]!];
    return ia < 0 || ib < 0 || ia >= sa || ib >= sb ? undefined : ia * sb + ib;
  }

  #heightOf(cell: Int3): number {
    return this.up.sign * cell[this.up.axis]!;
  }

  /**
   * The tops along a line of columns from `a`, `b` towards `dx`, `dy`, as pairs of distance and rise over the one at
   * `height`. The line ends where a column has no top within a step of the last, so a wall, or the flat on the far side
   * of one, is not read as part of the slope.
   */
  #profile(a: number, b: number, height: number, [dx, dy]: readonly [number, number]): Sample[] {
    const stride = Math.hypot(dx, dy);
    const samples: Sample[] = [[0, 0]];
    let top = height;
    for (let reach = 1; reach <= this.#radius; reach += 1) {
      const joined = this.#topWithin(a + reach * dx, b + reach * dy, top);
      if (joined === undefined) {
        break;
      }
      top = joined;
      samples.push([reach * stride, top - height]);
    }
    return samples;
  }

  /** The exposed top of a column nearest `height`, if it is within a step of it. */
  #topWithin(a: number, b: number, height: number): number | undefined {
    const column = this.#columnOf(a, b);
    if (column === undefined) {
      return undefined;
    }
    let nearest: number | undefined;
    for (let at = this.#starts[column]!; at < this.#starts[column + 1]!; at += 1) {
      const top = this.#heights[at]!;
      if (nearest === undefined || Math.abs(top - height) < Math.abs(nearest - height)) {
        nearest = top;
      }
    }
    return nearest !== undefined && Math.abs(nearest - height) <= STEP ? nearest : undefined;
  }
}

/** The rise over run of the least-squares line through the samples, or `undefined` for fewer than three. */
const lineSlope = (samples: readonly Sample[]): number | undefined => {
  if (samples.length < 3) {
    return undefined;
  }
  const [meanRun, meanRise] = [0, 1].map(
    (axis) => samples.reduce((sum, sample) => sum + sample[axis]!, 0) / samples.length,
  );
  let [spread, covariance] = [0, 0];
  for (const [run, rise] of samples) {
    spread += (run - meanRun!) ** 2;
    covariance += (run - meanRun!) * (rise - meanRise!);
  }
  return covariance / spread;
};
