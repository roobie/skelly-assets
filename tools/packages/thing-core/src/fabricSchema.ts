// A finish's fabric grain, in a file of its own so that the manifest's schema reads it without the finish library.
import { check, finite, maxValue, minValue, number, picklist, pipe, strictObject } from 'valibot';

export const Fraction = pipe(number(), finite(), minValue(0), maxValue(1));

const Metres = pipe(
  number(),
  finite(),
  check((metres) => metres > 0, 'must be a positive length in metres'),
);

/** The surface patterns a renderer draws a fabric finish's grain with, one per kind of cloth, hide or rubber. */
export const FABRIC_KINDS = ['woven', 'twill', 'knit', 'felt', 'leather', 'rubber'] as const;

/**
 * A finish's fabric grain, drawn by the renderer over its flat colour in the model's own axes, since the export
 * carries no texture coordinates. The why is in `docs/decisions/0013-fabric-finishes.md`, "Decision".
 */
export const FabricSchema = strictObject({
  kind: picklist(FABRIC_KINDS),
  /** The pattern's repeat, such as one thread or one knit loop, in metres. */
  grain: Metres,
  /** How far the grain tilts the surface's normal, as a share of the strongest relief a renderer draws. */
  relief: Fraction,
  /** How far each thread or cell's lightness strays from the colour, as a share of it. */
  noise: Fraction,
  /** How much darker the cloth falls in its folds, as a share of the colour. */
  crease: Fraction,
  /** The folds' size in metres. */
  fold: Metres,
});
