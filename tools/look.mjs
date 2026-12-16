// What the review tools (model-sheet.mjs, vehicle-gallery.mjs) decide without a browser: which manifest entries to
// draw, which built files a picture is drawn from, and which pictures those files have since changed under. A
// manifest here may also list, under `assemblies`, the kit assemblies the showcase can place from the tree
// (site/build.mjs), so a look draws them like vehicles, and under `worn` the sites that dress each wearable on the doll
// (tools/dress.mjs), so a wearable's picture changes with the doll and its pieces.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/** @import { Vec3 } from './packages/construct/src/foundation/math.ts' */

// The review tools' default folder, git-ignored, so a look never leaves tracked changes.
export const LOOK_DIR = 'look/sheet';

/** @typedef {{ pack: string; path: string }} BuiltFile A file of the built tree: its pack and logical path. */
/** @typedef {BuiltFile & { id: string; smooth?: BuiltFile | undefined }} LookModel */
/** @typedef {{ id: string; sites: readonly { model: string }[] }} LookAssembly */
/**
 * What of a built manifest the review tools read.
 * @typedef {object} LookManifest
 * @property {readonly LookModel[]} models
 * @property {readonly (BuiltFile & { id: string })[]} vehicles
 * @property {readonly LookAssembly[]} [assemblies]
 * @property {Readonly<Record<string, readonly { model: string }[]>>} [worn]
 */
/**
 * A look's options: the views drawn, the stop parts are drawn at, the smooth copy and the sites kept.
 * @typedef {{ views?: string; sites?: readonly string[]; stop?: string | null; smooth?: boolean }} LookOptions
 */
/**
 * A first-person view: its name, the eye and the direction it looks along in the model frame, its vertical field of
 * view in degrees, the sites kept and the smooth copy.
 * @typedef {{ name: string; eye: Vec3; toward: Vec3; fov: number; sites?: readonly string[]; smooth?: boolean }} EyeLook
 */
/** @typedef {{ id: string; look?: string; digest?: string | undefined; error?: unknown }} SheetRow A row of the sheet. */

/** @param {LookManifest} manifest */
const vehicleById = (manifest) => new Map(manifest.vehicles.map((vehicle) => [vehicle.id, vehicle]));
/** @param {LookManifest} manifest */
const glbById = (manifest) =>
  new Map(manifest.models.filter(({ path }) => path.endsWith('.glb')).map((model) => [model.id, model]));
/** @param {LookManifest} manifest */
const assemblyById = (manifest) => new Map((manifest.assemblies ?? []).map((assembly) => [assembly.id, assembly]));
/** @param {LookManifest} manifest */
const wornById = (manifest) => new Map(Object.entries(manifest.worn ?? {}));

// The ids to draw: those named, every vehicle with `vehicles`, every assembly with `assemblies`, or everything when
// none is given.
/**
 * @param {LookManifest} manifest
 * @param {{ ids?: readonly string[]; vehicles?: boolean; assemblies?: boolean }} [options]
 * @returns {string[]}
 */
export function lookIds(manifest, { ids = [], vehicles = false, assemblies = false } = {}) {
  const vehicleIds = [...vehicleById(manifest).keys()];
  const assemblyIds = [...assemblyById(manifest).keys()];
  const known = new Set([...glbById(manifest).keys(), ...vehicleIds, ...assemblyIds]);
  const unknown = ids.filter((id) => !known.has(id));
  if (unknown.length > 0) throw new Error(`no model, vehicle or assembly of the built tree: ${unknown.join(' ')}`);
  const all = [...(vehicles ? vehicleIds : []), ...(assemblies ? assemblyIds : [])];
  return [...new Set([...ids, ...(ids.length > 0 || vehicles || assemblies ? all : known)])].sort();
}

/** @param {BuiltFile} file */
const fileOf = ({ pack, path }) => `${pack}/${path}`;

// The built files a picture of `id` is drawn from, under the built tree: a model's GLB, a vehicle's placements and the
// GLB of every part they place, or the GLB of every part of an assembly; a wearable's adds every model it is worn with,
// in both forms, since its picture shows the dressed doll smooth too whatever the look.
/**
 * @param {string} built
 * @param {LookManifest} manifest
 * @param {string} id
 * @returns {string[]}
 */
export function lookSources(built, manifest, id) {
  const models = glbById(manifest);
  /** @param {string} model */
  const modelOf = (model) => {
    const found = models.get(model);
    if (found === undefined) throw new Error(`no model ${model} in the built tree`);
    return found;
  };
  /** @param {readonly string[]} parts */
  const partFiles = (parts) => [...new Set(parts.map((part) => fileOf(modelOf(part))))];
  /** @param {LookModel} model */
  const bothForms = (model) => [fileOf(model), ...(model.smooth ? [fileOf(model.smooth)] : [])];
  const assembly = assemblyById(manifest).get(id);
  if (assembly) return partFiles(assembly.sites.map(({ model }) => model));
  const vehicle = vehicleById(manifest).get(id);
  if (!vehicle)
    return [
      ...new Set([
        fileOf(modelOf(id)),
        ...(wornById(manifest).get(id) ?? []).flatMap(({ model }) => bothForms(modelOf(model))),
      ]),
    ];
  const placements = fileOf(vehicle);
  /** @type {{ sites: readonly { part: string }[] }} */
  const { sites } = JSON.parse(readFileSync(join(built, placements), 'utf8'));
  return [placements, ...partFiles(sites.map(({ part }) => part))];
}

// A digest of everything a picture of `id` shows: its built files and the manifest entries that steer the drawing,
// such as a printed label, where an assembly sites its parts or where the doll wears a wearable. Undefined when the
// tree no longer holds it or one of its files.
/**
 * @param {string} built
 * @param {LookManifest} manifest
 * @param {string} id
 * @returns {string | undefined}
 */
export function lookDigest(built, manifest, id) {
  const entries = [...glbById(manifest).values(), ...manifest.vehicles, ...assemblyById(manifest).values()].filter(
    (entry) => entry.id === id,
  );
  if (entries.length === 0) return undefined;
  /** @type {string[]} */
  let files;
  try {
    files = lookSources(built, manifest, id);
  } catch {
    return undefined;
  }
  if (files.some((file) => !existsSync(join(built, file)))) return undefined;
  const hash = createHash('sha256').update(JSON.stringify([entries, wornById(manifest).get(id) ?? null]));
  for (const file of files) hash.update(file).update(readFileSync(join(built, file)));
  return hash.digest('hex');
}

// A look's options as the sheet prints and keys them: its view set, the stop it draws parts at, whether it draws the
// smooth copy, and the sites it keeps (site/lookOptions.mjs).
/**
 * @param {LookOptions} [options]
 * @returns {string}
 */
export const lookName = ({ views = 'review', sites = [], stop = null, smooth = false } = {}) =>
  [
    `${views} views`,
    ...(stop === null ? [] : [`at ${stop}`]),
    ...(smooth ? ['smooth'] : []),
    ...(sites.length > 0 ? [`sites ${sites.join(', ')}`] : []),
  ].join(', ');

// The sheet's rows after a look named `look` (lookName): each row drawn now replaces its earlier one, so a few redrawn
// entries still show beside the rest of a batch, and a row whose entry the tree no longer holds is dropped. A sheet
// shows one look, so rows drawn with other options are dropped too.
/**
 * @template {SheetRow} Row
 * @param {readonly Row[]} previous
 * @param {readonly Row[]} drawn
 * @param {ReadonlySet<string>} known
 * @param {string} [look]
 * @returns {Row[]}
 */
export function mergeRows(previous, drawn, known, look = lookName()) {
  const byId = new Map(
    previous.filter((row) => known.has(row.id) && (row.look ?? lookName()) === look).map((row) => [row.id, row]),
  );
  for (const row of drawn) byId.set(row.id, row);
  return [...byId.values()].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

// The ids whose picture no longer shows the built tree: a row drawn from files that have changed since, or that the
// tree no longer holds. A row that failed to draw has no picture to be stale.
/**
 * @param {readonly SheetRow[]} rows
 * @param {(id: string) => string | undefined} digestOf
 * @returns {string[]}
 */
export const staleIds = (rows, digestOf) =>
  rows.filter((row) => row.error === undefined && digestOf(row.id) !== row.digest).map(({ id }) => id);
