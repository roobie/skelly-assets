// Fields of a model that its sidecar and the manifest's entry for it both carry, in a file of their own so that the
// manifest's schema reuses them without importing the model schema.
import { array, check, finite, minValue, nonEmpty, number, pipe, strictObject, strictTuple } from 'valibot';
import { ModelPointSchema } from './modelPoint.ts';
import { dotOf, Id, Name, PositiveSchema, UnitVectorSchema } from './schemaPrimitives.ts';

/**
 * A flat rectangle on a model's surface: its centre, the way it faces, the way its top points, and its width across
 * and height along that top in metres.
 */
export const SURFACE_ENTRIES = {
  at: ModelPointSchema,
  normal: UnitVectorSchema,
  up: UnitVectorSchema,
  size: strictTuple([pipe(number(), finite(), minValue(0)), pipe(number(), finite(), minValue(0))]),
};

/**
 * The doll parts, or pieces of the part a worn shell is drawn on, that a consumer stops drawing while the shell is
 * worn: skin lying flush under a shell would show through it.
 */
export const CoversSchema = pipe(
  array(Id),
  nonEmpty('covers nothing'),
  check((ids) => new Set(ids).size === ids.length, 'covers one twice'),
);

/**
 * On footwear, how far in metres its sole stands the bare foot above the ground: the sole lies under the foot, so a
 * consumer stands the figure that wears it that much higher, by the largest lift among what it wears.
 */
export const SoleLiftSchema = PositiveSchema;

/**
 * What is printed on a packaged item and where: the consumer draws the text itself, so the GLB stays free of
 * baked lettering and a relabel never changes the model's bytes.
 */
export const LabelSchema = pipe(
  strictObject({ ...SURFACE_ENTRIES, text: Name }),
  check(({ normal, up }) => Math.abs(dotOf(normal, up)) <= 1e-6, 'label up must be across its normal'),
);
