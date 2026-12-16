import { meshForSolid, meshForSolidGroup } from '@skelly/construct/shapes/mesh.ts';
import type { TriangleMesh } from '@skelly/construct/shapes/shapeTypes.ts';
import type { Solid } from '@skelly/construct/shapes/solid.ts';
import { describe, expect, it } from 'vitest';
import { Occupancy } from '../src/occupancy.ts';
import { TopClasses } from '../src/topClasses.ts';
import { FLOAT32_ROUNDINGS, slopeVerdicts } from '../src/triangleSlope.ts';
import { fillVoxels, type SampledTriangle, type VoxelProvenance } from '../src/voxelize.ts';

type Vec = SampledTriangle[number];
const GRAIN = 0.1;

const radians = (degrees: number): number => (degrees * Math.PI) / 180;

/** A triangle of side `size` whose upward normal leans `degrees` from +y, with its first corner at `from`. */
const leaning = (degrees: number, size: number, from: Vec = [0, 0, 0], thickness = size): SampledTriangle => {
  const [sin, cos] = [Math.sin(radians(degrees)), Math.cos(radians(degrees))];
  const along: Vec = [0, 0, size];
  const down: Vec = [cos * thickness, -sin * thickness, 0];
  return [
    from,
    [from[0] + along[0], from[1] + along[1], from[2] + along[2]],
    [from[0] + down[0], from[1] + down[1], from[2]],
  ];
};

const UP = { axis: 1, sign: 1 } as const;

describe('the slope of one sampled triangle', () => {
  const verdictAt = (walkable: number, triangle: SampledTriangle) => slopeVerdicts(walkable)(triangle, 1);

  it('reads the walkable angle itself as walkable and one degree over it as steep, whatever the triangle size', () => {
    for (const size of [0.2, 3, 40]) {
      expect(verdictAt(45, leaning(45, size))).toBe('walkable');
      expect(verdictAt(45, leaning(46, size))).toBe('steep');
      expect(verdictAt(45, leaning(44.9, size))).toBe('walkable');
    }
  });

  it('gives no verdict for a triangle with no upward side, and none for one too thin for its float error', () => {
    const vertical: SampledTriangle = [
      [0, 0, 0],
      [0, 0, 1],
      [0, 1, 0],
    ];
    expect(verdictAt(45, vertical)).toBe('absent');
    expect(verdictAt(45, leaning(60, 1, [200, 0, 0], 1e-6))).toBe('absent');
  });

  it('never reads a triangle steep where the walkable angle plus its error reaches a right angle', () => {
    // A strip 2 mm thin, far enough out that its float error is a fifth of a degree: past the 0.1 degrees the limit
    // of 89.9 degrees leaves, whose squared tangent would wrap round to a finite one.
    const thin = (distance: number): SampledTriangle => leaning(89.99, 1, [distance, 0, 0], 0.002);
    const error = (distance: number) => (4 * FLOAT32_ROUNDINGS * 2 ** -24 * distance) / 0.002;
    const far = (0.18 * Math.PI) / 180 / ((4 * FLOAT32_ROUNDINGS * 2 ** -24) / 0.002);
    expect(error(far)).toBeGreaterThan(radians(0.1));
    expect(error(far)).toBeLessThan(radians(0.25));
    expect(verdictAt(89.9, leaning(89.99, 1))).toBe('steep');
    expect(verdictAt(89.9, thin(far))).toBe('walkable');
    expect(verdictAt(45, thin(far))).toBe('steep');
  });
});

describe('a top classified from where its cell was sampled', () => {
  /** A column of one solid cell, with `primary` and `secondary` standing for what the fill recorded. */
  const classify = (primary: SampledTriangle | undefined, secondary: readonly SampledTriangle[]) => {
    const occupancy = new Occupancy([[0, 0, 0]]);
    const provenance: VoxelProvenance = {
      primary: () => primary,
      secondary: () => secondary,
      counts: () => ({ primary: 0, secondaryHits: 0 }),
    };
    const tops = new TopClasses(occupancy, provenance, UP, 45);
    const index = occupancy.indexOf(0, 0, 0);
    expect(tops.isExposed(index)).toBe(true);
    return { steep: tops.isSteep(index), counts: Object.fromEntries(tops.counts) };
  };
  const vertical: SampledTriangle = [
    [0, 0, 0],
    [0, 0, 1],
    [0, 1, 0],
  ];

  it('takes the primary triangle first, whatever the triangles that meet the cell say', () => {
    expect(classify(leaning(30, 1), [leaning(60, 1)])).toEqual({ steep: false, counts: { 'primary walkable': 1 } });
    expect(classify(leaning(60, 1), [leaning(30, 1)])).toEqual({ steep: true, counts: { 'primary steep': 1 } });
  });

  it('falls through to the triangles that meet the cell where the primary one is too thin to read', () => {
    const skinny = leaning(30, 1, [300, 0, 0], 1e-6);
    expect(classify(skinny, [leaning(60, 1)])).toEqual({ steep: true, counts: { 'secondary steep': 1 } });
  });

  it('reads a cell steep only if every upward triangle meeting it is, so a crease reads as floor', () => {
    expect(classify(undefined, [leaning(60, 1), leaning(60, 2)]).steep).toBe(true);
    expect(classify(undefined, [leaning(60, 1), leaning(10, 1)]).steep).toBe(false);
  });

  it('ignores the underside of a solid: a triangle facing down is no candidate', () => {
    const [a, b, c] = leaning(60, 1);
    expect(classify(undefined, [[a, c, b]])).toEqual({ steep: false, counts: { 'neutral walkable': 1 } });
  });

  it('leaves a cell neutral, and not steep, where nothing upward meets it, as at a bridge of vertical triangles', () => {
    expect(classify(undefined, [])).toEqual({ steep: false, counts: { 'neutral walkable': 1 } });
    expect(classify(undefined, [vertical])).toEqual({ steep: false, counts: { 'neutral walkable': 1 } });
  });
});

describe('what a fill records of the triangles it sampled', () => {
  const wedge: Solid = {
    id: 'wedge',
    kind: 'extruded-polygon',
    profile: [
      [0, 0],
      [2, 0],
      [0, 2.3],
    ],
    z: [-0.4, 0.4],
    display: { bevel: false },
  };
  const primaryOf = (mesh: TriangleMesh) => fillVoxels([mesh], GRAIN, [0, 0, 0]).provenance.counts().primary;

  it('records no primary observation where a column crosses a duplicated triangle', () => {
    const mesh = meshForSolid(wedge, 0);
    const slanted = Array.from({ length: mesh.triangleCount }, (_, id) => id).find((id) => {
      const [p, q, r] = [0, 1, 2].map((corner) => {
        const vertex = mesh.indices[id * 3 + corner]! * 3;
        return [mesh.positions[vertex]!, mesh.positions[vertex + 1]!, mesh.positions[vertex + 2]!] as const;
      }) as [Vec, Vec, Vec];
      return (q[2] - p[2]) * (r[0] - p[0]) - (q[0] - p[0]) * (r[2] - p[2]) > 0;
    });
    expect(slanted).toBeDefined();
    const doubled: TriangleMesh = {
      ...mesh,
      indices: Uint32Array.from([...mesh.indices, ...mesh.indices.slice(slanted! * 3, slanted! * 3 + 3)]),
      triangleCount: mesh.triangleCount + 1,
    };
    expect(primaryOf(mesh)).toBeGreaterThan(0);
    expect(primaryOf(doubled)).toBeLessThan(primaryOf(mesh));
  });

  it('draws every solid kind with outward winding, so a face counts as upward by its normal', () => {
    const solids: Solid[] = [
      { id: 'block', kind: 'box', box: { center: [0, 0, 0], half: [0.5, 0.3, 0.4] }, display: { bevel: false } },
      wedge,
      {
        id: 'cone',
        kind: 'revolved',
        profile: [
          [0, 0],
          [0, 0.5],
          [1, 0.2],
          [1, 0],
        ],
      },
    ];
    const volumeOf = ({ positions, indices }: TriangleMesh): number => {
      let sum = 0;
      for (let at = 0; at < indices.length; at += 3) {
        const [a, b, c] = [0, 1, 2].map((corner) => indices[at + corner]! * 3);
        const p = (vertex: number, axis: number) => positions[vertex + axis]!;
        sum +=
          p(a!, 0) * (p(b!, 1) * p(c!, 2) - p(b!, 2) * p(c!, 1)) -
          p(a!, 1) * (p(b!, 0) * p(c!, 2) - p(b!, 2) * p(c!, 0)) +
          p(a!, 2) * (p(b!, 0) * p(c!, 1) - p(b!, 1) * p(c!, 0));
      }
      return sum / 6;
    };
    for (const solid of solids) {
      expect(volumeOf(meshForSolid(solid, 0))).toBeGreaterThan(0);
    }
    const group = meshForSolidGroup([
      solids[0]!,
      { ...solids[0]!, id: 'next', box: { center: [0.9, 0, 0], half: [0.5, 0.3, 0.4] } } as Solid,
    ]);
    expect(volumeOf(group)).toBeGreaterThan(0);
  });
});
