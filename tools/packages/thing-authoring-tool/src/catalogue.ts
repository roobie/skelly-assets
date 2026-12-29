import type { Assembly, Domain, PartDef, PartFamily } from '@skelly/construct/assembly/schema.ts';
import { validate } from '@skelly/construct/assembly/validate.ts';
import {
  add,
  applyDir,
  applyPoint,
  compose,
  dot,
  rotation,
  scale,
  sub,
  translation,
  type Vec3,
} from '@skelly/construct/foundation/math.ts';
import type { Solid } from '@skelly/construct/shapes/solid.ts';
import { type Motion, type StageMove, shareStages, TURN_LIMIT, turnError } from '@skelly/motion/motion';
import { BuildingSchema } from '@skelly/thing-core/building';
import { FORWARDS, type Forward, FRONT_TURNS, fileGripTurn } from '@skelly/thing-core/frame';
import { MATERIALS, PAINT_AREAS } from '@skelly/thing-core/materials';
import { centreOf, cornersOf, hingeSense, piecesBounds, pinAxis, TOWARD, TOWARDS } from '@skelly/thing-core/motion';
import { ObservationsSchema } from '@skelly/thing-core/observation';
import {
  ballastAddsUp,
  IndicationSchema,
  ModelPartFields,
  ModelPointSchema,
  type NeutralModel,
  NeutralModelSchema,
  OpenAngleSchema,
  StopsSchema,
} from '@skelly/thing-core/schema';
import { singlePart } from '@skelly/thing-core/single-part';
import { drawnGeometry } from '@skelly/thing-export/drawn.ts';
import type { Palette, VoxelGrains } from '@skelly/thing-export/exportTypes.ts';
import { hex, SMOOTH } from '@skelly/thing-export/glb.ts';
import { TitleSchema } from '@skelly/thing-export/title.ts';
import {
  array,
  boolean,
  check,
  exactOptional,
  finite,
  type InferOutput,
  integer,
  literal,
  maxValue,
  minValue,
  nonEmpty,
  number,
  optional,
  parse,
  picklist,
  pipe,
  rawCheck,
  record,
  regex,
  strictObject,
  string,
  union,
  unknown,
  variant,
} from 'valibot';
import { avatarArm, avatarLeg } from './families/avatarLimbs.ts';
import { bearTrap } from './families/bearTrap.ts';
import { block } from './families/block.ts';
import { bust } from './families/bust.ts';
import { bag, boots, cap } from './families/carried.ts';
import { coil } from './families/coil.ts';
import { compound, compoundPieces } from './families/compound.ts';
import { blowtorch, headlamp, pliers, portableRadio, repairKit, webbingSling } from './families/equipment.ts';
import { drinkCup, foodPortion, stemmedFruit, woundRoll } from './families/food-medical.ts';
import { fuse } from './families/fuse.ts';
import { foldedGarment } from './families/garment.ts';
import { grenade } from './families/grenade.ts';
import { grown } from './families/grown.ts';
import { compass, keycard, key as keyFamily, lighter, matchbox } from './families/handheld.ts';
import { handOpener } from './families/handOpener.ts';
import { bottleJack, engineHoist, scissorJack } from './families/jacks.ts';
import { arm, base, chimney, reservoir, shade } from './families/lamp.ts';
import { candle, flashlight, torch } from './families/lights.ts';
import { cutStock, foldedSheet, turnedStock } from './families/materials.ts';
import { bat, crowbar, hammer, knife, sledgehammer, steelPipe, wrench } from './families/melee.ts';
import { openTin } from './families/openTin.ts';
import { carton, vessel } from './families/package.ts';
import { ring } from './families/ring.ts';
import { spool } from './families/spool.ts';
import { glassRectangle } from './observation.ts';
import { SkinSchema } from './skin.ts';

const FACES = ['+x', '-x', '+y', '-y', '+z', '-z'] as const;
type Face = (typeof FACES)[number];
const faceAxis = (face: Face): Vec3 => {
  const axis = 'xyz'.indexOf(face[1]!);
  return [0, 1, 2].map((at) => (at === axis ? (face[0] === '+' ? 1 : -1) : 0)) as unknown as Vec3;
};
const defaultUp: Readonly<Record<Face, Face>> = {
  '+x': '+y',
  '-x': '+y',
  '+z': '+y',
  '-z': '+y',
  '+y': '-z',
  '-y': '+z',
};
const positive = pipe(number(), finite(), minValue(Number.MIN_VALUE));
const name = pipe(string(), nonEmpty());
const material = pipe(
  name,
  check((id) => Object.hasOwn(MATERIALS, id), 'unknown shared material'),
);
const PortSchema = strictObject({
  id: name,
  mount: name,
  gender: picklist(['male', 'female']),
  standard: exactOptional(name),
  accepts: exactOptional(pipe(array(name), nonEmpty())),
  envelope: exactOptional(
    pipe(
      strictObject({ min: ModelPointSchema, max: ModelPointSchema }),
      check(({ min, max }) => min.every((value, axis) => value < max[axis]!), 'envelope min must lie below its max'),
    ),
  ),
  exit: exactOptional(ModelPointSchema),
  pos: ModelPointSchema,
  normal: ModelPointSchema,
  up: ModelPointSchema,
  required: boolean(),
});
const SolidPointSchema = {
  part: name,
  solid: name,
  fraction: pipe(
    ModelPointSchema,
    check((point) => point.every((value) => value >= 0 && value <= 1), 'datum fraction outside solid'),
  ),
};
/** A glass face of a solid, by the way it faces and the way its top points in that part's frame. */
const GlassFaceSchema = strictObject({
  part: optional(name),
  solid: name,
  normal: ModelPointSchema,
  up: ModelPointSchema,
});
const PartSchema = pipe(
  strictObject({
    id: name,
    family: name,
    params: record(name, string()),
    massKg: positive,
    /**
     * What each piece weighs, by the id of the solid it builds (a compound piece's own id), when the part is weighed
     * piece by piece: the export then centres the part's mass on its pieces' drawn centres weighted by these masses,
     * which must name every piece and sum to `massKg`. See `tools/packages/thing-export/src/physical.ts`.
     *
     * The sum is held to rounding error only, so a producer that rounds the part's total scales every raw piece mass by
     * `massKg / rawSum`: the masses then sum to the rounded total, and a common factor leaves their weighted centre where
     * the raw masses put it, where nudging one piece to absorb the remainder would move it.
     */
    pieceMassKg: optional(record(name, positive)),
    /** Declared ballast `massKg` includes, which the export hands on with the part's mass so it stays visible. */
    ballast: ModelPartFields.entries.ballast,
    finish: record(name, material),
    /**
     * The catalogue item this part is, when it is one in its own right, as a doll held in a mannequin's arms is the doll.
     * A part id is a local name, so nothing but this declaration says which item a part is; the build refuses an id no
     * model has (`tools/partItems.mjs`).
     */
    item: ModelPartFields.entries.item,
    /**
     * The finish slots a vehicle fitting's finish repaints on this part's copy. Glass, tyres and chrome are never
     * listed, so a repaint leaves them as authored.
     */
    paintable: optional(
      pipe(
        array(name),
        nonEmpty(),
        check((slots) => new Set(slots).size === slots.length, 'duplicate paintable slot'),
      ),
    ),
    ports: array(PortSchema),
    /** Keeps the part's authored mesh in the voxel file; see `tools/packages/thing-export/README.md`, "Voxelized export". */
    smooth: optional(literal(true)),
  }),
  ballastAddsUp(),
);
const ItemSchema = pipe(
  strictObject({
    id: name,
    /** What the item is called wherever it is listed or printed; authored, never derived from the id. */
    title: TitleSchema,
    exportMass: picklist(['parts', 'inventory-atom']),
    /**
     * The axis the row puts its front on, or a held thing its working end, when that is not +z: a kit laid out along
     * another axis names it once, and the build turns the model onto +z. Defaults to the family's, else +z.
     */
    forward: optional(picklist(FORWARDS)),
    /**
     * Where the root part's origin stands in the model frame, in the item's units, when not at the frame's origin: a
     * model whose root turns about a joint off the frame it is worn in keeps that frame, and with it the voxel lattice
     * its pieces are drawn on.
     */
    rootAt: optional(ModelPointSchema),
    skin: optional(SkinSchema),
    parts: pipe(
      array(PartSchema),
      nonEmpty(),
      check((parts) => new Set(parts.map(({ id }) => id)).size === parts.length, 'duplicate part id'),
    ),
    connections: array(strictObject({ from: name, to: name })),
    handling: optional(
      strictObject({
        ...SolidPointSchema,
        turn: ModelPointSchema,
        hold: NeutralModelSchema.entries.hold,
        rest: NeutralModelSchema.entries.rest,
        roll: NeutralModelSchema.entries.roll,
        wield: NeutralModelSchema.entries.wield,
      }),
    ),
    covers: optional(NeutralModelSchema.entries.covers),
    soleLift: NeutralModelSchema.entries.soleLift,
    building: optional(BuildingSchema),
    /**
     * Named datums, exported as the model's anchors: on a solid, so a mount follows its geometry, or at a point of a
     * part's own frame, for a joint that must land where a skeleton has it rather than on a voxel of the flesh.
     */
    anchors: optional(
      record(
        pipe(string(), regex(/^[a-z0-9_]+$/)),
        union([strictObject(SolidPointSchema), strictObject({ part: name, at: ModelPointSchema })]),
      ),
    ),
    /**
     * How a compound part of the item moves on whatever carries it, from rest to its authored stop, in stages run one
     * after another: a hinge turning on pins drawn on the part, toward a direction, or a slide along one. A turn spins
     * on its pins both ways from rest to a lock of `turns` each way, as a steering wheel does; it needs no direction,
     * because it goes both ways, and it is its motion's only stage. Exported in the model frame, with
     * the named stops its clock runs through; see `docs/decisions/0015-motion-as-content.md` and
     * `docs/decisions/0026-turn-motion.md`.
     */
    motion: optional(
      pipe(
        strictObject({
          part: name,
          stops: StopsSchema,
          stages: pipe(
            array(
              variant('kind', [
                strictObject({
                  kind: literal('hinge'),
                  pins: pipe(array(name), nonEmpty()),
                  toward: picklist(TOWARDS),
                  open: OpenAngleSchema,
                }),
                strictObject({
                  kind: literal('slide'),
                  toward: picklist(TOWARDS),
                  travel: positive,
                  stow: optional(literal(true)),
                }),
                strictObject({
                  kind: literal('turn'),
                  pins: pipe(array(name), nonEmpty()),
                  turns: pipe(positive, maxValue(TURN_LIMIT)),
                }),
              ]),
            ),
            nonEmpty(),
          ),
        }),
        rawCheck(({ dataset, addIssue }) => {
          const error = dataset.typed ? turnError(dataset.value.stages, dataset.value.stops) : undefined;
          if (error !== undefined) addIssue({ message: error });
        }),
      ),
    ),
    /**
     * What the motion shows, such as a needle's speed, and the clock each figure of its dial stands at; the motion turns
     * about one pivot and stops at rest and full_scale. See `docs/decisions/0029-indicated-value.md`.
     */
    indicates: optional(IndicationSchema),
    /** The screen's centre on a solid, and the way it faces and its top points in that part's frame. */
    display: optional(strictObject({ ...SolidPointSchema, normal: ModelPointSchema, up: ModelPointSchema })),
    /**
     * The face of a solid that carries the item's print, and the print's text, which defaults to the model's title.
     * The part defaults to the item's first, which is a compound's only one; the top defaults to +y on a side
     * face, and to the back on the top or bottom face, so the text reads from the front.
     */
    label: optional(
      pipe(
        strictObject({
          part: optional(name),
          solid: name,
          face: picklist(FACES),
          up: optional(picklist(FACES)),
          text: optional(name),
        }),
        check(({ face, up }) => up === undefined || up[1] !== face[1], 'label up must be across its face'),
      ),
    ),
    /**
     * The item's optical paths, each from the pane its occupant looks into to the outside glass, with the eye's relief
     * and, in the eyepiece's and the aperture's part frames, the picture's direction, top and field; each pane is the
     * eyepiece's first part unless it names one. The build holds them to the sidecar's rules and to exposed glass.
     */
    observations: optional(
      array(
        strictObject({
          id: name,
          eyepiece: GlassFaceSchema,
          aperture: GlassFaceSchema,
          eyeReliefMetres: number(),
          direction: ModelPointSchema,
          up: ModelPointSchema,
          field: strictObject({ horizontalDegrees: number(), verticalDegrees: number() }),
        }),
      ),
    ),
    /** The finish slot that glows while lit; its material must be the only one that slot's finish names in the item. */
    glow: optional(name),
    /** The item's own voxel grain in metres, in place of its class grain; the export recipe resolves it. */
    voxelGrain: optional(positive),
    /** The voxel class the item is drawn on, in place of its recipe's; the export recipe resolves the name. */
    voxelClass: optional(name),
    /** The model's shelf and facet tags; the repository build holds them to its vocabulary, so this tool only carries them. */
    taxonomy: optional(unknown()),
  }),
  // Pivots are not attach points: a part that moves turns on the pins its motion names, so a hinge anchor would be a
  // second, unchecked claim about where it turns.
  check(
    ({ anchors = {} }) => !('hinge_a' in anchors || 'hinge_b' in anchors),
    ({ input }) => `${input.id} carries a hinge_a or hinge_b anchor; a moving part turns on its motion's pins instead`,
  ),
);
const settingsEntries = {
  units: strictObject({ metresPerUnit: positive, grid: positive, bevel: pipe(number(), finite(), minValue(0)) }),
  facets: pipe(positive, integer(), minValue(3)),
  turnedSides: optional(pipe(positive, integer(), minValue(3))),
  defaultMaterial: material,
};
const SettingsSchema = strictObject(settingsEntries);
const CatalogueSchema = strictObject({
  ...settingsEntries,
  items: pipe(
    array(ItemSchema),
    nonEmpty(),
    check((items) => new Set(items.map(({ id }) => id)).size === items.length, 'duplicate item id'),
  ),
});
export type Catalogue = InferOutput<typeof CatalogueSchema>;
/** What every item's build reads besides the item. */
export type CatalogueSettings = Omit<Catalogue, 'items'>;
export type ToolItem = InferOutput<typeof ItemSchema>;
type ToolPart = ToolItem['parts'][number];
type ToolDatum = NonNullable<ToolItem['handling']>;
const builders = {
  block,
  ring,
  spool,
  coil,
  compound,
  grown,
  fuse,
  crowbar,
  hammer,
  sledgehammer,
  bat,
  knife,
  wrench,
  steelPipe,
  compass,
  lighter,
  matchbox,
  key: keyFamily,
  keycard,
  cylinder: base,
  arm,
  shade,
  reservoir,
  chimney,
  carton,
  vessel,
  'folded-garment': foldedGarment,
  bag,
  boots,
  cap,
  bust,
  avatarArm,
  avatarLeg,
  openTin,
  handOpener,
  grenade,
  bearTrap,
  cutStock,
  foldedSheet,
  turnedStock,
  foodPortion,
  drinkCup,
  stemmedFruit,
  woundRoll,
  blowtorch,
  headlamp,
  pliers,
  portableRadio,
  repairKit,
  webbingSling,
  scissorJack,
  bottleJack,
  engineHoist,
  torch,
  flashlight,
  candle,
} satisfies Record<string, (params: Readonly<Record<string, string>>, turnedSides?: number) => readonly Solid[]>;
/**
 * The families whose builders lay a model out with its front, or working end, off +z: tools and stock measured along
 * their length on x, and the headlamp, whose lens faces -z. A family whose things have no front in use (sheets, tape
 * rings, cut stock, kits, slings) is absent: its source lays the longest side along x, as the fallback in
 * docs/decisions/0002-model-frame.md asks.
 */
const FAMILY_FORWARDS: Readonly<Partial<Record<string, Forward>>> = {
  crowbar: '+x',
  hammer: '+x',
  sledgehammer: '+x',
  bat: '+x',
  knife: '+x',
  wrench: '+x',
  steelPipe: '+x',
  torch: '+x',
  candle: '+x',
  flashlight: '+x',
  blowtorch: '+x',
  pliers: '+x',
  turnedStock: '+x',
  handOpener: '+x',
  headlamp: '-z',
};
const buildPart = (part: ToolPart, params = part.params, turnedSides?: number): PartDef => {
  if (!Object.hasOwn(builders, part.family)) {
    throw new Error(`Unknown thing family ${part.family}`);
  }
  // Compound consumes per-piece null opt-outs itself; other families emit ordinary revolved solids.
  const solids =
    part.family === 'compound'
      ? compound(params, turnedSides)
      : builders[part.family as keyof typeof builders](params, turnedSides).map(
          (solid): Solid =>
            solid.kind === 'revolved' && solid.sides === undefined && turnedSides !== undefined
              ? { ...solid, sides: turnedSides }
              : solid,
        );
  for (const solid of solids) {
    if (!(solid.slot && Object.hasOwn(part.finish, solid.slot))) {
      throw new Error(`Missing finish for ${part.id}/${solid.id}`);
    }
  }
  for (const slot of part.paintable ?? []) {
    if (!Object.hasOwn(PAINT_AREAS, slot)) {
      throw new Error(`${part.id}: unknown paint area ${slot}`);
    }
    if (!solids.some((solid) => solid.slot === slot && solid.material === undefined)) {
      throw new Error(`${part.id}: paintable slot ${slot} colours no solid`);
    }
  }
  return {
    family: part.family,
    solids,
    ports: part.ports,
    axes: [],
    keepOuts: [],
    ...(part.smooth ? { tags: [SMOOTH] } : {}),
  };
};
const checkItem = (item: ToolItem, turnedSides: number | undefined) => {
  for (const part of item.parts) {
    buildPart(part, part.params, turnedSides);
  }
};
export const loadCatalogue = (value: unknown): Catalogue => {
  const data = parse(CatalogueSchema, value);
  for (const item of data.items) {
    checkItem(item, data.turnedSides);
  }
  return data;
};
/** The settings alone, for a consumer that needs no row. */
export const loadSettings = (value: unknown): CatalogueSettings => parse(SettingsSchema, value);
/** One item as the catalogue would load it, for a driver that evaluates a row apart from its catalogue. */
export const loadItem = (value: unknown, { turnedSides }: CatalogueSettings): ToolItem => {
  const item = parse(ItemSchema, value);
  checkItem(item, turnedSides);
  return item;
};
export const itemPalette = ({ defaultMaterial }: Pick<CatalogueSettings, 'defaultMaterial'>): Palette => ({
  familyColors: {},
  specialColors: {},
  materials: MATERIALS,
  fallbackColor: MATERIALS[defaultMaterial]!.colour,
  fallbackFinish: MATERIALS[defaultMaterial]!.finish,
});

/** The glTF material name of the item's glow slot; the writer merges same-material slots, so the glow's must be its own. */
const glowMaterial = (item: ToolItem, slot: string): string => {
  const finishes = item.parts.flatMap(({ finish }) => Object.entries(finish));
  const glowing = new Set(finishes.filter(([key]) => key === slot).map(([, finish]) => finish));
  const [id] = glowing;
  if (!(id && glowing.size === 1)) {
    throw new Error(`${item.id}: glow slot ${slot} needs one material`);
  }
  if (finishes.some(([key, other]) => key !== slot && other === id)) {
    throw new Error(`${item.id}: glow material ${id} is shared with another slot`);
  }
  return hex(MATERIALS[id]!.colour);
};

const partAppearance = ({ finish, paintable }: ToolPart) => ({ finish, ...(paintable ? { paintable } : {}) });

/** The finish slots any part of the item lets a host repaint, in authored order. */
const paintableSlots = (item: ToolItem): readonly string[] => [
  ...new Set(item.parts.flatMap(({ paintable = [] }) => paintable)),
];

/**
 * The item's motion in the model frame, from the authored shapes of the pins and pieces of its part rather than their
 * voxels, so drawing never moves where the part turns. `built` is the item as built, whose placements carry each part
 * into the model frame and whose drawn voxels fix where a stowing slide's plane lies; the export's voxel grain, in
 * metres, is the tolerance the pins are held to.
 */
export const itemMotion = (
  item: ToolItem,
  settings: CatalogueSettings,
  built: Pick<ReturnType<typeof buildItem>, 'report' | 'drawn'>,
  grain: number,
): Motion | undefined => {
  const authored = item.motion;
  if (!authored) {
    return undefined;
  }
  const part = item.parts.find(({ id }) => id === authored.part);
  if (part?.family !== 'compound') {
    throw new Error(`${item.id}: motion part ${authored.part} is not a compound part of the item`);
  }
  const { metresPerUnit } = settings.units;
  const { defs, placed } = built.report.resolved;
  const place = (point: Vec3): Vec3 => scale(applyPoint(placed.get(part.id)!, point), metresPerUnit);
  const pieces = compoundPieces(part.params);
  const rest = piecesBounds(pieces);
  const centre = place(centreOf(rest));
  const hull = cornersOf(rest).map(place);
  // The voxels draw a little past the authored faces, and a plane cutting the drawn part would clip it at rest.
  const drawnHull = (): Vec3[] => {
    const def = defs.get(part.id)!;
    const measures = (def.displaySolids ?? def.solids).map((solid) => built.drawn.measure(part.id, solid));
    return cornersOf({
      min: [0, 1, 2].map((axis) => Math.min(...measures.map(({ min }) => min[axis]!))) as unknown as Vec3,
      max: [0, 1, 2].map((axis) => Math.max(...measures.map(({ max }) => max[axis]!))) as unknown as Vec3,
    }).map(place);
  };
  const stage = (step: (typeof authored.stages)[number]): StageMove => {
    if (step.kind === 'slide') {
      const direction = TOWARD[step.toward];
      return {
        kind: 'slide',
        direction,
        travel: step.travel * metresPerUnit,
        ...(step.stow ? { stow: Math.max(...drawnHull().map((corner) => dot(corner, direction))) } : {}),
      };
    }
    const pins = step.pins.map((id) => {
      const pin = pieces.find((piece) => piece.id === id);
      if (!pin) {
        throw new Error(`pin ${id} is not a piece of ${part.id}`);
      }
      return pin;
    });
    const drawnOn = pinAxis(pins, grain / metresPerUnit);
    const axis = { from: place(drawnOn.from), to: place(drawnOn.to) };
    // A turn first goes the right-hand way about the line from its first pin to its last, so it needs no sense.
    if (step.kind === 'turn') {
      return { kind: 'turn', axis, lock: 360 * step.turns };
    }
    return { kind: 'hinge', axis, angle: hingeSense(axis, centre, step.toward, grain) * step.open };
  };
  try {
    return { stages: shareStages(authored.stages.map(stage), hull), stops: authored.stops };
  } catch (failure) {
    throw new Error(`${item.id}: ${failure instanceof Error ? failure.message : String(failure)}`);
  }
};

/** Building datums are authored, not sampled from solids. Reject unsupported source conversions explicitly. */
export const itemBuilding = (item: ToolItem, settings: CatalogueSettings) => {
  if (!item.building) return undefined;
  const forward = item.forward ?? FAMILY_FORWARDS[item.parts[0]!.family] ?? '+z';
  if (settings.units.metresPerUnit !== 1 || forward !== '+z') {
    throw new Error(`${item.id}: building metadata requires a metre, +z-forward source frame`);
  }
  return item.building;
};

/** How far out from an outside glass its own fitting must leave the picture's middle open, past any head. */
const APERTURE_CLEAR_METRES = 0.5;

/** Builds an item; with a model export's grains its solid datums read off the drawn voxels (see `tools/packages/thing-export/src/drawn.ts`). */
export const buildItem = (item: ToolItem, settings: CatalogueSettings, voxel?: VoxelGrains) => {
  const first = item.parts[0]!;
  const forward = item.forward ?? FAMILY_FORWARDS[first.family] ?? '+z';
  const turned = rotation(FRONT_TURNS[forward]);
  const rootPlacement = item.rootAt === undefined ? turned : compose(translation(item.rootAt), turned);
  let assembly: Assembly;
  let domain: Domain;
  let masses: Readonly<Record<string, number>>;
  if (item.parts.length === 1) {
    const wrapped = singlePart({
      id: first.id,
      part: buildPart(first, first.params, settings.turnedSides),
      massKg: first.massKg,
      units: settings.units,
    });
    assembly = {
      ...wrapped.assembly,
      rootPlacement,
      name: item.id,
      parts: { [first.id]: { family: first.family, appearance: partAppearance(first) } },
      connections: item.connections,
    };
    ({ domain, masses } = wrapped);
  } else {
    const families: Record<string, PartFamily> = Object.fromEntries(
      item.parts.map((part) => [
        part.id,
        {
          name: part.family,
          params: Object.fromEntries(
            Object.entries(part.params).map(([key, value]) => [key, { values: [value], default: value }]),
          ),
          build: (params: Readonly<Record<string, string>>) => ({
            ...buildPart(part, params, settings.turnedSides),
            family: part.id,
          }),
        },
      ]),
    );
    assembly = {
      name: item.id,
      root: first.id,
      rootPlacement,
      parts: Object.fromEntries(
        item.parts.map((part) => [part.id, { family: part.id, params: part.params, appearance: partAppearance(part) }]),
      ),
      connections: item.connections,
    };
    domain = { name: item.id, units: settings.units, axisRules: [], families };
    masses = Object.fromEntries(item.parts.map((part) => [part.id, part.massKg]));
  }
  const report = validate(assembly, domain);
  if (report.issues.length > 0) {
    throw new Error(`${item.id}: ${JSON.stringify(report.issues)}`);
  }
  const drawn = drawnGeometry(report.resolved, { ...voxel, revolveFacets: settings.facets });
  const drawnSolid = (part: string, solidId: string) => {
    const solid = report.resolved.defs.get(part)?.solids.find(({ id }) => id === solidId);
    if (!(solid && report.resolved.placed.has(part))) {
      throw new Error(`${item.id}: missing datum geometry ${part}/${solidId}`);
    }
    return drawn.measure(part, solid);
  };
  const datumAt = (datum: Pick<ToolDatum, 'part' | 'solid' | 'fraction'>): Vec3 => {
    const { min, max } = drawnSolid(datum.part, datum.solid);
    const point = min.map((value, axis) => value + datum.fraction[axis]! * (max[axis]! - value)) as unknown as Vec3;
    return scale(applyPoint(report.resolved.placed.get(datum.part)!, point), settings.units.metresPerUnit);
  };
  const pointAt = ({ part, at }: { part: string; at: Vec3 }): Vec3 => {
    const placed = report.resolved.placed.get(part);
    if (!placed) {
      throw new Error(`${item.id}: an anchor names part ${part}, which the item has not`);
    }
    return scale(applyPoint(placed, at), settings.units.metresPerUnit);
  };
  const directionIn = (part: string, direction: Vec3): Vec3 => {
    const turned = applyDir(report.resolved.placed.get(part)!, direction);
    return scale(turned, 1 / Math.hypot(...turned));
  };
  let handling: Pick<NeutralModel, 'grip' | 'hold' | 'rest' | 'roll' | 'wield' | 'anchors' | 'display'> = {};
  if (item.handling) {
    const datum = item.handling;
    handling = {
      grip: { at: datumAt(datum), turn: fileGripTurn(forward, datum.turn) },
      hold: datum.hold,
      ...(datum.rest ? { rest: datum.rest } : {}),
      roll: datum.roll,
      ...(datum.wield ? { wield: datum.wield } : {}),
    };
  }
  if (item.anchors) {
    handling = {
      ...handling,
      anchors: Object.fromEntries(
        Object.entries(item.anchors).map(([id, datum]) => [id, 'at' in datum ? pointAt(datum) : datumAt(datum)]),
      ),
    };
  }
  // A flat rectangle on a solid, facing a part-frame direction: the solid's extent across and along its top.
  const surfaceOn = (datum: Pick<ToolDatum, 'part' | 'solid' | 'fraction'>, normal: Vec3, up: Vec3) => {
    const { min, max } = drawnSolid(datum.part, datum.solid);
    const extentAlong = (direction: Vec3) => {
      const unit = scale(direction, 1 / Math.hypot(...direction));
      const across = unit.reduce((sum, value, axis) => sum + Math.abs(value) * (max[axis]! - min[axis]!), 0);
      return across * settings.units.metresPerUnit;
    };
    const side: Vec3 = [
      up[1] * normal[2] - up[2] * normal[1],
      up[2] * normal[0] - up[0] * normal[2],
      up[0] * normal[1] - up[1] * normal[0],
    ];
    return {
      at: datumAt(datum),
      normal: directionIn(datum.part, normal),
      up: directionIn(datum.part, up),
      size: [extentAlong(side), extentAlong(up)] as const,
    };
  };
  if (item.display) {
    handling = { ...handling, display: surfaceOn(item.display, item.display.normal, item.display.up) };
  }
  let label: ReturnType<typeof surfaceOn> | undefined;
  if (item.label) {
    const { part = first.id, solid, face, up = defaultUp[face] } = item.label;
    const normal = faceAxis(face);
    const fraction = normal.map((value) => (value + 1) / 2) as [number, number, number];
    label = surfaceOn({ part, solid, fraction }, normal, faceAxis(up));
  }
  const optics = {
    item: item.id,
    resolved: report.resolved,
    drawn,
    metresPerUnit: settings.units.metresPerUnit,
    finishOf: (part: string) => item.parts.find(({ id }) => id === part)?.finish ?? {},
  };
  // The rules on the paths themselves are the sidecar's, so the build refuses what a consumer would.
  const observations =
    item.observations &&
    parse(
      ObservationsSchema,
      item.observations.map(({ eyepiece, aperture, direction, up, ...path }) => {
        const outer = aperture.part ?? first.id;
        const picture = directionIn(outer, direction);
        return {
          ...path,
          eyepiece: glassRectangle(optics, eyepiece, `${path.id} eyepiece`, first.id, (at, normal) => {
            const eye = add(at, scale(normal, path.eyeReliefMetres));
            return (from, metres) => {
              const span = sub(eye, from);
              const whole = Math.hypot(...span);
              return metres < whole ? add(from, scale(span, metres / whole)) : undefined;
            };
          }),
          aperture: glassRectangle(
            optics,
            aperture,
            `${path.id} aperture`,
            first.id,
            () => (from, metres) => (metres < APERTURE_CLEAR_METRES ? add(from, scale(picture, metres)) : undefined),
          ),
          direction: picture,
          up: directionIn(outer, up),
        };
      }),
    );
  return {
    report,
    masses,
    handling,
    label,
    observations,
    drawn,
    glow: item.glow && glowMaterial(item, item.glow),
    paintable: paintableSlots(item),
  };
};
