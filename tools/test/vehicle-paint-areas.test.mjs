import assert from 'node:assert/strict';
import { test } from 'node:test';
import { evaluateJsonnet } from '../jsonnet/index.mjs';
import { installJsonnetSources } from '../sources.mjs';

await installJsonnetSources();
const { readItems } = await import('../packages/thing-authoring-tool/src/cli/content.ts');
const { exportItem } = await import('../packages/thing-authoring-tool/src/exports.ts');
const { settings } = await import('../packages/thing-authoring-tool/src/settings.ts');

for (const [id, area] of [
  ['police_car_shell', 'roof_paint'],
  ['city_bus_shell', 'band'],
  ['muscle_car_bonnet', 'stripe'],
]) {
  test(`${id} exposes its authored second paint area`, () => {
    const [item] = readItems([id]);
    const part = item.parts[0];
    assert.ok(part.paintable.includes('paint'));
    assert.ok(part.paintable.includes(area));
    const solids = JSON.parse(part.params.pieces);
    assert.ok(solids.some(({ slot }) => slot === area));
    assert.notEqual(part.finish.paint, part.finish[area], 'the two authored finishes contrast');
  });
}

test('a two-tone car exports distinct named paint materials in voxel and smooth GLBs', () => {
  const [item] = readItems(['muscle_car_bonnet']);
  const { glb, smoothGlb } = exportItem(
    item,
    settings,
    { id: item.id, file: 'assets/models/car.glb' },
    { voxelGrain: 0.02 },
  );
  for (const bytes of [glb, smoothGlb]) {
    const buffer = Buffer.from(bytes);
    const json = JSON.parse(buffer.subarray(20, 20 + buffer.readUInt32LE(12)).toString());
    const marked = json.materials.filter(({ extras }) => extras?.paintable);
    assert.deepEqual(marked.map(({ extras }) => extras.paintable).sort(), ['paint', 'stripe']);
    assert.notDeepEqual(marked[0].pbrMetallicRoughness, marked[1].pbrMetallicRoughness);
  }
});

test('a borrowed pressing seeds all its independent finishes, not one shared colour', () => {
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
      new URL('../..', import.meta.url).pathname,
    ),
  );
  assert.deepEqual(sites[0].finish, { paint: 'paint-police-blue', roof_paint: 'paint-white' });
});
