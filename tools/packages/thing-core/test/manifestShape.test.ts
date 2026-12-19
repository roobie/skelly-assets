import { readFileSync, writeFileSync } from 'node:fs';
import process from 'node:process';
import { isDeepStrictEqual } from 'node:util';
import { description, finite, minValue, number, pipe } from 'valibot';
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
  readonly options?: readonly unknown[];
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
  readonly options?: readonly unknown[];
  readonly pipe?: readonly [Schema, ...Action[]];
}

interface Action {
  readonly kind: string;
  readonly type: string;
  readonly message?: unknown;
  readonly requirement?: unknown;
}

/** What a validation requires: its pattern or bound, or for a custom check the message that names the rule. */
const requirementOf = ({ type, message, requirement }: Action) => {
  if (type === 'check') return `${type}:${String(message)}`;
  if (requirement instanceof RegExp) return `${type}:${requirement.source}`;
  return requirement === undefined || typeof requirement === 'function'
    ? type
    : `${type}:${JSON.stringify(requirement)}`;
};

/** Every validation a schema pipes its input through, those of a piped base first. */
const checksOf = (schema: Schema): string[] => {
  const [base, ...actions] = schema.pipe ?? [];
  return [
    ...(base ? checksOf(base) : []),
    ...actions.filter((action) => action.kind === 'validation').map(requirementOf),
  ];
};

/** The shape a schema accepts, without its descriptions: what a consumer's reader depends on. */
const shapeOf = (schema: Schema): Node => {
  const checks = checksOf(schema);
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
    ...(schema.options && { options: schema.options }),
    ...(checks.length > 0 && { checks }),
  };
};

const shapeOfManifest = () => shapeOf(ManifestSchema as unknown as Schema);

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

it('records the checks a field is piped through, so loosening one changes the shape', () => {
  const { models } = shapeOfManifest().entries as Record<string, Node>;
  const model = models?.item?.entries as Record<string, Node>;
  expect(model.id?.checks).toContain('non_empty');
  expect(model.massKg?.wrapped?.checks).toEqual(['finite', 'min_value:0']);
  const strict = pipe(number(), finite(), minValue(0));
  expect(shapeOf(strict as unknown as Schema)).not.toEqual(shapeOf(number() as unknown as Schema));
  expect(shapeOf(pipe(strict, description('prose')) as unknown as Schema)).toEqual(
    shapeOf(strict as unknown as Schema),
  );
});
