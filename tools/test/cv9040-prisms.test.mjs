import assert from 'node:assert/strict';
import { test } from 'node:test';
import { evaluateJsonnet } from '../jsonnet/index.mjs';
import {
  clippedExtrudedPolygonPolyhedron,
  distanceFieldConvex,
  localSolidBounds,
} from '../packages/construct/src/shapes/geometry.ts';
import { buildItem, loadItem, loadSettings } from '../packages/thing-authoring-tool/src/catalogue.ts';
import { compound } from '../packages/thing-authoring-tool/src/families/compound.ts';

/** @import { Vec3 } from '../packages/construct/src/foundation/math.ts' */
/** @import { ToolItem } from '../packages/thing-authoring-tool/src/catalogue.ts' */
/** @typedef {{ id: string; part: string; at: Vec3; mirror?: true }} Site */

/** @type {{ sites: Site[]; rows: Record<string, ToolItem>; settings: unknown; grain: number }} */
const { sites, rows, settings, grain } = JSON.parse(
  evaluateJsonnet(`
{
  sites: (import 'models/vehicles/placements.libsonnet').cv9040.sites,
  rows: { [row.id]: row for row in import 'models/vehicles/cv9040.libsonnet' },
  settings: import 'models/item-settings.libsonnet',
  grain: (import 'models/vehicles/kit.libsonnet').grain,
}`),
);

const bank = [0, 1, 2].map((i) => {
  const site = sites.find(({ id }) => id === `driver_periscope_${i}`);
  assert.ok(site);
  return site;
});

test("each of the CV9040 driver's side periscopes, mirrored or not, looks out to its own side", () => {
  const loaded = loadSettings(settings);
  const directions = bank.map((site) => {
    const [path] = buildItem(loadItem(rows[site.part], loaded), loaded, { voxelGrain: grain }).observations ?? [];
    assert.ok(path, `${site.id} has nothing to look through`);
    // In the model frame +z is ahead and +x left, and a mirrored site reflects x.
    const [x, , z] = path.direction;
    assert.ok(z > 0, `${site.id} looks back`);
    return site.mirror ? -x : x;
  });
  const [left, middle, right] = directions;
  // The vehicle's z runs to the near side, which is the driver's right, so the site of least z is the left one.
  assert.ok(bank[0]?.at && bank[2]?.at && bank[0].at[2] < bank[2].at[2]);
  assert.ok((left ?? 0) > 0.5);
  assert.ok(Math.abs(middle ?? 1) < 1e-9);
  assert.ok((right ?? 0) < -0.5);
});

test('the CV9040 roof stays closed where a periscope is taken out', () => {
  const roof = sites.find(({ id }) => id === 'roof');
  assert.ok(roof);
  const params = rows[roof.part]?.parts[0]?.params;
  assert.ok(params);
  const solids = compound(params).map((solid) => {
    if (solid.kind === 'box') {
      const { center, half } = solid.box;
      return (/** @type {Vec3} */ p) =>
        p.every((v, axis) => Math.abs(v - (center[axis] ?? 0)) <= (half[axis] ?? 0) + 1e-9);
    }
    assert.equal(solid.kind, 'extruded-polygon');
    const shape = clippedExtrudedPolygonPolyhedron(solid);
    assert.ok(shape);
    const bounds = [0, 1, 2].map((axis) => shape.vertices.map((v) => v[axis] ?? 0));
    return (/** @type {Vec3} */ p) =>
      p.every(
        (v, axis) => v >= Math.min(...(bounds[axis] ?? [])) - 1e-9 && v <= Math.max(...(bounds[axis] ?? [])) + 1e-9,
      );
  });
  const [, roofTop] = bank[1]?.at ?? [0, 0, 0];
  // Under each head, from behind the insert to ahead of it, halfway down the plate.
  for (const { id, at } of bank) {
    for (const dx of [-0.1, -0.065, -0.02]) {
      for (const dz of [-0.11, 0, 0.11]) {
        const point = /** @type {Vec3} */ ([at[0] + dx, roofTop - 0.025, at[2] + dz]);
        assert.ok(
          solids.some((holds) => holds(point)),
          `${id}: the roof is open at ${point.join(' ')}`,
        );
      }
    }
  }
});

test("no piece of the CV9040's nose shares space with a periscope's insert", () => {
  const solidsOf = (/** @type {string} */ id) => {
    const site = sites.find((found) => found.id === id);
    assert.ok(site);
    const params = rows[site.part]?.parts[0]?.params;
    assert.ok(params);
    return compound(params);
  };
  // The nose's prisms are cut to their shape, so each is measured as cut, not by its bounds.
  const nose = solidsOf('nose').flatMap((solid) => {
    if (solid.kind !== 'extruded-polygon') return [];
    const shape = clippedExtrudedPolygonPolyhedron(solid);
    assert.ok(shape);
    return [{ name: solid.id, distance: distanceFieldConvex(shape) }];
  });
  assert.ok(nose.length > 0);
  const inserts = solidsOf('roof').filter((solid) => solid.id.startsWith('prism_relay_'));
  assert.equal(inserts.length, bank.length);
  for (const insert of inserts) {
    const [min, max] = localSolidBounds(insert);
    const steps = [0, 1, 2].map((axis) => {
      const [from, to] = [(min[axis] ?? 0) + 1e-3, (max[axis] ?? 0) - 1e-3];
      return Array.from({ length: 21 }, (_, i) => from + ((to - from) * i) / 20);
    });
    for (const x of steps[0] ?? []) {
      for (const y of steps[1] ?? []) {
        for (const z of steps[2] ?? []) {
          const hit = nose.find(({ distance }) => distance([x, y, z]) <= 1e-9);
          assert.ok(!hit, `${hit?.name} runs into ${insert.id} at ${[x, y, z].join(' ')}`);
        }
      }
    }
  }
});
