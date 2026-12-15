// Whether each exposed top of the solid cells, a cell with an empty one above it, is steep: read off the triangle the
// voxelizer sampled the cell from (`voxelize.ts`, `VoxelProvenance`), not off the cells around it, which cannot tell a
// parapet from a bevel or 46 degrees from 45 over a short span. The first of three sources that applies decides:
//   primary    the cell is where a ray along up left an unambiguous span, so the triangle it left through is the face;
//   secondary  the triangles of the cell's own source whose upward faces meet it, steep only if all are, so a crease
//              reads as floor and an underside is no top;
//   neutral    none, as for a cell that only joins bodies: not steep, and never inheriting steep.
// A triangle too thin or too small to say counts as absent at either step.

import type { Occupancy } from './occupancy.ts';
import { facesUp, type SlopeVerdict, slopeVerdicts, type UpAxis } from './triangleSlope.ts';
import type { VoxelProvenance } from './voxelize.ts';

type TopKind = 'primary' | 'secondary' | 'neutral';

export class TopClasses {
  readonly #occupancy: Occupancy;
  readonly #provenance: VoxelProvenance;
  readonly #up: UpAxis;
  readonly #verdictOf: ReturnType<typeof slopeVerdicts>;
  /** The index offset to the cell above. */
  readonly #above: number;
  readonly #steep = new Map<number, boolean>();
  /** How many tops took each kind of source and verdict, to report, never to rely on. */
  readonly counts = new Map<string, number>();

  constructor(occupancy: Occupancy, provenance: VoxelProvenance, up: UpAxis, walkableDegrees: number) {
    this.#occupancy = occupancy;
    this.#provenance = provenance;
    this.#up = up;
    this.#verdictOf = slopeVerdicts(walkableDegrees);
    this.#above = [occupancy.size[1] * occupancy.size[2], occupancy.size[2], 1][up.axis]! * up.sign;
  }

  /** Whether a solid cell has an empty one above it. */
  isExposed(index: number): boolean {
    return this.#occupancy.solid[index] === 1 && this.#occupancy.solid[index + this.#above] === 0;
  }

  /** Whether the exposed top at `index` is steep. */
  isSteep(index: number): boolean {
    let steep = this.#steep.get(index);
    if (steep === undefined) {
      steep = this.#classify(index);
      this.#steep.set(index, steep);
    }
    return steep;
  }

  #classify(index: number): boolean {
    const { axis, sign } = this.#up;
    const cell = this.#occupancy.cellOf(index);
    const primary = this.#provenance.primary(cell, axis, sign > 0);
    const verdict = primary && this.#verdictOf(primary, axis);
    if (verdict !== undefined && verdict !== 'absent') {
      return this.#count('primary', verdict);
    }
    const verdicts = this.#provenance
      .secondary(cell)
      .filter((triangle) => facesUp(triangle, this.#up))
      .map((triangle) => this.#verdictOf(triangle, axis))
      .filter((each) => each !== 'absent');
    if (verdicts.length === 0) {
      return this.#count('neutral', 'walkable');
    }
    return this.#count('secondary', verdicts.every((each) => each === 'steep') ? 'steep' : 'walkable');
  }

  #count(kind: TopKind, verdict: SlopeVerdict): boolean {
    const key = `${kind} ${verdict}`;
    this.counts.set(key, (this.counts.get(key) ?? 0) + 1);
    return verdict === 'steep';
  }
}
