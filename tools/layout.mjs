// Where produced files live: built/<packId>/<logical path>, the pack id naming the content pack that declares the
// file (a recipe file, a roster pack in models/export.json, a mob row's `pack` in models/mobs.json or a sound file).
import { readdirSync, readFileSync } from 'node:fs';
import { join, posix, resolve } from 'node:path';
import { isObject } from './facetTerms.mjs';
import { recipePackIds } from './recipes.mjs';
import { inheritTaxonomy } from './taxonomy.mjs';

/**
 * models/mobs.json as written.
 * @typedef {{ taxonomy?: Record<string, unknown> } & Record<string, unknown>} MobDefaults
 * @typedef {{ id?: string, pack: string, glb?: string, body?: string, clips?: string, genome?: string } & MobDefaults} MobSheetRow
 * @typedef {{ areas: Readonly<Record<string, string>> }} MobPaint
 * @typedef {{ defaults?: MobDefaults, paint?: Readonly<Record<string, MobPaint>>, mobs: MobSheetRow[] }} MobSheet
 */

/** @import { Template } from './packages/mobgen/src/core/template.ts' */
/** @import { LookAtProfile } from './packages/mobgen/src/mob/lookAtProfiles.ts' */

/**
 * A mob row with the sheet's defaults applied and its files named. What every row has, of itself or of the defaults,
 * `readMobRows` checks; the rest is a row's own to give, and the bake reads it (tools/mobTemplates.mjs, tools/actorBake.mjs).
 * @typedef {object} MobRowFields
 * @property {string} id
 * @property {string} pack
 * @property {string} glb
 * @property {string} body
 * @property {string} clips
 * @property {string} genome
 * @property {string} template
 * @property {number} seed
 * @property {number} scale
 * @property {number} lod_divisor
 * @property {number} walk_speed
 * @property {number} walkCycles
 * @property {StepTiming} step_timing
 * @property {number} walk_frames
 * @property {number} attack_frames
 * @property {number} crawl_stride
 * @property {string} idle
 * @property {boolean} crawls
 * @property {Record<string, unknown> | undefined} taxonomy
 * @property {string} [title]
 * @property {string} [type]
 * @property {boolean} [baked_clothes] an authored humanoid-family row keeps the shirt, trousers and shoes it paints; any other wears underwear
 * @property {string} [model]
 * @property {Template['params']} [params]
 * @property {Readonly<Record<string, { color: string | Template['materials'][string]['color']; emissive?: number; charged?: boolean }>>} [materials]
 * @property {NonNullable<Template['parts']>} [parts]
 * @property {string} [attack_clip]
 * @property {Readonly<Record<string, string>>} [clip_paths]
 * @property {MobRun} [run]
 * @property {number} [budget_headroom]
 * @property {Partial<Template['budgets']>} [budgets]
 * @property {LookAtProfile} [lookAt]
 * @property {MobPaint} [paint]
 */
/** @typedef {MobRowFields & Record<string, unknown>} MobRow */
/**
 * How a standing gait's loop shares its time between steps: `even` gives every step the same time, `distance` the
 * time its length takes, as the live gait does.
 * @typedef {typeof STEP_TIMINGS[number]} StepTiming
 */
export const STEP_TIMINGS = /** @type {const} */ (['even', 'distance']);
/**
 * @param {unknown} value
 * @returns {value is StepTiming}
 */
export const isStepTiming = (value) => STEP_TIMINGS.some((timing) => timing === value);
/**
 * A standing humanoid's second gait: the pace it runs at and the motion params it runs by in place of its genome's.
 * @typedef {object} MobRun
 * @property {number} speed metres a second
 * @property {Readonly<Record<string, number>>} params
 */

/**
 * A sound row with the files it is baked to under its pack.
 * @typedef {object} SoundRow
 * @property {string} id
 * @property {string} pack
 * @property {{ seeds: number[] } & Record<string, unknown>} row
 * @property {string} data
 * @property {{ seed: number, path: string }[]} variants
 */

const repo = resolve(import.meta.dirname, '..');

/**
 * @param {unknown} packId
 * @returns {asserts packId is string}
 */
function assertPackId(packId) {
  if (typeof packId !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(packId) || packId === '.' || packId === '..') {
    throw new Error(`Invalid pack id: ${packId}`);
  }
}

/**
 * @param {string} packId
 * @param {string} file
 * @returns {string}
 */
export function outputPath(packId, file) {
  assertPackId(packId);
  if (
    !file ||
    file.includes('\\') ||
    posix.isAbsolute(file) ||
    file.split('/').some((segment) => segment === '..' || segment === '.' || segment === '')
  ) {
    throw new Error(`Invalid logical output path: ${file}`);
  }
  return posix.join(packId, file);
}

/** The folder under a pack each recipe tool (tools/recipeTools.mjs) writes its model sidecars to, by tool. */
export const SIDECAR_DIRECTORIES = { gun: 'gungen', thing: 'things' };
// The mob pack's model entries, including the areas each baked body actually draws.
export const MOB_INDEX = 'actors/index.json';

// A model's sidecar at its logical path under its pack, in the folder its tool writes sidecars to; it holds what the
// GLB does not, such as the anchors.
/**
 * @param {string} packId
 * @param {string} directory
 * @param {string} id
 */
export const sidecarFile = (packId, directory, id) => outputPath(packId, `${directory}/${id}.model.json`);

/**
 * @param {string} packId
 * @param {string} id
 */
export const thingEntryFile = (packId, id) => sidecarFile(packId, SIDECAR_DIRECTORIES.thing, id);

// models/export.json: pack id -> the roster ids it declares.
/**
 * @param {string} [root]
 * @returns {{ packId: string, id: string }[]}
 */
export function readRoster(root = repo) {
  /** @type {Record<string, unknown>} */
  const packs = JSON.parse(readFileSync(join(root, 'models/export.json'), 'utf8'));
  return Object.entries(packs).flatMap(([packId, ids]) => {
    if (!Array.isArray(ids) || !ids.every((id) => typeof id === 'string')) {
      throw new Error(`models/export.json: ${packId} must list ids`);
    }
    return ids.map((id) => ({ packId, id }));
  });
}

/**
 * models/mobs.json's rows as written, each with the sheet's defaults and with itself over them.
 * @param {string} root
 */
const mergedMobRows = (root) => {
  /** @type {MobSheet} */
  const sheet = JSON.parse(readFileSync(join(root, 'models/mobs.json'), 'utf8'));
  return sheet.mobs.map((row) => {
    const merged = { ...sheet.defaults, ...row };
    if (merged.paint !== undefined) {
      const name = merged.paint;
      const id = row.id ?? `${row.type}.${row.seed}`;
      if (typeof name !== 'string') throw new Error(`models/mobs.json: ${id} needs a paint map name`);
      if (!sheet.paint || !Object.hasOwn(sheet.paint, name))
        throw new Error(`models/mobs.json: ${id} names missing paint map ${name}`);
      merged.paint = sheet.paint[name];
    }
    return { row, defaults: sheet.defaults, merged };
  });
};

/**
 * A row's run as written, or the refusal of it. Which params a run may set is its body plan's to say (tools/actorClips.mjs).
 * @param {unknown} run
 * @param {(what: string) => Error} refuse
 * @returns {MobRun}
 */
function mobRun(run, refuse) {
  if (!isObject(run)) throw refuse('a run of a speed and params');
  const { speed, params } = run;
  if (typeof speed !== 'number' || !(speed > 0)) throw refuse('a run speed above zero');
  if (!isObject(params) || !Object.values(params).every(Number.isFinite))
    throw refuse('run params mapping a param to a number');
  return { speed, params: /** @type {Readonly<Record<string, number>>} */ (params) };
}

// models/mobs.json's rows with the sheet's defaults applied; a row's taxonomy inherits the defaults' by the taxonomy rule.
/**
 * @param {string} [root]
 * @returns {MobRow[]}
 */
export function readMobRows(root = repo) {
  return mergedMobRows(root).map(({ row, defaults, merged }) => {
    const id = row.id ?? `${row.type}.${row.seed}`;
    const stem = `actors/${id}`;
    /** @param {string} what */
    const refuse = (what) => new Error(`models/mobs.json: ${id} needs ${what}, its own or the defaults'`);
    /** @param {string} field */
    const number = (field) => {
      const value = merged[field];
      if (typeof value !== 'number') throw refuse(`a number ${field}`);
      return value;
    };
    const { template, idle, crawls, paint, step_timing } = merged;
    if (
      paint !== undefined &&
      (typeof paint !== 'object' ||
        paint === null ||
        !('areas' in paint) ||
        typeof paint.areas !== 'object' ||
        paint.areas === null ||
        Array.isArray(paint.areas) ||
        !Object.values(paint.areas).every((area) => typeof area === 'string'))
    )
      throw refuse('a paint.areas map from material to area name');
    if (typeof template !== 'string') throw refuse('a template');
    if (typeof idle !== 'string') throw refuse('an idle');
    if (typeof crawls !== 'boolean') throw refuse('crawls, true or false');
    if (!isStepTiming(step_timing)) throw refuse(`a step_timing of ${STEP_TIMINGS.join(' or ')}`);
    // Each key keeps the place it has in the merged row, so the row reads as it is written.
    return {
      ...merged,
      template,
      idle,
      crawls,
      step_timing,
      ...(merged.paint === undefined ? {} : { paint: /** @type {MobPaint} */ (merged.paint) }),
      ...(merged.run === undefined ? {} : { run: mobRun(merged.run, refuse) }),
      seed: number('seed'),
      scale: number('scale'),
      lod_divisor: number('lod_divisor'),
      walk_speed: number('walk_speed'),
      walkCycles: number('walkCycles'),
      walk_frames: number('walk_frames'),
      attack_frames: number('attack_frames'),
      crawl_stride: number('crawl_stride'),
      id,
      glb: row.glb ?? `assets/models/${stem}.glb`,
      body: row.body ?? `${stem}.body.json`,
      clips: row.clips ?? `${stem}.clips.json`,
      genome: row.genome ?? `${stem}.genome.json`,
      taxonomy: inheritTaxonomy(defaults?.taxonomy, row.taxonomy),
    };
  });
}

// models/sounds/<packId>.jsonnet: each file holds one pack's sound rows, so its name declares the pack, as a recipe
// file's does, and the packs are known without compiling the rows.
export const SOUNDS = 'models/sounds';
/** @param {string} [root] */
export const soundPackIds = (root = repo) =>
  readdirSync(join(root, SOUNDS))
    .filter((name) => name.endsWith('.jsonnet'))
    .sort()
    .map((name) => name.slice(0, -'.jsonnet'.length));

// Pack id -> its compiled rows by id, as written; tools/packages/impact-synth/src/schema.ts validates them.
/**
 * @param {string} [root]
 * @returns {Record<string, Record<string, unknown>>}
 */
export const readSoundPacks = (root = repo) =>
  Object.fromEntries(
    soundPackIds(root).map((pack) => [pack, JSON.parse(readFileSync(join(root, SOUNDS, `${pack}.json`), 'utf8'))]),
  );

/**
 * @param {unknown} row
 * @returns {row is SoundRow['row']}
 */
const hasSeeds = (row) =>
  typeof row === 'object' &&
  row !== null &&
  'seeds' in row &&
  Array.isArray(row.seeds) &&
  row.seeds.every((seed) => typeof seed === 'number');

// Every sound row with the files it is baked to under its pack: the row itself as data, so a tool can render it again,
// and one audio file per seed.
/**
 * @param {string} [root]
 * @returns {SoundRow[]}
 */
export const readSoundRows = (root = repo) =>
  Object.entries(readSoundPacks(root)).flatMap(([pack, rows]) =>
    Object.entries(rows).map(([id, row]) => {
      if (!hasSeeds(row)) throw new Error(`${SOUNDS}/${pack}.json: ${id} must list its seeds`);
      return {
        id,
        pack,
        row,
        data: `sounds/${id}.json`,
        variants: row.seeds.map((seed) => ({ seed, path: `sounds/${id}/${seed}.ogg` })),
      };
    }),
  );

// A model pack's smooth copy ships as a pack of its own beside it, so a consumer that draws only voxels never loads it;
// the why is in docs/decisions/0020-smooth-copy.md.
const SMOOTH = '.smooth';
/** @param {string} packId */
export const smoothPack = (packId) => `${packId}${SMOOTH}`;
// A mob pack's rigged actors ship as a pack of their own beside it, so a consumer that poses actors from their body
// and clips never loads them; the why is in docs/decisions/0025-rigged-actors.md.
const RIGGED = '.rigged';
/** @param {string} packId */
export const riggedPack = (packId) => `${packId}${RIGGED}`;
// The pack a companion pack (a smooth copy or rigged actors) goes with, or undefined for a pack that is not one.
/** @param {string} packId */
export const companionBase = (packId) => {
  const suffix = [SMOOTH, RIGGED].find((end) => packId.endsWith(end));
  return suffix === undefined ? undefined : packId.slice(0, -suffix.length);
};

/**
 * @param {string} [root]
 * @returns {Set<string>}
 */
export function declaredPacks(root = repo) {
  const models = new Set([...recipePackIds(root), ...readRoster(root).map((row) => row.packId)]);
  const mobs = new Set(mergedMobRows(root).map(({ merged }) => merged.pack));
  const declared = new Set([...models, ...mobs, ...soundPackIds(root)]);
  const named = [...declared].filter((pack) => companionBase(pack) !== undefined);
  if (named.length > 0) throw new Error(`a source declares a companion pack's name: ${named.sort().join(' ')}`);
  return new Set([...declared, ...[...models].map(smoothPack), ...[...mobs].map(riggedPack)]);
}

// Every directory directly under built/ must be a declared pack; flat files are not directories.
/**
 * @param {readonly string[]} paths
 * @param {ReadonlySet<string>} declared
 * @returns {string[]}
 */
export function undeclaredDirectories(paths, declared) {
  const directories = new Set(
    paths
      .map((path) => path.split('/'))
      .flatMap(([top, directory, ...rest]) =>
        top === 'built' && directory !== undefined && rest.length > 0 ? [directory] : [],
      ),
  );
  return [...directories]
    .filter((directory) => !declared.has(directory))
    .sort()
    .map((directory) => `built/${directory}`);
}
