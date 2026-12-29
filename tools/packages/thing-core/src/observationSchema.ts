// The optical paths a model carries, such as a periscope's: in a file of their own so that the authoring tool can hold a
// row's paths to the same rules the sidecar's reader does.
import {
  array,
  check,
  finite,
  type InferOutput,
  nonEmpty,
  number,
  pipe,
  strictObject,
  strictTuple,
} from 'valibot';
import { SURFACE_ENTRIES } from './modelFields.ts';
import { dotOf, Id, PositiveSchema, UnitVectorSchema } from './schemaPrimitives.ts';

const across = (a: readonly number[], b: readonly number[]): boolean => Math.abs(dotOf(a, b)) <= 1e-6;

const FaceSchema = pipe(
  strictObject({ ...SURFACE_ENTRIES, size: strictTuple([PositiveSchema, PositiveSchema]) }),
  check(({ normal, up }) => across(normal, up), 'face up must be across its normal'),
);

const AngleSchema = pipe(
  number(),
  finite(),
  check((degrees) => degrees > 0 && degrees < 180, 'field must lie between 0 and 180 degrees'),
);

export const ObservationSchema = pipe(
  strictObject({
    /** Names the path within its model, so a consumer never goes by its place in the list. */
    id: Id,
    /** The pane the occupant looks into, facing the occupant. */
    eyepiece: FaceSchema,
    /** The outside glass the light enters by, facing out. */
    aperture: FaceSchema,
    /** How far out along the eyepiece's normal the aligned eye stands. */
    eyeReliefMetres: PositiveSchema,
    /** Where the middle of the picture looks, and the way its top points: a prism need not look where its glass faces. */
    direction: UnitVectorSchema,
    up: UnitVectorSchema,
    field: strictObject({ horizontalDegrees: AngleSchema, verticalDegrees: AngleSchema }),
  }),
  check(({ direction, up }) => across(direction, up), 'picture up must be across its direction'),
  check(
    ({ aperture, direction }) => dotOf(aperture.normal, direction) > 0,
    'picture direction must leave through the outside glass',
  ),
);

/** A model's optical paths, in its own frame and metres. */
export const ObservationsSchema = pipe(
  array(ObservationSchema),
  nonEmpty('lists no observation'),
  check((paths) => new Set(paths.map(({ id }) => id)).size === paths.length, 'two observations of one id'),
);

export type Observation = InferOutput<typeof ObservationSchema>;
