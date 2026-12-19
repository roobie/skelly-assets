// Builds the repo's models from their sources in models/ into GLB files.
// Usage: node tools/build.mjs [--out dir] [--cache dir | --no-cache] [rowId ...], or node tools/build.mjs --shard i/n
// [--cache dir] to only fill the cache with one shard of the complete build's cacheable rows (fillCacheShard). The cache
// is tools/generation.mjs, DEFAULT_CACHE, unless --cache names another; --no-cache generates every model.
// With no row ids it first holds every model's title and taxonomy to their rules and every vehicle's parts at different
// sites clear of each other (tools/check-sources.mjs), then builds every
// id of the roster, models/export.json, every row of every recipe file in models/recipes/, every vehicle's placements
// (tools/placements.mjs), each doll's rig (tools/dollRigExport.mjs), the player's baked wields and locomotion
// (tools/wields.mjs and tools/locomotion.mjs) and built/manifest.json over them,
// the mob rows and the sound rows (tools/mobs.mjs and tools/sounds.mjs write their files), with each pack's
// dependencies (tools/packs.mjs) and the finish library (tools/manifest.mjs); with ids it builds only those
// rows, from the roster source or a recipe file, with no pack index, placements or manifest; referenced building-kit
// definitions still accompany their sidecars, so one model builds
// without the rest. Each model is written into --out (by default built/)
// at its pack's path (tools/layout.mjs, outputPath), with its sidecar; a roster-source id outside the roster is written
// flat, as its GLB alone, for comparison builds into a scratch folder. Needs the node in .node-version, which runs the TypeScript directly, and
// `npm ci` in tools.
/** @import { BaseIssue } from 'valibot' */
/** @import { WieldSets } from './wields.mjs' */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { exportBuildingKits } from './buildingKits.mjs';
import { modelSources, sourceReport, vehicleReport } from './check-sources.mjs';
import { readDollParts } from './dollParts.mjs';
import { exportDollRigs } from './dollRigExport.mjs';
import { dollDressing, PLAYER } from './dress.mjs';
import { readDressing } from './dressingFiles.mjs';
import {
  buildRoster,
  cacheReport,
  exportPool,
  exportRecipes,
  generatedModels,
  PRODUCTION_RECIPE_TOOLS,
  recipeUnits,
  rosterSource,
  withSources,
  withTasks,
  withWornOn,
} from './exports.mjs';
import { CACHE_OPTIONS, cacheFolder, parseShard, shardUnits } from './generation.mjs';
import { declaredPacks, readMobRows, readRoster, readSoundRows } from './layout.mjs';
import { exportLocomotion } from './locomotion.mjs';
import {
  buildManifest,
  MANIFEST,
  manifestJson,
  mobManifest,
  readCredits,
  readRenames,
  soundManifest,
} from './manifest.mjs';
import { loadOpenings, openingProblems, readEntries } from './openings.mjs';
import { readDependencies } from './packs.mjs';
import { danglingPartItems } from './partItems.mjs';
import { exportPlacements, readPlacements, readVehicleRows } from './placements.mjs';
import { recipeTools } from './recipeTools.mjs';
import { restPokeCheck, restPokeResults, treeModels } from './restPoke.mjs';
import { readSeveredParts } from './severedParts.mjs';
import { overlapResults, readSitePieces } from './siteOverlap.mjs';
import { SOUND_SAMPLE_RATE } from './sounds.mjs';
import { installJsonnetSources } from './sources.mjs';
import { loadOutStowage } from './stowage.mjs';
import { swingResults } from './swingClearance.mjs';
import { readVocabulary } from './taxonomy.mjs';
import { wieldClassProblems } from './wieldClasses.mjs';
import { exportWields, readWields, wieldShard } from './wields.mjs';

const here = import.meta.dirname;
const repo = resolve(here, '..');

// The catalogue's finish library, which vehicle sites name their paint from (tools/placements.mjs, siteProblems). Loaded
// only after installJsonnetSources: the library reads the compiled finishes, which a module graph imported earlier would
// have read before they were regenerated.
const finishLibrary = async () => {
  const { settings } = await import('./packages/thing-authoring-tool/src/settings.ts');
  return (await import('./packages/thing-authoring-tool/src/exports.ts')).finishLibrary(settings);
};

/**
 * Generates one shard of the production build's cacheable rows into the cache and writes no tree. CI spreads a clean
 * build's generation over runners this way, then builds the tree from their merged caches, where every cacheable row
 * is a hit. The tree is the same as an uncached build's: a hit returns the stored GLB and the parse of the stored JSON,
 * which serialises back to the same text. `sitePieces` are the vehicle sites whose overlaps and swings the shard
 * measures, by default the root's (readSitePieces), and `wieldSets` the sets whose classes it bakes, by default
 * WIELD_SETS, so a fixture root can name a fleet and sets of its own.
 * @param {object} options
 * @param {string} [options.root]
 * @param {ReturnType<typeof parseShard>} options.shard
 * @param {string} options.cache
 * @param {ReturnType<typeof readSitePieces>} [options.sitePieces]
 * @param {WieldSets} [options.wieldSets]
 */
export async function fillCacheShard({ root = repo, shard, cache, sitePieces, wieldSets }) {
  await installJsonnetSources();
  const tools = await recipeTools();
  const roster = new Set(readRoster(root).map(({ id }) => id));
  const units = await withTasks(
    tools,
    [
      { name: /** @type {const} */ ('thing'), rows: rosterSource().filter((row) => roster.has(row.id)) },
      ...recipeUnits(root, tools, PRODUCTION_RECIPE_TOOLS),
    ].filter(({ name, rows }) => tools[name].code !== undefined && rows.length > 0),
  );
  const tasks = units.flatMap(({ name, tasks }) => tasks.map((task) => ({ tool: name, task })));
  const pool = exportPool(cache);
  try {
    await Promise.all(shardUnits(tasks, shard).map((task) => pool.run(task)));
    const generated = generatedModels(units, pool);
    await restPokeResults(generated, { root, cache, shard });
    await wieldShard(generated.modelOf, { root, sets: wieldSets, cache, shard });
    console.log(cacheReport(pool.usage()));
    const pieces = sitePieces ?? readSitePieces(root);
    overlapResults(pieces, { cache, shard });
    await swingResults(pieces, { cache, shard });
  } finally {
    await pool.close();
  }
}

/**
 * The schema issues a row error carries, thrown here or revived from a worker (tools/workerPool.mjs).
 * @param {unknown} error
 * @returns {readonly BaseIssue<unknown>[] | undefined}
 */
const rowIssues = (error) =>
  error instanceof Error && 'issues' in error && Array.isArray(error.issues) ? error.issues : undefined;

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { out: { type: 'string', default: join(repo, 'built') }, ...CACHE_OPTIONS, shard: { type: 'string' } },
  });
  const cache = cacheFolder(values);
  if (values.shard !== undefined) {
    if (cache === undefined || positionals.length > 0) throw new Error('--shard fills a cache and takes no ids');
    await fillCacheShard({ shard: parseShard(values.shard), cache });
    return;
  }
  const roster = new Map(readRoster().map((row) => [row.id, row]));
  const ids = positionals.length > 0 ? positionals : [...roster.keys()];
  const out = resolve(values.out);
  mkdirSync(out, { recursive: true });
  await installJsonnetSources();
  const rosterRows = rosterSource();
  // A title, taxonomy or pack dependency problem fails the production build before any model is written.
  const sources = positionals.length === 0 ? await modelSources(repo) : [];
  const vocabulary = readVocabulary(repo);
  const dependsOn = positionals.length === 0 ? readDependencies(declaredPacks(repo), repo) : {};
  let swings = {};
  if (positionals.length === 0) {
    const report = sourceReport(sources, vocabulary);
    const { unlisted } = report;
    const vehicles = await vehicleReport(repo, { cache, prune: true });
    swings = vehicles.swing;
    const problems = [...report.problems, ...vehicles.problems];
    for (const { message } of [...unlisted, ...vehicles.unjudged]) console.log(`SOURCE note: ${message}`);
    for (const { message } of problems) console.log(`SOURCE ${message}`);
    if (problems.length > 0) {
      process.exitCode = 1;
      return;
    }
  }
  let failed = false;
  const pool = exportPool(cache);
  try {
    const [built, recipes] = await Promise.all([
      buildRoster((await recipeTools()).thing, rosterRows, ids, out, roster, pool, { index: positionals.length === 0 }),
      exportRecipes({
        out,
        tools: PRODUCTION_RECIPE_TOOLS,
        pool,
        ids: positionals.length > 0 ? new Set(positionals) : undefined,
      }),
    ]);
    failed = built.failed;
    // Checked for a build by id too, so a weapon's class is refused as soon as its row is built.
    const wielded = Object.entries(readWields(repo).classes).flatMap(([name, { weapon }]) => (weapon ? [name] : []));
    const unclassed = wieldClassProblems({ files: [...built.files, ...recipes.files], out, classes: wielded });
    if (unclassed.length > 0) throw new Error(unclassed.join('\n'));
    // The full build's ids are the roster's, which only the roster source may supply.
    const known = new Set([...rosterRows, ...(positionals.length > 0 ? recipes.models : [])].map(({ id }) => id));
    const missing = ids.filter((id) => !known.has(id));
    if (missing.length > 0) {
      console.log(`not in the model sources: ${missing.join(' ')}`);
      failed = true;
    }
    for (const file of recipes.files) console.log(`built ${file}`);
    const kits = exportBuildingKits({
      models: [...built.models, ...recipes.models],
      out,
      complete: positionals.length === 0,
    });
    for (const file of kits.files) console.log(`built ${file}`);
    if (positionals.length === 0) {
      const mobs = mobManifest(readMobRows(repo), await readSeveredParts(repo));
      const sounds = soundManifest(readSoundRows(repo), SOUND_SAMPLE_RATE);
      // A wearable's wornOn names the player's parts, whatever the doll: each doll's rig says which of its bones answers
      // to a name (tools/dollRig.mjs, `bind.wears`).
      const dressing = dollDressing(readDressing(repo), PLAYER);
      const models = withWornOn(
        withSources([...built.models, ...recipes.models, ...mobs.models], sources),
        dressing,
        await readDollParts(dressing),
      );
      const rest = await restPokeCheck(treeModels(out, models), { cache, prune: true });
      for (const message of rest.notes) console.log(`REST note: ${message}`);
      for (const message of rest.problems) console.log(`REST ${message}`);
      if (rest.problems.length > 0) failed = true;
      const placements = readPlacements(repo);
      const entries = readEntries(out, models, placements);
      const finishes = await finishLibrary();
      const placed = exportPlacements({
        placements,
        models,
        vehicleRows: readVehicleRows(repo),
        dependsOn,
        vocabulary,
        stowage: loadOutStowage(out, models, placements),
        openings: loadOpenings(entries),
        swings,
        finishes,
        out,
      });
      for (const file of placed.files) console.log(`built ${file}`);
      const unproved = openingProblems({ vehicles: placed.sites, entries });
      for (const message of unproved) console.log(`OPENING ${message}`);
      if (unproved.length > 0) failed = true;
      const dollRigs = exportDollRigs(out, { models });
      for (const file of dollRigs.files) console.log(`built ${file}`);
      const wields = await exportWields(out, { models }, { cache, prune: true });
      for (const file of wields.files) console.log(`built ${file}`);
      const locomotion = exportLocomotion(out, { models });
      for (const file of locomotion.files) console.log(`built ${file}`);
      const files = [
        ...built.files,
        ...recipes.files,
        ...kits.files,
        ...mobs.files,
        ...sounds.files,
        ...placed.files,
        ...dollRigs.files,
        ...wields.files,
        ...locomotion.files,
      ];
      const dangling = danglingPartItems({ files, out, models });
      if (dangling.length > 0) throw new Error(dangling.join('\n'));
      const manifest = buildManifest({
        models,
        buildingKits: kits.buildingKits,
        vehicles: placed.vehicles,
        dolls: dollRigs.dolls,
        motions: [...wields.motions, ...locomotion.motions],
        sounds: sounds.sounds,
        dependsOn,
        files,
        credit: readCredits(repo),
        renames: readRenames(repo),
        finishes,
      });
      writeFileSync(join(out, MANIFEST), manifestJson(manifest));
      console.log(`built ${MANIFEST}`);
      if (cache !== undefined && !failed) await pool.prune();
    }
    console.log(cacheReport(pool.usage()));
  } catch (error) {
    // A row error arrives as a long issue dump; one line per issue with its path is what an author needs.
    const issues = rowIssues(error);
    if (issues === undefined) {
      throw error;
    }
    for (const issue of issues) {
      console.log(
        `ROW ERROR ${(issue.path ?? []).map((p) => p.key).join('.')}: ${issue.message} (${JSON.stringify(issue.input)})`,
      );
    }
    failed = true;
  } finally {
    await pool.close();
  }
  // Not process.exit: on a pipe stdout writes asynchronously, and exiting drops the report lines still queued.
  process.exitCode = failed ? 1 : 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main();
}
