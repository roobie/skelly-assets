/** @import { MobRow, SoundRow } from './layout.mjs' */
/** @import { Manifest as ManifestOf } from './packages/thing-core/src/manifestSchema.ts' */
// manifest.json lists what a consumer needs to find, load and credit every produced file; its shape and what each field
// means are `ManifestSchema` (tools/packages/thing-core/src/manifestSchema.ts). tools/build.mjs writes it and
// tools/check-built.mjs holds every fresh build to that schema.
// Credits come from REUSE.toml: the last annotation whose path matches the file names its author and licence.
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { outputPath, riggedPack, undeclaredDirectories } from './layout.mjs';
import { SURFACE_CONTRACT } from './packages/surfaces/src/contract.ts';
import { MANIFEST_FORMAT_VERSION } from './packages/thing-core/src/manifestFormat.ts';
import { manifestTaxonomy } from './taxonomy.mjs';

/** @typedef {{ path: string[]; 'SPDX-FileCopyrightText': string; 'SPDX-License-Identifier': string }} Annotation */
/** @typedef {(path: string) => { author: string; licence: string }} Credit A repo path's author and licence. */
/** @typedef {ManifestOf} Manifest A manifest as the build writes it and a consumer reads it. */
/**
 * A model as the manifest lists it; paths are logical under the pack.
 * @typedef {Manifest['models'][number]} ManifestModel
 */
/**
 * A model as a producer hands it to the manifest: the entry without the credits its path earns and with its taxonomy
 * as authored, which `manifestTaxonomy` writes as the entry's category, tags and keywords.
 * @typedef {Omit<ManifestModel, 'credits' | 'category' | 'tags' | 'keywords' | 'title'> &
 *   { title?: unknown; taxonomy?: unknown }} ManifestModelInput
 */
/**
 * A severed-part plan (tools/severedParts.mjs).
 * @typedef {object} SeveredPlan
 * @property {string} mob
 * @property {string} pack
 * @property {string} index
 * @property {readonly {
 *   bone: string;
 *   without: readonly string[];
 *   id: string;
 *   title: string;
 *   path: string;
 *   taxonomy: unknown;
 * }[]} parts
 */
/** @typedef {ReturnType<typeof soundManifest>[number]} ManifestSound */
/**
 * @typedef {Omit<Manifest['vehicles'][number], 'credits' | 'title' | 'tags'> &
 *   { title: unknown; tags: unknown }} ManifestVehicle
 */
/** @typedef {Manifest['motions'][number]} ManifestMotion */
/** @typedef {Manifest['dolls'][number]} ManifestDoll */
/** @typedef {NonNullable<Manifest['buildingKits']>[number]} ManifestBuildingKit */
/**
 * What of a manifest its file list and the tree check read.
 * @typedef {object} ManifestFiles
 * @property {Readonly<Record<string, { files: readonly string[] }>>} packs
 * @property {readonly ({ pack: string } & { [role in CompanionRole]?: { pack: string } | undefined })[]} models
 * @property {readonly { pack: string }[]} sounds
 */

const repo = resolve(import.meta.dirname, '..');
export const MANIFEST = 'manifest.json';
export const MANIFEST_SCHEMA = 'manifest.schema.json';
/**
 * The files that sit flat beside the packs in a built tree: the manifest, and the schema that checks it. A release
 * holds more: renames.json and finishes.json, which tools/pack-release.mjs derives from the manifest, and on a tag
 * model-history.json (.github/workflows/assets.yml, `release`).
 */
export const FLAT_FILES = [MANIFEST, MANIFEST_SCHEMA];
export const RENAMES = 'models/renames.json';
const ANNOTATION_KEYS = /** @type {const} */ (['path', 'SPDX-FileCopyrightText', 'SPDX-License-Identifier']);

/**
 * REUSE's path globs: `**` crosses directories, `*` and `?` do not.
 * @param {string} glob
 */
const globPattern = (glob) =>
  new RegExp(
    `^${glob
      .split(/(\*\*|\*|\?)/)
      .map((piece) => {
        if (piece === '**') return '.*';
        if (piece === '*') return '[^/]*';
        if (piece === '?') return '[^/]';
        return piece.replace(/[.+^${}()|[\]\\]/g, '\\$&');
      })
      .join('')}$`,
  );

const STRING = /^"((?:[^"\\]|\\.)*)"$/;
/**
 * @param {string} text
 * @param {string} where
 * @returns {string}
 */
const unquote = (text, where) => {
  const match = STRING.exec(text);
  if (!match) throw new Error(`REUSE.toml ${where}: expected a string, read ${text}`);
  return JSON.parse(`"${match[1]}"`);
};
/**
 * @param {string} text
 * @param {string} where
 */
const stringList = (text, where) => {
  if (!text.startsWith('[') || !text.endsWith(']')) throw new Error(`REUSE.toml ${where}: expected a list of strings`);
  return text
    .slice(1, -1)
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
    .map((item) => unquote(item, where));
};

/**
 * An annotation that holds every key, or a thrown error naming the first it lacks.
 * @param {Partial<Annotation>} annotation
 * @returns {Annotation}
 */
function completeAnnotation(annotation) {
  const { path, 'SPDX-FileCopyrightText': author, 'SPDX-License-Identifier': licence } = annotation;
  const missing = ANNOTATION_KEYS.find((key) => !Object.hasOwn(annotation, key));
  if (missing !== undefined || path === undefined || author === undefined || licence === undefined)
    throw new Error(`REUSE.toml: an annotation has no ${missing}`);
  return { ...annotation, path, 'SPDX-FileCopyrightText': author, 'SPDX-License-Identifier': licence };
}

// The annotations of REUSE.toml, read strictly: a line the reader does not know is an error, never skipped.
export function readAnnotations(root = repo) {
  /** @type {Partial<Annotation>[]} */
  const annotations = [];
  /** @type {Partial<Annotation> | undefined} */
  let current;
  readFileSync(join(root, 'REUSE.toml'), 'utf8')
    .split('\n')
    .forEach((raw, index) => {
      const line = raw.trim();
      const where = `line ${index + 1}`;
      if (line === '' || line.startsWith('#')) return;
      if (line === '[[annotations]]') {
        current = {};
        annotations.push(current);
        return;
      }
      const [, key, value] = /^([A-Za-z][A-Za-z0-9_-]*)\s*=\s*(.+)$/.exec(line) ?? [];
      if (key === undefined || value === undefined) throw new Error(`REUSE.toml ${where}: unknown line ${line}`);
      if (current === undefined) {
        if (key !== 'version' || value !== '1')
          throw new Error(`REUSE.toml ${where}: only version = 1 precedes the annotations`);
        return;
      }
      if (Object.hasOwn(current, key)) throw new Error(`REUSE.toml ${where}: ${key} given twice`);
      if (key === 'path') current.path = value.startsWith('[') ? stringList(value, where) : [unquote(value, where)];
      else if (key === 'SPDX-FileCopyrightText' || key === 'SPDX-License-Identifier')
        current[key] = unquote(value, where);
      else throw new Error(`REUSE.toml ${where}: unknown key ${key}`);
    });
  return annotations.map(completeAnnotation).map((annotation) => ({
    ...annotation,
    patterns: annotation.path.map(globPattern),
  }));
}

/**
 * path (relative to the repo) -> { author, licence } of the last annotation that matches it.
 * @returns {Credit}
 */
export function readCredits(root = repo) {
  const annotations = readAnnotations(root);
  return (path) => {
    const annotation = annotations.findLast(({ patterns }) => patterns.some((pattern) => pattern.test(path)));
    if (!annotation) throw new Error(`no REUSE.toml annotation covers ${path}`);
    return { author: annotation['SPDX-FileCopyrightText'], licence: annotation['SPDX-License-Identifier'] };
  };
}

/**
 * Retired model id -> the current id that replaces it.
 * @returns {Readonly<Record<string, string>>}
 */
export const readRenames = (root = repo) => JSON.parse(readFileSync(join(root, RENAMES), 'utf8'));

/**
 * A consumer moving its pin over several releases maps each id it holds with one lookup, so every target is a current
 * id; a retired id that named a model again would make that lookup ambiguous.
 * @param {Readonly<Record<string, string>>} renames
 * @param {readonly { id: string }[]} models
 */
function renameProblems(renames, models) {
  const current = new Set(models.map(({ id }) => id));
  return Object.entries(renames).flatMap(([from, to]) => [
    ...(current.has(from) ? [`${from} is retired, yet names a current model`] : []),
    ...(current.has(to) ? [] : [`${from} is renamed to ${to}, which is not a current model`]),
  ]);
}

// Every mob row is an actor model with a body, pose clips and the genome it was built from, and its rigged GLB at the
// GLB's path in the row's rigged pack. Every severed-part plan (tools/severedParts.mjs) adds a model per part, which names
// the mob type and bone it is cut at and the cut points below already gone. The files are the bake's to name
// (tools/mobs.mjs, exportMobs).
/**
 * @param {readonly Pick<MobRow, 'id' | 'title' | 'pack' | 'glb' | 'clips' | 'body' | 'genome'>[]} rows
 * @param {readonly SeveredPlan[]} [severed]
 */
export function mobManifest(rows, severed = []) {
  /** @type {ManifestModelInput[]} */
  const models = [];
  for (const row of rows) {
    models.push({
      id: row.id,
      title: row.title,
      kind: 'mob',
      pack: row.pack,
      path: row.glb,
      clips: row.clips,
      body: row.body,
      genome: row.genome,
      rigged: { pack: riggedPack(row.pack), path: row.glb },
    });
  }
  for (const { mob, pack, index, parts } of severed) {
    for (const { bone, without, id, title, path, taxonomy } of parts) {
      models.push({ id, title, kind: 'severed-part', pack, path, taxonomy, cut: { mob, bone, without, index } });
    }
  }
  return models;
}

/**
 * The id of the object or surface a sound row is the sound of, or a thrown error naming the row.
 * @param {SoundRow} sound
 * @param {'object' | 'surface'} field
 */
function soundPartId(sound, field) {
  const value = sound.row[field];
  const id = typeof value === 'object' && value !== null && 'id' in value ? value.id : undefined;
  if (typeof id !== 'string') throw new Error(`sound ${sound.id}: its row's ${field} has no id`);
  return id;
}

/**
 * Every sound row is its row as data and one audio file per seed, all baked at the one sample rate; the files are the
 * bake's to name (tools/sounds.mjs, bakeSounds).
 * @param {readonly SoundRow[]} rows
 * @param {number} sampleRate
 */
export function soundManifest(rows, sampleRate) {
  return rows.map((sound) => ({
    id: sound.id,
    pack: sound.pack,
    object: soundPartId(sound, 'object'),
    surface: soundPartId(sound, 'surface'),
    sampleRate,
    row: sound.data,
    variants: sound.variants,
  }));
}

/**
 * @param {string} a
 * @param {string} b
 */
const byText = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const MODEL_FILES = /** @type {const} */ (['clips', 'body', 'genome']);
// A model's other forms, each in a pack of its own: the smooth copy and the rigged GLB.
const COMPANIONS = /** @type {const} */ (['smooth', 'rigged']);
/** @typedef {typeof COMPANIONS[number]} CompanionRole */

/**
 * @param {object} manifest
 * @param {readonly ManifestModelInput[]} manifest.models
 * @param {readonly ManifestBuildingKit[]} [manifest.buildingKits] each kit a building module names
 * @param {readonly ManifestVehicle[]} [manifest.vehicles] each vehicle's placements
 * @param {readonly ManifestDoll[]} [manifest.dolls] each doll and its rig file
 * @param {readonly ManifestMotion[]} [manifest.motions] each baked clip set
 * @param {readonly ManifestSound[]} [manifest.sounds] as soundManifest gives them
 * @param {Readonly<Record<string, readonly string[]>>} [manifest.dependsOn] pack -> the packs it depends on
 * @param {readonly string[]} manifest.files every produced file as <pack>/<logical path>
 * @param {Credit} manifest.credit
 * @param {Readonly<Record<string, string>>} [manifest.renames] retired id -> current id
 * @param {Readonly<Record<string, unknown>>} [manifest.finishes] finish id -> its glTF material
 */
export function buildManifest({
  models,
  buildingKits = [],
  vehicles = [],
  dolls = [],
  motions = [],
  sounds = [],
  dependsOn = {},
  files,
  credit,
  renames = {},
  finishes = {},
}) {
  /** @type {Record<string, { dependsOn: readonly string[]; files: string[] }>} */
  const packs = {};
  for (const file of [...new Set(files)].sort(byText)) {
    const [pack = '', ...rest] = file.split('/');
    outputPath(pack, rest.join('/'));
    packs[pack] ??= { dependsOn: (Object.hasOwn(dependsOn, pack) ? dependsOn[pack] : undefined) ?? [], files: [] };
    packs[pack].files.push(rest.join('/'));
  }
  for (const [pack, { dependsOn: targets }] of Object.entries(packs)) {
    for (const target of targets)
      if (!Object.hasOwn(packs, target)) throw new Error(`${pack}: depends on ${target}, which the tree does not hold`);
  }
  const known = new Set(files);
  const kits = new Map();
  for (const kit of buildingKits) {
    const key = `${kit.id}@${kit.revision}`;
    if (kits.has(key)) throw new Error(`duplicate building kit ${key}`);
    if (!known.has(outputPath(kit.pack, kit.path))) throw new Error(`building kit ${key}: not a produced file`);
    kits.set(key, kit);
  }
  const ids = new Set();
  const entries = [...models]
    .sort((a, b) => byText(a.pack, b.pack) || byText(a.id, b.id))
    .map((model) => {
      const file = outputPath(model.pack, model.path);
      if (!known.has(file)) throw new Error(`${model.id}: ${file} is not a produced file`);
      for (const role of MODEL_FILES) {
        const path = model[role];
        if (path !== undefined && !known.has(outputPath(model.pack, path)))
          throw new Error(`${model.id}: its ${role} is not a produced file`);
      }
      if (model.cut !== undefined && !known.has(outputPath(model.pack, model.cut.index)))
        throw new Error(`${model.id}: its severed index is not a produced file`);
      for (const role of COMPANIONS) {
        const companion = model[role];
        if (companion !== undefined && !known.has(outputPath(companion.pack, companion.path)))
          throw new Error(`${model.id}: its ${role} file is not a produced file`);
      }
      if (model.building !== undefined) {
        if (!known.has(outputPath(model.pack, model.building.path)))
          throw new Error(`${model.id}: building sidecar is not a produced file`);
        const { id, revision } = model.building.kit;
        const kit = kits.get(`${id}@${revision}`);
        if (!kit || kit.pack !== model.pack) throw new Error(`${model.id}: unknown building kit ${id}@${revision}`);
      }
      const key = `${model.pack}/${model.id}`;
      if (ids.has(key)) throw new Error(`${model.id}: two models of one id in ${model.pack}`);
      ids.add(key);
      return {
        id: model.id,
        title: model.title,
        kind: model.kind,
        pack: model.pack,
        path: model.path,
        ...(model.smooth === undefined ? {} : { smooth: { pack: model.smooth.pack, path: model.smooth.path } }),
        ...(model.rigged === undefined ? {} : { rigged: { pack: model.rigged.pack, path: model.rigged.path } }),
        ...manifestTaxonomy(model.taxonomy),
        ...(model.nodes === undefined ? {} : { nodes: [...model.nodes] }),
        ...(model.building === undefined ? {} : { building: model.building }),
        ...(model.label === undefined ? {} : { label: model.label }),
        ...(model.wornOn === undefined ? {} : { wornOn: { ...model.wornOn } }),
        ...(model.covers === undefined ? {} : { covers: [...model.covers] }),
        ...(model.soleLift === undefined ? {} : { soleLift: model.soleLift }),
        ...(model.massKg === undefined
          ? {}
          : { massKg: model.massKg, ...(model.volumeM3 === undefined ? {} : { volumeM3: model.volumeM3 }) }),
        ...(model.clips === undefined ? {} : { clips: model.clips }),
        ...(model.body === undefined ? {} : { body: model.body }),
        ...(model.genome === undefined ? {} : { genome: model.genome }),
        ...(model.cut === undefined ? {} : { cut: { ...model.cut } }),
        credits: credit(`built/${file}`),
      };
    });
  const vehicleIds = new Set();
  const vehicleEntries = [...vehicles]
    .sort((a, b) => byText(a.id, b.id))
    .map(({ id, title, pack, path, tags }) => {
      const file = outputPath(pack, path);
      if (!known.has(file)) throw new Error(`vehicle ${id}: ${file} is not a produced file`);
      if (vehicleIds.has(id)) throw new Error(`vehicle ${id}: placed twice`);
      vehicleIds.add(id);
      return { id, title, pack, path, ...manifestTaxonomy({ tags }), credits: credit(`built/${file}`) };
    });
  const dollEntries = [...dolls]
    .sort((a, b) => byText(a.id, b.id))
    .map(({ id, pack, rig, models: parts }) => {
      if (!known.has(outputPath(pack, rig)))
        throw new Error(`doll ${id}: ${outputPath(pack, rig)} is not a produced file`);
      return { id, pack, rig, models: parts };
    });
  const motionEntries = [...motions]
    .sort((a, b) => byText(a.id, b.id))
    .map(({ id, pack, path, rig }) => {
      for (const file of [path, rig])
        if (!known.has(outputPath(pack, file)))
          throw new Error(`motions ${id}: ${outputPath(pack, file)} is not a produced file`);
      return { id, pack, path, rig };
    });
  const soundIds = new Set();
  const soundEntries = [...sounds]
    .sort((a, b) => byText(a.pack, b.pack) || byText(a.id, b.id))
    .map((sound) => {
      const paths = [sound.row, ...sound.variants.map(({ path }) => path)];
      for (const path of paths)
        if (!known.has(outputPath(sound.pack, path)))
          throw new Error(`sound ${sound.id}: ${outputPath(sound.pack, path)} is not a produced file`);
      if (soundIds.has(`${sound.pack}/${sound.id}`))
        throw new Error(`sound ${sound.id}: two sounds of one id in ${sound.pack}`);
      soundIds.add(`${sound.pack}/${sound.id}`);
      return { ...sound, credits: credit(`built/${outputPath(sound.pack, sound.row)}`) };
    });
  const stale = renameProblems(renames, models);
  if (stale.length) throw new Error(`${RENAMES}: ${stale.join('; ')}`);
  return {
    formatVersion: MANIFEST_FORMAT_VERSION,
    packs: Object.fromEntries(Object.entries(packs).sort(([a], [b]) => byText(a, b))),
    models: entries,
    ...(buildingKits.length === 0
      ? {}
      : { buildingKits: [...buildingKits].sort((a, b) => byText(a.id, b.id) || a.revision - b.revision) }),
    vehicles: vehicleEntries,
    dolls: dollEntries,
    motions: motionEntries,
    sounds: soundEntries,
    renames: Object.fromEntries(Object.entries(renames).sort(([a], [b]) => byText(a, b))),
    finishes: Object.fromEntries(Object.entries(finishes).sort(([a], [b]) => byText(a, b))),
    surfaceContract: SURFACE_CONTRACT,
  };
}

/** @param {object} manifest */
export const manifestJson = (manifest) => `${JSON.stringify(manifest, null, 2)}\n`;

/**
 * Every file a manifest names, as a repo path under built/, the manifest itself included.
 * @param {ManifestFiles} manifest
 */
export function manifestFiles(manifest) {
  return new Set([
    `built/${MANIFEST}`,
    ...Object.entries(manifest.packs).flatMap(([pack, { files }]) =>
      files.map((file) => `built/${outputPath(pack, file)}`),
    ),
  ]);
}

// How a fresh tree departs from its manifest and the declared packs (layout.mjs, declaredPacks): nothing flat but the
// manifest and its schema, the manifest names exactly the produced files besides its schema, every directory is a
// declared pack, and every declared pack has a model or a sound, so a pack whose rows the production build skips is
// caught. files: the tree's files under built/.
/**
 * @param {object} tree
 * @param {readonly string[]} tree.files
 * @param {ManifestFiles} tree.manifest
 * @param {ReadonlySet<string>} tree.declared
 */
export function treeDifferences({ files, manifest, declared }) {
  const produced = new Set(files);
  const named = manifestFiles(manifest);
  const modelled = new Set([
    ...[...manifest.models, ...manifest.sounds].map((entry) => entry.pack),
    ...manifest.models.flatMap((entry) => COMPANIONS.flatMap((role) => entry[role]?.pack ?? [])),
  ]);
  const flat = new Set(FLAT_FILES.map((file) => `built/${file}`));
  return [
    ...files
      .filter((file) => file.split('/').length === 2 && !flat.has(file))
      .map((file) => `flat under built/: ${file}`),
    ...files
      .filter((file) => !named.has(file) && !flat.has(file))
      .map((file) => `produced, not in the manifest: ${file}`),
    ...[...named].filter((file) => !produced.has(file)).map((file) => `in the manifest, not produced: ${file}`),
    ...[...flat]
      .filter((file) => !named.has(file) && !produced.has(file))
      .map((file) => `flat file not produced: ${file}`),
    ...undeclaredDirectories(files, declared).map((directory) => `undeclared directory: ${directory}`),
    ...[...declared]
      .filter((pack) => !modelled.has(pack))
      .map((pack) => `declared pack without a model or sound: ${pack}`),
  ].sort(byText);
}
