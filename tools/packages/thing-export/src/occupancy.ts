// Which cells of a voxel lattice are solid, and which empty ones the outside reaches: the facts a convex piece is judged
// against. Cells are named by their integer lattice index; a piece's index into the arrays here is `indexOf`.

import type { Int3 } from './latticeHull.ts';

/** A ring of empty cells around the solid ones, so every solid cell has all six neighbours in the arrays. */
const PAD = 1;

export class Occupancy {
  readonly low: Int3;
  readonly size: Int3;
  readonly solid: Uint8Array;
  /** Empty cells the outside reaches through empty cells; empty cells it cannot reach (a sealed hollow) and solid cells are 0. */
  readonly exterior: Uint8Array;
  /** The index offsets to the six neighbours of a cell. */
  readonly steps: readonly number[];

  constructor(cells: readonly Int3[]) {
    const low = cells.length === 0 ? [0, 0, 0] : [Infinity, Infinity, Infinity];
    const high = cells.length === 0 ? [0, 0, 0] : [-Infinity, -Infinity, -Infinity];
    for (const cell of cells) {
      for (const axis of [0, 1, 2]) {
        low[axis] = Math.min(low[axis]!, cell[axis]!);
        high[axis] = Math.max(high[axis]!, cell[axis]!);
      }
    }
    this.low = [low[0]! - PAD, low[1]! - PAD, low[2]! - PAD];
    this.size = [high[0]! - low[0]! + 1 + 2 * PAD, high[1]! - low[1]! + 1 + 2 * PAD, high[2]! - low[2]! + 1 + 2 * PAD];
    const total = this.size[0] * this.size[1] * this.size[2];
    this.solid = new Uint8Array(total);
    this.exterior = new Uint8Array(total);
    this.steps = [1, -1, this.size[2], -this.size[2], this.size[1] * this.size[2], -this.size[1] * this.size[2]];
    for (const cell of cells) {
      this.solid[this.indexOf(cell[0], cell[1], cell[2])] = 1;
    }
    this.#reachFromOutside();
  }

  indexOf(x: number, y: number, z: number): number {
    return ((x - this.low[0]) * this.size[1] + (y - this.low[1])) * this.size[2] + (z - this.low[2]);
  }

  cellOf(index: number): Int3 {
    const z = index % this.size[2];
    const rest = (index - z) / this.size[2];
    const y = rest % this.size[1];
    return [(rest - y) / this.size[1] + this.low[0], y + this.low[1], z + this.low[2]];
  }

  #labels: Int32Array | undefined;

  /** A zeroed array with a slot per cell, for a pass that labels cells and clears them again before it returns. */
  labels(): Int32Array {
    this.#labels ??= new Int32Array(this.solid.length);
    return this.#labels;
  }

  /** Whether a face neighbour of the cell is solid. */
  touchesSolid(index: number): boolean {
    return this.steps.some((step) => this.solid[index + step] === 1);
  }

  #reachFromOutside(): void {
    const [sx, sy, sz] = this.size;
    const queue = new Int32Array(this.solid.length);
    let head = 0;
    let tail = 0;
    for (let x = 0; x < sx; x += 1) {
      for (let y = 0; y < sy; y += 1) {
        for (let z = 0; z < sz; z += 1) {
          if (x === 0 || y === 0 || z === 0 || x === sx - 1 || y === sy - 1 || z === sz - 1) {
            const index = (x * sy + y) * sz + z;
            this.exterior[index] = 1;
            queue[tail++] = index;
          }
        }
      }
    }
    while (head < tail) {
      const index = queue[head++]!;
      for (const step of this.steps) {
        const next = index + step;
        if (next < 0 || next >= this.solid.length || this.solid[next] === 1 || this.exterior[next] === 1) {
          continue;
        }
        // A step past a row's end wraps onto the boundary layer, which is exterior already, so it never marks a wrong cell.
        this.exterior[next] = 1;
        queue[tail++] = next;
      }
    }
  }
}
