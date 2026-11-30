import assert from 'node:assert/strict';
import { test } from 'node:test';
import showcasePaint from '../../models/showcase-paint.json' with { type: 'json' };
import { dollDressings, dollModels, readDressing } from '../dress.mjs';
import { installJsonnetSources } from '../sources.mjs';

await installJsonnetSources();
const { readCatalogue, readItems } = await import('../packages/thing-authoring-tool/src/cli/content.ts');
const { buildItem } = await import('../packages/thing-authoring-tool/src/catalogue.ts');
const { settings } = await import('../packages/thing-authoring-tool/src/settings.ts');
const { exportItem } = await import('../packages/thing-authoring-tool/src/exports.ts');
const { MATERIALS, PAINT_AREAS } = await import('../packages/thing-core/src/materials.ts');
const repo = new URL('../..', import.meta.url).pathname;
const areas = (item) => [...new Set(item.parts.flatMap(({ paintable = [] }) => paintable))].sort();
const items = readCatalogue().items;

test('each doll model declares skin, and every exposed skin part is repaintable', () => {
  for (const dressing of dollDressings(readDressing(repo))) {
    for (const item of readItems(dollModels(dressing))) {
      assert.ok(areas(item).includes('skin'), item.id);
      const built = buildItem(item, settings);
      for (const part of item.parts) {
        const skin = built.report.resolved.defs.get(part.id).solids.some(({ slot }) => slot === 'skin');
        if (skin) assert.ok(part.paintable?.includes('skin'), `${item.id}/${part.id}`);
      }
    }
  }
});

test('ground models and their complete worn twins declare the same areas', () => {
  const ground = new Map(
    items.filter((item) => !item.id.includes('_worn') && areas(item).length).map((item) => [item.id, item]),
  );
  for (const [id, item] of ground) {
    const twins = items.filter((other) => other.id.startsWith(`${id}_worn`));
    if (!twins.length) continue;
    for (const twin of twins) {
      if (twin.id === `${id}_worn` || twin.id === `${id}_worn_jacket`) {
        assert.deepEqual(areas(twin), areas(item), twin.id);
      }
      // A posed sleeve or shaft can only declare the areas it actually draws.
      assert.ok(
        areas(twin).every((area) => areas(item).includes(area)),
        `${twin.id}: an area absent on ${id}`,
      );
    }
    assert.deepEqual([...new Set(twins.flatMap(areas))].sort(), areas(item), id);
  }
});

test('the shared showcase map gives independently marked surfaces contrasting finishes', () => {
  for (const [area, finish] of Object.entries(showcasePaint)) {
    assert.ok(Object.hasOwn(PAINT_AREAS, area), area);
    assert.ok(Object.hasOwn(MATERIALS, finish), finish);
  }
  for (const item of items.filter((item) => areas(item).some((area) => Object.hasOwn(showcasePaint, area)))) {
    const declared = areas(item);
    assert.equal(new Set(declared.map((area) => showcasePaint[area])).size, declared.length, item.id);
    const { glb, modelEntry } = exportItem(
      item,
      settings,
      { id: item.id, file: 'assets/models/fixture.glb' },
      { voxelGrain: 0.02 },
    );
    const bytes = Buffer.from(glb);
    const json = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString());
    const exported = [
      ...new Set(json.materials.flatMap(({ extras }) => (extras?.paintable ? [extras.paintable] : []))),
    ].sort();
    assert.deepEqual(exported, declared, item.id);
    assert.deepEqual([...modelEntry.paintable].sort(), declared, item.id);
  }
});

test('every declared area uses the shared vocabulary and colours authored geometry', () => {
  for (const item of items.filter((item) => areas(item).length)) {
    for (const area of areas(item)) assert.ok(Object.hasOwn(PAINT_AREAS, area), `${item.id}/${area}`);
    // buildPart validates each declaration against its actual solids, not just its finish table.
    assert.doesNotThrow(() => buildItem(item, settings), item.id);
  }
});
