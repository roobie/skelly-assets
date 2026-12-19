// The small schemas the model schemas share, in a file of their own so that the schemas which import each other do not
// import one another's primitives in a circle.
import { check, finite, maxValue, minValue, nonEmpty, number, pipe, regex, string } from 'valibot';
import { ID_PATTERN } from './idPattern.ts';
import { ModelPointSchema } from './modelPoint.ts';

export const dotOf = (a: readonly number[], b: readonly number[]) =>
  a.reduce((sum, value, axis) => sum + value * b[axis]!, 0);

export { ID_PATTERN };
export const Id = pipe(string(), regex(ID_PATTERN, 'must be lowercase letters, digits and _'));
export const Fraction = pipe(number(), finite(), minValue(0), maxValue(1));

export const Name = pipe(string(), nonEmpty('must not be empty'));

export const UnitVectorSchema = pipe(
  ModelPointSchema,
  check((point) => Math.abs(Math.hypot(...point) - 1) <= 1e-6, 'must be a unit vector'),
);

export const PositiveSchema = pipe(
  number(),
  finite(),
  check((value) => value > 0, 'must be positive'),
);

export type DeepReadonly<T> = T extends object ? { readonly [K in keyof T]: DeepReadonly<T[K]> } : T;
