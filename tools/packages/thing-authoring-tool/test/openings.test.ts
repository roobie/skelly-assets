import { MATERIALS } from '@skelly/thing-core/materials';
import { NeutralModelSchema } from '@skelly/thing-core/schema';
import type { ExportPortMetadata } from '@skelly/thing-export/exportTypes.ts';
import { OPENING_MOUNT } from '@skelly/thing-export/openings.ts';
import { parse } from 'valibot';
import { expect, it } from 'vitest';
import { loadCatalogue } from '../src/catalogue.ts';
import { exportItem } from '../src/exports.ts';

const material = Object.keys(MATERIALS)[0]!;
const ASSET = { id: 'fixture', file: 'assets/models/fixture.glb' } as const;
const VOXEL = { voxelGrain: 0.002 };
const joint = (id: string, gender: 'male' | 'female', y: number, up: number[]) => ({
  id,
  mount: 'fixture-joint',
  gender,
  pos: [0, y, 0],
  normal: [0, gender === 'male' ? -1 : 1, 0],
  up,
  required: true,
});
const door = {
  id: 'door',
  mount: OPENING_MOUNT,
  gender: 'female',
  envelope: { min: [-0.01, -0.01, -0.01], max: [0, 0.01, 0.01] },
  pos: [0.03, 0, 0],
  normal: [1, 0, 0],
  up: [0, 1, 0],
  required: false,
};
// A hatch whose exit is its frame's own z (normal x up), so a placement that turns the part must turn the exit with it.
const hatch = {
  id: 'hatch',
  mount: OPENING_MOUNT,
  gender: 'female',
  envelope: { min: [-0.01, -0.01, -0.01], max: [0, 0.01, 0.01] },
  exit: [0, 0, -1],
  pos: [0, 0.04, 0],
  normal: [0, 1, 0],
  up: [1, 0, 0],
  required: false,
};

/**
 * A two-part item whose lower part holds a door and whose upper part, turned a quarter about the vertical by the ups of
 * the ports it meets the lower by, holds a hatch.
 */
const exported = () => {
  const loaded = loadCatalogue({
    units: { metresPerUnit: 1, grid: 0.001, bevel: 0 },
    facets: 12,
    defaultMaterial: material,
    items: [
      {
        id: 'fixture',
        title: 'Fixture',
        exportMass: 'parts',
        parts: [
          {
            id: 'lower',
            family: 'cylinder',
            params: { radius: '0.03', height: '0.02' },
            massKg: 0.2,
            finish: { body: material },
            ports: [joint('top', 'female', 0.02, [0, 0, 1]), door],
          },
          {
            id: 'upper',
            family: 'cylinder',
            params: { radius: '0.02', height: '0.04' },
            massKg: 0.3,
            finish: { body: material },
            ports: [joint('bottom', 'male', 0, [1, 0, 0]), hatch],
          },
        ],
        connections: [{ from: 'lower.top', to: 'upper.bottom' }],
      },
    ],
  });
  return exportItem(loaded.items[0]!, loaded, ASSET, VOXEL);
};

/** The port metadata the GLB's nodes carry, read the way a consumer of the file reads it. */
const glbPorts = (glb: Uint8Array): ExportPortMetadata[] => {
  const view = new DataView(glb.buffer, glb.byteOffset, glb.byteLength);
  const { nodes } = JSON.parse(new TextDecoder().decode(glb.subarray(20, 20 + view.getUint32(12, true)))) as {
    readonly nodes: readonly { readonly extras?: { readonly port?: ExportPortMetadata } }[];
  };
  return nodes.flatMap(({ extras }) => (extras?.port?.mount === OPENING_MOUNT ? [extras.port] : []));
};
const cross = (a: readonly number[], b: readonly number[]) => [
  a[1]! * b[2]! - a[2]! * b[1]!,
  a[2]! * b[0]! - a[0]! * b[2]!,
  a[0]! * b[1]! - a[1]! * b[0]!,
];

it("carries the exit of a hatch into the GLB's port node and the sidecar, turned with its placed part", () => {
  const { glb, modelEntry } = exported();
  const entry = parse(NeutralModelSchema, modelEntry);
  const hatchNode = glbPorts(glb).find(({ id }) => id === 'upper.hatch');
  const opening = entry.openings?.find(({ id }) => id === 'hatch');
  expect(hatchNode?.exit).toBeDefined();
  expect(opening?.exit).toEqual(hatchNode?.exit);
  // The part was turned, so an exit left unturned would no longer be the frame's z.
  expect(hatchNode?.exit).not.toEqual(hatch.exit);
  const { normal, up } = opening!.frame;
  const across = cross(normal, up);
  expect(opening?.exit?.every((v, axis) => Math.abs(v - across[axis]!) < 1e-9)).toBe(true);
});

it('carries a door into the sidecar without an exit, in metres and under the port id alone', () => {
  const { glb, modelEntry } = exported();
  const entry = parse(NeutralModelSchema, modelEntry);
  expect(entry.openings?.map(({ id }) => id).sort()).toEqual(['door', 'hatch']);
  const opening = entry.openings!.find(({ id }) => id === 'door')!;
  expect(opening.exit).toBeUndefined();
  const node = glbPorts(glb).find(({ id }) => id === 'lower.door')!;
  expect(opening.frame.normal).toEqual(node.frame.normal);
  expect(opening.envelope).toEqual(node.envelope);
});
