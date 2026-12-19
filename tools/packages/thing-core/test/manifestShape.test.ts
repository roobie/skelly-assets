import { readFileSync, writeFileSync } from 'node:fs';
import process from 'node:process';
import { expect, it } from 'vitest';
import { MANIFEST_FORMAT_VERSION } from '../src/manifestFormat.ts';
import { ManifestSchema } from '../src/manifestSchema.ts';

const PINNED = new URL('./manifestShape.json', import.meta.url);

interface Node {
  readonly type: string;
  readonly entries?: Readonly<Record<string, Node>>;
  readonly wrapped?: Node;
  readonly item?: Node;
  readonly items?: readonly Node[];
  readonly key?: Node;
  readonly value?: Node;
  readonly literal?: unknown;
  readonly checks?: readonly string[];
}

/** The parts of a valibot schema the shape reads. */
interface Schema {
  readonly type: string;
  readonly entries?: Readonly<Record<string, Schema>>;
  readonly wrapped?: Schema;
  readonly item?: Schema;
  readonly items?: readonly Schema[];
  readonly key?: Schema;
  readonly value?: Schema;
  readonly literal?: unknown;
  readonly pipe?: readonly { readonly kind: string; readonly type: string }[];
}

/** The shape a schema accepts, without its descriptions and messages: what a consumer's reader depends on. */
const shapeOf = (schema: Schema): Node => {
  const checks = (schema.pipe ?? []).slice(1).filter((action) => action.kind === 'validation');
  return {
    type: schema.type,
    ...(schema.entries && {
      entries: Object.fromEntries(Object.entries(schema.entries).map(([name, entry]) => [name, shapeOf(entry)])),
    }),
    ...(schema.wrapped && { wrapped: shapeOf(schema.wrapped) }),
    ...(schema.item && { item: shapeOf(schema.item) }),
    ...(schema.items && { items: schema.items.map(shapeOf) }),
    ...(schema.key && { key: shapeOf(schema.key) }),
    ...(schema.value && { value: shapeOf(schema.value) }),
    ...(schema.type === 'literal' && { literal: schema.literal }),
    ...(checks.length > 0 && { checks: checks.map((action) => action.type) }),
  };
};

it('pins the manifest shape to its format version, so a shape change cannot go out under the old version', () => {
  const current = { formatVersion: MANIFEST_FORMAT_VERSION, shape: shapeOf(ManifestSchema as unknown as Schema) };
  if (process.env.UPDATE_MANIFEST_SHAPE) writeFileSync(PINNED, `${JSON.stringify(current, null, 2)}\n`);
  expect(
    current,
    'The manifest schema changed shape: raise MANIFEST_FORMAT_VERSION in src/manifestFormat.ts, then update ' +
      'test/manifestShape.json by running this test with UPDATE_MANIFEST_SHAPE=1.',
  ).toEqual(JSON.parse(readFileSync(PINNED, 'utf8')));
});
