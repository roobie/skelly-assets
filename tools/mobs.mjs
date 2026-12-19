// Bakes the rows of models/mobs.json, which the stage list (tools/stages.mjs, `mobs`) walks with the rest of the build.
// Every row is baked as an actor pose: GLB, body, clips and genome files live at their logical paths under the row's pack,
// and the rigged GLB at the GLB's path under the row's rigged pack. A type's severed-part source row also bakes its
// parts (tools/severedParts.mjs), and a run over every row writes their pack's index of them. The cache is
// tools/generation.mjs, DEFAULT_CACHE, unless a build names another; mob entries are in its mob folder.
/** @import { BodyFile } from './actorBake.mjs' */
/** @import { MobRow } from './layout.mjs' */
/** @import { SeveredPlan } from './severedParts.mjs' */
/** @import { CutsByBone, SeveredBake } from './severedPartBake.mjs' */
/** @import { Genome, Template } from './packages/mobgen/src/core/template.ts' */
/** @import { EntryStore } from './packages/thing-export/src/cache.ts' */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { closureCode } from './importClosure.mjs';
import { MOB_INDEX, outputPath, riggedPack } from './layout.mjs';
import { SEVERED_INDEX } from './severedParts.mjs';

const here = import.meta.dirname;
const { templateFor } = await import('./mobTemplates.mjs');
const { codeFingerprint, entryStore } = await import('./packages/thing-export/src/cache.ts');
const { generate, generateValid, realize, realizeLod, strayParams } = await import(
  './packages/mobgen/src/core/generate.ts'
);
const { bakeActor } = await import('./actorBake.mjs');
const { bakeSeveredParts, severedBake } = await import('./severedPartBake.mjs');

// A consumer reads the genome as a draw from the row's ranges, the row's own where it narrows one and its template's
// otherwise, so a genome outside them would misstate the figure.
/**
 * @param {MobRow} row
 * @param {Template} template
 * @param {Genome} genome
 */
const refuseStrayParams = (row, template, genome) => {
  const strays = strayParams(template, genome);
  if (strays.length === 0) return;
  /** @param {unknown} spec */
  const range = (spec) => (spec === undefined ? 'no declared range' : `range ${JSON.stringify(spec)}`);
  throw new Error(
    `${row.id} draws ${strays.map(({ name, value, spec }) => `${name} = ${value} outside ${range(spec)}`).join('; ')}`,
  );
};

// Everything a mob's bake reads, which is also all its entry is keyed by: the bake is handed this value and nothing
// else, so it cannot read what the key lacks.
/** @typedef {{ row: MobRow; severed?: SeveredBake | undefined }} MobInputs */
/**
 * @param {MobRow} row
 * @param {SeveredPlan} [severed]
 * @returns {MobInputs}
 */
export const mobInputs = (row, severed) => ({ row, severed: severed && severedBake(severed) });

// The row's files by role; a row that is its type's severed-part source (tools/severedParts.mjs) also bakes the parts.
/** @param {MobInputs} inputs */
const bakeMob = ({ row, severed }) => {
  const template = templateFor(row);
  const found = generateValid(template, row.seed, { maxAttempts: 1 });
  if (!found) {
    const issues = realize(generate(template, row.seed)).report.issues;
    throw new Error(
      `seed ${row.seed} does not make a valid ${row.template}: ${issues.map((issue) => JSON.stringify(issue)).join('; ')}`,
    );
  }
  // A coarser row bakes the genome it realized, so its recorded genome names the voxel size its figure was built at.
  const { genome, realized } = row.lod_divisor > 0 ? realizeLod(found, 0.5 / row.lod_divisor) : found;
  refuseStrayParams(row, template, genome);
  const actor = bakeActor(row, template, { ...found, genome, realized });
  if (severed === undefined) return actor;
  const { cuts, ...parts } = bakeSeveredParts(severed, row.paint, template, realized);
  return {
    ...actor,
    [CUTS_ROLE]: cuts,
    ...Object.fromEntries(Object.entries(parts).map(([id, glb]) => [partRole(id), glb])),
  };
};

// A mob's files are fixed by its inputs (`MobInputs`) and the code that bakes it (`mobStore`).
const MOB_FILES = /** @type {const} */ (['body', 'clips', 'genome', 'glb']);
// The rigged GLB, at the plain GLB's path in the row's rigged pack.
const RIGGED_ROLE = 'rigged';
/** @param {MobRow} row */
const riggedFile = (row) => outputPath(riggedPack(row.pack), row.glb);
/** @param {string} id */
const partRole = (id) => `severed.${id}`;
// A severed-part source row's parts by bone, which go into their pack's index rather than a file of their own.
const CUTS_ROLE = 'severed';
// Each role with the path its file is written to.
/**
 * @param {MobInputs} inputs
 * @returns {[role: string, file: string][]}
 */
const mobFiles = ({ row, severed }) => [
  ...MOB_FILES.map(/** @returns {[string, string]} */ (role) => [role, outputPath(row.pack, row[role])]),
  [RIGGED_ROLE, riggedFile(row)],
  ...(severed === undefined
    ? []
    : severed.parts.map(
        /** @returns {[string, string]} */ (part) => [partRole(part.id), outputPath(severed.pack, part.path)],
      )),
];
/** @param {MobInputs} inputs */
const mobRoles = (inputs) => [
  ...mobFiles(inputs).map(([role]) => role),
  ...(inputs.severed === undefined ? [] : [CUTS_ROLE]),
];
export const CACHE_FOLDER = 'mob';
// A mob's entry is keyed by the code this module runs to bake it (tools/importClosure.mjs), which holds the generator
// and the templates' data too, since the bake imports them as JSON; it reads nothing else whatever the row.
/** @param {string} cache */
export const mobStore = (cache) =>
  entryStore(cache, CACHE_FOLDER, codeFingerprint(here, closureCode(here, [import.meta.filename])));

/**
 * The row's files as the store keeps them, baked and kept when it holds none.
 * @param {EntryStore} store
 * @param {MobInputs} inputs
 */
export const storedMob = (store, inputs) => store.entry(mobRoles(inputs), inputs, () => bakeMob(inputs));

/**
 * @param {string} out
 * @param {string} file
 * @param {string | Uint8Array} bytes
 */
const writeOut = (out, file, bytes) => {
  const path = join(out, file);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, bytes);
};

// The JSON of a file this module's own bake wrote, read as the shape its writer gives it.
/**
 * @param {string | Uint8Array} file
 * @returns {BodyFile} the body file, of which only `paintable` is read
 */
const bakedBody = (file) => JSON.parse(String(file));
/**
 * @param {string | Uint8Array} file
 * @returns {CutsByBone}
 */
const bakedCuts = (file) => JSON.parse(String(file));

// Bakes the row, or takes its files from the store, and writes each where its row field, or its severed-part plan,
// places it; returns the files written as <pack>/<logical path>, the store entry when there is one, and by bone the
// parts the row is cut into.
/**
 * @param {MobRow} row
 * @param {string} out
 * @param {EntryStore} [store]
 * @param {SeveredPlan} [severed]
 */
export function exportMob(row, out, store, severed) {
  const inputs = mobInputs(row, severed);
  const stored = store && storedMob(store, inputs);
  /** @type {Readonly<Record<string, string | Uint8Array>>} */
  const files = stored ? stored.files : bakeMob(inputs);
  /** @param {string} role */
  const fileOf = (role) => {
    const file = files[role];
    if (file === undefined) throw new Error(`${row.id} was baked without its ${role} file`);
    return file;
  };
  const written = mobFiles(inputs);
  for (const [role, file] of written) writeOut(out, file, fileOf(role));
  const { paintable } = bakedBody(fileOf('body'));
  return {
    files: written.map(([, file]) => file),
    model: {
      id: row.id,
      file: row.glb,
      body: row.body,
      ...(paintable?.length ? { paintable } : {}),
    },
    entry: stored && { key: stored.key, reused: stored.reused },
    cuts: severed && bakedCuts(fileOf(CUTS_ROLE)),
  };
}

/** @typedef {{ id: string; file: string; body: string; paintable?: readonly string[] }} MobIndexModel */

// Like thing indexes, entries list only the areas the exported model draws, not all areas its source map admits.
/** @param {ReadonlyMap<string, readonly MobIndexModel[]>} modelsByPack
 * @returns {[file: string, json: string][]}
 */
export function mobIndexFiles(modelsByPack) {
  return [...modelsByPack]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([pack, models]) => [
      outputPath(pack, MOB_INDEX),
      JSON.stringify([...models].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))),
    ]);
}

// The severed parts index of every plan's pack, from each plan's parts by bone, by mob type.
/**
 * @param {Iterable<Pick<SeveredPlan, 'mob' | 'pack'>>} plans
 * @param {ReadonlyMap<string, unknown>} cutsByMob
 * @returns {[file: string, json: string][]}
 */
export function severedIndexFiles(plans, cutsByMob) {
  /** @type {Map<string, Record<string, unknown>>} */
  const packs = new Map();
  for (const { mob, pack } of [...plans].sort((a, b) => (a.mob < b.mob ? -1 : 1))) {
    const index = packs.get(pack) ?? {};
    packs.set(pack, index);
    index[mob] = cutsByMob.get(mob);
  }
  return [...packs].map(([pack, index]) => [outputPath(pack, SEVERED_INDEX), JSON.stringify(index)]);
}

/**
 * @param {number} reused
 * @param {number} total
 */
export const mobCacheReport = (reused, total) => `mob cache: ${reused} mob(s) reused, ${total - reused} baked`;

/**
 * Bakes each row, or takes its files from the store, and writes them under `out`, one row at a time so that only a row's
 * files are in memory. A row that fails is logged and left out, and the run goes on. With `indexes`, and every row built,
 * the packs' mob indexes and severed-part indexes are written too: an index of some rows would hide the others.
 * @param {readonly MobRow[]} rows
 * @param {{ out: string; store: EntryStore; plans: ReadonlyMap<string, SeveredPlan>; indexes: boolean; log: (line: string) => void }} options
 * @returns {{ files: string[]; used: Set<string>; reused: number; failed: boolean }} The files written as <pack>/<logical
 *   path>, the store keys the rows used, how many were reused from it, and whether any row failed.
 */
export function exportMobs(rows, { out, store, plans, indexes, log }) {
  /** @type {string[]} */
  const files = [];
  /** @type {Set<string>} */
  const used = new Set();
  let reused = 0;
  let failed = false;
  /** @type {Map<string, unknown>} */
  const cutsByMob = new Map();
  /** @type {Map<string, MobIndexModel[]>} */
  const modelsByPack = new Map();
  for (const row of rows) {
    try {
      const plan = plans.get(row.id);
      const { entry, cuts, model, files: written } = exportMob(row, out, store, plan);
      files.push(...written);
      modelsByPack.set(row.pack, [...(modelsByPack.get(row.pack) ?? []), model]);
      if (plan && cuts) cutsByMob.set(plan.mob, cuts);
      if (entry) used.add(entry.key);
      if (entry?.reused) reused += 1;
    } catch (error) {
      log(`EXPORT FAILED ${row.id}: ${error instanceof Error ? error.message : String(error)}`);
      failed = true;
    }
  }
  if (indexes && !failed) {
    for (const [file, json] of [...mobIndexFiles(modelsByPack), ...severedIndexFiles(plans.values(), cutsByMob)]) {
      writeOut(out, file, json);
      files.push(file);
    }
  }
  return { files, used, reused, failed };
}
