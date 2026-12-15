import { resolve } from '@skelly/construct/assembly/resolve.ts';
import type { Domain, PartDef, Resolved } from '@skelly/construct/assembly/schema.ts';
import { applyPoint, IDENTITY, type Mat3, type Transform, type Vec3 } from '@skelly/construct/foundation/math.ts';
import type { Solid } from '@skelly/construct/shapes/solid.ts';
import { ModelPartSchema, type ModelPiece } from '@skelly/thing-core/schema';
import { safeParse } from 'valibot';
import { describe, expect, it } from 'vitest';
import { collisionPieces, type PieceParams } from '../src/collisionPieces.ts';
import { drawnGeometry } from '../src/drawn.ts';
import type { DrawnPart } from '../src/exportTypes.ts';
import { exportGlb } from '../src/glb.ts';
import type { Int3 } from '../src/latticeHull.ts';
import { modelParts } from '../src/physical.ts';
import { auditFit, type VoxelPieces, voxelPieces } from '../src/voxelPieces.ts';

const GRAIN = 0.1;
const PARAMS: PieceParams = { maxDepth: 8, walkableSlopeDegrees: 45, slopeRadius: 26 };
const UP: Vec3 = [0, 1, 0];

const box = (id: string, [cx, cy, cz]: Vec3, [hx, hy, hz]: Vec3, display?: Solid['display']): Solid => ({
  id,
  kind: 'box',
  box: { center: [cx, cy, cz], half: [hx, hy, hz] },
  ...(display ? { display } : {}),
});

const resolvedOf = (solids: readonly Solid[]): Resolved => {
  const host: PartDef = { family: 'host', ports: [], keepOuts: [], axes: [], solids };
  const domain: Domain = {
    name: 'fixture',
    units: { metresPerUnit: 1, grid: 1, bevel: 0 },
    axisRules: [],
    families: { host: { name: 'host', params: {}, build: () => host } },
  };
  return resolve({ name: 'fixture', root: 'host', parts: { host: { family: 'host' } }, connections: [] }, domain);
};

const written = (resolved: Resolved) => {
  const result = exportGlb({
    resolved,
    voxelGrain: GRAIN,
    asset: { id: 'fixture', file: 'assets/models/fixture.glb' },
    palette: {
      familyColors: {},
      specialColors: {},
      fallbackColor: [0.5, 0.5, 0.5],
      fallbackFinish: { metallic: 0, roughness: 0.5 },
    },
  });
  if (!result.ok) {
    throw new Error(JSON.stringify(result.error));
  }
  return result;
};

/** What the file draws of the fixture's one part. */
const drawnOf = (solids: readonly Solid[]): DrawnPart => written(resolvedOf(solids)).drawn.get('host')!;

const cellsOf = ({ voxels }: DrawnPart): Int3[] => {
  if (!voxels) {
    throw new Error('The fixture draws no voxels');
  }
  return voxels.cells.keys().map((key) => voxels.cells.voxelOf(key));
};

const piecesOf = (solids: readonly Solid[], params: PieceParams = PARAMS): VoxelPieces =>
  voxelPieces(cellsOf(drawnOf(solids)), params, UP);

const modelPieces = (solids: readonly Solid[], params: PieceParams = PARAMS): ModelPiece[] =>
  collisionPieces('host', drawnOf(solids), IDENTITY, 1, params);

const centroidOf = ({ vertices }: ModelPiece): Vec3 =>
  [0, 1, 2].map(
    (axis) => vertices.reduce((sum, vertex) => sum + vertex[axis]!, 0) / vertices.length,
  ) as unknown as Vec3;

const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const minus = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

/** Whether `point` lies inside or on the piece, from its faces' planes. */
const holds = (piece: ModelPiece, point: Vec3, slack = 1e-9): boolean =>
  piece.faces.every((face) => {
    const [a, b, c] = face.slice(0, 3).map((index) => piece.vertices[index]!) as [Vec3, Vec3, Vec3];
    return dot(cross(minus(b, a), minus(c, a)), minus(point, a)) <= slack;
  });

const anyHolds = (pieces: readonly ModelPiece[], point: Vec3): boolean => pieces.some((piece) => holds(piece, point));

const expectFit = (set: VoxelPieces): void => {
  const audit = auditFit(set);
  expect(audit.uncovered).toBe(0);
  expect(audit.overreach).toBe(0);
  expect(audit.standOff).toBeLessThanOrEqual(1);
};

/** Two wheels under a slab with the passage between them open to the outside. */
const raised: readonly Solid[] = [
  box('wheel-a', [-0.85, 0.25, 0], [0.15, 0.25, 0.4]),
  box('wheel-b', [0.85, 0.25, 0], [0.15, 0.25, 0.4]),
  box('slab', [0, 0.7, 0], [1, 0.2, 0.4]),
];
const passage: Vec3 = [0, 0.25, 0];

/** A closed shell of 0.2 m walls round a 0.6 m cavity. */
const shell = (roof: readonly Solid[]): readonly Solid[] => [
  box('floor', [0, -0.4, 0], [0.5, 0.1, 0.5]),
  box('west', [-0.4, 0, 0], [0.1, 0.4, 0.5]),
  box('east', [0.4, 0, 0], [0.1, 0.4, 0.5]),
  box('north', [0, 0, -0.4], [0.5, 0.4, 0.1]),
  box('south', [0, 0, 0.4], [0.5, 0.4, 0.1]),
  ...roof,
];
const closedRoof = [box('roof', [0, 0.4, 0], [0.5, 0.1, 0.5])];
const slitRoof = [box('roof-w', [-0.3, 0.4, 0], [0.2, 0.1, 0.5]), box('roof-e', [0.3, 0.4, 0], [0.2, 0.1, 0.5])];

describe('convex collision pieces of drawn voxels', () => {
  it('cuts the same cells into the same pieces whatever order they come in', () => {
    const cells = cellsOf(drawnOf(raised));
    const reordered = [...cells].reverse();
    const once = voxelPieces(cells, PARAMS, UP).pieces;
    const again = voxelPieces(reordered, PARAMS, UP).pieces;
    expect(again).toEqual(once);
  });

  it('keeps the passage under a raised chassis open and covers every solid cell', () => {
    const set = piecesOf(raised);
    expectFit(set);
    const pieces = modelPieces(raised);
    expect(anyHolds(pieces, passage)).toBe(false);
    expect(anyHolds(pieces, [-0.85, 0.25, 0])).toBe(true);
    expect(anyHolds(pieces, [0, 0.7, 0])).toBe(true);
  });

  it('fills a sealed cavity and leaves one open to the outside as a cavity', () => {
    const sealed = shell(closedRoof);
    expect(piecesOf(sealed).pieces).toHaveLength(1);
    expect(anyHolds(modelPieces(sealed), [0, 0, 0])).toBe(true);

    const open = shell(slitRoof);
    expectFit(piecesOf(open));
    expect(anyHolds(modelPieces(open), [0, 0, 0])).toBe(false);
  });

  it('covers a merge group as the file draws it merged, and a part of voxels and smooth pieces whole', () => {
    const merged = [
      box('arm-a', [0, 0, 0], [0.5, 0.1, 0.1], { mergeGroup: 'arm' }),
      box('arm-b', [0.4, 0.3, 0], [0.1, 0.4, 0.1], { mergeGroup: 'arm' }),
    ];
    expect(drawnOf(merged).voxels).toBeDefined();
    expectFit(piecesOf(merged));

    const body = box('body', [0, 0, 0], [0.5, 0.5, 0.5]);
    const cap = box('cap', [0, 0.715, 0], [0.1, 0.215, 0.1], { smooth: { seat: [0, -1, 0] } });
    const pieces = modelPieces([body, cap]);
    expectFit(piecesOf([body, cap]));
    // The smooth piece is the solid the file draws, seated one grain into the body, not the authored one.
    const seated = pieces.find((piece) => piece.vertices.some((vertex) => vertex[1] > 0.9))!;
    expect(Math.min(...seated.vertices.map((vertex) => vertex[1]))).toBeCloseTo(0.5 - GRAIN, 6);
    expect(pieces.some((piece) => piece !== seated && holds(piece, [0.45, 0.45, 0.45]))).toBe(true);
  });

  it('applies the placement once to every piece, in metres, and keeps faces outward under a mirror', () => {
    const drawn = drawnOf(raised);
    const base = collisionPieces('host', drawn, IDENTITY, 1, PARAMS);
    const turned: Mat3 = [0, 0, 1, 0, 1, 0, -1, 0, 0];
    const mirrored: Mat3 = [-1, 0, 0, 0, 1, 0, 0, 0, 1];
    for (const r of [turned, mirrored]) {
      const placed: Transform = { r, t: [1, 2, 3] };
      const moved = collisionPieces('host', drawn, placed, 0.5, PARAMS);
      expect(moved).toHaveLength(base.length);
      for (const [index, piece] of moved.entries()) {
        piece.vertices.forEach((vertex, at) => {
          const expected = applyPoint({ r, t: [0.5, 1, 1.5] }, base[index]!.vertices[at]!);
          expected.forEach((value, axis) => expect(vertex[axis]).toBeCloseTo(value, 9));
        });
        expect(holds(piece, centroidOf(piece))).toBe(true);
        for (const face of piece.faces) {
          const [a, b, c] = face.slice(0, 3).map((i) => piece.vertices[i]!) as [Vec3, Vec3, Vec3];
          expect(dot(cross(minus(b, a), minus(c, a)), minus(centroidOf(piece), a))).toBeLessThan(0);
        }
      }
    }
  });

  it('refuses a part turned off the axes, naming it, even where one hull is accepted whole', () => {
    const single = [box('block', [0, 0, 0], [0.3, 0.3, 0.3])];
    const accepted = piecesOf(single).pieces;
    expect(accepted).toHaveLength(1);
    expect(accepted.every(({ fallback }) => !fallback)).toBe(true);
    const [cos, sin] = [Math.cos(Math.PI / 6), Math.sin(Math.PI / 6)];
    const tilted: Transform = { r: [1, 0, 0, 0, cos, -sin, 0, sin, cos], t: [0, 0, 0] };
    expect(() => collisionPieces('tilted-block', drawnOf(single), tilted, 1, PARAMS)).toThrow(/tilted-block/);
  });

  it('turns a piece that reaches the depth cap into boxes of its own cells, and still fits', () => {
    const set = piecesOf(raised, { ...PARAMS, maxDepth: 0 });
    expect(set.pieces.every(({ fallback }) => fallback)).toBe(true);
    expect(set.pieces.length).toBeGreaterThan(1);
    expectFit(set);
    const boxes = collisionPieces('host', drawnOf(raised), IDENTITY, 1, { ...PARAMS, maxDepth: 0 });
    expect(boxes.every(({ vertices, faces }) => vertices.length === 8 && faces.length === 6)).toBe(true);
    expect(anyHolds(boxes, passage)).toBe(false);
  });

  describe('where boxes stand in for a continuous face', () => {
    const SLAB_TOP = 0.9;
    // Long enough for the radius a slope is read over, which sees the extra step that sets a vehicle's 46 degrees
    // apart from the exact steps of 45.
    const RUN = 3;
    // A ramp rising `slope` metres per metre of run, on the raised chassis's slab.
    const ramps: Record<string, (slope: number) => Solid> = {
      '+x': (slope) => ({
        id: 'ramp',
        kind: 'extruded-polygon',
        profile: [
          [0, SLAB_TOP],
          [RUN, SLAB_TOP],
          [0, SLAB_TOP + slope * RUN],
        ],
        z: [-0.4, 0.4],
      }),
      '-x': (slope) => ({
        id: 'ramp',
        kind: 'extruded-polygon',
        profile: [
          [0, SLAB_TOP],
          [0, SLAB_TOP + slope * RUN],
          [-RUN, SLAB_TOP],
        ],
        z: [-0.4, 0.4],
      }),
      '+z': (slope) => ({
        id: 'ramp',
        kind: 'extruded-polygon',
        axis: 'x',
        profile: [
          [SLAB_TOP, -0.4],
          [SLAB_TOP + slope * RUN, RUN - 0.4],
          [SLAB_TOP, RUN - 0.4],
        ],
        z: [-0.4, 0.4],
      }),
      '-z': (slope) => ({
        id: 'ramp',
        kind: 'extruded-polygon',
        axis: 'x',
        profile: [
          [SLAB_TOP, 0.4],
          [SLAB_TOP, 0.4 - RUN],
          [SLAB_TOP + slope * RUN, 0.4 - RUN],
        ],
        z: [-0.4, 0.4],
      }),
    };
    const topOf = ({ vertices }: ModelPiece) => Math.max(...vertices.map((vertex) => vertex[1]!));
    const spans = ({ vertices }: ModelPiece, axis: number): [number, number] => [
      Math.min(...vertices.map((vertex) => vertex[axis]!)),
      Math.max(...vertices.map((vertex) => vertex[axis]!)),
    ];
    // The centres of the grain cells on a box's top.
    const topCells = (piece: ModelPiece) => {
      const [[lowX, highX], [lowZ, highZ]] = [spans(piece, 0), spans(piece, 2)];
      const cells: [number, number][] = [];
      for (let x = lowX + GRAIN / 2; x < highX; x += GRAIN) {
        for (let z = lowZ + GRAIN / 2; z < highZ; z += GRAIN) {
          cells.push([x, z]);
        }
      }
      return cells;
    };
    const sitsOn = (upper: ModelPiece, lower: ModelPiece, [x, z]: [number, number]) => {
      const [[lowX, highX], [lowZ, highZ]] = [spans(upper, 0), spans(upper, 2)];
      return Math.abs(spans(upper, 1)[0]! - topOf(lower)) < GRAIN / 2 && x > lowX && x < highX && z > lowZ && z < highZ;
    };
    // The boxes whose tops are steps of the ramp, and those of the slab and wheels it stands on. A box whose whole top
    // has another on it is a riser inside the stairs, not a step anyone stands on.
    const piecesWith = (facing: string, slope: number, params: PieceParams = PARAMS) => {
      const pieces = modelPieces([...raised, ramps[facing]!(slope)], { ...params, maxDepth: 0 });
      const exposed = pieces.filter((piece) =>
        topCells(piece).some((cell) => !pieces.some((other) => sitsOn(other, piece, cell))),
      );
      return {
        steps: exposed.filter((piece) => topOf(piece) > SLAB_TOP + 0.5 * GRAIN),
        flat: pieces.filter((piece) => topOf(piece) <= SLAB_TOP + 0.5 * GRAIN),
      };
    };
    const degrees = (slope: number) => (Math.atan(slope) * 180) / Math.PI;

    describe.each(Object.keys(ramps))('a ramp facing %s', (facing) => {
      it.each([1.11, 1.15, 1.7])('marks every step of a slope of %s as steep, and not the flat beside it', (slope) => {
        expect(degrees(slope)).toBeGreaterThan(PARAMS.walkableSlopeDegrees);
        const { steps, flat } = piecesWith(facing, slope);
        expect(steps.length).toBeGreaterThan(0);
        expect(steps.every(({ steep }) => steep)).toBe(true);
        expect(flat.some(({ steep }) => steep)).toBe(false);
      });

      it.each([0.4, 0.84])('marks no step of a slope of %s, which is walkable', (slope) => {
        expect(degrees(slope)).toBeLessThan(PARAMS.walkableSlopeDegrees);
        const { steps, flat } = piecesWith(facing, slope);
        expect(steps.length).toBeGreaterThan(0);
        expect([...steps, ...flat].some(({ steep }) => steep)).toBe(false);
      });
    });

    it('marks 46 degrees as steep, which the radius reaches by spanning the one extra step in twenty-five', () => {
      const { steps } = piecesWith('+x', 1.04);
      expect(steps.length).toBeGreaterThan(0);
      expect(steps.every(({ steep }) => steep)).toBe(true);
    });
  });

  it('hulls a slope of one-cell steps whole, since it stands off the solid by one cell at most', () => {
    const wedge: Solid = {
      id: 'wedge',
      kind: 'extruded-polygon',
      profile: [
        [0, 0],
        [1, 0],
        [0, 1],
      ],
      z: [-0.4, 0.4],
    };
    const set = piecesOf([wedge]);
    expect(set.pieces).toHaveLength(1);
    expectFit(set);
  });

  it('writes pieces a model part accepts when asked for baked collision', () => {
    const resolved = resolvedOf(raised);
    const result = written(resolved);
    const parts = modelParts(resolved, (_id, part) => ({ part, massKg: 1 }), {
      collision: true,
      drawn: drawnGeometry(resolved, { voxelGrain: GRAIN }),
      pieces: { drawn: result.drawn, params: PARAMS },
    });
    expect(safeParse(ModelPartSchema, parts.host).issues).toBeUndefined();
    expect(parts.host!.collisionPieces!.length).toBeGreaterThan(0);
    expect(
      modelParts(resolved, (_id, part) => ({ part, massKg: 1 }), { collision: true }).host!.collisionPieces,
    ).toBeUndefined();
  });

  it('draws no pieces for a part whose voxels came out empty, and fails nothing', () => {
    expect(voxelPieces([], PARAMS, UP).pieces).toEqual([]);
    const empty: DrawnPart = {
      voxels: { grain: GRAIN, origin: [0, 0, 0], cells: { size: 0, keys: () => [], voxelOf: () => [0, 0, 0] } },
      smooth: [],
    };
    expect(collisionPieces('host', empty, IDENTITY, 1, PARAMS)).toEqual([]);
  });
});
