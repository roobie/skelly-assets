// Inputs and results of the GLB exporter, and the palette it colours with. They sit above the assembly
// layer because the exporter needs a resolved assembly; the assembly types never import them.

import type { Gender, NonEmptyReadonlyArray, Resolved, SwapPath } from '@skelly/construct/assembly/schema.ts';
import type { Issue } from '@skelly/construct/foundation/issue.ts';
import type { Vec3 } from '@skelly/construct/foundation/math.ts';
import type { Solid } from '@skelly/construct/shapes/solid.ts';
import type { MaterialDef } from '@skelly/thing-core/materials';
import type { ExportSkin } from './skin.ts';
import type { VoxelCells, VoxelFill, VoxelProvenance } from './voxelize.ts';

/**
 * An sRGB colour as normalized red, green, blue channels in [0, 1]. TypeScript cannot enforce finiteness or range;
 * palette construction and the exporter validate all three channels.
 */
export type SrgbColor = readonly [red: number, green: number, blue: number];

/**
 * Roles support geometry inspection independently of a material finish.
 * A role selects its default slot and shade; finished colour follows the resolved material.
 */
export interface AppearanceContext {
  readonly appearanceProfile?: string;
  readonly finish?: Readonly<Record<string, string>>;
  /** Area names (non-empty finish slots) a host may repaint; preserved by `appearance.ts`, `resolveAppearance`. */
  readonly paintable?: readonly string[];
}

export interface MaterialAppearance {
  readonly colour: SrgbColor;
  readonly finish: MaterialDef['finish'];
}

export interface Palette {
  readonly familyColors: Readonly<Record<string, SrgbColor>>;
  readonly specialColors: Readonly<Record<string, SrgbColor>>;
  readonly fallbackColor: SrgbColor;
  readonly materials?: Readonly<Record<string, MaterialAppearance>>;
  readonly fallbackFinish: MaterialAppearance['finish'];
  readonly roleSlots?: Readonly<Record<string, string>>;
  /** Role-default material ids, used when no special, part, design, or profile finish applies. */
  readonly roleMaterials?: Readonly<Record<string, string>>;
  /** Multipliers, one RGB triple per role, applied to the material's sRGB base colour. */
  readonly roleShades?: Readonly<Record<string, SrgbColor>>;
  readonly profileFinishes?: Readonly<Record<string, Readonly<Record<string, string>>>>;
}

/**
 * Stable placed-port id. This template type cannot rule out empty components or embedded dots; the exporter validates
 * both parts and ports as non-empty ids containing no dots before emitting metadata.
 */
export type PartPortId = `${string}.${string}`;

/** Mating frame in assembly coordinates and domain units; local X/normal points out of the part. */
interface PortMatingFrame {
  readonly position: Vec3;
  readonly normal: Vec3;
  readonly up: Vec3;
}

interface RepeatedPortMetadata {
  readonly count: number;
  readonly pitch: number;
}

/** Port data stored in each exported part node's glTF extras. */
export interface ExportPortMetadata {
  readonly id: PartPortId;
  readonly mount: string;
  readonly gender: Gender;
  readonly size?: string;
  /**
   * The interchange classes of the port: a site's one, or each a part made for several fits. A part fits a site when
   * they share one; see `docs/decisions/0009-component-mounts.md`.
   */
  readonly sizeClasses?: NonEmptyReadonlyArray<string>;
  /** How the part met here comes off and goes on. */
  readonly swap?: SwapPath;
  /** What the interface is built for within its mount type; both sides of a joint declare the same one or neither. */
  readonly standard?: string;
  /** The standards a port that holds whatever is put in it takes; see `docs/decisions/0017-stowage-slots.md`. */
  readonly accepts?: readonly string[];
  /** The space, in the port frame and domain units, that whatever is met at the port must stay inside. */
  readonly envelope?: { readonly min: Vec3; readonly max: Vec3 };
  /** On a hatch opening, the direction a player climbing out steps off in, turned with its part into the model frame. */
  readonly exit?: Vec3;
  readonly frame: PortMatingFrame;
  /** One port node can describe a repeated run of mating positions. */
  readonly slots?: RepeatedPortMetadata;
}

/**
 * A joint between two parts, recorded on the part farther from the root: its `interface` port meets the `site` port
 * of a part nearer the root, at the site's slot `slot` (or at its own slot `interfaceSlot`), its up turned `roll`
 * degrees about the site's normal.
 */
export interface ExportMount {
  readonly site: PartPortId;
  readonly interface: PartPortId;
  readonly slot?: number;
  readonly interfaceSlot?: number;
  readonly roll?: number;
}

/** A part's joints: `mount` placed it, `meets` are the others that close a loop. */
export interface PartMounts {
  readonly mount?: ExportMount;
  readonly meets: readonly ExportMount[];
}

export interface GlbAssetIdentity {
  readonly id: string;
  readonly file: string;
}

/** All domain-specific inputs are supplied explicitly; this type imports no domain module. */
export interface GlbExportInput {
  readonly resolved: Resolved;
  readonly skin?: ExportSkin;
  readonly palette: Palette;
  /** Optional domain-agnostic appearance context, supplied by the caller (never inferred from assembly.name). */
  readonly appearance?: AppearanceContext;
  /** Optional design-level slot-to-material overrides, ahead of appearance-profile defaults. */
  readonly finish?: Readonly<Record<string, string>>;
  readonly asset: GlbAssetIdentity;
  /** Optional exporter identity placed in the glTF asset record. */
  readonly generator?: string;
  /** Namespace for construct's root assembly metadata in glTF extras. */
  readonly metadataNamespace?: string;
  /** The model's own facts, beside the assembly metadata in the root's namespace record. */
  readonly modelMetadata?: Readonly<Record<string, unknown>>;
  /** Facets of every revolved solid in the file: a level of detail baked in at export. Defaults to the mesh default. */
  readonly revolveFacets?: number;
  /**
   * Voxel edge in metres. When set, drawn solids export as voxel meshes instead of smooth ones (see `glb.ts`,
   * `voxelPrimitivesFor`). Every recipe row names one (see `recipe.ts`, `recipeVoxel`); an exporter may leave it unset
   * for a model it draws smooth, and absent, the file holds the authored meshes.
   */
  readonly voxelGrain?: number;
  /**
   * Voxel edge in metres for the parts whose definition carries the `VOXEL_DETAIL` tag (see `glb.ts`); every other part
   * keeps `voxelGrain`. Must divide `voxelGrain` a whole number of times so the two lattices nest. Needs `voxelGrain`.
   */
  readonly voxelDetailGrain?: number;
  /** Also gives `voxelDetailGrain` to every part too thin for `voxelGrain`; see `glb.ts`, `partVoxelGrain`. */
  readonly voxelDetailThinParts?: boolean;
  /**
   * Fills a part's voxelized solids (see `glb.ts`, `voxelizedSolids`) were already sampled into, one source per
   * display item, so the voxels a caller read datums off are the ones the file meshes rather than a second sampling of
   * the same solids; see `drawn.ts`, `DrawnGeometry`, `voxels`. A part without one is sampled here.
   */
  readonly drawnVoxels?: (part: string) => VoxelFill | undefined;
  /**
   * The port by which the root part mounts on a host the file does not hold, such as a loose attachment's base; a
   * smooth root seats through it as a smooth part seats in a host the file holds (see `glb.ts`, `seatedDef`).
   */
  readonly rootMount?: string;
}

/** A model export's voxel class as the GLB writer takes it. */
export type VoxelGrains = Required<Pick<GlbExportInput, 'voxelGrain'>> &
  Pick<GlbExportInput, 'voxelDetailGrain' | 'voxelDetailThinParts'>;

export type GlbExportError =
  | { readonly code: 'invalid-skin'; readonly message: string }
  | { readonly code: 'structure-issues'; readonly issues: readonly Issue[] }
  | { readonly code: 'unplaced-parts'; readonly partIds: readonly string[] }
  | { readonly code: 'invalid-port-id'; readonly id: string }
  | { readonly code: 'invalid-palette-color'; readonly key: string }
  | { readonly code: 'invalid-palette-finish'; readonly key: string }
  | { readonly code: 'invalid-asset-file'; readonly file: string };

/**
 * What the file draws of one part, so a datum such as baked collision follows the file rather than a second reading of
 * the solids: its voxels, and the solids it draws from their authored meshes.
 */
export interface DrawnPart {
  /** The voxelized solids as the file meshes them, on the lattice of `grain` anchored at `origin` (part-local metres). */
  readonly voxels?: {
    readonly grain: number;
    readonly origin: readonly number[];
    readonly cells: VoxelCells;
    /** The triangles the cells were sampled from, for the slope of the collision pieces' tops. */
    readonly provenance: VoxelProvenance;
  };
  /** The solids drawn as authored, as the file seats them. */
  readonly smooth: readonly Solid[];
}

export type GlbExportResult =
  | {
      readonly ok: true;
      readonly glb: Uint8Array;
      /** What each part of the file draws, by part id. */
      readonly drawn: ReadonlyMap<string, DrawnPart>;
      /** The file's part node names, one per part of the resolved assembly (`partNodeName`), sorted by part id. */
      readonly partNodes: readonly string[];
      /** The metadata each port node carries in its extras, in node order, for a sidecar that repeats some of it. */
      readonly ports: readonly ExportPortMetadata[];
    }
  | { readonly ok: false; readonly error: GlbExportError };

/** A shipped model's file and its smooth copy; see `glb.ts`, `exportModelGlbs`. */
export type ModelGlbsResult =
  | (Extract<GlbExportResult, { readonly ok: true }> & { readonly smoothGlb: Uint8Array })
  | Extract<GlbExportResult, { readonly ok: false }>;

/** Signature only; the writer refuses unresolved/partly placed assemblies and invalid export metadata. */
export type ExportGlb = (input: GlbExportInput) => GlbExportResult;
