// @ts-check
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { evaluateJsonnet } from '../jsonnet/index.mjs';

const root = resolve(import.meta.dirname, '../..');
// Construction-led corrections, not a requirement to list every component material.
/** @type {ReadonlyMap<string, readonly string[]>} */
const materials = new Map([
  ['jerry_can', ['metal']], // Explicit pressed-steel can, despite its polymer-named paint.
  ['fastener_pack', ['paper', 'metal']], // Paperboard packaging and screws.
  ['trauma_kit_pouch', ['fabric']], // Plastic pull tabs are minor fittings.
  ['beach_volleyball', ['plastic']], // Explicit vinyl shell.
  ['jet_injector', ['ceramic']], // Ceramic shell; small alloy nozzle.
  ['sealed_radiation_badge', ['metal']], // The depicted object is a foil pouch.
  ['riding_crop', ['leather', 'plastic']], // Leather and a fibreglass shaft, not rubber.
  ['ammo_pouch', ['leather']],
  ['leather_chest_pouch', ['leather']],
  ['hardened_elbow_guards', ['metal', 'leather']],
  ['spider_shell_forge', ['stone']], // Cement; spider shell is not bone, horn or antler.
]);
const titles = new Map([
  ['plastic_fuel_can', 'Plastic fuel can'],
  ['cigarette', 'Cigarette pack'],
]);
const ids = [...materials.keys(), ...titles.keys(), 'smouldering_ember_carrier', 'forged_shears'];

/**
 * @typedef {object} CatalogueRow The fields of a catalogue row the test reads.
 * @property {string} id
 * @property {string} title
 * @property {{ tags: Readonly<Record<string, readonly string[]>>; keywords?: readonly string[] }} taxonomy
 */

test('construction-led catalogue metadata survives index and exporting-recipe defaults', () => {
  const recipes = readdirSync(resolve(root, 'models/recipes'))
    .filter((name) => name.endsWith('.jsonnet'))
    .sort();
  const expression = `
    local selected(rows) = [
      {id: r.id, title: r.title, taxonomy: r.taxonomy}
      for r in rows if std.member(${JSON.stringify(ids)}, r.id)
    ];
    {
      index: selected(import 'models/index.libsonnet'),
      exports: std.flattenArrays([
        ${recipes.map((name) => `selected(import 'models/recipes/${name}')`).join(',\n')}
      ]),
    }
  `;
  /** @type {Record<string, CatalogueRow[]>} */
  const stages = JSON.parse(evaluateJsonnet(expression, resolve(root, 'tools')));
  for (const [stage, rows] of Object.entries(stages)) {
    for (const id of ids) {
      const matches = rows.filter((row) => row.id === id);
      assert.equal(matches.length, 1, `${stage}: exactly one ${id}`);
      const [row] = matches;
      assert.ok(row, `${stage}: ${id} has no row`);
      const material = materials.get(id);
      if (material) assert.deepEqual(row.taxonomy.tags.material, material, `${stage}: ${id} material`);
      const title = titles.get(id);
      if (title) assert.equal(row.title, title, `${stage}: ${id} title`);
      if (id === 'smouldering_ember_carrier') {
        assert.ok(!row.taxonomy.tags.state?.includes('opened'), `${stage}: lid-on carrier is not opened`);
      }
      if (id === 'forged_shears') {
        assert.ok(
          !row.taxonomy.keywords?.includes('metalworking'),
          `${stage}: sheep shears are not metalworking tools`,
        );
      }
    }
  }
});
