import { finite, number, pipe, strictTuple } from 'valibot';

export const ModelPointSchema = strictTuple([
  pipe(number(), finite()),
  pipe(number(), finite()),
  pipe(number(), finite()),
]);
