import { MATERIALS } from '@skelly/thing-core/materials';
import { NeutralModelSchema } from '@skelly/thing-core/schema';
import { parse } from 'valibot';
import { describe, expect, it } from 'vitest';
import { loadCatalogue } from '../src/catalogue.ts';
import { exportItem } from '../src/exports.ts';

const steel = Object.keys(MATERIALS).find((id) => !id.startsWith('glass'))!;
const VOXEL = { voxelGrain: 0.03125 };
const box = (id: string, slot: string, min: number[], max: number[]) => ({ id, kind: 'box', slot, min, max });

interface Fixture {
  readonly smooth?: boolean;
  readonly solid?: string;
  readonly extra?: readonly object[];
  /** A part of its own, mounted on the block without moving it; voxelized unless it says it is smooth. */
  readonly voxels?: Mounted;
}

interface Mounted {
  /** A point and outward normal of the block's face the part's first box lies against. */
  readonly seat: readonly [readonly number[], readonly number[]];
  readonly pieces: readonly ReturnType<typeof box>[];
  readonly smooth?: true;
}

/** A rod along the block's underside or top, and a tooth at its end reaching toward the window's sight. */
const ledge = (side: 'under' | 'over', tooth: number): Mounted => {
  const [face, far, normal] = side === 'under' ? [0, -0.03125, [0, -1, 0]] : [0.1, 0.125, [0, 1, 0]];
  const span = (a: number, b: number) => [Math.min(a, b), Math.max(a, b)] as const;
  const [low, high] = span(face, far);
  const [bottom, top] = span(face, tooth);
  return {
    seat: [[0, face, 0], normal],
    pieces: [
      box('rod', 'steel', [0, low, -0.03125], [0.125, high, 0.03125]),
      box('tooth', 'steel', [0.125, Math.min(low, bottom), -0.03125], [0.15625, Math.max(high, top), 0.03125]),
    ],
  };
};

const port = (gender: string, pos: readonly number[], normal: readonly number[]) => ({
  id: 'seat',
  mount: 'seat',
  gender,
  pos,
  normal,
  up: [1, 0, 0],
  required: false,
});

/** A block with a pane proud of its rear and a window proud of its front, laid out along +x. */
const exported = ({ smooth = true, solid = 'pane', extra = [], voxels }: Fixture = {}) => {
  const loaded = loadCatalogue({
    units: { metresPerUnit: 1, grid: 0.001, bevel: 0 },
    facets: 8,
    defaultMaterial: steel,
    items: [
      {
        id: 'fixture',
        title: 'Fixture',
        exportMass: 'parts',
        forward: '+x',
        connections: voxels ? [{ from: 'body.seat', to: 'ledge.seat' }] : [],
        parts: [
          {
            id: 'body',
            family: 'compound',
            massKg: 1,
            params: {
              pieces: JSON.stringify([
                box('housing', 'steel', [-0.1, 0, -0.1], [0.1, 0.1, 0.1]),
                box('window', 'glass', [0.1, 0.02, -0.08], [0.11, 0.08, 0.08]),
                box('pane', 'glass', [-0.11, 0.02, -0.08], [-0.1, 0.08, 0.08]),
                ...extra,
              ]),
            },
            finish: { steel, glass: 'glass-grey' },
            ...(smooth ? { smooth: true } : {}),
            ports: voxels ? [port('female', ...voxels.seat)] : [],
          },
          ...(voxels
            ? [
                {
                  id: 'ledge',
                  family: 'compound',
                  massKg: 1,
                  params: { pieces: JSON.stringify(voxels.pieces) },
                  finish: { steel },
                  ...(voxels.smooth ? { smooth: true } : {}),
                  ports: [
                    port(
                      'male',
                      voxels.seat[0],
                      voxels.seat[1].map((value) => -value),
                    ),
                  ],
                },
              ]
            : []),
        ],
        observations: [
          {
            id: 'glass',
            eyepiece: { solid, normal: [-1, 0, 0], up: [0, 1, 0] },
            aperture: { solid: 'window', normal: [1, 0, 0], up: [0, 1, 0] },
            eyeReliefMetres: 0.1,
            direction: [0.8, 0, 0.6],
            up: [0, 1, 0],
            field: { horizontalDegrees: 70, verticalDegrees: 30 },
          },
        ],
      },
    ],
  });
  const { items, ...settings } = loaded;
  return exportItem(items[0]!, settings, { id: 'fixture', file: 'assets/models/fixture.glb' }, VOXEL).modelEntry;
};

const near = (values: readonly number[]) => values.map((value) => expect.closeTo(value, 9));

describe('an exported observation path', () => {
  it('turns its panes and its picture into the released frame', () => {
    const entry = exported();
    parse(NeutralModelSchema.entries.observations, entry.observations);
    // Authored +x ahead and +z right of it; released +z ahead and +x left.
    expect(entry.observations).toEqual([
      expect.objectContaining({
        eyepiece: {
          at: near([0, 0.05, -0.11]),
          normal: near([0, 0, -1]),
          up: near([0, 1, 0]),
          size: near([0.16, 0.06]),
        },
        aperture: { at: near([0, 0.05, 0.11]), normal: near([0, 0, 1]), up: near([0, 1, 0]), size: near([0.16, 0.06]) },
        direction: near([-0.6, 0, 0.8]),
      }),
    ]);
  });

  it.each([
    ['a pane that is not glass', { solid: 'housing' }, /not finished in glass/],
    ['a pane the model has not', { solid: 'mirror' }, /missing glass/],
    [
      'a pane with something between it and the eye',
      { extra: [box('flap', 'steel', [-0.16, 0.06, -0.08], [-0.14, 0.1, 0.08])] },
      /pane is covered/,
    ],
    [
      'an outside glass with something before it',
      { extra: [box('guard', 'steel', [0.3, 0, 0], [0.32, 0.1, 0.3])] },
      /window is covered/,
    ],
    [
      'a narrow bar against a pane, between any points one might try',
      { extra: [box('bar', 'steel', [-0.12, 0.02, 0.01], [-0.11, 0.08, 0.025])] },
      /pane is covered/,
    ],
    [
      'a plate thinner than any step along the way out',
      { extra: [box('leaf', 'steel', [0.116, 0, -0.1], [0.117, 0.1, 0.1])] },
      /window is covered/,
    ],
    [
      // The box stops short of the window's lower edge, and the voxel it fills does not.
      'a part whose voxels alone reach before a glass',
      { voxels: ledge('under', 0.019) },
      /window is covered/,
    ],
    [
      // The box reaches under the window's upper edge, and no voxel it fills does.
      'a part whose authored shape alone reaches before a glass',
      { voxels: ledge('over', 0.079) },
      /window is covered/,
    ],
    [
      // Drawn smooth as a turned piece is, it reaches past the eight-sided hull collision gives it.
      'a round solid that stands before a pane between the corners of its collision hull',
      {
        extra: [
          {
            id: 'drum',
            kind: 'turned',
            slot: 'steel',
            axis: 'z',
            origin: [-0.1715, 0.1033, 0],
            profile: [
              [-0.01, 0],
              [-0.01, 0.041],
              [0.01, 0.041],
              [0.01, 0],
            ],
            sides: null,
          },
        ],
      },
      /pane is covered/,
    ],
    [
      // Its authored underside clears the window; the voxel file reaches it a grain down through its mount.
      'a smooth part that the export grows through its mount into a sight',
      {
        voxels: {
          seat: [
            [0, 0.1, 0],
            [0, 1, 0],
          ] as const,
          pieces: [box('rod', 'steel', [0, 0.1, -0.03125], [0.2, 0.125, 0.03125])],
          smooth: true as const,
        },
      },
      /window is covered/,
    ],
    ['a part whose faces voxels would move', { smooth: false }, /is voxelized/],
  ])('refuses %s', (_, fixture, message) => {
    expect(() => exported(fixture)).toThrow(message);
  });

  it('lets a wall touch the edge of a pane and a voxel part stand clear of it', () => {
    expect(() =>
      exported({
        extra: [box('jamb', 'steel', [-0.16, 0.02, 0.08], [-0.11, 0.08, 0.1])],
        voxels: ledge('under', 0),
      }),
    ).not.toThrow();
  });
});
