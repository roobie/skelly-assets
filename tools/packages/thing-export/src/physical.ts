import type { PartDef, Resolved } from '@skelly/construct/assembly/schema.ts';
import { add, applyPoint, scale, type Transform, type Vec3 } from '@skelly/construct/foundation/math.ts';
import { boundsOfPoints } from '@skelly/construct/shapes/geometry.ts';
import type { Solid } from '@skelly/construct/shapes/solid.ts';
import { modelMassKg } from '@skelly/thing-core/mass';
import type { ModelBox, ModelParts } from '@skelly/thing-core/schema';
import { collisionPieces, type PieceParams } from './collisionPieces.ts';
import { authoredMeasure, type DrawnGeometry, drawnGeometry, type SolidMeasure } from './drawn.ts';
import type { DrawnPart } from './exportTypes.ts';
import { partNodeName } from './glb.ts';

export interface PhysicalInputs {
  readonly part: PartDef;
  readonly massKg: number;
  /**
   * What each solid of a part weighed piece by piece weighs, by solid id, summing to `massKg`: pieces of different
   * materials or fills weigh unlike their volumes, so their masses rather than their volumes place the part's centre.
   */
  readonly pieceMassKg?: Readonly<Record<string, number>>;
  /** The catalogue item this instance is, when the tool's design names one. */
  readonly item?: string;
}

// The piece masses and the part's are summed by different code in different orders, so they may differ in the last bits.
const PIECE_SUM_TOLERANCE = 1e-9;

/**
 * Each solid's weight in its part's centre: its own mass when the part is weighed piece by piece, else its volume. A
 * piece mass must name a solid of the part that draws something, and every solid must have one, so a renamed or
 * dropped piece fails the build rather than shifting the centre unseen.
 */
const solidWeights = (
  { part, massKg, pieceMassKg }: PhysicalInputs,
  measures: readonly Pick<SolidMeasure, 'volume'>[],
): readonly number[] => {
  if (pieceMassKg === undefined) {
    return measures.map(({ volume }) => volume);
  }
  const ids = part.solids.map(({ id }) => id);
  const known = new Set(ids);
  if (known.size !== ids.length) {
    throw new Error(`${part.family} is weighed piece by piece but its pieces share an id`);
  }
  const unknown = Object.keys(pieceMassKg).filter((id) => !known.has(id));
  if (unknown.length > 0) {
    throw new Error(`${part.family} has a mass for ${unknown.join(', ')}, which is no piece of it`);
  }
  const weights = ids.map((id, index) => {
    const kg = Object.hasOwn(pieceMassKg, id) ? pieceMassKg[id] : undefined;
    if (kg === undefined) {
      throw new Error(`${part.family} is weighed piece by piece but its piece ${id} has no mass`);
    }
    if (!(Number.isFinite(kg) && kg > 0)) {
      throw new Error(`${part.family}: invalid mass ${kg} for its piece ${id}`);
    }
    if (!(measures[index]!.volume > 0)) {
      throw new Error(`${part.family}: its piece ${id} weighs ${kg} kg but draws nothing to centre it on`);
    }
    return kg;
  });
  const total = weights.reduce((sum, kg) => sum + kg, 0);
  if (Math.abs(total - massKg) > PIECE_SUM_TOLERANCE * massKg) {
    throw new Error(`${part.family}: its pieces weigh ${total} kg together, not the part's ${massKg} kg`);
  }
  return weights;
};

/**
 * Mass and centre of a part; `measureOf` gives each solid's volume and centre, the drawn ones in a model export. The
 * centre is the solids' centres weighted by their masses when the part is weighed piece by piece, else by their volumes.
 */
export const partProperties = (
  metresPerUnit: number,
  inputs: PhysicalInputs,
  measureOf: (solid: Solid) => Pick<SolidMeasure, 'volume' | 'centre'> = authoredMeasure,
): { massKg: number; centreOfMass: Vec3 } => {
  if (!(Number.isFinite(inputs.massKg) && inputs.massKg >= 0)) {
    throw new Error(`Missing or invalid authored mass for ${inputs.part.family}`);
  }
  if (!(Number.isFinite(metresPerUnit) && metresPerUnit > 0)) {
    throw new Error('Physical placement needs a positive finite scale');
  }
  const measures = inputs.part.solids.map(measureOf);
  const weights = solidWeights(inputs, measures);
  let weight = 0;
  let moment: Vec3 = [0, 0, 0];
  for (const [index, { centre }] of measures.entries()) {
    weight += weights[index]!;
    moment = add(moment, scale(centre, weights[index]!));
  }
  const centreOfMass: Vec3 = weight === 0 ? [0, 0, 0] : scale(moment, metresPerUnit / weight);
  if (!centreOfMass.every(Number.isFinite)) {
    throw new Error('Invalid geometric centre');
  }
  return { massKg: inputs.massKg, centreOfMass };
};

/** One axis-aligned box per solid, around its placed drawn bounds, in the model frame's metres. */
const collisionBoxes = (
  part: PartDef,
  placed: Transform,
  metresPerUnit: number,
  measureOf: (solid: Solid) => SolidMeasure,
): ModelBox[] =>
  part.solids.map((solid) => {
    const { min, max } = measureOf(solid);
    const corners = [0, 1, 2, 3, 4, 5, 6, 7].map(
      (corner): Vec3 => [corner & 1 ? max[0] : min[0], corner & 2 ? max[1] : min[1], corner & 4 ? max[2] : min[2]],
    );
    const [low, high] = boundsOfPoints(corners.map((point) => applyPoint(placed, point)));
    return { min: scale(low, metresPerUnit), max: scale(high, metresPerUnit) };
  });

/** Drawn collision without part masses, for atomic models weighed by their owning item. */
export const modelCollision = (resolved: Resolved, drawn = drawnGeometry(resolved)): ModelBox[] =>
  [...resolved.defs].flatMap(([id, part]) => {
    const placed = resolved.placed.get(id);
    if (!placed) {
      throw new Error(`No physical placement for ${id}`);
    }
    return collisionBoxes(part, placed, resolved.domain.units.metresPerUnit, (solid) => drawn.measure(id, solid));
  });

/** What the file draws of each part and how to cut it into convex collision pieces; see `collisionPieces.ts`. */
export interface PieceInputs {
  readonly drawn: ReadonlyMap<string, DrawnPart>;
  readonly params: PieceParams;
}

/**
 * Physical data per part. `drawn` is the export's drawn geometry (see `drawn.ts`), so collision boxes and centres of
 * mass follow the voxels in the file; by default they follow the authored solids, as an unvoxelized file draws them.
 * Baked collision also carries convex pieces of what the file draws when `pieces` says what that is.
 */
export const modelParts = (
  resolved: Resolved,
  inputsFor: (id: string, part: PartDef) => PhysicalInputs,
  {
    collision = false,
    drawn = drawnGeometry(resolved),
    pieces,
  }: { readonly collision?: boolean; readonly drawn?: DrawnGeometry; readonly pieces?: PieceInputs } = {},
): ModelParts =>
  Object.fromEntries(
    [...resolved.defs].map(([id, part]) => {
      const placed = resolved.placed.get(id);
      const instance = resolved.assembly.parts[id];
      if (!(placed && instance)) {
        throw new Error(`No physical placement or instance for ${id}`);
      }
      const unit = resolved.domain.units.metresPerUnit;
      const measureOf = (solid: Solid) => drawn.measure(id, solid);
      const inputs = inputsFor(id, part);
      const physical = partProperties(unit, inputs, measureOf);
      const grain = collision ? drawn.grain(id) : undefined;
      const drawnPart = pieces?.drawn.get(id);
      if (collision && pieces && !drawnPart) {
        throw new Error(`The file draws nothing of ${id} to cut collision pieces from`);
      }
      const convex =
        collision && pieces && drawnPart ? collisionPieces(id, drawnPart, placed, unit, pieces.params) : [];
      return [
        id,
        {
          ...(inputs.item === undefined ? {} : { item: inputs.item }),
          node: partNodeName(id, instance.family),
          massKg: physical.massKg,
          centreOfMass: scale(applyPoint(placed, scale(physical.centreOfMass, 1 / unit)), unit),
          ...(collision ? { collision: collisionBoxes(part, placed, unit, measureOf) } : {}),
          ...(convex.length > 0 ? { collisionPieces: convex } : {}),
          ...(grain === undefined ? {} : { voxelGrain: grain }),
        },
      ];
    }),
  );

export const assemblyProperties = (parts: ModelParts): { massKg: number; centreOfMass: Vec3 } => {
  const massKg = modelMassKg({ parts });
  const moment = Object.values(parts).reduce((sum, part) => add(sum, scale(part.centreOfMass, part.massKg)), [
    0, 0, 0,
  ] as Vec3);
  return { massKg, centreOfMass: massKg === 0 ? [0, 0, 0] : scale(moment, 1 / massKg) };
};

/** The volume, in cubic metres, of the voxels the export draws for every part, so a density reads off the solid model. */
export const drawnVolumeM3 = (resolved: Resolved, drawn: DrawnGeometry): number => {
  const cubicMetres = resolved.domain.units.metresPerUnit ** 3;
  let volume = 0;
  for (const [id, part] of resolved.defs) {
    for (const solid of part.solids) {
      volume += drawn.measure(id, solid).volume * cubicMetres;
    }
  }
  return volume;
};
