import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { test } from 'node:test';
import { isList } from '../../site/isList.mjs';
import { fillCacheShard } from '../build.mjs';
import { treeMismatches } from '../check-built.mjs';
import { exportPool, exportRecipes } from '../exports.mjs';
import { isObject } from '../facetTerms.mjs';
import { glbJson } from '../glb.mjs';
import { compileJsonnetFile } from '../jsonnet/index.mjs';
import { outputPath, smoothPack } from '../layout.mjs';
import { readRecipes } from '../recipes.mjs';
import { installJsonnetSources } from '../sources.mjs';
import { itemAt } from './itemAt.mjs';

/** @import { ToolItem } from '../packages/thing-authoring-tool/src/catalogue.ts' */
/** @import { readSitePieces } from '../siteOverlap.mjs' */
/** @import { WieldSets } from '../wields.mjs' */
/** @typedef {{ id: string; kind: string; title?: string; source?: string; voxel?: { grain: number }; options?: { mass: string | undefined } }} FixtureRow A row of a recipe file, as far as these tests write one. */

await installJsonnetSources();
const catalogue = (await import('../packages/thing-authoring-tool/src/cli/content.ts')).readCatalogue();
// The gun tool's own exported rows, read as it wrote them.
/** @type {FixtureRow[]} */
const gunRows = JSON.parse(
  readFileSync(join(import.meta.dirname, '../packages/gun-authoring-tool/exports/deadvox.json'), 'utf8'),
);
const inventoryItems = catalogue.items.filter((entry) => entry.exportMass === 'inventory-atom');

/**
 * The gun row of a kind, which the gun tool exports.
 * @param {string} kind
 */
const gunRowOfKind = (kind) => {
  const row = gunRows.find((entry) => entry.kind === kind);
  if (row === undefined) throw new Error(`the gun tool exports no row of kind ${kind}`);
  return structuredClone(row);
};
// A gun row that reads no file, so it exports from any root, and an item row of the thing catalogue.
const gunRow = () => ({ ...gunRowOfKind('part'), title: 'Fixture Gun Part' });
/**
 * A row exporting a catalogue item.
 * @param {string} id
 * @param {ToolItem} item
 * @returns {FixtureRow}
 */
const itemRowOf = (id, item) => ({
  id,
  kind: 'item',
  title: 'Fixture Item',
  source: item.id,
  voxel: { grain: 0.01 },
  options: { mass: item.exportMass },
});
const itemRow = () => itemRowOf(`${gunRow().id}_item`, itemAt(inventoryItems, 0));

/**
 * Runs `work` over a scratch root holding `rows` as the recipe file of `packId`, and a scratch output folder.
 * @param {string} packId
 * @param {readonly FixtureRow[]} rows
 * @param {(root: string, out: string) => Promise<void>} work
 */
const withRoot = async (packId, rows, work) => {
  const root = mkdtempSync(join(tmpdir(), 'build-recipes-'));
  const out = mkdtempSync(join(tmpdir(), 'build-output-'));
  try {
    mkdirSync(join(root, 'models/recipes'), { recursive: true });
    for (const extension of ['jsonnet', 'json'])
      writeFileSync(join(root, 'models/recipes', `${packId}.${extension}`), JSON.stringify(rows));
    await work(root, out);
  } finally {
    rmSync(root, { recursive: true, force: true });
    rmSync(out, { recursive: true, force: true });
  }
};

test('one recipe file builds its gun and item rows into one pack, each in its tool layout', async () => {
  const packId = 'fixture.mixed';
  const gun = gunRow();
  const item = itemRow();
  await withRoot(packId, [gun, item], async (root, out) => {
    await exportRecipes({ root, out, tools: ['gun', 'thing'] });
    const base = join(out, outputPath(packId, '.keep'), '..');
    /** @type {{ id: string }} */
    const written = JSON.parse(readFileSync(join(base, 'gungen', `${gun.id}.model.json`), 'utf8'));
    assert.equal(written.id, gun.id);
    assert.ok(!existsSync(join(base, 'gungen/index.json')));
    /** @type {{ id: string }[]} */
    const index = JSON.parse(readFileSync(join(base, 'things/index.json'), 'utf8'));
    assert.deepEqual(
      index.map(({ id }) => id),
      [item.id],
    );
    for (const id of [gun.id, item.id]) assert.ok(existsSync(join(base, 'assets/models', `${id}.glb`)), id);
  });
});

/** @param {string} directory */
const filesUnder = (directory) =>
  readdirSync(directory, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(directory, join(entry.parentPath, entry.name)))
    .sort();

// The names of a GLB's part nodes: the nodes that carry a part in their extras.
/** @param {Buffer} bytes */
const glbPartNodes = (bytes) =>
  glbJson(bytes)
    .nodes.filter((node) => node.extras?.part !== undefined)
    .map(({ name }) => {
      if (name === undefined) throw new Error('a part node of the GLB has no name');
      return name;
    })
    .sort();

test('the driver reports every file it wrote, and each model with the part nodes its GLB carries', async () => {
  const packId = 'fixture.mixed';
  await withRoot(packId, [gunRow(), itemRow()], async (root, out) => {
    const { models, files } = await exportRecipes({ root, out, tools: ['gun', 'thing'] });
    assert.deepEqual([...files].sort(), filesUnder(out));
    assert.ok(models.length > 0);
    for (const model of models) {
      assert.equal(model.pack, packId);
      assert.ok(
        files.includes(outputPath(model.pack, model.path)),
        `${model.id} names a file the driver did not write`,
      );
      assert.ok(model.nodes.length > 0, `${model.id} has no part node`);
      assert.deepEqual([...model.nodes].sort(), glbPartNodes(readFileSync(join(out, model.pack, model.path))));
    }
  });
});

test('the tools left out of a run write nothing', async () => {
  const packId = 'fixture.mixed';
  await withRoot(packId, [gunRow(), itemRow()], async (root, out) => {
    await exportRecipes({ root, out, tools: ['gun'] });
    assert.ok(existsSync(join(out, packId, 'gungen')));
    assert.ok(!existsSync(join(out, packId, 'things')));
  });
});

test('an id build writes only the requested row, at its pack path with its smooth copy, and no pack index', async () => {
  const packId = 'fixture.mixed';
  const item = itemRow();
  await withRoot(packId, [gunRow(), item], async (root, out) => {
    await exportRecipes({ root, out, tools: ['gun', 'thing'], ids: new Set([item.id]) });
    const expected = [
      ...[`things/${item.id}.model.json`, `assets/models/${item.id}.glb`].map((file) => outputPath(packId, file)),
      outputPath(smoothPack(packId), `assets/models/${item.id}.glb`),
    ];
    assert.deepEqual(filesUnder(out), expected.sort());
  });
});

test('a row of a kind no tool owns fails before any output', async () => {
  await withRoot('fixture.unowned', [gunRow(), { ...itemRow(), kind: 'unowned_kind' }], async (root, out) => {
    await assert.rejects(exportRecipes({ root, out, tools: ['gun', 'thing'] }), /no tool owns/);
    assert.ok(!existsSync(join(out, 'fixture.unowned')));
  });
});

test('one id in both partitions of one pack fails before any output', async () => {
  const gun = gunRow();
  await withRoot('fixture.clash', [gun, { ...itemRow(), id: gun.id }], async (root, out) => {
    await assert.rejects(exportRecipes({ root, out, tools: ['gun', 'thing'] }), /two tools/);
    assert.ok(!existsSync(join(out, 'fixture.clash')));
  });
});

// A catalogue row becomes a model only through the recipe of the pack models/catalogue/packs.libsonnet assigns it, and
// a recipe that leaves out its catalogue rows fails nothing else.
test('every catalogue row is exported by its assigned pack', () => {
  const scratch = mkdtempSync(join(tmpdir(), 'catalogue-packs-'));
  try {
    const source = join(scratch, 'packs.jsonnet');
    writeFileSync(source, "(import 'models/catalogue/packs.libsonnet').packs\n");
    const exported = new Set(
      readRecipes().flatMap(({ packId, value }) => {
        assert.ok(isList(value), `the recipe file of ${packId} is no list of rows`);
        return value.map((row) => {
          assert.ok(isObject(row), `a row of the recipe file of ${packId} is no object`);
          return `${packId} ${row.source}`;
        });
      }),
    );
    /** @type {Record<string, string>} */
    const assigned = JSON.parse(compileJsonnetFile(source));
    for (const [id, packId] of Object.entries(assigned)) {
      assert.ok(exported.has(`${packId} ${id}`), `${packId} does not export catalogue row ${id}`);
    }
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
});

// A fleet with no vehicle and no wield set, so a fixture root's shards measure no vehicle and bake no wield: the
// fixture rows are neither vehicles nor a doll and its weapons. With no vehicle, `grain` is never read; it is there
// because the type requires it.
/** @type {ReturnType<typeof readSitePieces>} */
const NO_VEHICLES = { grain: 0.03125, fits: [], roles: [], motions: {}, vehicles: {} };
/** @type {WieldSets} */
const NO_WIELDS = {};

/** @param {string} cache */
const cacheEntries = (cache) => (existsSync(cache) ? filesUnder(cache).length : 0);

// CI generates a clean build in shards and then builds the tree from their merged caches: a row no shard generated
// would be generated by that last build instead, and the tree must be the one an uncached build writes. The fixture
// holds a row of each production recipe tool, so a hit equals a fresh export for every tool's rows.
test("a tree built from its shards' caches is generated by the shards and equals an uncached build", async () => {
  const rows = inventoryItems.slice(0, 3).map((item) => itemRowOf(`${item.id}_shard`, item));
  await withRoot('fixture.shards', [gunRow(), ...rows], async (root, out) => {
    writeFileSync(join(root, 'models/export.json'), '{}');
    const cache = join(out, '.cache');
    /** @type {number[]} */
    const filled = [];
    for (const index of [1, 2]) {
      await fillCacheShard({ root, shard: { index, count: 2 }, cache, sitePieces: NO_VEHICLES, wieldSets: NO_WIELDS });
      filled.push(cacheEntries(cache));
    }
    const [first, second] = filled;
    assert.ok(first !== undefined && second !== undefined, 'both shards were filled');
    assert.ok(first > 0 && second > first, `each shard generates a share: ${filled}`);
    const pool = exportPool(cache);
    try {
      await exportRecipes({ root, out: join(out, 'cached'), tools: ['gun', 'thing'], pool });
    } finally {
      await pool.close();
    }
    assert.equal(cacheEntries(cache), second);
    await exportRecipes({ root, out: join(out, 'uncached'), tools: ['gun', 'thing'] });
    assert.deepEqual(treeMismatches(join(out, 'uncached'), join(out, 'cached')), []);
  });
});

// A gun row's export reads the file it names, so that file is part of its cache key.
test('a gun row is reused from the cache until the file it names changes', async () => {
  const { loadExportRecipe } = await import('../packages/gun-authoring-tool/src/cli/exportRecipe.ts');
  const { exportCache } = await import('../packages/thing-export/src/cache.ts');
  const row = gunRowOfKind('cartridge');
  const { source: file } = row;
  assert.ok(file !== undefined, 'a cartridge row names the file it reads');
  const root = mkdtempSync(join(tmpdir(), 'gun-cache-'));
  try {
    const source = join(root, file);
    mkdirSync(join(source, '..'), { recursive: true });
    const text = readFileSync(join(import.meta.dirname, '../..', file), 'utf8');
    writeFileSync(source, text);
    const cache = exportCache(root, 'cache', 'code');
    const reusedAfter = () => {
      const { entry } = cache.export(itemAt(loadExportRecipe([row], root), 0));
      assert.ok(entry !== undefined, 'a gun row is cached by what it names');
      return entry.reused;
    };
    assert.deepEqual([reusedAfter(), reusedAfter()], [false, true]);
    writeFileSync(source, `${text}\n`);
    assert.equal(reusedAfter(), false);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

// The cache would otherwise keep an entry for every edit ever built.
test('a complete build keeps exactly the cache entries it used, and a rebuild reuses every one', async () => {
  const items = inventoryItems.slice(0, 2);
  /** @param {ToolItem} item */
  const rowOf = (item) => itemRowOf(`${item.id}_kept`, item);
  /**
   * @param {string} root
   * @param {string} out
   * @param {string} cache
   */
  const build = async (root, out, cache) => {
    const pool = exportPool(cache);
    try {
      await exportRecipes({ root, out, tools: ['gun', 'thing'], pool });
      await pool.prune();
      return pool.usage();
    } finally {
      await pool.close();
    }
  };
  await withRoot('fixture.kept', [gunRow(), ...items.map(rowOf)], async (root, out) => {
    const cache = join(out, '.cache');
    await build(root, join(out, 'first'), cache);
    const recipe = JSON.stringify([gunRow(), rowOf(itemAt(items, 0))]);
    for (const extension of ['jsonnet', 'json'])
      writeFileSync(join(root, 'models/recipes', `fixture.kept.${extension}`), recipe);
    await build(root, join(out, 'second'), cache);
    assert.equal(
      cacheEntries(cache),
      6,
      'the gun row and the one item row left, a GLB, its smooth copy and a JSON file each',
    );
    assert.deepEqual(await build(root, join(out, 'third'), cache), { reused: 2, generated: 0 });
  });
});
