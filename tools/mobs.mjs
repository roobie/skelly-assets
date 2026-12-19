// Usage: node tools/mobs.mjs [--out dir] [--cache dir | --no-cache] [mobId ...], or node tools/mobs.mjs --shard i/n
// [--cache dir] to only fill the cache with one shard of the mob rows. With no ids it builds every models/mobs.json row.
// Every row is baked as an actor pose: GLB, body, clips and genome files live at their logical paths under the row's pack,
// and the rigged GLB at the GLB's path under the row's rigged pack. A type's severed-part source row also bakes its
// parts (tools/severedParts.mjs), and a run over every row writes their pack's index of them. The cache is
// tools/generation.mjs, DEFAULT_CACHE, unless --cache names another; mob entries are in its mob folder.
/** @import { BodyFile } from './actorBake.mjs' */
/** @import { MobRow } from './layout.mjs' */
/** @import { SeveredPlan } from './severedParts.mjs' */
/** @import { CutsByBone, SeveredBake } from './severedPartBake.mjs' */
/** @import { Genome, Template } from './packages/mobgen/src/core/template.ts' */
/** @import { EntryStore } from './packages/thing-export/src/cache.ts' */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import process from 'node:process';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { CACHE_OPTIONS, cacheFolder, parseShard, shardUnits } from './generation.mjs';
import { closureCode } from './importClosure.mjs';
import { MOB_INDEX, outputPath, readMobRows, riggedPack } from './layout.mjs';
import { readSeveredParts, SEVERED_INDEX } from './severedParts.mjs';

const here = import.meta.dirname;
const repo = resolve(here, '..');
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

// Everything a mob's bake reads, which is also all its entry is keyed by: the bake is handed this value and nothing else,
// so it cannot read what the key lacks.
/** @typedef {{ row: MobRow; severed?: SeveredBake | undefined }} MobInputs */
/**
 * @param {MobRow} row
 * @param {SeveredPlan} [severed]
 * @returns {MobInputs}
 */
const mobInputs = (row, severed) => ({ row, severed: severed && severedBake(severed) });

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

// A mob's files are fixed by its resolved row and the code that bakes it: mobgen with the data it imports, and the
// actor modules here. Every module of this folder counts, since naming them one by one would miss a new one, and an
// edit to another costs only a rebake of the mobs.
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
// A mob's entry is keyed by the code this module runs to bake it (tools/importClosure.mjs) and by the generator's and
// the templates' data, which that code reads whatever the row.
/** @param {string} cache */
export const mobStore = (cache) =>
  entryStore(
    cache,
    'mob',
    codeFingerprint(here, closureCode(here, [import.meta.filename]), ['packages/mobgen/src', '../models/mobs']),
  );

/**
 * @param {EntryStore} store
 * @param {MobInputs} inputs
 */
const storedMob = (store, inputs) => store.entry(mobRoles(inputs), inputs, () => bakeMob(inputs));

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
// places it; returns the store entry when there is one, and by bone the parts the row is cut into.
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
  for (const [role, file] of mobFiles(inputs)) writeOut(out, file, fileOf(role));
  const { paintable } = bakedBody(fileOf('body'));
  return {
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
const reportCache = (reused, total) => console.log(`mob cache: ${reused} mob(s) reused, ${total - reused} baked`);

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { out: { type: 'string', default: join(repo, 'built') }, ...CACHE_OPTIONS, shard: { type: 'string' } },
  });
  const rows = readMobRows(repo);
  const plans = new Map((await readSeveredParts(repo)).map((plan) => [plan.source.id, plan]));
  const cache = cacheFolder(values);
  const store = cache === undefined ? undefined : mobStore(cache);
  if (values.shard !== undefined) {
    if (store === undefined || positionals.length > 0) throw new Error('--shard fills a cache and takes no ids');
    const shard = shardUnits(rows, parseShard(values.shard));
    reportCache(shard.filter((row) => storedMob(store, mobInputs(row, plans.get(row.id))).reused).length, shard.length);
    return 0;
  }
  const wanted = positionals.length > 0 ? positionals : rows.map((row) => row.id);
  const byId = new Map(rows.map((row) => [row.id, row]));
  const unknown = wanted.filter((id) => !byId.has(id));
  if (unknown.length > 0) {
    console.log(`not in models/mobs.json: ${unknown.join(' ')}`);
    return 1;
  }
  const out = resolve(values.out);
  mkdirSync(out, { recursive: true });
  let failed = false;
  /** @type {Set<string>} */
  const used = new Set();
  let reused = 0;
  /** @type {Map<string, unknown>} */
  const cutsByMob = new Map();
  /** @type {Map<string, MobIndexModel[]>} */
  const modelsByPack = new Map();
  for (const id of wanted) {
    try {
      const row = byId.get(id);
      if (!row) throw new Error('not in models/mobs.json');
      const plan = plans.get(id);
      const { entry, cuts, model } = exportMob(row, out, store, plan);
      modelsByPack.set(row.pack, [...(modelsByPack.get(row.pack) ?? []), model]);
      if (plan && cuts) cutsByMob.set(plan.mob, cuts);
      if (entry) used.add(entry.key);
      if (entry?.reused) reused += 1;
    } catch (error) {
      console.log(`EXPORT FAILED ${id}: ${error instanceof Error ? error.message : String(error)}`);
      failed = true;
    }
  }
  // Only a run over every row may prune, so the store keeps exactly what the next complete build reuses, or index the
  // severed parts, since an index of some types would hide the others.
  if (positionals.length === 0 && !failed) {
    if (store) store.prune(used);
    for (const [file, json] of [...mobIndexFiles(modelsByPack), ...severedIndexFiles(plans.values(), cutsByMob)])
      writeOut(out, file, json);
  }
  reportCache(reused, wanted.length);
  return failed ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href)
  process.exitCode = await main();
