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
  readonly extra?: readonly ReturnType<typeof box>[];
}

/** A block with a pane proud of its rear and a window proud of its front, laid out along +x. */
const exported = ({ smooth = true, solid = 'pane', extra = [] }: Fixture = {}) => {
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
        connections: [],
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
            ports: [],
          },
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
    ['a part whose faces voxels would move', { smooth: false }, /is voxelized/],
  ])('refuses %s', (_, fixture, message) => {
    expect(() => exported(fixture)).toThrow(message);
  });
});
