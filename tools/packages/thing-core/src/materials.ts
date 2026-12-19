import { SurfaceSchema } from '@skelly/surfaces/schema';
import {
  check,
  type InferOutput,
  nonEmpty,
  optional,
  parse,
  pipe,
  record,
  strictObject,
  string,
  trim,
  tuple,
} from 'valibot';
import content from '../../../../models/finishes.json' with { type: 'json' };
import paintAreas from '../../../../models/paint-areas.json' with { type: 'json' };
import { FabricSchema } from './fabricSchema.ts';
import { Fraction } from './schemaPrimitives.ts';

export { FABRIC_KINDS } from './fabricSchema.ts';

const Colour = tuple([Fraction, Fraction, Fraction]);

const FinishSchema = pipe(
  strictObject({
    metallic: Fraction,
    roughness: Fraction,
    /** Below 1 is see-through, such as glazing; omitted is opaque. */
    opacity: optional(Fraction),
    /** A tint the surface reflects at grazing angles, such as a coated lens; omitted reflects untinted. */
    sheen: optional(strictObject({ colour: Colour, roughness: Fraction })),
    fabric: optional(FabricSchema),
    /**
     * A shader-drawn surface, such as bark or leaves, read by a game's renderer from the export's extras. The why is
     * in `docs/decisions/0022-surface-shaders.md`, "Decision".
     */
    surface: optional(SurfaceSchema),
    /**
     * A clear layer over the paint for renderers that can draw one. `metallic` replaces the finish's own under
     * the coat, because an uncoated finish may fake its gloss with metalness; the finish's own serves the rest.
     */
    clearcoat: optional(strictObject({ amount: Fraction, roughness: Fraction, metallic: Fraction })),
  }),
  check(
    ({ fabric, metallic, sheen }) => fabric === undefined || (metallic === 0 && sheen !== undefined),
    'a fabric finish is not metallic and has a sheen, since fibres scatter rather than mirror the light',
  ),
  check(
    ({ fabric, surface }) => fabric === undefined || surface === undefined,
    'a finish takes a fabric or a surface, not both, since each draws the whole surface',
  ),
);
export const MaterialSchema = strictObject({ colour: Colour, finish: FinishSchema });

export const MATERIALS = parse(record(string(), MaterialSchema), content);

/** Shared meanings of the finish slots a model may declare repaintable. */
export const PaintAreasSchema = record(pipe(string(), trim(), nonEmpty()), pipe(string(), trim(), nonEmpty()));
export const PAINT_AREAS = parse(PaintAreasSchema, paintAreas);
export type MaterialDef = InferOutput<typeof MaterialSchema>;
export type FabricDef = NonNullable<MaterialDef['finish']['fabric']>;
export type SurfaceDef = NonNullable<MaterialDef['finish']['surface']>;

/**
 * How every renderer draws a finish's see-through, sheen and coat, so a model looks the same in each. A see-through
 * surface writes no depth, because that would hide what lies behind it from later draws.
 */
export const surfaceOf = (finish: MaterialDef['finish']) => {
  const opacity = finish.opacity ?? 1;
  return {
    opacity,
    transparent: opacity < 1,
    depthWrite: opacity >= 1,
    sheen: finish.sheen,
    clearcoat: finish.clearcoat,
  };
};
export const MaterialReferenceSchema = strictObject({
  materialId: pipe(string(), nonEmpty()),
  colourMultiplier: tuple([Fraction, Fraction, Fraction]),
});
