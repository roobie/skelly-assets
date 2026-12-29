import {
  array,
  type BaseIssue,
  type BaseSchema,
  check,
  custom,
  finite,
  type InferOutput,
  integer,
  literal,
  maxValue,
  minLength,
  minValue,
  nonEmpty,
  nullable,
  number,
  type ObjectEntries,
  optional,
  picklist,
  pipe,
  record,
  regex,
  strictObject,
  string,
  tuple,
} from 'valibot';
import { BuildingReaderSchema } from './building.ts';
import { CALIBRE_ID_PATTERN } from './idPattern.ts';
import { IndicationSchema } from './indicationSchema.ts';
import { CoversSchema, LabelSchema, SoleLiftSchema, SURFACE_ENTRIES } from './modelFields.ts';
import { ObservationsSchema } from './observationSchema.ts';
import { ModelPointSchema } from './modelPoint.ts';
import { MotionSchema } from './motionSchema.ts';
import { type DeepReadonly, dotOf, Id, Name, PositiveSchema, UnitVectorSchema } from './schemaPrimitives.ts';

export { ID_PATTERN } from './idPattern.ts';
export { IndicationSchema } from './indicationSchema.ts';
export { MANIFEST_FORMAT_VERSION } from './manifestFormat.ts';
export type { Manifest } from './manifestSchema.ts';
export { ManifestSchema } from './manifestSchema.ts';
export { MotionSchema, OpenAngleSchema, StopsSchema } from './motionSchema.ts';
export { Id, Name } from './schemaPrimitives.ts';
export { ModelPointSchema };

export const CalibreId = pipe(string(), regex(CALIBRE_ID_PATTERN, 'must be a cartridge-data id'));

export { type FirearmPrimitives, firearmModelSchema } from './firearmModelSchema.ts';

/** valibot's `record` passes an array (its indices are valid ids) and skips these own keys unseen, dropping them. */
const RECORD_SKIPPED_KEYS: readonly string[] = ['__proto__', 'constructor', 'prototype'];
const isKeptRecord = (value: unknown) =>
  typeof value === 'object' &&
  value !== null &&
  !Array.isArray(value) &&
  !Object.keys(value).some((key) => RECORD_SKIPPED_KEYS.includes(key));

/** Consumer primitives preserve their output types, including runtime brands. */
export interface VehiclePrimitives {
  readonly id: BaseSchema<string, string, BaseIssue<unknown>>;
  readonly name: BaseSchema<string, string, BaseIssue<unknown>>;
  readonly cells: BaseSchema<unknown, number, BaseIssue<unknown>>;
}

export const vehicleBlueprintSchema = <const P extends VehiclePrimitives>(primitives: P) => {
  const id: P['id'] = primitives.id;
  const name: P['name'] = primitives.name;
  const cells: P['cells'] = primitives.cells;
  const fitting = strictObject({
    id,
    part: id,
    at: ModelPointSchema,
    mirror: optional(literal(true)),
    supportedBy: array(id),
    cargo: optional(tuple([cells, cells, cells])),
    /**
     * The kit this fitting's part carries, slot id -> item part, as a placement site's `stowed` names it. Whether the
     * slots, items, seats and fit exist is checked where the built models are known (tools/stowage.mjs,
     * loadOutProblems); here only its shape is. Absent means an empty carrier, so an empty map is no second spelling.
     */
    stowed: optional(
      pipe(
        custom<Record<string, unknown>>(isKeptRecord, 'must be a slot -> item map'),
        record(id, id),
        check((load) => Object.keys(load).length > 0, 'stows nothing'),
      ),
    ),
    /**
     * The doorways this fitting's part frames, port id -> the fittings of the closure that shuts it, or null for a side
     * open by design, as a placement site's `openings` names them. The build proves them on the built models
     * (tools/placements.mjs, blueprintOpeningProblems); here only the shape is.
     */
    openings: optional(
      pipe(
        custom<Record<string, unknown>>(isKeptRecord, 'must be a port -> closure map'),
        record(id, nullable(pipe(array(id), nonEmpty('a closure names at least one fitting')))),
      ),
    ),
    /**
     * The filler ports this fitting's part draws, port id -> the fitting of the tank it fills, or null for a cap that
     * leads to no tank here, as a placement site's `fillers` names them (tools/placements.mjs); here only the shape is.
     */
    fillers: optional(
      pipe(custom<Record<string, unknown>>(isKeptRecord, 'must be a port -> tank map'), record(id, nullable(id))),
    ),
  });
  return strictObject({
    id,
    name,
    fittings: pipe(
      array(fitting),
      nonEmpty('needs at least one fitting'),
      check((list) => new Set(list.map(({ id }) => id)).size === list.length, 'fitting ids must be distinct'),
    ),
  });
};

export const ModelBoxSchema = pipe(
  strictObject({ min: ModelPointSchema, max: ModelPointSchema }),
  check(({ min, max }) => min.every((value, axis) => value <= max[axis]!), 'box min must not exceed max'),
);

const vertexIndex = pipe(number(), integer(), minValue(0));

/**
 * One convex piece of a part's baked collision, in the model frame and metres: indexed vertices and the faces that
 * join them, each face listed counter-clockwise seen from outside, so a consumer takes its planes from the faces. A
 * `steep` piece stands in as stair-stepped boxes for a continuous face steeper than the walkable slope its producer
 * was given, so its upward faces are not floor.
 */
export const ModelPieceSchema = pipe(
  strictObject({
    vertices: pipe(array(ModelPointSchema), minLength(4, 'a convex piece needs four vertices')),
    faces: pipe(array(pipe(array(vertexIndex), minLength(3, 'a face needs three vertices'))), minLength(4)),
    steep: optional(literal(true)),
  }),
  check(
    ({ vertices, faces }) => faces.every((face) => face.every((index) => index < vertices.length)),
    'a face names a vertex the piece lacks',
  ),
  check(({ faces }) => faces.every((face) => new Set(face).size === face.length), 'a face repeats a vertex'),
);

/**
 * Declared ballast a part's `massKg` includes: mass its vehicle's reference has that no drawn geometry or matching-scope
 * part yet weighs, carried only on an owner's ruling, which `decision` names. `weighedKg` is what the part weighs
 * without it, so a reader can always tell the two apart.
 */
export const BallastSchema = strictObject({
  kg: PositiveSchema,
  weighedKg: PositiveSchema,
  decision: pipe(string(), regex(/^D-[A-Z0-9]{16}$/, 'ballast names the decision that rules it')),
});

interface BallastedMass {
  readonly massKg: number;
  readonly ballast?: { readonly kg: number; readonly weighedKg: number } | undefined;
}
const BALLAST_SUM = 'a ballasted part weighs what its pieces weigh and its ballast together';

/**
 * Holds a part's ballast and what it weighs without it to its `massKg`, to rounding error, in every schema that carries
 * a part's mass with its ballast, so no reader is handed a breakdown that contradicts the mass.
 */
export const ballastAddsUp = <TPart extends BallastedMass>() =>
  check<TPart, typeof BALLAST_SUM>(
    ({ massKg, ballast }) =>
      ballast === undefined || Math.abs(ballast.weighedKg + ballast.kg - massKg) <= 1e-6 * massKg,
    BALLAST_SUM,
  );

/** A model part's fields, which a schema carrying a part's mass reuses; `ModelPartSchema` checks them together. */
export const ModelPartFields = strictObject({
  /** The item this part is; the consumer checks it is registered and weighs what the part does. */
  item: optional(Id),
  massKg: pipe(number(), finite(), minValue(0)),
  ballast: optional(BallastSchema),
  centreOfMass: ModelPointSchema,
  node: optional(pipe(string(), nonEmpty())),
  collision: optional(pipe(array(ModelBoxSchema), nonEmpty('baked collision needs a box'))),
  /**
   * Convex pieces that together cover what the part draws, for a consumer that needs its volume rather than the boxes
   * around its solids; the boxes stay for the consumers that do not.
   */
  collisionPieces: optional(pipe(array(ModelPieceSchema), nonEmpty('baked collision pieces need a piece'))),
  /** Metres between the planes, from the model origin, that its baked collision lies on when drawn in voxels. */
  voxelGrain: optional(
    pipe(
      number(),
      finite(),
      check((grain) => grain > 0, 'voxel grain must be positive'),
    ),
  ),
});
export const ModelPartSchema = pipe(ModelPartFields, ballastAddsUp());

/** A stowage port's frame: its origin, x along its normal, y along its up and z = normal × up. */
const StowageFrameSchema = pipe(
  strictObject({ position: ModelPointSchema, normal: UnitVectorSchema, up: UnitVectorSchema }),
  check(({ normal, up }) => Math.abs(dotOf(normal, up)) <= 1e-6, 'stowage frame up must be across its normal'),
);

/**
 * The model's stowage ports, in the model frame and metres; why they are slots and seats is in
 * `docs/decisions/0017-stowage-slots.md`. A slot is named by its port id alone, as a vehicle site's load-out names
 * it; whatever is stowed in it stays inside its envelope, given in its frame, and is seated by a word it accepts. A
 * seat is how an item stows: its `standard` is its word, and it meets a slot's frame as ports mate.
 */
const StowageSchema = pipe(
  strictObject({
    slots: optional(
      pipe(
        array(
          strictObject({
            id: Id,
            accepts: pipe(array(Name), nonEmpty('accepts no word')),
            envelope: ModelBoxSchema,
            frame: StowageFrameSchema,
          }),
        ),
        nonEmpty('lists no slot'),
        check((slots) => new Set(slots.map(({ id }) => id)).size === slots.length, 'two slots of one id'),
      ),
    ),
    seats: optional(
      pipe(array(strictObject({ standard: Name, frame: StowageFrameSchema })), nonEmpty('lists no seat')),
    ),
  }),
  check(({ slots, seats }) => slots !== undefined || seats !== undefined, 'stowage has no slot or seat'),
);

/** The float error an opening's own geometry may carry: far above stored-float error, far below a voxel. */
const OPENING_SLACK = 1e-6;
const MODEL_UP_AXIS = 1;
const isVertical = (v: readonly number[]) =>
  v.every((component, axis) => axis === MODEL_UP_AXIS || Math.abs(component) <= OPENING_SLACK);
const isHorizontal = (v: readonly number[]) => Math.abs(v[MODEL_UP_AXIS]!) <= OPENING_SLACK;

/**
 * The model's openings, in the model frame and metres; why a vehicle declares them and what the build proves of them is
 * in `docs/decisions/0028-vehicle-openings.md`. An opening is named by its port id alone, as a site's binding names it.
 * Its envelope, the clear volume, is given in the port's frame: x along the normal out of the vehicle, so its outward
 * face lies on the port and it runs inward through the owner's thickness, centred across and along `up`, with every
 * extent positive. A door's normal and `up` are horizontal and vertical; a hatch's normal is vertical and it names the
 * horizontal `exit` a player steps off in.
 */
const OpeningSchema = pipe(
  strictObject({
    id: Id,
    frame: StowageFrameSchema,
    envelope: ModelBoxSchema,
    exit: optional(UnitVectorSchema),
  }),
  check(
    ({ frame: { normal } }) => isHorizontal(normal) || isVertical(normal),
    'opening normal must be horizontal or vertical',
  ),
  check(({ frame: { normal, up } }) => !isHorizontal(normal) || isVertical(up), 'a door opening needs a vertical up'),
  check(
    ({ frame: { normal }, exit }) => (isVertical(normal) ? exit !== undefined : exit === undefined),
    'a hatch opening names its exit and a door opening names none',
  ),
  check(
    ({ frame: { normal }, exit }) =>
      exit === undefined || (isHorizontal(exit) && Math.abs(dotOf(normal, exit)) <= OPENING_SLACK),
    'opening exit must be horizontal and across its normal',
  ),
  check(
    ({ envelope: { min, max } }) =>
      Math.abs(max[0]) <= OPENING_SLACK && min.every((low, axis) => max[axis]! - low > OPENING_SLACK),
    'opening envelope must run inward from the port, with every extent positive',
  ),
  check(
    ({ envelope: { min, max } }) => [1, 2].every((axis) => Math.abs(min[axis]! + max[axis]!) <= OPENING_SLACK),
    'opening envelope must be centred on the port across and along up',
  ),
);

/**
 * A fuel filler, in the model frame and metres; why a part declares one and what the build proves of it is in
 * `docs/decisions/0030-vehicle-fillers.md`. A filler is named by its port id alone, as a site's binding names it. Its
 * envelope, the room a spout needs, is given in the port's frame as an opening's is, but runs outward from the port,
 * centred across and along `up`.
 */
const FillerSchema = pipe(
  strictObject({
    id: Id,
    frame: StowageFrameSchema,
    envelope: ModelBoxSchema,
  }),
  check(
    ({ frame: { normal } }) => isHorizontal(normal) || isVertical(normal),
    'filler normal must be horizontal or vertical',
  ),
  check(
    ({ envelope: { min, max } }) =>
      Math.abs(min[0]) <= OPENING_SLACK && min.every((low, axis) => max[axis]! - low > OPENING_SLACK),
    'filler envelope must run outward from the port, with every extent positive',
  ),
  check(
    ({ envelope: { min, max } }) => [1, 2].every((axis) => Math.abs(min[axis]! + max[axis]!) <= OPENING_SLACK),
    'filler envelope must be centred on the port across and along up',
  ),
);

export const NeutralModelSchema = strictObject({
  id: Id,
  file: pipe(string(), regex(/^assets\/models\/[a-z0-9_-]+\.glb$/, 'expected "assets/models/<name>.glb"')),
  parts: optional(
    pipe(
      record(pipe(string(), nonEmpty()), ModelPartSchema),
      check((parts) => Object.keys(parts).length > 0, 'assembly needs physical parts'),
    ),
  ),
  /** Drawn collision for atomic models, whose mass belongs to the item rather than body parts. */
  collision: optional(pipe(array(ModelBoxSchema), nonEmpty('baked collision needs a box'))),
  emissiveMaterial: optional(pipe(string(), nonEmpty('must not be empty'))),
  /** Finish slots a host repaints on its copy; the GLB marks their materials `paintable` in their extras. */
  paintable: optional(pipe(array(Id), nonEmpty('lists no slot'))),
  covers: optional(CoversSchema),
  soleLift: optional(SoleLiftSchema),
  /**
   * Where the hand holds the model, and the XYZ Euler turn in degrees that carries the file's axes onto the held axes,
   * working end +z and up +y, so a model that faces its working end forward needs none.
   */
  grip: optional(strictObject({ at: ModelPointSchema, turn: optional(ModelPointSchema) })),
  /** How the held axes sit in the hand: forward points the working end ahead, upright raises it. */
  hold: optional(picklist(['forward', 'upright'])),
  /** How the model rests on the ground: upright stands it on its −z end, the axis an upright hold raises. */
  rest: optional(picklist(['lying', 'upright'])),
  /** Degrees about +z, the working end, applied to the model before its grip turn. */
  roll: optional(pipe(number(), finite(), minValue(-180), maxValue(180))),
  /**
   * On a held melee weapon, the wield class it is held in, which picks the guard and the strikes a game plays: the
   * grip belongs to the weapon as made, so no engine decides it. A producer that knows the classes holds the name to them.
   */
  wield: optional(Id),
  anchors: optional(record(Id, ModelPointSchema)),
  /** Optional assembly semantics: unknown/invalid blocks disable assembly, not rendering. Producers validate strictly. */
  building: optional(BuildingReaderSchema),
  /** How the part moves on whatever carries it, the same wherever it is placed. */
  motion: optional(MotionSchema),
  /**
   * What the part's motion shows, such as a needle's speed, and the clock that shows each figure of its dial; a part
   * that carries it turns about one pivot and stops at rest and full_scale. See `@skelly/motion/indication`.
   */
  indicates: optional(IndicationSchema),
  /** What the model holds and how it is held, beside the GLB's port nodes so a consumer need not read the file. */
  stowage: optional(StowageSchema),
  /** The clear volumes a player passes into the model through, beside the GLB's port nodes so a consumer need not read the file. */
  openings: optional(
    pipe(
      array(OpeningSchema),
      nonEmpty('lists no opening'),
      check((openings) => new Set(openings.map(({ id }) => id)).size === openings.length, 'two openings of one id'),
    ),
  ),
  /** Where the model is refuelled, beside the GLB's port nodes so a consumer need not read the file. */
  fillers: optional(
    pipe(
      array(FillerSchema),
      nonEmpty('lists no filler'),
      check((fillers) => new Set(fillers.map(({ id }) => id)).size === fillers.length, 'two fillers of one id'),
    ),
  ),
  /** The screen of an item that shows something. */
  display: optional(
    pipe(
      strictObject(SURFACE_ENTRIES),
      check(({ normal, up }) => Math.abs(dotOf(normal, up)) <= 1e-6, 'display up must be across its normal'),
    ),
  ),
  label: optional(LabelSchema),
  /** What one sees out of the model from inside, one entry to an optical path. */
  observations: optional(ObservationsSchema),
});

export const modelSchema = <const Packs extends ObjectEntries>(packs: Packs) => {
  for (const key of Object.keys(packs)) {
    if (Object.hasOwn(NeutralModelSchema.entries, key)) {
      throw new Error(`Pack block ${key} would replace a neutral model field`);
    }
  }
  return strictObject({ ...NeutralModelSchema.entries, ...packs });
};

export type NeutralModel = DeepReadonly<InferOutput<typeof NeutralModelSchema>>;
export type ModelParts = NonNullable<NeutralModel['parts']>;
export type ModelBox = DeepReadonly<InferOutput<typeof ModelBoxSchema>>;
export type ModelPiece = DeepReadonly<InferOutput<typeof ModelPieceSchema>>;
export type Stowage = DeepReadonly<InferOutput<typeof StowageSchema>>;
export type Openings = DeepReadonly<InferOutput<typeof OpeningSchema>>[];
export type Fillers = DeepReadonly<InferOutput<typeof FillerSchema>>[];
