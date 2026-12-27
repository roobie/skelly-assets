// What a build does, as one list of stages and the walker that runs it, so no entry point keeps its own order of the
// build's steps. A stage takes products of earlier stages and gives products of its own; `plan` picks the stages a kind
// of run needs and `walk` runs them. tools/build.mjs walks the build, whole or by id, and `--shard` fills the export
// cache with one share of every cached stage; tools/check-sources.mjs walks the source report.
//
// A stage loads the module that computes for it by a dynamic import of a string literal: it keeps this module free of the
// cycles that make a command line a walker's caller, and a module that reads Jsonnet's output when it loads is imported
// only after the twins are regenerated. No module that computes a cached value may import this module or
// tools/exports.mjs, since a cache key is the import closure of the module that computes (tools/importClosure.mjs).
/** @import { exportBuildingKits } from './buildingKits.mjs' */
/** @import { ModelSource, sourceReport, vehicleVerdicts } from './sourceReport.mjs' */
/** @import { exportDollRigs } from './dollRigExport.mjs' */
/** @import { WornOn } from './dress.mjs' */
/** @import { exportPool, generatedModels, RecipeModel } from './exports.mjs' */
/** @import { Shard } from './generation.mjs' */
/** @import { exportLocomotion } from './locomotion.mjs' */
/** @import { ManifestModelInput, soundManifest } from './manifest.mjs' */
/** @import { readDependencies } from './packs.mjs' */
/** @import { exportPlacements } from './placements.mjs' */
/** @import { RestResults } from './restPoke.mjs' */
/** @import { overlapResults, readSitePieces } from './siteOverlap.mjs' */
/** @import { swingResults } from './swingClearance.mjs' */
/** @import { Vocabulary } from './taxonomy.mjs' */
/** @import { BaseIssue } from 'valibot' */
/** @import { WieldBakes, WieldSets } from './wields.mjs' */
import { rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { makeBuildDir } from './buildDir.mjs';
import { entryFolder } from './entryFolder.mjs';
import { shardUnits } from './generation.mjs';
import { installJsonnetSources } from './sources.mjs';

const repo = resolve(import.meta.dirname, '..');

/**
 * Everything a stage gives or contributes, by name. A stage is checked against this by `tsc`: it may read only what its
 * `takes` names and must return what its `gives` and `adds` name.
 * @typedef {object} Products
 * @property {readonly ModelSource[]} sources
 * @property {Vocabulary} vocabulary
 * @property {ReturnType<typeof readDependencies>} dependsOn
 * @property {ReturnType<typeof readSitePieces>} pieces
 * @property {ReturnType<typeof overlapResults>['results']} overlaps
 * @property {Awaited<ReturnType<typeof swingResults>>['results']} swings
 * @property {ReturnType<typeof generatedModels>} generated Every row's model as `modelOf` generates it, from the cache when it holds it.
 * @property {WieldSets} wieldSets
 * @property {RestResults} rest
 * @property {WieldBakes} wieldBakes
 * @property {ReturnType<typeof sourceReport> & { vehicle: Omit<ReturnType<typeof vehicleVerdicts>, 'swing'> }} report The
 *   source report and the vehicles' verdicts.
 * @property {ReturnType<typeof vehicleVerdicts>['swing']} swingExports Each moving site's swing, for the placements output.
 * @property {ReturnType<typeof exportPool>} pool Generates a row, from the cache when it holds it.
 * @property {{ files: readonly string[]; models: readonly RecipeModel[] }} exported What the roster and recipe exports wrote.
 * @property {(Products['modelRecords'][number] & { title: unknown; taxonomy: unknown; wornOn?: WornOn })[]} models Every
 *   model of the build with its source row's title and taxonomy, and the doll part it sits on if it is worn.
 * @property {Awaited<ReturnType<typeof finishLibrary>>} finishes
 * @property {readonly string[]} claims The ids a stage can build.
 * @property {readonly string[]} files Every file a stage wrote, as <pack>/<logical path>.
 * @property {readonly (RecipeModel | ManifestModelInput)[]} modelRecords The models a stage built or lists.
 * @property {ReturnType<typeof exportBuildingKits>['buildingKits']} buildingKits
 * @property {ReturnType<typeof exportPlacements>['vehicles']} vehicles
 * @property {ReturnType<typeof exportDollRigs>['dolls']} dolls
 * @property {ReturnType<typeof exportLocomotion>['motions']} motions
 * @property {ReturnType<typeof soundManifest>} sounds
 */

/**
 * The products that are lists every stage that adds to one contributes to, concatenated in list order, instead of one
 * stage's own: a new kind of asset adds to them and no stage that reads them is edited.
 * @typedef {'claims' | 'files' | 'modelRecords' | 'buildingKits' | 'vehicles' | 'dolls' | 'motions' | 'sounds'} Section
 */

/**
 * What a stage runs against.
 * @typedef {object} StageContext
 * @property {string} root The repository, or a fixture's.
 * @property {string | undefined} out The tree a build writes, which a walk that writes none has not.
 * @property {string} cache The export cache folder; a walk given none runs over a scratch folder it deletes.
 * @property {ReadonlySet<string> | undefined} ids The ids a build by id builds.
 * @property {Shard | undefined} shard With one, a stage computes only its share and writes no tree file.
 * @property {(line: string) => void} log
 * @property {(line?: string) => void} fail Logs the line, if any, and fails the walk, which goes on.
 * @property {(cleanup: () => unknown) => void} onEnd Runs `cleanup` when the walk ends, last first.
 * @property {(kind: string, keys: ReadonlySet<string>) => void} keep Reports the keys a stage used of the cache folder
 *   `kind`; reports of one folder add up. A walk that saw every row and stayed green drops, from each folder some stage
 *   reported, the entries none did, once it has ended; any other walk leaves the cache as it found it.
 */

/**
 * @template {keyof Products} Takes
 * @template {keyof Products} Gives
 * @template {Section} Adds
 * @typedef {object} StageOf
 * @property {string} name
 * @property {readonly Takes[]} takes Products of earlier stages, or whole Sections: every contribution so far.
 * @property {readonly Gives[]} gives The products only this stage gives.
 * @property {readonly Adds[]} adds The Sections it contributes to.
 * @property {boolean} whole It needs the whole catalogue, so a build by id skips it.
 * @property {boolean} cached It keeps its results in the export cache, so a shard runs it with its share alone.
 * @property {(input: Pick<Products, Takes>, ctx: StageContext) => Promise<Pick<Products, Gives | Adds>>} run
 */

// The input and the result are never named for the list, which holds stages of every shape: a stage is declared through
// `stage`, which checks it against its own names, and walked through this.
/**
 * @typedef {object} Stage
 * @property {string} name
 * @property {readonly string[]} takes
 * @property {readonly string[]} gives
 * @property {readonly string[]} adds
 * @property {boolean} whole
 * @property {boolean} cached
 * @property {(input: never, ctx: StageContext) => Promise<object>} run
 */

/**
 * @template {keyof Products} Takes
 * @template {keyof Products} Gives
 * @template {Section} Adds
 * @param {StageOf<Takes, Gives, Adds>} declared
 * @returns {Stage}
 */
const stage = (declared) => declared;

/** Ends a walk where it stands, with nothing written: the stage that throws it has said why through `ctx.fail`. */
export class StopWalk extends Error {}

/**
 * A row error's report, one line to an issue with its path, which is what an author needs of the long dump it arrives
 * as, thrown here or revived from a worker (tools/workerPool.mjs); undefined for any other error.
 * @param {unknown} error
 * @returns {string[] | undefined}
 */
const rowErrorLines = (error) =>
  error instanceof Error && 'issues' in error && Array.isArray(error.issues)
    ? error.issues.map(
        (/** @type {BaseIssue<unknown>} */ issue) =>
          `ROW ERROR ${(issue.path ?? []).map((p) => p.key).join('.')}: ${issue.message} (${JSON.stringify(issue.input)})`,
      )
    : undefined;

/**
 * The tree a walk writes.
 * @param {Pick<StageContext, 'out'>} ctx
 */
const outOf = ({ out }) => {
  if (out === undefined) throw new Error('this walk writes no tree, so it has no out');
  return out;
};

// The catalogue's finish library, which vehicle sites name their paint from (tools/placements.mjs, siteProblems). Loaded
// only after installJsonnetSources: the library reads the compiled finishes, which a module graph imported earlier would
// have read before they were regenerated.
const finishLibrary = async () => {
  const { settings } = await import('./packages/thing-authoring-tool/src/settings.ts');
  return (await import('./packages/thing-authoring-tool/src/exports.ts')).finishLibrary(settings);
};

/**
 * Each stage's results, as the build, `--shard` or a test reads them: the stage's own module does the computing.
 * @type {readonly Stage[]}
 */
export const STAGES = [
  stage({
    name: 'sources',
    takes: [],
    gives: ['sources'],
    adds: [],
    whole: true,
    cached: false,
    run: async (_, { root }) => ({ sources: await (await import('./sourceReport.mjs')).modelSources(root) }),
  }),
  stage({
    name: 'vocabulary',
    takes: [],
    gives: ['vocabulary'],
    adds: [],
    whole: true,
    cached: false,
    run: async (_, { root }) => ({ vocabulary: (await import('./taxonomy.mjs')).readVocabulary(root) }),
  }),
  // A pack dependency problem fails here, which the source report never read.
  stage({
    name: 'dependencies',
    takes: [],
    gives: ['dependsOn'],
    adds: [],
    whole: true,
    cached: false,
    run: async (_, { root }) => {
      const [{ declaredPacks }, { readDependencies }] = await Promise.all([
        import('./layout.mjs'),
        import('./packs.mjs'),
      ]);
      return { dependsOn: readDependencies(declaredPacks(root), root) };
    },
  }),
  stage({
    name: 'sitePieces',
    takes: [],
    gives: ['pieces'],
    adds: [],
    whole: true,
    cached: false,
    run: async (_, { root }) => ({ pieces: (await import('./siteOverlap.mjs')).readSitePieces(root) }),
  }),
  stage({
    name: 'overlap',
    takes: ['pieces'],
    gives: ['overlaps'],
    adds: [],
    whole: true,
    cached: true,
    run: async ({ pieces }, { cache, shard, keep }) => {
      const { CACHE_FOLDER, overlapResults } = await import('./siteOverlap.mjs');
      const { results, used } = overlapResults(pieces, { cache, shard });
      keep(CACHE_FOLDER, used);
      return { overlaps: results };
    },
  }),
  stage({
    name: 'swing',
    takes: ['pieces'],
    gives: ['swings'],
    adds: [],
    whole: true,
    cached: true,
    run: async ({ pieces }, { cache, shard, keep }) => {
      const { CACHE_FOLDER, swingResults } = await import('./swingClearance.mjs');
      const { results, used } = await swingResults(pieces, { cache, shard });
      keep(CACHE_FOLDER, used);
      return { swings: results };
    },
  }),
  stage({
    name: 'sourceReport',
    takes: ['sources', 'vocabulary', 'pieces', 'overlaps', 'swings'],
    gives: ['report', 'swingExports'],
    adds: [],
    whole: true,
    cached: false,
    run: async ({ sources, vocabulary, pieces, overlaps, swings }, { root }) => {
      const { sourceReport, vehicleVerdicts } = await import('./sourceReport.mjs');
      const { swing, ...vehicle } = vehicleVerdicts(root, pieces, { overlaps, swings });
      return { report: { ...sourceReport(sources, vocabulary), vehicle }, swingExports: swing };
    },
  }),
  // A source that is wrong makes every model built from it wrong, so the walk stops before it writes any of them.
  stage({
    name: 'sourceGate',
    takes: ['report'],
    gives: [],
    adds: [],
    whole: true,
    cached: false,
    run: async ({ report }, { log, fail }) => {
      for (const { message } of [...report.unlisted, ...report.vehicle.unjudged]) log(`SOURCE note: ${message}`);
      const problems = [...report.problems, ...report.vehicle.problems];
      for (const { message } of problems) fail(`SOURCE ${message}`);
      if (problems.length > 0) throw new StopWalk('the sources have problems');
      return {};
    },
  }),
  // Straight after the source gate and before the exports, a mob row at a time: its files go to the tree and are let go, so
  // the whole run never holds every mob's. A build by id bakes the mobs among its ids; a shard bakes its share into the
  // cache and writes no file.
  stage({
    name: 'mobs',
    takes: [],
    gives: [],
    adds: ['claims', 'files', 'modelRecords'],
    whole: false,
    cached: true,
    run: async (_, ctx) => {
      const { root, cache, shard, ids, log, fail, keep } = ctx;
      const [{ readMobRows }, mobs] = await Promise.all([import('./layout.mjs'), import('./mobs.mjs')]);
      const rows = readMobRows(root);
      const wanted = ids === undefined ? rows : rows.filter(({ id }) => ids.has(id));
      const claims = rows.map(({ id }) => id);
      if (wanted.length === 0) return { claims, files: [], modelRecords: [] };
      const { readSeveredParts } = await import('./severedParts.mjs');
      const plans = new Map((await readSeveredParts(root)).map((plan) => [plan.source.id, plan]));
      const store = mobs.mobStore(cache);
      if (shard !== undefined) {
        const mine = shardUnits(wanted, shard);
        const reused = mine.filter((row) => mobs.storedMob(store, mobs.mobTask(row, plans.get(row.id))).reused).length;
        log(mobs.mobCacheReport(reused, mine.length));
        return { claims, files: [], modelRecords: [] };
      }
      const { files, used, reused, failed } = mobs.exportMobs(wanted, {
        out: outOf(ctx),
        store,
        plans,
        indexes: ids === undefined,
        log,
      });
      if (failed) fail();
      keep(mobs.CACHE_FOLDER, used);
      log(mobs.mobCacheReport(reused, wanted.length));
      const { mobManifest } = await import('./manifest.mjs');
      const modelRecords = mobManifest(
        wanted,
        wanted.flatMap(({ id }) => plans.get(id) ?? []),
      );
      return { claims, files, modelRecords };
    },
  }),
  stage({
    name: 'sounds',
    takes: [],
    gives: [],
    adds: ['claims', 'files', 'sounds'],
    whole: false,
    cached: false,
    run: async (_, ctx) => {
      const { root, ids, log } = ctx;
      const [{ readSoundRows }, { bakeSounds, SOUND_SAMPLE_RATE }, { soundManifest }] = await Promise.all([
        import('./layout.mjs'),
        import('./sounds.mjs'),
        import('./manifest.mjs'),
      ]);
      const rows = readSoundRows(root);
      const claims = rows.map(({ id }) => id);
      const wanted = ids === undefined ? rows : rows.filter(({ id }) => ids.has(id));
      if (wanted.length === 0) return { claims, files: [], sounds: [] };
      const files = await bakeSounds(outOf(ctx), wanted);
      for (const file of files) log(`built ${file}`);
      return { claims, files, sounds: soundManifest(wanted, SOUND_SAMPLE_RATE) };
    },
  }),
  // The worker threads that generate the rows. What the cache did is reported when the walk ends, after the stages that
  // read models have generated theirs, and so are the keys they used.
  stage({
    name: 'pool',
    takes: [],
    gives: ['pool'],
    adds: [],
    whole: false,
    cached: false,
    run: async (_, { cache, log, onEnd, keep }) => {
      const { cacheReport, exportPool } = await import('./exports.mjs');
      const pool = exportPool(cache);
      onEnd(() => pool.close());
      onEnd(() => log(cacheReport(pool.usage())));
      onEnd(async () => {
        for (const [kind, keys] of await pool.usedKeys()) keep(kind, keys);
      });
      return { pool };
    },
  }),
  // What a build by id can build: the roster's rows, or every row of the roster source when ids are asked for, and every
  // recipe row. Read from the rows alone, so a build of one id does no row's jobs.
  stage({
    name: 'rowClaims',
    takes: [],
    gives: [],
    adds: ['claims'],
    whole: false,
    cached: false,
    run: async (_, { root, ids }) => {
      const [exports, { recipeTools }, { readRoster }] = await Promise.all([
        import('./exports.mjs'),
        import('./recipeTools.mjs'),
        import('./layout.mjs'),
      ]);
      const roster = new Set(readRoster(root).map(({ id }) => id));
      const thing = exports.rosterSource().filter((row) => ids !== undefined || roster.has(row.id));
      const recipes = exports.recipeUnits(root, await recipeTools(), exports.PRODUCTION_RECIPE_TOOLS);
      return { claims: [...exports.rowIds(thing), ...recipes.flatMap(({ rows }) => exports.rowIds(rows))] };
    },
  }),
  // A tool is cached when it has `code`: a tool without it generates every row each time, so a shard has nothing of
  // it to fill and leaves its rows to the build. A shard generates its share of the cached tools' rows; any other walk
  // leaves each row to the stage that reads it, which generates it or takes it from the cache.
  stage({
    name: 'exports',
    takes: ['pool'],
    gives: ['generated'],
    adds: [],
    whole: true,
    cached: true,
    run: async ({ pool }, { root, shard }) => {
      const [exports, { recipeTools }, { readRoster }] = await Promise.all([
        import('./exports.mjs'),
        import('./recipeTools.mjs'),
        import('./layout.mjs'),
      ]);
      const tools = await recipeTools();
      const roster = new Set(readRoster(root).map(({ id }) => id));
      const thingRows = exports.rosterSource().filter((row) => roster.has(row.id));
      const units = await exports.withJobs(tools, [
        ...(thingRows.length > 0 ? [{ name: /** @type {const} */ ('thing'), rows: thingRows }] : []),
        ...exports.recipeUnits(root, tools, exports.PRODUCTION_RECIPE_TOOLS),
      ]);
      const wanted = shard === undefined ? units : units.filter(({ name }) => tools[name].code !== undefined);
      if (shard !== undefined) {
        const jobs = wanted.flatMap(({ name, jobs }) => jobs.map((job) => ({ tool: name, job })));
        await Promise.all(shardUnits(jobs, shard).map((job) => pool.run(job)));
      }
      return { generated: exports.generatedModels(wanted, pool) };
    },
  }),
  stage({
    name: 'exportFiles',
    takes: ['pool'],
    gives: ['exported'],
    adds: ['files', 'modelRecords'],
    whole: false,
    cached: false,
    run: async ({ pool }, ctx) => {
      const { root, ids, log, fail } = ctx;
      const out = outOf(ctx);
      const [exports, { recipeTools }, { readRoster }] = await Promise.all([
        import('./exports.mjs'),
        import('./recipeTools.mjs'),
        import('./layout.mjs'),
      ]);
      const roster = new Map(readRoster(root).map((row) => [row.id, row]));
      const rosterRows = exports.rosterSource();
      const [built, recipes] = await Promise.all([
        exports.buildRoster(
          (await recipeTools()).thing,
          rosterRows,
          ids === undefined ? [...roster.keys()] : [...ids],
          out,
          roster,
          pool,
          { index: ids === undefined },
        ),
        exports.exportRecipes({ root, out, tools: exports.PRODUCTION_RECIPE_TOOLS, pool, ids }),
      ]);
      pool.leaveOut(built.failed);
      if (built.failed.length > 0) fail();
      for (const file of recipes.files) log(`built ${file}`);
      // A build by id has the ids it was asked for checked against every row's; a full build's are the roster's, which
      // only the roster source may supply.
      if (ids === undefined) {
        const known = new Set(rosterRows.map(({ id }) => id));
        const missing = [...roster.keys()].filter((id) => !known.has(id));
        if (missing.length > 0) fail(`not in the model sources: ${missing.join(' ')}`);
      }
      const files = [...built.files, ...recipes.files];
      const models = [...built.models, ...recipes.models];
      return { exported: { files, models }, files, modelRecords: models };
    },
  }),
  // A weapon's class is refused as soon as its row is built, in a build by id too.
  stage({
    name: 'wieldClasses',
    takes: ['exported'],
    gives: [],
    adds: [],
    whole: false,
    cached: false,
    run: async ({ exported }, ctx) => {
      const [{ readWields }, { wieldClassProblems }] = await Promise.all([
        import('./wields.mjs'),
        import('./wieldClasses.mjs'),
      ]);
      const classes = Object.entries(readWields(ctx.root).classes).flatMap(([name, { weapon }]) =>
        weapon ? [name] : [],
      );
      const unclassed = wieldClassProblems({ files: exported.files, out: outOf(ctx), classes });
      if (unclassed.length > 0) throw new Error(unclassed.join('\n'));
      return {};
    },
  }),
  stage({
    name: 'buildingKits',
    takes: ['exported'],
    gives: [],
    adds: ['files', 'buildingKits'],
    whole: false,
    cached: false,
    run: async ({ exported }, ctx) => {
      const { exportBuildingKits } = await import('./buildingKits.mjs');
      const kits = exportBuildingKits({
        models: exported.models,
        out: outOf(ctx),
        root: ctx.root,
        complete: ctx.ids === undefined,
      });
      for (const file of kits.files) ctx.log(`built ${file}`);
      return { files: kits.files, buildingKits: kits.buildingKits };
    },
  }),
  stage({
    name: 'models',
    takes: ['sources', 'modelRecords'],
    gives: ['models'],
    adds: [],
    whole: true,
    cached: false,
    run: async ({ sources, modelRecords }, { root }) => {
      const [{ withSources, withWornOn }, { dollDressing, PLAYER }, { readDressing }, { readDollParts }] =
        await Promise.all([
          import('./exports.mjs'),
          import('./dress.mjs'),
          import('./dressingFiles.mjs'),
          import('./dollParts.mjs'),
        ]);
      // A wearable's wornOn names the player's parts, whatever the doll: each doll's rig says which of its bones answers
      // to a name (tools/dollRig.mjs, `bind.wears`).
      const dressing = dollDressing(readDressing(root), PLAYER);
      return { models: withWornOn(withSources(modelRecords, sources), dressing, await readDollParts(dressing)) };
    },
  }),
  stage({
    name: 'wieldSets',
    takes: [],
    gives: ['wieldSets'],
    adds: [],
    whole: true,
    cached: false,
    run: async () => ({ wieldSets: (await import('./wields.mjs')).WIELD_SETS }),
  }),
  stage({
    name: 'restPoke',
    takes: ['generated'],
    gives: ['rest'],
    adds: [],
    whole: true,
    cached: true,
    run: async ({ generated }, { root, cache, shard, keep }) => {
      const { CACHE_FOLDER, restPokeResults } = await import('./restPoke.mjs');
      const { results, used } = await restPokeResults(generated, { root, cache, shard });
      keep(CACHE_FOLDER, used);
      return { rest: results };
    },
  }),
  stage({
    name: 'restGate',
    takes: ['rest'],
    gives: [],
    adds: [],
    whole: true,
    cached: false,
    run: async ({ rest }, { root, log, fail }) => {
      const { readRestPokes, restPokeReport } = await import('./restPoke.mjs');
      const { notes, problems } = restPokeReport(rest, readRestPokes(root));
      for (const message of notes) log(`REST note: ${message}`);
      for (const message of problems) fail(`REST ${message}`);
      return {};
    },
  }),
  stage({
    name: 'finishes',
    takes: [],
    gives: ['finishes'],
    adds: [],
    whole: true,
    cached: false,
    run: async () => ({ finishes: await finishLibrary() }),
  }),
  stage({
    name: 'placements',
    takes: ['models', 'dependsOn', 'vocabulary', 'swingExports', 'finishes'],
    gives: [],
    adds: ['files', 'vehicles'],
    whole: true,
    cached: false,
    run: async ({ models, dependsOn, vocabulary, swingExports, finishes }, ctx) => {
      const { root, log, fail } = ctx;
      const out = outOf(ctx);
      const [
        placementsModule,
        { loadOpenings, openingProblems, readEntries, underHatchProblems },
        { SERVED_OPENINGS },
        { loadOutStowage },
      ] = await Promise.all([
        import('./placements.mjs'),
        import('./openings.mjs'),
        import('./servedOpenings.mjs'),
        import('./stowage.mjs'),
      ]);
      const placements = placementsModule.readPlacements(root);
      const entries = readEntries(out, models, placements);
      const placed = placementsModule.exportPlacements({
        placements,
        models,
        vehicleRows: placementsModule.readVehicleRows(root),
        dependsOn,
        vocabulary,
        stowage: loadOutStowage(out, models, placements),
        openings: loadOpenings(entries),
        swings: swingExports,
        finishes,
        out,
      });
      for (const file of placed.files) log(`built ${file}`);
      const blueprints = placementsModule.blueprintOpeningProblems({ root, out, models });
      for (const message of [
        ...openingProblems({ vehicles: placed.sites, entries }),
        ...blueprints.problems,
        ...underHatchProblems({
          vehicles: { ...placed.sites, ...blueprints.vehicles },
          entries: new Map([...entries, ...blueprints.entries]),
          served: SERVED_OPENINGS,
        }),
      ])
        fail(`OPENING ${message}`);
      return { files: placed.files, vehicles: placed.vehicles };
    },
  }),
  stage({
    name: 'dollRigs',
    takes: ['models'],
    gives: [],
    adds: ['files', 'dolls'],
    whole: true,
    cached: false,
    run: async ({ models }, ctx) => {
      const { exportDollRigs } = await import('./dollRigExport.mjs');
      const rigs = exportDollRigs(outOf(ctx), { models }, ctx.root);
      for (const file of rigs.files) ctx.log(`built ${file}`);
      return { files: rigs.files, dolls: rigs.dolls };
    },
  }),
  stage({
    name: 'wieldBakes',
    takes: ['generated', 'wieldSets'],
    gives: ['wieldBakes'],
    adds: [],
    whole: true,
    cached: true,
    run: async ({ generated, wieldSets }, { root, cache, shard, keep }) => {
      const { CACHE_FOLDER, bakeWields } = await import('./wields.mjs');
      const { used, ...wieldBakes } = await bakeWields(generated.modelOf, { root, sets: wieldSets, cache, shard });
      keep(CACHE_FOLDER, used);
      return { wieldBakes };
    },
  }),
  stage({
    name: 'wieldFiles',
    takes: ['wieldBakes', 'wieldSets'],
    gives: [],
    adds: ['files', 'motions'],
    whole: true,
    cached: false,
    run: async ({ wieldBakes, wieldSets }, ctx) => {
      const { wieldFiles, writeWieldFiles } = await import('./wields.mjs');
      const wields = wieldFiles(wieldBakes, { sets: wieldSets });
      writeWieldFiles(outOf(ctx), wields.files);
      const files = [...wields.files.keys()];
      for (const file of files) ctx.log(`built ${file}`);
      return { files, motions: wields.motions };
    },
  }),
  stage({
    name: 'locomotion',
    takes: ['models'],
    gives: [],
    adds: ['files', 'motions'],
    whole: true,
    cached: false,
    run: async ({ models }, ctx) => {
      const { exportLocomotion } = await import('./locomotion.mjs');
      const locomotion = exportLocomotion(outOf(ctx), { models }, ctx.root);
      for (const file of locomotion.files) ctx.log(`built ${file}`);
      return { files: locomotion.files, motions: locomotion.motions };
    },
  }),
  stage({
    name: 'partItems',
    takes: ['files', 'models'],
    gives: [],
    adds: [],
    whole: true,
    cached: false,
    run: async ({ files, models }, ctx) => {
      const dangling = (await import('./partItems.mjs')).danglingPartItems({ files, out: outOf(ctx), models });
      if (dangling.length > 0) throw new Error(dangling.join('\n'));
      return {};
    },
  }),
  // The manifest's schema is written beside the manifest and, like it, is no pack's file: it is part of the tree's
  // listing by name (tools/manifest.mjs, FLAT_FILES) and is not among the `files` a pack lists.
  stage({
    name: 'manifestSchema',
    takes: [],
    gives: [],
    adds: [],
    whole: true,
    cached: false,
    run: async (_input, ctx) => {
      const { MANIFEST_SCHEMA, manifestJson } = await import('./manifest.mjs');
      const { manifestJsonSchema } = await import('./packages/thing-core/src/manifestJsonSchema.ts');
      writeFileSync(join(outOf(ctx), MANIFEST_SCHEMA), manifestJson(manifestJsonSchema()));
      ctx.log(`built ${MANIFEST_SCHEMA}`);
      return {};
    },
  }),
  stage({
    name: 'manifest',
    takes: ['models', 'files', 'buildingKits', 'vehicles', 'dolls', 'motions', 'sounds', 'dependsOn', 'finishes'],
    gives: [],
    adds: [],
    whole: true,
    cached: false,
    run: async (input, ctx) => {
      const { buildManifest, MANIFEST, manifestJson, readCredits, readRenames } = await import('./manifest.mjs');
      const manifest = buildManifest({
        ...input,
        credit: readCredits(ctx.root),
        renames: readRenames(ctx.root),
      });
      writeFileSync(join(outOf(ctx), MANIFEST), manifestJson(manifest));
      ctx.log(`built ${MANIFEST}`);
      return {};
    },
  }),
];

/** @param {readonly Stage[]} stages */
const sectionsOf = (stages) => new Set(stages.flatMap(({ adds }) => adds));

/**
 * Refuses a list that could not be walked in its order: a name used twice, a product two stages give or that is also a
 * Section, a stage that takes what no stage before it gives, or a Section that a stage adds to at or after the stage
 * that takes it.
 * @param {readonly Stage[]} stages
 */
export function assertList(stages) {
  const sections = sectionsOf(stages);
  const names = new Set();
  const given = new Set();
  for (const [at, { name, takes, gives }] of stages.entries()) {
    if (names.has(name)) throw new Error(`stage ${name} is listed twice`);
    names.add(name);
    for (const take of takes) {
      const late = stages.slice(at).find(({ adds }) => adds.includes(take));
      if (late !== undefined) throw new Error(`stage ${name} takes ${take}, which ${late.name} adds to after it`);
      if (!sections.has(take) && !given.has(take)) {
        throw new Error(`stage ${name} takes ${take}, which no stage before it gives`);
      }
    }
    for (const product of gives) {
      if (given.has(product)) throw new Error(`${product} is given by two stages`);
      if (sections.has(product)) throw new Error(`${product} is a Section, which no stage gives`);
      given.add(product);
    }
  }
}

/**
 * Every stage `seed` needs, itself included: those that give what it takes, and for a Section every stage that adds to it.
 * @param {readonly Stage[]} stages
 * @param {readonly Stage[]} seed
 */
const withTaken = (stages, seed) => {
  const needed = new Set(seed);
  for (const stage of needed) {
    for (const take of stage.takes) {
      for (const other of stages) if (other.gives.includes(take) || other.adds.includes(take)) needed.add(other);
    }
  }
  return needed;
};

/**
 * The stages a kind of run walks, in list order.
 * - `full`: every stage.
 * - `byId`: the stages that do not need the whole catalogue.
 * - `fill`: the cached stages and what they take, which compute a share of the cache and write nothing else.
 * - `targets`: the named stages and what they take.
 * Every product a planned stage takes must come from a planned stage before it, so a stage that needs the whole
 * catalogue feeding one that does not is a list error.
 * @param {'full' | 'byId' | 'fill' | 'targets'} mode
 * @param {{ targets?: readonly string[] | undefined; stages?: readonly Stage[] }} [options]
 * @returns {Stage[]}
 */
export function plan(mode, { targets = [], stages = STAGES } = {}) {
  assertList(stages);
  const sections = sectionsOf(stages);
  const named = targets.map((target) => {
    const found = stages.find(({ name }) => name === target);
    if (found === undefined) throw new Error(`no stage ${target}`);
    return found;
  });
  const chosen = {
    full: () => new Set(stages),
    byId: () => new Set(stages.filter(({ whole }) => !whole)),
    fill: () =>
      withTaken(
        stages,
        stages.filter(({ cached }) => cached),
      ),
    targets: () => withTaken(stages, named),
  }[mode]();
  const planned = stages.filter((stage) => chosen.has(stage));
  const given = new Set();
  for (const { name, takes, gives } of planned) {
    for (const take of takes) {
      if (!sections.has(take) && !given.has(take)) {
        throw new Error(`stage ${name} takes ${take}, which no stage in the ${mode} plan gives`);
      }
    }
    for (const product of gives) given.add(product);
  }
  return planned;
}

/**
 * @typedef {object} WalkOptions
 * @property {string} [root] The repository by default.
 * @property {string | undefined} [out] The tree a build writes.
 * @property {string | undefined} [cache] The export cache folder; a walk with none runs over a scratch folder it deletes, so what a
 *   stage reads back it has just kept.
 * @property {ReadonlySet<string> | undefined} [ids]
 * @property {Shard | undefined} [shard]
 * @property {boolean} [prune] The walk saw every row, so once it ends green the cache drops the entries no stage reported
 *   as used (`StageContext`, `keep`).
 * @property {Readonly<Record<string, unknown>>} [given] Products to start from: the stage that gives them is skipped, and with it
 *   what it adds to a Section.
 * @property {(line: string) => void} [log]
 */

/** @param {Pick<Stage, 'gives' | 'adds'>} stage */
const listed = ({ gives, adds }) => [...gives, ...adds].sort().join(', ') || 'nothing';

// What `await` and `JSON.stringify` read of any object, which is no stage's undeclared use of a product.
const PASSIVE_READS = new Set(['then', 'toJSON']);

/**
 * `input` as a stage sees it: frozen, and a read of a product it did not take throws, so an undeclared read fails
 * wherever `tsc` did not catch it. Reads of symbols, `then` and `toJSON` find nothing, so awaiting or logging it works.
 * @param {string} name
 * @param {Record<string, unknown>} input
 */
const guarded = (name, input) =>
  new Proxy(Object.freeze(input), {
    get: (target, key, receiver) => {
      if (typeof key === 'string' && !PASSIVE_READS.has(key) && !Object.hasOwn(target, key)) {
        throw new Error(`stage ${name} read ${key}, which it does not take`);
      }
      return Reflect.get(target, key, receiver);
    },
  });

/**
 * Runs `stages` in order, each over the products of those before it. A stage that gives only products `given` holds is
 * skipped. A `StopWalk` ends the walk where it stands, and a row error is reported one line to an issue; either fails
 * it. With `ids`, an id no stage's `claims` hold fails it too.
 * @param {readonly Stage[]} stages
 * @param {WalkOptions} [options]
 * @returns {Promise<{ products: Record<string, unknown>; failed: boolean }>}
 */
export async function execute(
  stages,
  { root = repo, out, cache, ids, shard, prune = false, given = {}, log = console.log } = {},
) {
  if (shard !== undefined && cache === undefined) throw new Error('a shard fills a cache, so it needs one');
  const sections = sectionsOf(stages);
  for (const product of Object.keys(given)) {
    if (!stages.some(({ gives }) => gives.includes(product))) throw new Error(`no stage gives ${product}`);
  }
  const skipped = new Set(
    stages.filter(({ name, gives }) => {
      const held = gives.filter((product) => Object.hasOwn(given, product));
      if (held.length > 0 && held.length < gives.length)
        throw new Error(`stage ${name} gives more than the products given`);
      return held.length > 0;
    }),
  );
  /** @type {Map<string, unknown>} */
  const products = new Map(Object.entries(given));
  /** @type {Map<string, unknown[]>} */
  const contributions = new Map([...sections].map((section) => [section, []]));
  /** @type {(() => unknown)[]} */
  const cleanups = [];
  /** @type {Map<string, Set<string>>} */
  const kept = new Map();
  const folder = cache ?? makeBuildDir('walk-cache');
  const scratch = cache === undefined ? folder : undefined;
  let failed = false;
  /** @type {{ error: unknown } | undefined} */
  let thrown;
  /** @type {unknown[]} */
  const errors = [];
  /** @param {string} [line] */
  const fail = (line) => {
    if (line !== undefined) log(line);
    failed = true;
  };
  /** @type {StageContext} */
  const ctx = {
    root,
    out,
    cache: folder,
    ids,
    shard,
    log,
    fail,
    onEnd: (cleanup) => cleanups.push(cleanup),
    keep: (kind, keys) => kept.set(kind, new Set([...(kept.get(kind) ?? []), ...keys])),
  };
  try {
    for (const stage of stages) {
      if (skipped.has(stage)) continue;
      for (const take of stage.takes) {
        if (!products.has(take) && !contributions.has(take)) {
          throw new Error(`stage ${stage.name} takes ${take}, which no stage before it gave`);
        }
      }
      const input = guarded(
        stage.name,
        Object.fromEntries(
          stage.takes.map((take) => [take, products.has(take) ? products.get(take) : contributions.get(take)]),
        ),
      );
      const result = await /** @type {(input: unknown, ctx: StageContext) => Promise<Record<string, unknown>>} */ (
        stage.run
      )(input, ctx);
      const returned = Object.keys(result).sort().join(', ') || 'nothing';
      if (returned !== listed(stage)) throw new Error(`stage ${stage.name} returned ${returned}, not ${listed(stage)}`);
      for (const product of stage.gives) products.set(product, result[product]);
      for (const section of stage.adds) contributions.get(section)?.push(.../** @type {unknown[]} */ (result[section]));
    }
    if (ids !== undefined) {
      const claimed = new Set(contributions.get('claims'));
      const unknown = [...ids].filter((id) => !claimed.has(id));
      if (unknown.length > 0) fail(`no source row has: ${unknown.join(' ')}`);
    }
  } catch (error) {
    failed = true;
    // Reporting a stage's error may itself fail, as on a cyclic input: that error is then the stage's.
    try {
      const lines = error instanceof StopWalk ? [] : rowErrorLines(error);
      if (lines === undefined) thrown = { error };
      else for (const line of lines) log(line);
    } catch (inner) {
      thrown = { error: inner };
    }
  } finally {
    // Whatever went wrong, every cleanup runs and the scratch folder goes; their errors are collected, never thrown here.
    for (const cleanup of cleanups.reverse()) {
      try {
        await cleanup();
      } catch (error) {
        errors.push(error);
      }
    }
    try {
      // Only a walk that saw every row and found nothing wrong knows the entries the next one reuses.
      if (prune && !failed && errors.length === 0)
        for (const [kind, keys] of kept) entryFolder(folder, kind).prune(keys);
    } catch (error) {
      errors.push(error);
    }
    try {
      if (scratch !== undefined) rmSync(scratch, { recursive: true, force: true });
    } catch (error) {
      errors.push(error);
    }
  }
  // A stage's error wins over a cleanup's, which is likely its echo and is logged; with none, the first cleanup's is.
  if (thrown !== undefined) {
    for (const error of errors) log(`cleanup failed: ${String(error)}`);
    throw thrown.error;
  }
  if (errors.length > 0) throw errors[0];
  return { products: Object.fromEntries([...products, ...contributions]), failed };
}

/**
 * Walks the plan for what is asked: with `targets` those stages and what they take, else with a `shard` the fill plan,
 * else with `ids` the build by id, else every stage. A full walk over a cache that stays green prunes it.
 * @param {Omit<WalkOptions, 'given' | 'prune'> & { targets?: readonly string[]; given?: Partial<Products> }} options
 * @returns {Promise<{ products: Partial<Products>; failed: boolean }>}
 */
export async function walk({ targets, ...options }) {
  await installJsonnetSources();
  const mode =
    targets !== undefined
      ? 'targets'
      : options.shard !== undefined
        ? 'fill'
        : options.ids !== undefined
          ? 'byId'
          : 'full';
  const { products, failed } = await execute(plan(mode, { targets }), {
    ...options,
    prune: mode === 'full' && options.cache !== undefined,
  });
  return { products: /** @type {Partial<Products>} */ (products), failed };
}

assertList(STAGES);
