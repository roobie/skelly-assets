import { type Indication, indicatingMotionError } from '@skelly/motion/indication';
import type { Motion } from '@skelly/motion/motion';
import { type PieceParams, PieceParamsSchema } from '@skelly/thing-export/collisionPieces.ts';
import type { VoxelGrains } from '@skelly/thing-export/exportTypes.ts';
import { exportModelGlbs, paintMaterials } from '@skelly/thing-export/glb.ts';
import { modelFillers, modelOpenings } from '@skelly/thing-export/openings.ts';
import { assemblyProperties, drawnVolumeM3, modelParts } from '@skelly/thing-export/physical.ts';
import {
  keyedKind,
  loadRecipe,
  type RecipeRow,
  recipeAsset,
  recipeOptions,
  recipeVoxel,
} from '@skelly/thing-export/recipe.ts';
import { modelStowage } from '@skelly/thing-export/stowage.ts';
import { check, literal, optional, parse, picklist, pipe, strictObject } from 'valibot';
import {
  buildItem,
  type Catalogue,
  type CatalogueSettings,
  itemBuilding,
  itemMotion,
  itemPalette,
  type ToolItem,
} from './catalogue.ts';
import { checkDrawnDensity, type DensityBounds, DensityBoundsSchema } from './density.ts';
import { authoredSkin } from './skin.ts';

/** The material names in a GLB's JSON chunk, which follows the 12-byte header and its own 8-byte chunk header. */
const glbMaterialNames = (glb: Uint8Array): readonly string[] => {
  const length = new DataView(glb.buffer, glb.byteOffset, glb.byteLength).getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(glb.subarray(20, 20 + length))) as {
    readonly materials?: readonly { readonly name?: string }[];
  };
  return (json.materials ?? []).flatMap(({ name }) => (name === undefined ? [] : [name]));
};

/**
 * The glow the model entry tags must be one material the written GLB draws: a slot no solid draws leaves the tag
 * naming nothing, and two materials of one colour would light both.
 */
const checkGlow = (id: string, glow: string, glb: Uint8Array) => {
  const count = glbMaterialNames(glb).filter((name) => name === glow).length;
  if (count !== 1) {
    throw new Error(`${id}: emissive material ${glow} names ${count} materials in the GLB, not one`);
  }
};

/** What a part shows, once its motion is one a value can be read off. */
const indicationOf = (id: string, indication: Indication, motion: Motion | undefined): Indication => {
  const error = motion ? indicatingMotionError(motion) : 'a part that shows a value needs a motion to show it with';
  if (error !== undefined) {
    throw new Error(`${id}: ${error}`);
  }
  return indication;
};

/**
 * The finish library a vehicle site names its paint from, as the glTF material each finish gives a paintable surface
 * of a catalogue part, so a consumer repaints a copy with what an export in that finish would carry.
 */
export const finishLibrary = (settings: Pick<CatalogueSettings, 'defaultMaterial'>) =>
  paintMaterials(itemPalette(settings));

export const exportItem = (
  item: ToolItem,
  settings: CatalogueSettings,
  asset: ReturnType<typeof recipeAsset>,
  voxel: VoxelGrains,
  {
    collision = false,
    density,
    pieces,
  }: {
    readonly collision?: boolean;
    readonly density?: DensityBounds | undefined;
    readonly pieces?: PieceParams | undefined;
  } = {},
) => {
  if (pieces && !collision) {
    throw new Error(PIECES_NEED_COLLISION(item.id));
  }
  const building = itemBuilding(item, settings);
  const built = buildItem(item, settings, voxel);
  const { report, masses, handling, label, observations, drawn, glow, paintable } = built;
  if (density) {
    checkDrawnDensity(item, report.resolved, drawn, masses, density);
  }
  const out = exportModelGlbs({
    resolved: report.resolved,
    ...(item.skin ? { skin: authoredSkin(item.skin) } : {}),
    asset,
    palette: itemPalette(settings),
    revolveFacets: settings.facets,
    ...voxel,
    drawnVoxels: drawn.voxels,
    generator: '@skelly/thing-authoring-tool',
    metadataNamespace: 'thing',
  });
  if (!out.ok) {
    throw new Error(JSON.stringify(out.error));
  }
  if (glow) {
    checkGlow(item.id, glow, out.glb);
    checkGlow(item.id, glow, out.smoothGlb);
  }
  const physical = modelParts(
    report.resolved,
    (id, part) => {
      const massKg = masses[id];
      if (massKg === undefined) {
        throw new Error(`Missing authored mass for ${id}`);
      }
      const authored = item.parts.find((candidate) => candidate.id === id);
      return {
        part,
        massKg,
        ...(authored?.pieceMassKg === undefined ? {} : { pieceMassKg: authored.pieceMassKg }),
        ...(authored?.item === undefined ? {} : { item: authored.item }),
      };
    },
    { collision, drawn, ...(pieces ? { pieces: { drawn: out.drawn, params: pieces } } : {}) },
  );
  // Ballast has no bearing on where the mass sits, which `pieceMassKg` already places, so it joins the exported part
  // beside its mass rather than passing through the physics.
  const parts = Object.fromEntries(
    Object.entries(physical).map(([id, part]) => {
      const ballast = item.parts.find((candidate) => candidate.id === id)?.ballast;
      return [id, ballast === undefined ? part : { ...part, ballast }];
    }),
  );
  if (collision && item.exportMass !== 'parts') {
    throw new Error(`${item.id}: baked collision travels with exported parts`);
  }
  const motion = itemMotion(item, settings, built, voxel.voxelGrain);
  // The schema sees the indication alone, so the build holds it to the motion that shows it.
  const indicates = item.indicates && indicationOf(item.id, item.indicates, motion);
  const stowage = modelStowage(out.ports, settings.units.metresPerUnit);
  const openings = modelOpenings(out.ports, settings.units.metresPerUnit);
  const fillers = modelFillers(out.ports, settings.units.metresPerUnit);
  return {
    glb: out.glb,
    smoothGlb: out.smoothGlb,
    partNodes: out.partNodes,
    modelEntry: {
      ...asset,
      ...(building ? { building } : {}),
      ...(item.exportMass === 'parts' ? { parts } : {}),
      ...handling,
      ...(motion ? { motion } : {}),
      ...(indicates ? { indicates } : {}),
      ...(stowage ? { stowage } : {}),
      ...(openings ? { openings } : {}),
      ...(fillers ? { fillers } : {}),
      ...(glow ? { emissiveMaterial: glow } : {}),
      ...(paintable.length > 0 ? { paintable } : {}),
      ...(item.covers ? { covers: item.covers } : {}),
      ...(item.soleLift === undefined ? {} : { soleLift: item.soleLift }),
      ...(label ? { label: { ...label, text: item.label?.text ?? item.title } } : {}),
      ...(observations ? { observations } : {}),
    },
    physical: { ...assemblyProperties(parts), volumeM3: drawnVolumeM3(report.resolved, drawn) },
  };
};
const PIECES_NEED_COLLISION = (id: string) =>
  `${id}: collision pieces cut the baked collision, which the row did not ask for`;
const itemOptions = pipe(
  strictObject({
    mass: picklist(['parts', 'inventory-atom']),
    collision: optional(literal(true)),
    density: optional(DensityBoundsSchema),
    pieces: optional(PieceParamsSchema),
  }),
  check(({ collision, pieces }) => collision === true || pieces === undefined, 'collision pieces need baked collision'),
);
/**
 * An item row's export against a catalogue. It is handed its item and the catalogue settings and nothing else of the
 * catalogue, and its key is made of them: the materials it draws are in the code's closure, as the finishes they come
 * from are imported.
 */
const itemKind = ({ items, ...catalogueSettings }: Catalogue) => {
  const byId = new Map(items.map((item) => [item.id, item]));
  return keyedKind(
    (row: RecipeRow) => {
      const options = parse(itemOptions, recipeOptions(row));
      const item = byId.get(row.source);
      if (!item) {
        throw new Error(`Unknown tool item ${row.source}`);
      }
      return { options, item, settings: catalogueSettings };
    },
    (row, { options, item, settings }) => {
      if (options.mass !== item.exportMass) {
        throw new Error(`Recipe mass ownership differs from tool item ${row.source}`);
      }
      return () =>
        exportItem(item, settings, recipeAsset(row), recipeVoxel(row), {
          collision: options.collision === true,
          density: options.density,
          pieces: options.pieces,
        });
    },
  );
};
const kinds = { item: itemKind };
// The recipe row kinds this tool owns; a driver hands it only rows of these kinds.
export const THING_KINDS: readonly string[] = Object.freeze(Object.keys(kinds));
export const loadThingRecipe = (value: unknown, catalogue: Catalogue) =>
  loadRecipe(value, Object.fromEntries(Object.entries(kinds).map(([kind, of]) => [kind, of(catalogue)])));
/**
 * The thing rows of whole recipe files, for a driver that reads them without the build's partition: a pack's recipe
 * also holds rows other tools own, such as its guns.
 */
export const loadThingRecipeFiles = (files: readonly unknown[], catalogue: Catalogue) =>
  loadThingRecipe(
    files.flatMap((rows) => (rows as readonly RecipeRow[]).filter(({ kind }) => THING_KINDS.includes(kind))),
    catalogue,
  );
/**
 * Each row with the one-item catalogue its export reads, once every row has loaded against the rows they name: a
 * build worker exports a row from its slice, since loading the catalogue costs each worker more than most exports do,
 * and the parent need load only the rows the recipes select. The slice gives the row the same cache task as the whole
 * catalogue does, so its key is the same. A row whose source is no row fails in `catalogueOf`, naming it.
 */
export const thingJobs = (rows: readonly RecipeRow[], catalogueOf: (ids: readonly string[]) => Catalogue) => {
  const catalogue = catalogueOf([
    ...new Set(rows.flatMap(({ source }) => (typeof source === 'string' ? [source] : []))),
  ]);
  loadThingRecipe(rows, catalogue);
  const { items, ...settings } = catalogue;
  const byId = new Map(items.map((item) => [item.id, item]));
  return rows.map((row) => ({ row, catalogue: { ...settings, items: [byId.get(row.source)!] } }));
};
