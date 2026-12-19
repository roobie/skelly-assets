import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { test } from 'node:test';
import { isList } from '../../site/isList.mjs';
import { exportPool, exportRecipes } from '../exports.mjs';
import { isObject } from '../facetTerms.mjs';
import { glbJson } from '../glb.mjs';
import { compileJsonnetFile } from '../jsonnet/index.mjs';
import { outputPath, smoothPack } from '../layout.mjs';
import { readRecipes } from '../recipes.mjs';
import { itemAt } from './itemAt.mjs';
import { gunRow, gunRowOfKind, inventoryItems, itemRow, itemRowOf, withRoot } from './recipeFixtures.mjs';

/** @import { ToolItem } from '../packages/thing-authoring-tool/src/catalogue.ts' */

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

/** @param {string} cache */
const cacheEntries = (cache) => (existsSync(cache) ? filesUnder(cache).length : 0);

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
