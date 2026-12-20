// The schema of what a part's motion shows, apart from the model schema that carries it, as the motion's own is. The
// type, and what its scale means, is `@skelly/motion/indication`.
import { type Indication, QUANTITY_UNITS, scaleError, unitError } from '@skelly/motion/indication';
import { array, finite, type GenericSchema, number, picklist, pipe, rawCheck, strictObject, string } from 'valibot';
import { Fraction } from './schemaPrimitives.ts';

/**
 * The quantity a part shows, in the unit its dial is printed in, over a scale of at least two points from clock 0 to
 * clock 1 whose values and clocks both rise. Its motion turns about one pivot and stops at rest and full_scale, which
 * the build holds it to, since this schema does not see the motion beside it.
 */
export const IndicationSchema = pipe(
  strictObject({
    quantity: picklist(Object.keys(QUANTITY_UNITS) as (keyof typeof QUANTITY_UNITS)[]),
    unit: string(),
    scale: pipe(
      array(strictObject({ value: pipe(number(), finite()), clock: Fraction })),
      rawCheck(({ dataset, addIssue }) => {
        const error = dataset.typed ? scaleError(dataset.value) : undefined;
        if (error !== undefined) addIssue({ message: error });
      }),
    ),
  }),
  rawCheck(({ dataset, addIssue }) => {
    const error = dataset.typed ? unitError(dataset.value.quantity, dataset.value.unit) : undefined;
    if (error !== undefined) addIssue({ message: error });
  }),
) satisfies GenericSchema<unknown, Indication>;
