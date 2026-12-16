import { resolve } from '@skelly/construct/assembly/resolve.ts';
import type { Domain, PartDef, Resolved } from '@skelly/construct/assembly/schema.ts';
import { applyPoint, IDENTITY, type Mat3, type Transform, type Vec3 } from '@skelly/construct/foundation/math.ts';
import { meshForSolid } from '@skelly/construct/shapes/mesh.ts';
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
import { TopClasses } from '../src/topClasses.ts';
import { facesUp, slopeVerdicts } from '../src/triangleSlope.ts';
import { fillVoxels, type VoxelProvenance } from '../src/voxelize.ts';
import { auditFit, type VoxelPieces, voxelPieces } from '../src/voxelPieces.ts';

const GRAIN = 0.1;
const PARAMS: PieceParams = { maxDepth: 8, walkableSlopeDegrees: 45 };
/** No cut at all, so every piece is a box of the part's own cells, which is where a face's slope matters. */
const BOXES: PieceParams = { ...PARAMS, maxDepth: 0 };
const UP: Vec3 = [0, 1, 0];

const box = (id: string, [cx, cy, cz]: Vec3, [hx, hy, hz]: Vec3, display?: Solid['display']): Solid => ({
  id,
  kind: 'box',
  box: { center: [cx, cy, cz], half: [hx, hy, hz] },
  ...(display ? { display } : {}),
});

const resolvedOf = (solids: readonly Solid[], metresPerUnit = 1): Resolved => {
  const host: PartDef = { family: 'host', ports: [], keepOuts: [], axes: [], solids };
  const domain: Domain = {
    name: 'fixture',
    units: { metresPerUnit, grid: 1, bevel: 0 },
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
const drawnOf = (solids: readonly Solid[], metresPerUnit = 1): DrawnPart =>
  written(resolvedOf(solids, metresPerUnit)).drawn.get('host')!;

const voxelsOf = ({ voxels }: DrawnPart): NonNullable<DrawnPart['voxels']> => {
  if (!voxels) {
    throw new Error('The fixture draws no voxels');
  }
  return voxels;
};

const cellsOf = (drawn: DrawnPart): Int3[] => {
  const { cells } = voxelsOf(drawn);
  return cells.keys().map((key) => cells.voxelOf(key));
};

const piecesOf = (solids: readonly Solid[], params: PieceParams = PARAMS, metresPerUnit = 1): VoxelPieces => {
  const drawn = drawnOf(solids, metresPerUnit);
  return voxelPieces(cellsOf(drawn), params, UP, voxelsOf(drawn).provenance);
};

/** An exposed top, as the fill's provenance reads it independently of the boxes, with the fallback box that holds it. */
interface ExposedTop {
  readonly cell: Int3;
  /** The centre of its cell, in the part's metres. */
  readonly centre: Vec3;
  readonly kind: 'primary' | 'secondary' | 'neutral';
  readonly steep: boolean;
  /** Whether the triangle it was read from leans, rather than lies level or stands upright. */
  readonly leaning: boolean;
  readonly box: VoxelPieces['pieces'][number] | undefined;
}

const UP_AXIS = { axis: 1, sign: 1 } as const;

/**
 * Every exposed top of the fixture's fallback boxes, its provenance kind decided here from the triangles themselves, so a
 * test names the tops it is about before it looks at the boxes that hold them.
 */
const exposedTopsOf = (solids: readonly Solid[], metresPerUnit = 1) => {
  const drawn = drawnOf(solids, metresPerUnit);
  const { provenance, grain, origin } = voxelsOf(drawn);
  return exposedTopsIn(cellsOf(drawn), provenance, { grain, origin: origin as unknown as Vec3 });
};

const exposedTopsIn = (
  cells: readonly Int3[],
  provenance: VoxelProvenance,
  { grain, origin }: { grain: number; origin: Vec3 } = { grain: GRAIN, origin: [0, 0, 0] },
) => {
  const set = voxelPieces(cells, BOXES, UP, provenance);
  const classes = new TopClasses(set.occupancy, provenance, UP_AXIS, BOXES.walkableSlopeDegrees);
  const verdictOf = slopeVerdicts(BOXES.walkableSlopeDegrees);
  const boxes = set.pieces.filter(({ fallback }) => fallback);
  const boxAt = ([x, y, z]: Int3) =>
    boxes.find(({ hull }) =>
      [x, y, z].every((at, axis) => {
        const along = hull.vertices.map((vertex) => vertex[axis]!);
        return at >= Math.min(...along) && at < Math.max(...along);
      }),
    );
  const tops: ExposedTop[] = [];
  for (let index = 0; index < set.occupancy.solid.length; index += 1) {
    if (!classes.isExposed(index)) {
      continue;
    }
    const cell = set.occupancy.cellOf(index);
    const column = provenance.primary(cell, UP_AXIS.axis, true);
    const meeting = provenance
      .secondary(cell)
      .filter((triangle) => facesUp(triangle, UP_AXIS) && verdictOf(triangle, UP_AXIS.axis) !== 'absent');
    const read = column && verdictOf(column, UP_AXIS.axis) !== 'absent' ? column : meeting[0];
    const normal = read && normalOf(read);
    tops.push({
      cell,
      kind:
        column && verdictOf(column, UP_AXIS.axis) !== 'absent'
          ? 'primary'
          : meeting.length > 0
            ? 'secondary'
            : 'neutral',
      centre: cell.map((at, axis) => (at + 0.5) * grain + origin[axis]!) as unknown as Vec3,
      steep: classes.isSteep(index),
      leaning: normal !== undefined && Math.hypot(normal[0], normal[2]) > 1e-6 * Math.abs(normal[1]),
      box: boxAt(cell),
    });
  }
  return { set, tops, boxes };
};

const normalOf = ([p, q, r]: readonly [Vec3, Vec3, Vec3]): Vec3 => cross(minus(q, p), minus(r, p));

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
    const drawn = drawnOf(raised);
    const { provenance } = voxelsOf(drawn);
    const cells = cellsOf(drawn);
    const reordered = [...cells].reverse();
    const once = voxelPieces(cells, PARAMS, UP, provenance).pieces;
    const again = voxelPieces(reordered, PARAMS, UP, provenance).pieces;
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
      it.each([1.11, 1.7])('marks every step of a slope of %s as steep, and not the flat beside it', (slope) => {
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
  });

  describe('where the slope of a top is read off the triangle it was sampled from', () => {
    // Two blocks on a plate with a groove between them, so their hull is no fit and they bake as boxes. The blocks' tops
    // are cut by one plane tilted `degrees` from level, its fall turned `turn` radians about up and passing through
    // `at`; they are tall enough for the cut to stay inside them, and the plate's flat top is the one level face.
    const incline = (degrees: number, turn: number, at: Vec3 = [0, 2, 0]): Solid[] => {
      const tilt = (degrees * Math.PI) / 180;
      const normal: Vec3 = [Math.sin(tilt) * Math.cos(turn), Math.cos(tilt), Math.sin(tilt) * Math.sin(turn)];
      const blocks = [
        [-1.25, -0.25],
        [0.25, 1.25],
      ].map(
        ([from, to], index): Solid => ({
          id: `incline-${index}`,
          kind: 'extruded-polygon',
          profile: [
            [at[0] + from!, at[1] - 1.7],
            [at[0] + to!, at[1] - 1.7],
            [at[0] + to!, at[1] + 2],
            [at[0] + from!, at[1] + 2],
          ],
          z: [at[2] - 1, at[2] + 1],
          clip: [{ normal, offset: dot(normal, at) }],
          display: { bevel: false },
        }),
      );
      return [...blocks, box('plate', [at[0], at[1] - 1.85, at[2]], [1.25, 0.15, 1])];
    };

    /** The exposed tops read off a leaning triangle, which a level plate cannot supply, and those a fallback box holds. */
    const leaningTops = (solids: readonly Solid[], metresPerUnit = 1) => {
      const { tops } = exposedTopsOf(solids, metresPerUnit);
      const leaning = tops.filter((top) => top.leaning);
      const held = leaning.filter((top) => top.box);
      expect(leaning.length).toBeGreaterThan(0);
      expect(held.length).toBeGreaterThan(0);
      return { leaning, held };
    };

    // A terraced copy draws level treads, which read walkable as drawn; the slope it slides by is the authored one.
    const terraced = (solids: readonly Solid[]): Solid[] =>
      solids.map((solid) =>
        solid.kind === 'extruded-polygon' ? { ...solid, display: { ...solid.display, terrace: 2 } } : solid,
      );
    it.each([
      { degrees: 60, steep: true },
      { degrees: 30, steep: false },
    ])('reads a terraced face by the $degrees degrees it was authored with', ({ degrees, steep }) => {
      const { leaning, held } = leaningTops(terraced(incline(degrees, 0)));
      expect(leaning.every((top) => top.steep === steep)).toBe(true);
      expect(held.every(({ box }) => box?.steep === steep)).toBe(true);
    });

    // A broad flat roof over a steep side: the caps' centres lie under the roof, but each exposed step is the side's.
    // Lifted by 100.1 the authored heights are no longer the float32 heights of the mesh, and the roof must still be found.
    it.each([0, 100.1])(
      'reads each step of a terraced steep side by it, though a broad flat roof stands over the caps, lifted by %s',
      (lift) => {
        const roofed: Solid = {
          id: 'roofed',
          kind: 'extruded-polygon',
          profile: [
            [0, lift],
            [4, lift],
            [3, lift + 2],
            [0, lift + 2],
          ],
          z: [-0.4, 0.4],
        };
        // A second block across a groove, on a plate, keeps the whole from hulling at once.
        const scene = [
          ...terraced([roofed, { ...roofed, id: 'beside', profile: roofed.profile.map(([x, y]) => [x + 6, y]) }]),
          box('plate', [5, lift - 0.15, 0], [6, 0.15, 0.4]),
        ];
        const { tops } = exposedTopsOf(scene);
        // Named by where they stand: the strip along the steep side, and the roof clear of its edge.
        const edge = ([x, y]: Vec3) => 4 - 0.5 * (y - lift) - x;
        const steps = tops.filter(
          ({ centre }) =>
            centre[0] < 5 && centre[1] - lift > 0.15 && centre[1] - lift < 1.85 && Math.abs(edge(centre)) < 0.2,
        );
        const roof = tops.filter(
          ({ centre }) => centre[0] < 5 && Math.abs(centre[1] - lift - 2) < 0.15 && centre[0] > 0.3 && centre[0] < 2.4,
        );
        expect(steps.length).toBeGreaterThan(0);
        expect(roof.length).toBeGreaterThan(0);
        expect(steps.every((top) => top.steep && (!top.box || top.box.steep))).toBe(true);
        expect(steps.some((top) => top.box)).toBe(true);
        expect(roof.every((top) => !top.steep && (!top.box || !top.box.steep))).toBe(true);
      },
    );

    // The section |x| <= 2.6 - y/2, |z| <= 2.4 - 2y, 0 <= y <= 1: its x sides stand at 63.4 degrees and its z sides at
    // 26.6, and a cap spans both, so one slope per triangle cannot give both.
    it('reads the steep and the walkable sides of one terraced cap each by their own', () => {
      const plan = [
        [-3, -3],
        [3, -3],
        [3, 3],
        [-3, 3],
      ] as [number, number][];
      const hip: Solid = {
        id: 'hip',
        kind: 'extruded-polygon',
        axis: 'y',
        profile: plan,
        z: [0, 1],
        clip: [
          { normal: [1, 0.5, 0], offset: 2.6 },
          { normal: [-1, 0.5, 0], offset: 2.6 },
          { normal: [0, 2, 1], offset: 2.4 },
          { normal: [0, 2, -1], offset: 2.4 },
        ],
        display: { bevel: false, terrace: 2 },
      };
      const { tops } = exposedTopsOf([hip]);
      const near = (side: 'x' | 'z') =>
        tops.filter(({ centre: [x, y, z] }) => {
          const [fromX, fromZ] = [2.6 - 0.5 * y - Math.abs(x), 2.4 - 2 * y - Math.abs(z)];
          return y > 0.15 && y < 0.85 && (side === 'x' ? fromX < 0.15 && fromZ > 0.5 : fromZ < 0.15 && fromX > 0.5);
        });
      const [xSides, zSides] = [near('x'), near('z')];
      expect(xSides.length).toBeGreaterThan(0);
      expect(zSides.length).toBeGreaterThan(0);
      expect(xSides.every((top) => top.steep && (!top.box || top.box.steep))).toBe(true);
      expect(zSides.every((top) => !top.steep && (!top.box || !top.box.steep))).toBe(true);
      expect(xSides.some((top) => top.box) && zSides.some((top) => top.box)).toBe(true);
    });

    // The turns put the fall off the lattice axes; the shifts, the unit and the part's distance from its origin change
    // what the float32 vertices carry.
    const placements = [
      { name: 'on the axes', turn: 0, at: [0, 2, 0] as Vec3, unit: 1 },
      { name: 'turned about up', turn: 0.6, at: [0, 2, 0] as Vec3, unit: 1 },
      { name: 'off the lattice', turn: 2.1, at: [0.0371, 2.0213, -0.0449] as Vec3, unit: 1 },
      { name: 'in other units', turn: 0.3, at: [0.03, 2, 0.02] as Vec3, unit: 0.3 },
    ];
    describe.each(placements)('a face $name', ({ turn, at, unit }) => {
      it.each([44.9, 45])('reads %s degrees as walkable', (degrees) => {
        const { leaning, held } = leaningTops(incline(degrees, turn, at), unit);
        expect(leaning.every(({ steep }) => !steep)).toBe(true);
        expect(held.every(({ box }) => !box?.steep)).toBe(true);
      });

      it('reads 46 degrees as steep', () => {
        const { leaning, held } = leaningTops(incline(46, turn, at), unit);
        expect(leaning.every(({ steep }) => steep)).toBe(true);
        expect(held.every(({ box }) => box?.steep)).toBe(true);
      });
    });
  });

  describe('where each exposed top takes the slope of its own face', () => {
    const SLAB_TOP = 0.9;
    const RUN = 3;
    const FLAT = SLAB_TOP + GRAIN / 2;
    // A ramp rising `slope` metres per metre towards -x, ending on the raised chassis's slab at x = `from`.
    const ramp = (slope: number, [dx, dy, dz]: Vec3 = [0, 0, 0], flipped = false): Solid => {
      const profile: [number, number][] = [
        [dx, SLAB_TOP + dy],
        [dx + RUN, SLAB_TOP + dy],
        [dx, SLAB_TOP + dy + slope * RUN],
      ];
      return {
        id: 'ramp',
        kind: 'extruded-polygon',
        profile: flipped ? profile.map(([x, y]): [number, number] => [x, -y]).reverse() : profile,
        z: [dz - 0.4, dz + 0.4],
      };
    };
    const raisedAt = ([dx, dy, dz]: Vec3, flipped = false): Solid[] =>
      raised.map((solid) => {
        const { center, half } = (solid as Extract<Solid, { kind: 'box' }>).box;
        return box(solid.id, [center[0] + dx, (flipped ? -1 : 1) * (center[1] + dy), center[2] + dz], half);
      });
    const topOf = ({ vertices }: ModelPiece) => Math.max(...vertices.map((vertex) => vertex[1]!));
    const spans = ({ vertices }: ModelPiece, axis: number): [number, number] => [
      Math.min(...vertices.map((vertex) => vertex[axis]!)),
      Math.max(...vertices.map((vertex) => vertex[axis]!)),
    ];
    const kinds = (set: VoxelPieces, kind: string): number => set.topCounts.get(kind) ?? 0;
    const mirroredX: Mat3 = [-1, 0, 0, 0, 1, 0, 0, 0, 1];
    const turnedAboutUp: Mat3 = [0, 0, 1, 0, 1, 0, -1, 0, 0];
    const upsideDown: Mat3 = [1, 0, 0, 0, -1, 0, 0, 0, 1];

    it('gives a parapet beside a steep ramp, level with some of its steps, no slope of the ramp', () => {
      const parapet = box('parapet', [0.5, 1.2, 0.6], [1, 0.3, 0.2]);
      const pieces = modelPieces([...raised, parapet, ramp(1.15)], BOXES);
      const onParapet = pieces.filter((piece) => spans(piece, 2)[0] >= 0.4 - 1e-6 && topOf(piece) > SLAB_TOP + 0.2);
      const onRamp = pieces.filter((piece) => spans(piece, 2)[1] <= 0.4 + 1e-6 && topOf(piece) > FLAT);
      expect(onParapet.length).toBeGreaterThan(0);
      expect(onRamp.length).toBeGreaterThan(0);
      expect(onParapet.some(({ steep }) => steep)).toBe(false);
      expect(onRamp.every(({ steep }) => steep)).toBe(true);
    });

    it('reads a ramp the same mirrored, turned, and drawn upside down under a placement that turns it up', () => {
      const scene = [...raised, ramp(1.15)];
      const steepOf = (pieces: readonly ModelPiece[], heightOf: (piece: ModelPiece) => number) => {
        const steep = pieces.filter((piece) => piece.steep);
        expect(steep.length).toBeGreaterThan(0);
        expect(steep.every((piece) => heightOf(piece) > FLAT)).toBe(true);
        return steep.length;
      };
      const drawn = drawnOf(scene);
      const upright = (r: Mat3) => collisionPieces('host', drawn, { r, t: [0, 0, 0] }, 1, BOXES);
      steepOf(upright(IDENTITY.r), topOf);
      steepOf(upright(mirroredX), topOf);
      steepOf(upright(turnedAboutUp), topOf);

      const hanging = drawnOf([...raisedAt([0, 0, 0], true), ramp(1.15, [0, 0, 0], true)]);
      const placed = collisionPieces('host', hanging, { r: upsideDown, t: [0, 0, 0] }, 1, BOXES);
      steepOf(placed, topOf);
      // Placed as drawn, the same solids have the ramp hanging from a ceiling: no top of it faces up.
      expect(collisionPieces('host', hanging, IDENTITY, 1, BOXES).some((piece) => piece.steep)).toBe(false);
    });

    it('reads the tops its columns cannot name from the triangles that meet them, as steep where all are', () => {
      const set = piecesOf([...raised, ramp(1.15)], BOXES);
      expect(kinds(set, 'primary steep')).toBeGreaterThan(0);
      expect(kinds(set, 'secondary steep')).toBeGreaterThan(0);
    });

    describe('a top the columns above it are too short to read', () => {
      // A wedge `across` metres wide, `apart` from the slab's end: its columns end in the one cell they start in at
      // the toe, which only the triangles that meet the cell can read. The slab's own top meets the cells beside it.
      const narrow = (steepSide: boolean, across: number, apart: number): Solid => ({
        id: 'wedge',
        kind: 'extruded-polygon',
        profile: steepSide
          ? [
              [1 + apart, 0.2],
              [1 + apart + across, 0.2],
              [1 + apart, 0.9],
            ]
          : [
              [1 + apart, 0.2],
              [1 + apart + across, 0.9],
              [1 + apart, 0.9],
            ],
        z: [-0.4, 0.4],
      });
      const read = (solids: readonly Solid[], kind: ExposedTop['kind']) => {
        const { tops } = exposedTopsOf(solids);
        const named = tops.filter((top) => top.kind === kind);
        expect(named.length).toBeGreaterThan(0);
        return { tops, named, held: named.filter((top) => top.box) };
      };

      it('reads a steep top of it as steep, from the triangles that meet its cell', () => {
        const { named, held } = read([...raised, narrow(true, 0.12, 0.03)], 'secondary');
        expect(named.every((top) => top.steep && top.leaning)).toBe(true);
        expect(held.length).toBeGreaterThan(0);
        expect(held.every(({ box }) => box?.steep)).toBe(true);
      });

      it('reads the underside of an overhang, with a flat top above it, as walkable', () => {
        const { named, held } = read([...raised, narrow(false, 0.12, 0.03)], 'secondary');
        expect(named.every((top) => !top.steep)).toBe(true);
        expect(held.length).toBeGreaterThan(0);
        expect(held.every(({ box }) => !box?.steep)).toBe(true);
      });

      it('reads a top that meets only vertical triangles as neutral, and never merges it with a steep one', () => {
        const { tops } = read([...raised, narrow(true, 0.17, 0.06)], 'neutral');
        const neutral = tops.filter((top) => top.kind === 'neutral');
        const steep = tops.filter((top) => top.steep);
        expect(steep.length).toBeGreaterThan(0);
        expect(neutral.every((top) => !top.steep && top.box && !top.box.steep)).toBe(true);
        expect(neutral.some((top) => steep.some((other) => other.box === top.box))).toBe(false);
      });

      it('leaves out the triangles of a source that only touches the cell', () => {
        const solids = [...raised, narrow(true, 0.12, 0.03)];
        const fill = fillVoxels(
          solids.map((solid) => meshForSolid(solid, 0)),
          GRAIN,
          [0, 0, 0],
        );
        const cells = fill.cells.keys().map((key) => fill.cells.voxelOf(key));
        const { tops } = exposedTopsIn(cells, fill.provenance);
        const touched = new Set<string>();
        for (const [index, solid] of solids.entries()) {
          if (solid.id !== 'wedge') {
            for (const key of fill.surface(index)) {
              touched.add(fill.cells.voxelOf(key).join());
            }
          }
        }
        // Cells the wedge's reading rests on, which the slab's flat top also meets: were its triangles counted, the
        // crease between the faces would read as floor.
        const shared = tops.filter((top) => top.kind === 'secondary' && touched.has(top.cell.join()));
        expect(shared.length).toBeGreaterThan(0);
        expect(shared.every((top) => top.steep)).toBe(true);
      });
    });

    it.each([
      [0, 0, 0],
      [3.7, 2.23, -5.13],
    ] as Vec3[])('reads the same on a sparse part of shelves carried to %j, off its lattice origin', (...shift) => {
      const [dx, dy, dz] = shift;
      const shelf = (id: string, height: number): Solid => box(id, [dx - 3, dy + height, dz], [0.6, 0.05, 0.4]);
      const solids = [
        ...raisedAt(shift),
        ramp(1.15, shift),
        shelf('shelf-low', 1.5),
        shelf('shelf-high', 2.4),
        box('post', [dx - 3, dy + 1.95, dz], [0.05, 0.5, 0.05]),
      ];
      const pieces = modelPieces(solids, BOXES);
      const steep = pieces.filter((piece) => piece.steep);
      const onShelves = pieces.filter((piece) => spans(piece, 0)[1] < dx - 1.5);
      expect(steep.length).toBeGreaterThan(0);
      expect(onShelves.length).toBeGreaterThan(0);
      expect(steep.every((piece) => spans(piece, 0)[0] >= dx - GRAIN && topOf(piece) > dy + FLAT)).toBe(true);
      expect(onShelves.some(({ steep: isSteep }) => isSteep)).toBe(false);
    });

    // A steep chamfer on a flat top beside the chassis, the crease a few hundredths of a metre inside a cell: the cells
    // either side of it meet both faces, and the layer of the flat top holds the chamfer's first column as well.
    const crease = 3 - 0.47 / 1.3;
    const chamferScene: readonly Solid[] = [
      ...raised,
      {
        id: 'chamfer',
        kind: 'extruded-polygon',
        profile: [
          [1, 0.2],
          [3, 0.2],
          [3, 0.6],
          [crease, 1.07],
          [1, 1.07],
        ],
        z: [-0.4, 0.4],
      },
    ];

    it('reads a top from the face its column leaves by, though a flat face meets the same cell', () => {
      const solids = chamferScene;
      const { provenance } = voxelsOf(drawnOf(solids));
      const set = piecesOf(solids, BOXES);
      const up = { axis: 1, sign: 1 } as const;
      const tops = new TopClasses(set.occupancy, provenance, up, PARAMS.walkableSlopeDegrees);
      const verdictOf = slopeVerdicts(PARAMS.walkableSlopeDegrees);
      const witnesses: number[] = [];
      for (let index = 0; index < set.occupancy.solid.length; index += 1) {
        if (!tops.isExposed(index)) {
          continue;
        }
        const cell = set.occupancy.cellOf(index);
        const column = provenance.primary(cell, up.axis, true);
        const meeting = provenance
          .secondary(cell)
          .filter((triangle) => facesUp(triangle, up))
          .map((triangle) => verdictOf(triangle, up.axis));
        if (column && verdictOf(column, up.axis) === 'steep' && meeting.includes('walkable')) {
          witnesses.push(index);
        }
      }
      expect(witnesses.length).toBeGreaterThan(0);
      expect(witnesses.every((index) => tops.isSteep(index))).toBe(true);
    });

    it('groups the boxes of mixed tops by class, so none holds a steep top and a walkable one', () => {
      const solids = chamferScene;
      const set = piecesOf(solids, BOXES);
      const tops = new TopClasses(set.occupancy, voxelsOf(drawnOf(solids)).provenance, { axis: 1, sign: 1 }, 45);
      const classesOf = ({ hull }: VoxelPieces['pieces'][number]): boolean[] => {
        const low = [0, 1, 2].map((axis) => Math.min(...hull.vertices.map((vertex) => vertex[axis]!)));
        const high = [0, 1, 2].map((axis) => Math.max(...hull.vertices.map((vertex) => vertex[axis]!)));
        const classes: boolean[] = [];
        for (let x = low[0]!; x < high[0]!; x += 1) {
          for (let y = low[1]!; y < high[1]!; y += 1) {
            for (let z = low[2]!; z < high[2]!; z += 1) {
              const index = set.occupancy.indexOf(x, y, z);
              if (tops.isExposed(index)) {
                classes.push(tops.isSteep(index));
              }
            }
          }
        }
        return classes;
      };
      const boxes = set.pieces.filter(({ fallback }) => fallback);
      const held = boxes.map((piece) => ({ piece, classes: classesOf(piece) }));
      expect(held.some(({ classes }) => classes.includes(true))).toBe(true);
      expect(held.some(({ classes }) => classes.includes(false))).toBe(true);
      for (const { piece, classes } of held) {
        expect(new Set(classes).size).toBeLessThanOrEqual(1);
        expect(piece.steep).toBe(classes.length > 0 && classes.every(Boolean));
      }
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
    const { provenance } = voxelsOf(drawnOf(raised));
    expect(voxelPieces([], PARAMS, UP, provenance).pieces).toEqual([]);
    const empty: DrawnPart = {
      voxels: {
        grain: GRAIN,
        origin: [0, 0, 0],
        cells: { size: 0, keys: () => [], voxelOf: () => [0, 0, 0] },
        provenance,
      },
      smooth: [],
    };
    expect(collisionPieces('host', empty, IDENTITY, 1, PARAMS)).toEqual([]);
  });
});
