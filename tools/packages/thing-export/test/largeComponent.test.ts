import process from 'node:process';
import { describe, expect, it } from 'vitest';
import type { Int3 } from '../src/latticeHull.ts';
import { Occupancy } from '../src/occupancy.ts';
import type { VoxelProvenance } from '../src/voxelize.ts';
import { auditFit, extentOf, voxelPieces } from '../src/voxelPieces.ts';

// Cutting a component takes the extent of its cells, and a call spreads no more arguments than the engine's stack
// holds: a large vehicle shell once crashed an export there, so these components hold more cells than that.
describe('a component of more cells than a spread of arguments can carry', () => {
  // A channel 11 cells square in section with a slot open along its top: thin, so its hulls stay cheap and the overreach
  // is the slot alone. Its cells are given directly, since the fill of a part this long is no part of the check.
  const channel: Int3[] = [];
  for (let x = 0; x < 1700; x += 1) {
    for (let y = 0; y < 11; y += 1) {
      for (let z = 0; z < 11; z += 1) {
        if (y < 3 || z < 3 || z >= 8) {
          channel.push([x, y, z]);
        }
      }
    }
  }
  // A cut gives hulls that fit, so no top is ever classified.
  const unused: VoxelProvenance = {
    primary: () => {
      throw new Error('A fit by cutting asked for the slope of a top');
    },
    secondary: () => {
      throw new Error('A fit by cutting asked for the slope of a top');
    },
    counts: () => ({ primary: 0, secondaryHits: 0 }),
  };

  it('has its extent taken along each axis', () => {
    expect(channel.length).toBeGreaterThan(130_000);
    const occupancy = new Occupancy(channel);
    const indices = channel.map(([x, y, z]) => occupancy.indexOf(x, y, z));
    expect(extentOf(occupancy, indices)).toEqual([
      { low: 0, high: 1699 },
      { low: 0, high: 10 },
      { low: 0, high: 10 },
    ]);
  });

  // The whole cut takes seconds of hulls over every candidate plane, too long for every run: set
  // SKELLY_SLOW_TESTS to run it. It has no time budget, as the slow tests have none: how long it takes depends on the
  // host, and what it proves does not.
  it.skipIf(!process.env.SKELLY_SLOW_TESTS)(
    'is cut on a lattice plane into pieces that still fit',
    { timeout: 0 },
    () => {
      const set = voxelPieces(channel, { maxDepth: 1, walkableSlopeDegrees: 45 }, [0, 1, 0], unused);
      // One hull would have swallowed the slot, so more than one piece means the cut ran.
      expect(set.pieces.length).toBeGreaterThan(1);
      expect(set.pieces.every(({ fallback }) => !fallback)).toBe(true);
      const audit = auditFit(set);
      expect(audit.uncovered).toBe(0);
      expect(audit.overreach).toBe(0);
    },
  );
});
