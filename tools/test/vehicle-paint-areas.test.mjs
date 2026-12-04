// @ts-check
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { lookup } from '../../site/lookup.mjs';
import { evaluateJsonnet } from '../jsonnet/index.mjs';
import { readPlacements } from '../placements.mjs';
import { installJsonnetSources } from '../sources.mjs';

await installJsonnetSources();
const { readItems } = await import('../packages/thing-authoring-tool/src/cli/content.ts');
const { exportItem } = await import('../packages/thing-authoring-tool/src/exports.ts');
const { settings } = await import('../packages/thing-authoring-tool/src/settings.ts');

const repo = new URL('../..', import.meta.url).pathname;

test('showcase vehicle sites seed contrasting finishes for each authored area', () => {
  const placements = readPlacements(repo);
  /** @type {[vehicle: string, area: string, sites: string[]][]} */
  const cases = [
    ['police_car', 'roof_paint', ['shell']],
    ['city_bus', 'band', ['shell']],
    ['muscle_car', 'stripe', ['shell', 'bonnet', 'boot_lid']],
  ];
  for (const [vehicle, area, sites] of cases) {
    for (const id of sites) {
      const site = lookup(placements, vehicle, 'vehicle').sites.find((site) => site.id === id);
      assert.ok(site?.finish, `${vehicle}/${id}: a site with a finish`);
      assert.equal(typeof site.finish.paint, 'string', `${vehicle}/${id}: paint`);
      assert.equal(typeof site.finish[area], 'string', `${vehicle}/${id}: ${area}`);
      assert.notEqual(site.finish.paint, site.finish[area], `${vehicle}/${id}: contrasting finishes`);
    }
  }
});

/** @type {[item: string, area: string][]} */
const secondAreas = [
  ['police_car_shell', 'roof_paint'],
  ['city_bus_shell', 'band'],
  ['muscle_car_bonnet', 'stripe'],
];
for (const [id, area] of secondAreas) {
  test(`${id} exposes its authored second paint area`, () => {
    const [item] = readItems([id]);
    assert.ok(item, `${id} is an item`);
    const [part] = item.parts;
    assert.ok(part?.paintable && part.params?.pieces, `${id} has a paintable part that draws pieces`);
    assert.ok(part.paintable.includes('paint'));
    assert.ok(part.paintable.includes(area));
    /** @type {{ slot?: string }[]} */
    const solids = JSON.parse(part.params.pieces);
    assert.ok(solids.some(({ slot }) => slot === area));
    assert.notEqual(part.finish.paint, part.finish[area], 'the two authored finishes contrast');
  });
}

test('a two-tone car exports distinct named paint materials in voxel and smooth GLBs', () => {
  const [item] = readItems(['muscle_car_bonnet']);
  assert.ok(item, 'muscle_car_bonnet is an item');
  const { glb, smoothGlb } = exportItem(
    item,
    settings,
    { id: item.id, file: 'assets/models/car.glb' },
    { voxelGrain: 0.02 },
  );
  for (const bytes of [glb, smoothGlb]) {
    const buffer = Buffer.from(bytes);
    /** @type {{ materials: { extras?: { paintable?: string }; pbrMetallicRoughness?: unknown }[] }} */
    const json = JSON.parse(buffer.subarray(20, 20 + buffer.readUInt32LE(12)).toString());
    const marked = json.materials.flatMap(({ extras, pbrMetallicRoughness }) =>
      extras?.paintable ? [{ paintable: extras.paintable, pbrMetallicRoughness }] : [],
    );
    assert.deepEqual(marked.map(({ paintable }) => paintable).sort(), ['paint', 'stripe']);
    const [first, second] = marked;
    assert.ok(first && second, 'two paintable materials');
    assert.notDeepEqual(first.pbrMetallicRoughness, second.pbrMetallicRoughness);
  }
});

test('a borrowed pressing seeds all its independent finishes, not one shared colour', () => {
  /** @type {{ finish: Record<string, string> }[]} */
  const sites = JSON.parse(
    evaluateJsonnet(
      `
    local k = import 'models/vehicles/kit.libsonnet';
    k.painted('fixture', { borrow: { _shell: 'lender_shell' } },
      [{ id: 'fixture_shell', parts: [{
        paintable: ['paint', 'roof_paint'],
        finish: { paint: 'paint-police-blue', roof_paint: 'paint-white' },
      }] }],
      [{ id: 'shell', part: 'lender_shell', at: [0, 0, 0] }])
  `,
      repo,
    ),
  );
  const [site] = sites;
  assert.ok(site, 'the pressing seeds a site');
  assert.deepEqual(site.finish, { paint: 'paint-police-blue', roof_paint: 'paint-white' });
});
