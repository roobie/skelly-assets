// What a build does to export models: the pool that generates them on worker threads, a recipe file's rows split by owning
// tool and written into a pack, the roster's rows, and what each model takes from its source row. tools/build.mjs and
// tools/stages.mjs walk them; the library's own tests and tools import them from here.
/** @import { GeneratedModel, WrittenRecipe } from './packages/thing-export/src/files.ts' */
/** @import { RecipeRow } from './packages/thing-export/src/recipe.ts' */
/** @import { ModelSource } from './sourceReport.mjs' */
/** @import { WornOn } from './dress.mjs' */
/** @import { generateRow, RecipeTask, RecipeTool, RecipeToolName } from './recipeTools.mjs' */
/** @import { WorkerPool } from './workerPool.mjs' */
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { wornOnParts } from './dress.mjs';
import { entryFolder } from './entryFolder.mjs';
import { tagsOf } from './facetTerms.mjs';
import { outputPath, smoothPack } from './layout.mjs';
import { readRecipes } from './recipes.mjs';
import { recipeTools } from './recipeTools.mjs';
import { installJsonnetSources } from './sources.mjs';
import { workerPool } from './workerPool.mjs';

const here = import.meta.dirname;
const repo = resolve(here, '..');

/** @typedef {WrittenRecipe['models'][number]} WrittenModel */

/**
 * One model a recipe export wrote.
 * @typedef {object} RecipeModel
 * @property {string} id
 * @property {string} kind
 * @property {string} pack
 * @property {string} path The GLB's logical path under the pack.
 * @property {{ pack: string; path: string }} smooth The smooth copy's pack and its GLB's logical path under it.
 * @property {readonly string[]} nodes The GLB's part node names from the resolved assembly.
 * @property {WrittenModel['label'] | undefined} [label]
 * @property {WrittenModel['paintable'] | undefined} [paintable]
 * @property {WrittenModel['covers'] | undefined} [covers]
 * @property {WrittenModel['soleLift'] | undefined} [soleLift]
 * @property {number | undefined} [massKg]
 * @property {number | undefined} [volumeM3]
 */

/**
 * @typedef {object} RecipePool
 * @property {(task: RecipeTask) => Promise<GeneratedModel>} run
 */

/**
 * What generates a build's models and remembers the rows that failed to export, which a stage that reads models must not
 * ask for again: it would generate the failing row a second time and stop the walk on its error.
 * @typedef {RecipePool & { leaveOut: (ids: readonly string[]) => void; leftOut: ReadonlySet<string> }} ExportPool
 */

/** @typedef {{ reused: number; generated: number }} CacheUsage */

// Every model is generated on a worker thread; the files are written here in source order, so the tree does not
// depend on which model finished first. With a cache folder, unchanged models come from it (recipeTools.mjs, generateRow),
// and the pool records each tool's entries it used, so a complete build can report and keep exactly those.
/** @param {string} [cache] */
export const exportPool = (cache) => {
  /** @type {Set<string>} */
  const leftOut = new Set();
  /** @type {WorkerPool<typeof generateRow>} */
  const pool = workerPool(new URL('./recipeTools.mjs', import.meta.url), 'generateRow');
  /** @type {Map<string, Set<string>>} */
  const used = new Map();
  /** @type {CacheUsage} */
  const counts = { reused: 0, generated: 0 };
  return {
    /** @type {RecipePool['run']} */
    run: async (task) => {
      /** @type {GeneratedModel} */
      const generated = await pool.run({ ...task, cache });
      if (generated.entry === undefined) counts.generated += 1;
      else {
        // A model counts once, the first time it is run: a stage that reads a model another has written is no reuse.
        const kept = used.get(task.tool) ?? new Set();
        if (!kept.has(generated.entry.key)) counts[generated.entry.reused ? 'reused' : 'generated'] += 1;
        used.set(task.tool, kept.add(generated.entry.key));
      }
      return generated;
    },
    close: () => pool.close(),
    leaveOut: (/** @type {readonly string[]} */ ids) => {
      for (const id of ids) leftOut.add(id);
    },
    leftOut,
    // How many models this pool took from the cache and how many it generated.
    usage: () => ({ ...counts }),
    // Every entry of a tool's cache but those this pool used goes; only a build that ran every row may prune.
    prune: async () => {
      if (cache === undefined) throw new Error('an export pool with no cache has no entries to prune');
      for (const [name, tool] of Object.entries(await recipeTools())) {
        if (tool.code !== undefined) entryFolder(cache, name).prune(used.get(name) ?? new Set());
      }
    },
  };
};

/**
 * What `use` gives on an export pool of its own, closed once `use` settles.
 * @template T
 * @param {(pool: RecipePool) => Promise<T>} use
 */
const withOwnPool = async (use) => {
  const pool = exportPool();
  try {
    return await use(pool);
  } finally {
    await pool.close();
  }
};

/** @param {CacheUsage} usage */
export const cacheReport = ({ reused, generated }) => `export cache: ${reused} model(s) reused, ${generated} generated`;

/**
 * A row's `kind` and `id` as written, before any loader has checked the row.
 * @param {unknown} row
 */
const rowHead = (row) =>
  typeof row === 'object' && row !== null
    ? { kind: 'kind' in row ? row.kind : undefined, id: 'id' in row ? row.id : undefined }
    : { kind: undefined, id: undefined };

/**
 * The ids of `rows`, as written, before any loader has checked them.
 * @param {readonly unknown[]} rows
 * @returns {string[]}
 */
export const rowIds = (rows) =>
  rows.flatMap((row) => {
    const { id } = rowHead(row);
    return typeof id === 'string' ? [id] : [];
  });

/**
 * Splits one recipe file's rows by owning tool, before any loader sees them.
 * @param {string} packId
 * @param {unknown} rows
 * @param {Readonly<Record<string, { readonly kinds: readonly string[] }>>} tools
 * @returns {Record<string, unknown[]>}
 */
export function partitionRecipe(packId, rows, tools) {
  if (!Array.isArray(rows)) throw new Error(`models/recipes/${packId}: a recipe file is an array of rows`);
  const partitions = Object.entries(tools).map(([name, { kinds }]) => ({
    name,
    kinds,
    /** @type {unknown[]} */
    rows: [],
  }));
  /** @type {Map<string, (typeof partitions)[number]>} */
  const owners = new Map();
  for (const partition of partitions) {
    for (const kind of partition.kinds) {
      const other = owners.get(kind);
      if (other !== undefined) throw new Error(`kind ${kind} is owned by both ${other.name} and ${partition.name}`);
      owners.set(kind, partition);
    }
  }
  for (const row of rows) {
    const { kind, id } = rowHead(row);
    const owner = typeof kind === 'string' ? owners.get(kind) : undefined;
    if (owner === undefined) throw new Error(`models/recipes/${packId}: ${id} has kind ${kind}, which no tool owns`);
    owner.rows.push(row);
  }
  /** @type {Map<unknown, string>} */
  const seen = new Map();
  for (const { name, rows: partition } of partitions) {
    for (const row of partition) {
      const { id } = rowHead(row);
      const other = seen.get(id);
      if (other !== undefined && other !== name) {
        throw new Error(`models/recipes/${packId}: ${id} is exported by two tools, ${other} and ${name}`);
      }
      seen.set(id, name);
    }
  }
  return Object.fromEntries(partitions.map(({ name, rows }) => [name, rows]));
}

/** @typedef {Readonly<Record<RecipeToolName, RecipeTool>>} RecipeTools */

/**
 * Each recipe file's rows of the named tools, one unit per pack and tool, in source order.
 * @param {string} root
 * @param {RecipeTools} tools
 * @param {readonly RecipeToolName[]} names
 */
export function recipeUnits(root, tools, names) {
  for (const name of names) if (!Object.hasOwn(tools, name)) throw new Error(`no recipe tool ${name}`);
  const packs = readRecipes(root).map(({ packId, value }) => ({
    packId,
    partitions: partitionRecipe(packId, value, tools),
  }));
  return packs.flatMap(({ packId, partitions }) =>
    names.flatMap((name) => {
      const rows = partitions[name];
      return rows !== undefined && rows.length > 0 ? [{ packId, name, rows }] : [];
    }),
  );
}

/**
 * Each unit with its tool's tasks, one per row, which loads (and so checks) every unit's rows; past that load each row
 * is a RecipeRow.
 * @template {{ name: RecipeToolName; rows: readonly unknown[] }} Unit
 * @param {RecipeTools} tools
 * @param {readonly Unit[]} units
 * @returns {Promise<(Omit<Unit, 'rows'> & { rows: readonly RecipeRow[]; tasks: readonly unknown[] })[]>}
 */
export const withTasks = (tools, units) =>
  Promise.all(
    units.map(async (unit) => {
      const tasks = await tools[unit.name].tasks(unit.rows);
      return { ...unit, rows: /** @type {readonly RecipeRow[]} */ (unit.rows), tasks };
    }),
  );

/**
 * The units' models as tools/restPoke.mjs reads them, generated through the pool, so a shard checks garments with no
 * tree.
 * @param {readonly { name: RecipeToolName; rows: readonly RecipeRow[]; tasks: readonly unknown[] }[]} units
 * @param {ExportPool} pool
 */
export const generatedModels = (units, pool) => {
  const runs = new Map(
    units.flatMap(({ name, rows, tasks }) =>
      rows.map((row, at) => /** @type {const} */ ([row.id, { tool: name, task: tasks[at] }])),
    ),
  );
  return {
    // Read when a stage runs, so the rows the export left out by then are out.
    get models() {
      return units.flatMap(({ rows }) =>
        rows.filter(({ id }) => !pool.leftOut.has(id)).map(({ id, taxonomy }) => ({ id, tags: tagsOf(taxonomy) })),
      );
    },
    /** @param {string} id */
    modelOf: async (id) => {
      const run = runs.get(id);
      if (run === undefined) throw new Error(`no generated model ${id}`);
      if (pool.leftOut.has(id)) throw new Error(`${id} failed to export`);
      const { glb, modelEntry } = await pool.run(run);
      // A GLB crosses back from a worker thread as a plain Uint8Array, and the GLB readers take a Buffer, as a tree gives.
      return { glb: Buffer.from(glb.buffer, glb.byteOffset, glb.byteLength), entry: modelEntry };
    },
  };
};

/**
 * Builds each recipe file of root's models/recipes/ through the named tools into out/<packId>/, in each tool's layout.
 * Every file is partitioned and loaded (and so checked) before any output is written. Returns every model written, with
 * its pack, kind, GLB path under the pack, part node names and label, and every file written as <packId>/<logical path>.
 * A caller exporting more than recipes passes its own pool, so every export shares the cores. With an `ids` set, every
 * row is still loaded, since a loader may check rows against each other, but only those rows are written, and no pack
 * index, which would misstate the pack.
 * @param {object} options
 * @param {string} [options.root]
 * @param {string} [options.out]
 * @param {readonly RecipeToolName[]} options.tools
 * @param {RecipePool} [options.pool] Generates each row; the default is a pool of worker threads.
 * @param {ReadonlySet<string> | undefined} [options.ids]
 * @returns {Promise<{ models: RecipeModel[]; files: string[] }>}
 */
export async function exportRecipes({ root = repo, out = join(repo, 'built'), tools: names, pool, ids }) {
  await installJsonnetSources();
  const tools = await recipeTools();
  const units = await withTasks(tools, recipeUnits(root, tools, names));
  const selected =
    ids === undefined
      ? units
      : units
          .map((unit) => ({
            ...unit,
            tasks: unit.rows.flatMap((row, at) => (ids.has(row.id) ? [unit.tasks[at]] : [])),
          }))
          .filter(({ tasks }) => tasks.length > 0);
  /** @param {RecipePool} generator */
  const generate = (generator) =>
    Promise.all(
      selected.map(async (unit) => ({
        ...unit,
        generated: await Promise.all(unit.tasks.map((task) => generator.run({ tool: unit.name, task }))),
      })),
    );
  const packs = pool ? await generate(pool) : await withOwnPool(generate);
  /** @type {RecipeModel[]} */
  const models = [];
  /** @type {string[]} */
  const files = [];
  for (const { packId, name, generated } of packs) {
    const written = await writePack(out, packId, tools[name], generated, { index: ids === undefined });
    models.push(...written.models);
    files.push(...written.files);
  }
  return { models, files };
}

/**
 * Writes one pack's generated models into out/<packId>/ in its tool's layout, each GLB with its sidecar, and its smooth
 * copy at the same path in out/<packId>.smooth/, and with `index` the pack's index if the tool keeps one. Returns each
 * model written, with its pack and its smooth copy's, and every file written as <packId>/<logical path>.
 * @param {string} out
 * @param {string} packId
 * @param {Pick<RecipeTool, 'directory' | 'index'>} tool
 * @param {readonly GeneratedModel[]} generated
 * @param {{ index: boolean }} options
 * @returns {Promise<{ models: RecipeModel[]; files: string[] }>}
 */
async function writePack(out, packId, tool, generated, { index }) {
  const { writeModelExports } = await import('./packages/thing-export/src/files.ts');
  /** @param {string} pack */
  const base = (pack) => resolve(out, outputPath(pack, tool.directory), '..');
  const smooth = smoothPack(packId);
  const written = writeModelExports(generated, base(packId), tool.directory, {
    index: index && tool.index,
    smoothBase: base(smooth),
  });
  return {
    models: written.models.map(
      ({ id, kind, path, partNodes, label, paintable, covers, soleLift, building, physical }) => ({
        id,
        kind,
        pack: packId,
        path,
        smooth: { pack: smooth, path },
        nodes: partNodes,
        label,
        paintable,
        covers,
        soleLift,
        ...(building === undefined ? {} : { building }),
        massKg: physical?.massKg,
        volumeM3: physical?.volumeM3,
      }),
    ),
    files: [
      ...written.files.map((file) => outputPath(packId, file)),
      ...written.smoothFiles.map((file) => outputPath(smooth, file)),
    ],
  };
}

// The tools that write the recipe files of a production build.
/** @type {readonly RecipeToolName[]} */
export const PRODUCTION_RECIPE_TOOLS = ['gun', 'thing'];

/**
 * Each model's title and taxonomy from its source row, keyed by pack and id; the models built and the models whose
 * sources were read must be the same set, so no model reaches the manifest without its title and taxonomy having been
 * checked.
 * @template {{ pack: string; id: string }} Model
 * @param {readonly Model[]} models
 * @param {readonly ModelSource[]} sources
 * @returns {(Model & { title: unknown; taxonomy: unknown })[]}
 */
export function withSources(models, sources) {
  /** @param {{ pack: string; id: string }} model */
  const key = ({ pack, id }) => `${pack}/${id}`;
  const byModel = new Map(sources.map((entry) => [key(entry), entry]));
  const built = new Set(models.map(key));
  const unread = models.map(key).filter((model) => !byModel.has(model));
  const unbuilt = [...byModel.keys()].filter((model) => !built.has(model));
  if (unread.length > 0 || unbuilt.length > 0) {
    throw new Error(
      `model sources and built models differ: built without a source row ${unread.join(' ') || '(none)'}; ` +
        `source row not built ${unbuilt.join(' ') || '(none)'}`,
    );
  }
  return models.flatMap((model) => {
    const source = byModel.get(key(model));
    return source === undefined ? [] : [{ ...model, title: source.title, taxonomy: source.taxonomy }];
  });
}

/**
 * Each model with the doll part it sits on, if it is worn (tools/dress.mjs, `wornOnParts`), read from its taxonomy.
 * @template {{ id: string; taxonomy?: unknown }} Model
 * @param {readonly Model[]} models
 * @param {Parameters<typeof wornOnParts>[1]} dressing
 * @param {Parameters<typeof wornOnParts>[2]} dollParts
 * @returns {(Model & { wornOn?: WornOn })[]}
 */
export function withWornOn(models, dressing, dollParts) {
  const wornOn = wornOnParts(
    models.map(({ id, taxonomy }) => ({ id, tags: tagsOf(taxonomy) })),
    dressing,
    dollParts,
  );
  return models.map((model) => {
    const worn = wornOn.get(model.id);
    return worn === undefined ? model : { ...model, wornOn: worn };
  });
}

/**
 * The roster's source rows: TAT's catalogue export, which the roster selects from. They are the thing tool's rows, which
 * its tasks parse.
 * @returns {readonly RecipeRow[]}
 */
export const rosterSource = () =>
  JSON.parse(readFileSync(join(here, 'packages/thing-authoring-tool/exports/deadvox.json'), 'utf8'));

/**
 * Builds the ids of the roster's source rows into out, each roster id into its pack as the thing tool writes a recipe's
 * (writePack), and an id outside the roster flat; with `index`, a complete build's, each pack's index too. A row that
 * fails is reported and left out, so every other row still builds; the ids of those are returned as `failed`.
 * @param {RecipeTool} thing
 * @param {readonly RecipeRow[]} rows
 * @param {readonly string[]} ids
 * @param {string} out
 * @param {ReadonlyMap<string, { packId: string }>} roster
 * @param {RecipePool} pool
 * @param {{ index: boolean }} options
 */
export async function buildRoster(thing, rows, ids, out, roster, pool, { index }) {
  /** @type {string[]} */
  const failed = [];
  const tasks = await thing.tasks(rows);
  const wanted = rows.flatMap((row, at) => (ids.includes(row.id) ? [{ id: row.id, task: tasks[at] }] : []));
  const results = await Promise.all(
    wanted.map(async ({ id, task }) => {
      try {
        return { id, generated: await pool.run({ tool: 'thing', task }) };
      } catch (reason) {
        return { id, reason };
      }
    }),
  );
  /** @type {Map<string, GeneratedModel[]>} */
  const packs = new Map();
  for (const result of results) {
    const { id } = result;
    if (!('generated' in result)) {
      console.log(`EXPORT FAILED ${id}: ${result.reason instanceof Error ? result.reason.message : result.reason}`);
      failed.push(id);
      continue;
    }
    const { generated } = result;
    const row = roster.get(id);
    if (row) packs.set(row.packId, [...(packs.get(row.packId) ?? []), generated]);
    else {
      writeFileSync(join(out, `${id}.glb`), generated.glb);
      writeFileSync(join(out, `${id}.smooth.glb`), generated.smoothGlb);
      console.log(`built ${id}.glb and ${id}.smooth.glb`);
    }
  }
  const models = [];
  const files = [];
  for (const [packId, generated] of packs) {
    const written = await writePack(out, packId, thing, generated, { index });
    models.push(...written.models);
    files.push(...written.files);
  }
  for (const file of files) console.log(`built ${file}`);
  return { failed, models, files };
}
