import { parseAssemblyJson } from '@skelly/construct/assembly/parseAssembly.ts';
import type { Assembly } from '@skelly/construct/assembly/schema.ts';
import type { AppearanceContext, GlbAssetIdentity, VoxelGrains } from '@skelly/thing-export/exportTypes.ts';
import { designAppearance, loadGunDesign } from '../gun/designLoader.ts';
import { exportGunGlb, type GunDeadvoxModelEntry, type GunExportMetadata } from '../gun/exportGlb.ts';
import { GUN_APPEARANCE } from '../gun/palette.ts';
import type { PartItems } from '../gun/physical.ts';
import type { PlatformChoice } from '../gun/platforms.ts';
import { TEMPLATES } from '../gun/templates.ts';

/** Canonical fixture identities supply appearance independently from their mechanical templates. */
const FIXTURE_APPEARANCE: Readonly<Record<string, AppearanceContext>> = Object.fromEntries(
  Object.entries(GUN_APPEARANCE.fixtureProfiles).map(([id, appearanceProfile]) => [id, { appearanceProfile }]),
);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const generatedAppearance = (
  raw: unknown,
): { readonly ok: true; readonly context?: AppearanceContext } | { readonly ok: false; readonly message: string } => {
  if (!(isRecord(raw) && Object.hasOwn(raw, 'appearance'))) {
    return { ok: true };
  }
  const value = raw.appearance;
  if (!isRecord(value)) {
    return { ok: false, message: 'appearance: expected an object' };
  }
  const unknownField = Object.keys(value).find((key) => key !== 'appearanceProfile' && key !== 'finish');
  if (unknownField) {
    return { ok: false, message: `appearance.${unknownField}: unknown field` };
  }
  const { appearanceProfile, finish } = value;
  if (appearanceProfile !== undefined && typeof appearanceProfile !== 'string') {
    return { ok: false, message: 'appearance.appearanceProfile: expected a string' };
  }
  if (
    finish !== undefined &&
    (!isRecord(finish) || Object.values(finish).some((material) => typeof material !== 'string'))
  ) {
    return { ok: false, message: 'appearance.finish: expected a map of material ids' };
  }
  return {
    ok: true,
    context: {
      ...(appearanceProfile === undefined ? {} : { appearanceProfile }),
      ...(finish === undefined ? {} : { finish: finish as Record<string, string> }),
    },
  };
};

export type ExportFileResult =
  | {
      readonly ok: true;
      readonly glb: Uint8Array;
      readonly smoothGlb: Uint8Array;
      readonly partNodes: readonly string[];
      readonly modelEntry: GunDeadvoxModelEntry;
      readonly warnings: readonly string[];
    }
  | { readonly ok: false; readonly message: string };

type ReadAssemblyResult =
  | {
      assembly: Assembly;
      warnings: string[];
      appearance: AppearanceContext;
      calibre?: string;
      excludedAttachments?: readonly string[];
      items?: PartItems;
      platform?: PlatformChoice;
    }
  | { message: string };

const readDesignAssembly = (text: string): ReadAssemblyResult => {
  const loaded = loadGunDesign(text);
  if (!loaded.ok) {
    return { message: `${loaded.error.code}: ${loaded.error.message}` };
  }
  const template = TEMPLATES.find(({ name }) => name === loaded.design.template);
  const calibrePaths = new Set(
    (template?.variantParams ?? []).map(({ slot, param }) => `assembly.parts.${slot}.params.${param}`),
  );
  const calibreIssue = loaded.issues.find(
    (issue) => issue.path === 'calibre' || (issue.path !== undefined && calibrePaths.has(issue.path)),
  );
  if (calibreIssue) {
    return { message: `design issue (template-choice): ${calibreIssue.message}` };
  }
  return {
    assembly: loaded.design.assembly,
    ...(loaded.design.items === undefined ? {} : { items: loaded.design.items }),
    ...(loaded.design.platform === undefined ? {} : { platform: loaded.design.platform }),
    ...(loaded.design.excludedAttachments === undefined
      ? {}
      : { excludedAttachments: loaded.design.excludedAttachments }),
    warnings: loaded.issues.map((issue) => `design issue (${issue.code}): ${issue.message}`),
    ...(loaded.design.calibre === undefined ? {} : { calibre: loaded.design.calibre }),
    appearance: designAppearance(loaded.design),
  };
};

const readFixtureAssembly = (text: string, raw: unknown): ReadAssemblyResult => {
  const parsed = parseAssemblyJson(text);
  if (!parsed.ok) {
    return { message: `${parsed.error.path}: ${parsed.error.message}` };
  }
  const metadata = generatedAppearance(raw);
  if (!metadata.ok) {
    return { message: metadata.message };
  }
  const calibre = isRecord(raw) ? raw.calibre : undefined;
  if (calibre !== undefined && (typeof calibre !== 'string' || calibre.trim() === '')) {
    return { message: 'calibre: expected a non-empty cartridge id' };
  }
  const appearance = metadata.context ?? FIXTURE_APPEARANCE[parsed.assembly.name];
  if (!appearance) {
    return { message: `no appearance profile for fixture ${JSON.stringify(parsed.assembly.name)}` };
  }
  return {
    assembly: parsed.assembly,
    warnings: [],
    appearance,
    ...(calibre === undefined ? {} : { calibre }),
  };
};

/** A design file has a `format`; anything else is read as a bare assembly (a fixture). */
const readAssembly = (text: string): ReadAssemblyResult => {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (error) {
    return { message: `invalid JSON: ${error instanceof Error ? error.message : String(error)}` };
  }
  return isRecord(raw) && 'format' in raw ? readDesignAssembly(text) : readFixtureAssembly(text, raw);
};

/** The cartridge id a file names, for the caller to read the cartridge by; only the file's own `calibre` names one. */
export const calibreOf = (text: string): string | undefined => {
  try {
    const { calibre } = JSON.parse(text) as { calibre?: unknown };
    return typeof calibre === 'string' && calibre.trim() !== '' ? calibre : undefined;
  } catch {
    return undefined;
  }
};

/**
 * Turns a design or fixture file's text into the `.glb` bytes and the deadvox model entry. A file that names a calibre
 * is exported with the cartridge in `metadata`, which the caller reads (see `calibreOf`): this reads no file.
 */
export const exportFileText = (
  text: string,
  asset: GlbAssetIdentity,
  metadata: GunExportMetadata = {},
  voxel: Partial<VoxelGrains> = {},
): ExportFileResult => {
  const read = readAssembly(text);
  if ('message' in read) {
    return { ok: false, message: read.message };
  }
  if (read.calibre !== undefined && metadata.cartridge !== undefined && metadata.cartridge.id !== read.calibre) {
    return {
      ok: false,
      message: `design calibre ${JSON.stringify(read.calibre)} does not match supplied cartridge ${JSON.stringify(metadata.cartridge.id)}`,
    };
  }
  if (read.calibre !== undefined && metadata.cartridge === undefined) {
    return { ok: false, message: `calibre: no cartridge supplied for ${JSON.stringify(read.calibre)}` };
  }
  const result = exportGunGlb(read.assembly, asset, read.appearance, {
    ...metadata,
    includeAttachmentCompatibility: true,
    ...voxel,
    ...(read.excludedAttachments === undefined ? {} : { excludedAttachments: read.excludedAttachments }),
    ...(read.items === undefined ? {} : { items: read.items }),
    ...(read.platform === undefined ? {} : { platform: read.platform }),
  });
  if (!result.ok) {
    return { ok: false, message: `export refused: ${JSON.stringify(result.error)}` };
  }
  return {
    ok: true,
    glb: result.glb,
    smoothGlb: result.smoothGlb,
    partNodes: result.partNodes,
    modelEntry: result.modelEntry,
    warnings: read.warnings,
  };
};
