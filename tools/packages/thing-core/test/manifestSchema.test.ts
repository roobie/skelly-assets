import { type GenericSchema, getDescription, safeParse } from 'valibot';
import { describe, expect, it } from 'vitest';
import { MANIFEST_FORMAT_VERSION } from '../src/manifestFormat.ts';
import { ManifestSchema } from '../src/manifestSchema.ts';

const manifest = {
  formatVersion: MANIFEST_FORMAT_VERSION,
  packs: { 'fixture.a': { dependsOn: [], files: ['assets/models/fixture_a.glb'] } },
  models: [
    {
      id: 'fixture_a',
      title: 'Fixture A',
      kind: 'item',
      pack: 'fixture.a',
      path: 'assets/models/fixture_a.glb',
      credits: { author: 'Fixture Author', licence: 'fixture-licence' },
    },
  ],
  vehicles: [],
  dolls: [],
  motions: [],
  sounds: [],
  renames: {},
  finishes: {},
  surfaceContract: 1,
};

describe('manifest schema', () => {
  it('accepts a manifest of the version it is written for', () => {
    expect(safeParse(ManifestSchema, manifest).success).toBe(true);
  });

  it('refuses a manifest of any other version, or of none', () => {
    expect(safeParse(ManifestSchema, { ...manifest, formatVersion: MANIFEST_FORMAT_VERSION + 1 }).success).toBe(false);
    expect(safeParse(ManifestSchema, { ...manifest, formatVersion: undefined }).success).toBe(false);
  });

  it('refuses a field it does not know, at the top and on a model', () => {
    expect(safeParse(ManifestSchema, { ...manifest, _doc: 'prose' }).success).toBe(false);
    const [model] = manifest.models;
    expect(safeParse(ManifestSchema, { ...manifest, models: [{ ...model, mass: 1 }] }).success).toBe(false);
  });

  it('refuses a volume without the mass it follows from', () => {
    const [model] = manifest.models;
    expect(safeParse(ManifestSchema, { ...manifest, models: [{ ...model, volumeM3: 1 }] }).success).toBe(false);
    expect(safeParse(ManifestSchema, { ...manifest, models: [{ ...model, massKg: 1, volumeM3: 1 }] }).success).toBe(
      true,
    );
  });

  it('describes every field of the manifest, since the schema is where a reader learns what one means', () => {
    const undescribed = Object.entries(ManifestSchema.pipe[0].entries)
      .filter(([, field]) => getDescription(unwrapped(field as GenericSchema)) === undefined)
      .map(([name]) => name);
    expect(undescribed).toEqual([]);
  });
});

/** An optional field's description is its wrapped schema's. */
const unwrapped = (field: GenericSchema): GenericSchema =>
  'wrapped' in field ? unwrapped(field.wrapped as GenericSchema) : field;
