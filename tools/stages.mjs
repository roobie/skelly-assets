// What a build does, as one list of stages and the walker that runs it, so no entry point keeps its own order of the
// build's steps. A stage takes products of earlier stages and gives products of its own; `plan` picks the stages a kind
// of run needs and `walk` runs them. tools/build.mjs is the caller: `--shard` fills the export cache with one share of
// every cached stage.
//
// A stage loads the module that computes for it by a dynamic import of a string literal: it keeps this module free of the
// cycles that make a command line a walker's caller, and a module that reads Jsonnet's output when it loads is imported
// only after the twins are regenerated. No module that computes a cached value may import this module or
// tools/exports.mjs, since a cache key is the import closure of the module that computes (tools/importClosure.mjs).
/** @import { ModelSource } from './check-sources.mjs' */
/** @import { generatedModels } from './exports.mjs' */
/** @import { Shard } from './generation.mjs' */
/** @import { readDependencies } from './packs.mjs' */
/** @import { RestResults } from './restPoke.mjs' */
/** @import { overlapResults, readSitePieces } from './siteOverlap.mjs' */
/** @import { swingResults } from './swingClearance.mjs' */
/** @import { Vocabulary } from './taxonomy.mjs' */
/** @import { BaseIssue } from 'valibot' */
/** @import { bakeWields, WieldSets } from './wields.mjs' */
import { rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { makeBuildDir } from './buildDir.mjs';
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
 * @property {Awaited<ReturnType<typeof bakeWields>>} wieldBakes
 * @property {readonly string[]} claims The ids a stage can build.
 */

/**
 * The products that are lists every stage that adds to one contributes to, concatenated in list order, instead of one
 * stage's own: a new kind of asset adds to them and no stage that reads them is edited.
 * @typedef {'claims'} Section
 */

/**
 * What a stage runs against.
 * @typedef {object} StageContext
 * @property {string} root The repository, or a fixture's.
 * @property {string} cache The export cache folder; a walk given none runs over a scratch folder it deletes.
 * @property {ReadonlySet<string> | undefined} ids The ids a build by id builds.
 * @property {Shard | undefined} shard With one, a stage computes only its share and writes no tree file.
 * @property {(line: string) => void} log
 * @property {(line: string) => void} fail Logs the line and fails the walk, which goes on.
 * @property {(cleanup: () => unknown) => void} onEnd Runs `cleanup` when the walk ends, last first.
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
export const rowErrorLines = (error) =>
  error instanceof Error && 'issues' in error && Array.isArray(error.issues)
    ? error.issues.map(
        (/** @type {BaseIssue<unknown>} */ issue) =>
          `ROW ERROR ${(issue.path ?? []).map((p) => p.key).join('.')}: ${issue.message} (${JSON.stringify(issue.input)})`,
      )
    : undefined;

/**
 * Each stage's results, as `--shard` or a test reads them: the stage's own module does the computing.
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
    run: async (_, { root }) => ({ sources: await (await import('./check-sources.mjs')).modelSources(root) }),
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
    run: async ({ pieces }, { cache, shard }) => ({
      overlaps: (await import('./siteOverlap.mjs')).overlapResults(pieces, { cache, shard }).results,
    }),
  }),
  stage({
    name: 'swing',
    takes: ['pieces'],
    gives: ['swings'],
    adds: [],
    whole: true,
    cached: true,
    run: async ({ pieces }, { cache, shard }) => ({
      swings: (await (await import('./swingClearance.mjs')).swingResults(pieces, { cache, shard })).results,
    }),
  }),
  stage({
    name: 'mobs',
    takes: [],
    gives: [],
    adds: ['claims'],
    whole: false,
    cached: true,
    run: async (_, { root, cache, shard, log }) => {
      const [{ mobCacheReport, mobInputs, mobStore, storedMob }, { readMobRows }, { readSeveredParts }] =
        await Promise.all([import('./mobs.mjs'), import('./layout.mjs'), import('./severedParts.mjs')]);
      const rows = readMobRows(root);
      const plans = new Map((await readSeveredParts(root)).map((plan) => [plan.source.id, plan]));
      const store = mobStore(cache);
      const mine = shard === undefined ? rows : shardUnits(rows, shard);
      const reused = mine.filter((row) => storedMob(store, mobInputs(row, plans.get(row.id))).reused).length;
      log(mobCacheReport(reused, mine.length));
      return { claims: rows.map(({ id }) => id) };
    },
  }),
  // A tool is cached when it has `code`: a tool without it generates every row each time, so a shard has nothing of
  // it to fill and leaves its rows to the build. A shard generates its share of the cached tools' rows; any other
  // walk generates every row. The models other stages read come through `modelOf`, which on a shard generates the
  // ones its share did not.
  stage({
    name: 'exports',
    takes: [],
    gives: ['generated'],
    adds: ['claims'],
    whole: false,
    cached: true,
    run: async (_, { root, cache, shard, log, onEnd }) => {
      const [exports, { recipeTools }, { readRoster }] = await Promise.all([
        import('./exports.mjs'),
        import('./recipeTools.mjs'),
        import('./layout.mjs'),
      ]);
      const tools = await recipeTools();
      const roster = new Set(readRoster(root).map(({ id }) => id));
      const thingRows = exports.rosterSource().filter((row) => roster.has(row.id));
      const units = await exports.withTasks(tools, [
        ...(thingRows.length > 0 ? [{ name: /** @type {const} */ ('thing'), rows: thingRows }] : []),
        ...exports.recipeUnits(root, tools, exports.PRODUCTION_RECIPE_TOOLS),
      ]);
      const wanted = shard === undefined ? units : units.filter(({ name }) => tools[name].code !== undefined);
      const tasks = wanted.flatMap(({ name, tasks }) => tasks.map((task) => ({ tool: name, task })));
      const pool = exports.exportPool(cache);
      onEnd(() => pool.close());
      // Reported when the walk ends, after the stages that take `generated` have generated the models they read.
      onEnd(() => log(exports.cacheReport(pool.usage())));
      await Promise.all((shard === undefined ? tasks : shardUnits(tasks, shard)).map((task) => pool.run(task)));
      return {
        generated: exports.generatedModels(wanted, pool),
        claims: wanted.flatMap(({ rows }) => rows.map(({ id }) => id)),
      };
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
    run: async ({ generated }, { root, cache, shard }) => ({
      rest: (await (await import('./restPoke.mjs')).restPokeResults(generated, { root, cache, shard })).results,
    }),
  }),
  stage({
    name: 'wieldBakes',
    takes: ['generated', 'wieldSets'],
    gives: ['wieldBakes'],
    adds: [],
    whole: true,
    cached: true,
    run: async ({ generated, wieldSets }, { root, cache, shard }) => ({
      wieldBakes: await (await import('./wields.mjs')).bakeWields(generated.modelOf, {
        root,
        sets: wieldSets,
        cache,
        shard,
      }),
    }),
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
 * @property {string} [cache] The export cache folder; a walk with none runs over a scratch folder it deletes, so what a
 *   stage reads back it has just kept.
 * @property {ReadonlySet<string>} [ids]
 * @property {Shard} [shard]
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
export async function execute(stages, { root = repo, cache, ids, shard, given = {}, log = console.log } = {}) {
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
  const folder = cache ?? makeBuildDir('walk-cache');
  const scratch = cache === undefined ? folder : undefined;
  let failed = false;
  /** @param {string} line */
  const fail = (line) => {
    log(line);
    failed = true;
  };
  /** @type {StageContext} */
  const ctx = {
    root,
    cache: folder,
    ids,
    shard,
    log,
    fail,
    onEnd: (cleanup) => cleanups.push(cleanup),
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
      if (unknown.length > 0) fail(`not in the model sources: ${unknown.join(' ')}`);
    }
  } catch (error) {
    const lines = rowErrorLines(error);
    if (error instanceof StopWalk) failed = true;
    else if (lines === undefined) throw error;
    else for (const line of lines) fail(line);
  } finally {
    try {
      for (const cleanup of cleanups.reverse()) await cleanup();
    } finally {
      if (scratch !== undefined) rmSync(scratch, { recursive: true, force: true });
    }
  }
  return { products: Object.fromEntries([...products, ...contributions]), failed };
}

/**
 * Walks the plan for what is asked: with `targets` those stages and what they take, else with a `shard` the fill plan,
 * else with `ids` the build by id, else every stage. `build.mjs` walks only the fill plan so far: its other builds are
 * still its own.
 * @param {Omit<WalkOptions, 'given'> & { targets?: readonly string[]; given?: Partial<Products> }} options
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
  const { products, failed } = await execute(plan(mode, { targets }), options);
  return { products: /** @type {Partial<Products>} */ (products), failed };
}

assertList(STAGES);
