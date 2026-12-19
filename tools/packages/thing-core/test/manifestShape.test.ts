import { readFileSync, writeFileSync } from 'node:fs';
import process from 'node:process';
import { isDeepStrictEqual } from 'node:util';
import { expect, it } from 'vitest';
import { MANIFEST_FORMAT_VERSION } from '../src/manifestFormat.ts';
import { manifestJsonSchema } from '../src/manifestJsonSchema.ts';

interface JsonSchemaNode {
  readonly description?: unknown;
  readonly properties?: Record<string, JsonSchemaNode>;
}

const PINNED = new URL('./manifestShape.json', import.meta.url);

/** The schema's shape without its prose, which a consumer's reader does not depend on: a reworded description is no change. */
const withoutDescriptions = (node: unknown): unknown => {
  if (Array.isArray(node)) return node.map(withoutDescriptions);
  if (typeof node !== 'object' || node === null) return node;
  return Object.fromEntries(
    Object.entries(node)
      .filter(([key, value]) => key !== 'description' || typeof value !== 'string')
      .map(([key, value]) => [key, withoutDescriptions(value)]),
  );
};

const shapeOfManifest = () => withoutDescriptions(manifestJsonSchema());

it('pins the manifest shape to its format version, so a shape change cannot go out under the old version', () => {
  const current = { formatVersion: MANIFEST_FORMAT_VERSION, shape: shapeOfManifest() };
  const pinned = JSON.parse(readFileSync(PINNED, 'utf8'));
  if (process.env.UPDATE_MANIFEST_SHAPE) {
    if (pinned.formatVersion === current.formatVersion && !isDeepStrictEqual(pinned.shape, current.shape))
      throw new Error('The shape changed under the pinned version: raise MANIFEST_FORMAT_VERSION first, then update.');
    writeFileSync(PINNED, `${JSON.stringify(current, null, 2)}\n`);
  }
  expect(
    current,
    'The manifest schema changed shape: raise MANIFEST_FORMAT_VERSION in src/manifestFormat.ts, then update ' +
      'test/manifestShape.json by running this test with UPDATE_MANIFEST_SHAPE=1.',
  ).toEqual(JSON.parse(readFileSync(PINNED, 'utf8')));
});

it('keeps the checks JSON Schema cannot express, so changing one changes the shape', () => {
  const shape = JSON.stringify(shapeOfManifest());
  expect(shape).toContain('"$comment":"a volume comes with a mass"');
  expect(shape).toContain('"$comment":"must be a unit vector"');
});

it('leaves the prose out of the pin, so rewording a description is no shape change', () => {
  expect(shapeOfManifest()).not.toEqual(manifestJsonSchema());
});

it('describes what each manifest field and each model field means, in the schema a consumer fetches', () => {
  const { properties } = manifestJsonSchema() as unknown as {
    properties: Record<string, JsonSchemaNode & { items?: JsonSchemaNode }>;
  };
  const described = (fields: Record<string, JsonSchemaNode>) =>
    Object.entries(fields)
      .filter(([, field]) => typeof field.description !== 'string')
      .map(([name]) => name);
  expect(described(properties)).toEqual([]);
  expect(described(properties.models?.items?.properties ?? {})).toEqual([]);
  expect(Object.keys(properties.models?.items?.properties ?? {})).toContain('massKg');
});
