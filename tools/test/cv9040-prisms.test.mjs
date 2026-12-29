import assert from 'node:assert/strict';
import { test } from 'node:test';
import { evaluateJsonnet } from '../jsonnet/index.mjs';
import {
  clippedExtrudedPolygonPolyhedron,
  distanceFieldConvex,
  localSolidBounds,
  obbPolyhedron,
  penetrationConvex,
  worldBox,
} from '../packages/construct/src/shapes/geometry.ts';
import { revolvedLocalPolyhedron } from '../packages/construct/src/shapes/revolve.ts';
import { buildItem, loadItem, loadSettings } from '../packages/thing-authoring-tool/src/catalogue.ts';
import { compound } from '../packages/thing-authoring-tool/src/families/compound.ts';

/** @import { Vec3 } from '../packages/construct/src/foundation/math.ts' */
/** @import { Solid } from '../packages/construct/src/shapes/solid.ts' */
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

const siteOf = (/** @type {string} */ id) => {
  const site = sites.find((found) => found.id === id);
  assert.ok(site, `no site ${id}`);
  return site;
};
const solidsOf = (/** @type {Site} */ site) => {
  const params = rows[site.part]?.parts[0]?.params;
  assert.ok(params);
  return compound(params);
};
const bank = [0, 1, 2].map((i) => siteOf(`driver_periscope_${i}`));

const IDENTITY = /** @type {const} */ ({ r: [1, 0, 0, 0, 1, 0, 0, 0, 1], t: [0, 0, 0] });
/** The convex shape of a solid, cut as its clip planes cut it. */
const shapeOf = (/** @type {Solid} */ solid) => {
  const shape =
    solid.kind === 'box'
      ? obbPolyhedron(worldBox(IDENTITY, solid.box))
      : solid.kind === 'revolved'
        ? revolvedLocalPolyhedron(solid)
        : clippedExtrudedPolygonPolyhedron(solid);
  assert.ok(shape, `${solid.id} is cut away`);
  return shape;
};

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
  assert.ok((left ?? 0) > 0);
  assert.ok(Math.abs(middle ?? 1) < 1e-9);
  assert.ok((right ?? 0) < 0);
});

/**
 * The roof a fitting covers: under the footprint of what stands on the roof, through the plate from the fitting's
 * origin on its top down to what hangs under it.
 */
const coveredBy = (/** @type {Site} */ site) => {
  const bounds = solidsOf(site).map(localSolidBounds);
  const standing = bounds.filter(([min]) => min[1] >= -1e-9);
  const under = Math.max(...bounds.filter(([, max]) => max[1] < -1e-9).map(([, max]) => max[1]));
  assert.ok(standing.length > 0 && Number.isFinite(under), `${site.id} does not stand through a plate`);
  const span = (/** @type {0 | 2} */ axis) => [
    Math.min(...standing.map(([min]) => min[axis])),
    Math.max(...standing.map(([, max]) => max[axis])),
  ];
  const [x = 0, , z = 0] = site.at;
  const [x0 = 0, x1 = 0] = span(0);
  const [z0 = 0, z1 = 0] = site.mirror
    ? span(2)
        .map((value) => -value)
        .reverse()
    : span(2);
  return /** @type {const} */ ({
    x: [x + x0, x + x1],
    y: [site.at[1] + under, site.at[1]],
    z: [z + z0, z + z1],
  });
};

/** The middles of the cells of `step` from `origin` that lie inside a span. */
const middles = (
  /** @type {number} */ from,
  /** @type {number} */ to,
  /** @type {number} */ step,
  /** @type {number} */ origin,
) => {
  const first = Math.ceil((from - origin) / step - 0.5 + 1e-6);
  const last = Math.floor((to - origin) / step - 0.5 - 1e-6);
  return Array.from({ length: Math.max(0, last - first + 1) }, (_, i) => origin + (first + i + 0.5) * step);
};

/** The points of a grid over a covered region that `filled` does not hold. */
const openIn = (
  /** @type {ReturnType<typeof coveredBy>} */ region,
  /** @type {number} */ step,
  /** @type {readonly number[]} */ origin,
  /** @type {(point: Vec3) => boolean} */ filled,
) => {
  const [xs, ys, zs] = [region.x, region.y, region.z].map(([from, to], axis) =>
    middles(from, to, step, origin[axis] ?? 0),
  );
  assert.ok(xs?.length && ys?.length && zs?.length, 'nothing to probe');
  return xs.flatMap((x) =>
    ys.flatMap((y) => zs.flatMap((z) => (filled([x, y, z]) ? [] : [/** @type {Vec3} */ ([x, y, z])]))),
  );
};

/**
 * What closes the hull above the driver with every fitting absent: the roof and the upper glacis, which meet in a mitre
 * the heads stand over. Both stand at the vehicle's origin.
 */
const PLATES = ['roof', 'nose'];
const plateSolids = () =>
  PLATES.map((id) => {
    const site = siteOf(id);
    assert.deepEqual(site.at, [0, 0, 0]);
    return solidsOf(site);
  });

/** Where the authored solids of the plates leave the region open. */
const openAsAuthored = (
  /** @type {readonly (readonly Solid[])[]} */ plates,
  /** @type {ReturnType<typeof coveredBy>} */ region,
) => {
  const fields = plates.flat().map((solid) => distanceFieldConvex(shapeOf(solid)));
  return openIn(region, 0.005, [0, 0, 0], (point) => fields.some((distance) => distance(point) <= 1e-9));
};

/** The fill of the row at `id` with `solids` for its pieces, baked as the build bakes it. */
const bake = (/** @type {string} */ id, /** @type {readonly Solid[]} */ solids) => {
  const loaded = loadSettings(settings);
  const row = rows[siteOf(id).part];
  assert.ok(row?.parts[0]);
  const [part] = row.parts;
  /** @type {{ id: string }[]} */
  const authored = JSON.parse(part.params.pieces ?? '[]');
  const pieces = solids.map((solid) => {
    const piece = authored.find((found) => found.id === solid.id);
    if (solid.kind !== 'box') return piece;
    const { center, half } = solid.box;
    return { ...piece, min: center.map((v, i) => v - (half[i] ?? 0)), max: center.map((v, i) => v + (half[i] ?? 0)) };
  });
  const item = { ...row, parts: [{ ...part, params: { ...part.params, pieces: JSON.stringify(pieces) } }] };
  const fill = buildItem(loadItem(item, loaded), loaded, { voxelGrain: grain }).drawn.voxels(part.id);
  assert.ok(fill, `${id} is not voxelized`);
  assert.deepEqual([...fill.origin], [0, 0, 0]);
  return new Set(fill.cells.keys().map((key) => fill.cells.voxelOf(key).join()));
};

/** Where the voxels the plates' files are drawn with leave the region open. */
const openAsBaked = (/** @type {readonly Set<string>[]} */ fills, /** @type {ReturnType<typeof coveredBy>} */ region) =>
  openIn(region, grain, [0, 0, 0], (point) => {
    const cell = point.map((v) => Math.floor(v / grain)).join();
    return fills.some((filled) => filled.has(cell));
  });

const shiftedX = (/** @type {Vec3} */ [x, y, z], /** @type {number} */ by) => /** @type {Vec3} */ ([x + by, y, z]);

test('the CV9040 roof stays closed, as authored and as baked, where a periscope is taken out', () => {
  const [roof, nose] = plateSolids();
  assert.ok(roof && nose);
  const glacis = bake('nose', nose);
  const whole = bake('roof', roof);
  for (const site of bank) {
    const region = coveredBy(site);
    assert.equal(openAsAuthored([roof, nose], region)[0], undefined, `${site.id}: the authored roof is open`);
    assert.equal(openAsBaked([whole, glacis], region)[0], undefined, `${site.id}: the baked roof is open`);
  }

  // What the probe must see, shown on the middle periscope: its insert gone, and a slot a voxel wide left beside it.
  const [, middle] = bank;
  assert.ok(middle);
  const region = coveredBy(middle);
  const relay = 'prism_relay_1';
  const without = roof.filter(({ id }) => id !== relay);
  assert.equal(without.length, roof.length - 1);
  const slotted = roof.map((solid) =>
    solid.id === relay && solid.kind === 'box'
      ? {
          ...solid,
          box: {
            center: shiftedX(solid.box.center, grain / 2),
            half: shiftedX(solid.box.half, -grain / 2),
          },
        }
      : solid,
  );
  for (const [fault, broken] of /** @type {const} */ ([
    ['a missing insert', without],
    ['a slot', slotted],
  ])) {
    assert.ok(openAsAuthored([broken, nose], region).length > 0, `${fault} passes as authored`);
    assert.ok(openAsBaked([bake('roof', broken), glacis], region).length > 0, `${fault} passes as baked`);
  }
});

test("no piece of the CV9040's nose shares space with a periscope's insert", () => {
  const nose = solidsOf(siteOf('nose')).map((solid) => ({
    id: solid.id,
    shape: shapeOf(solid),
    bounds: localSolidBounds(solid),
  }));
  const inserts = solidsOf(siteOf('roof')).filter((solid) => solid.id.startsWith('prism_relay_'));
  assert.equal(inserts.length, bank.length);
  let alongside = 0;
  for (const insert of inserts) {
    const shape = shapeOf(insert);
    const [min, max] = localSolidBounds(insert);
    for (const piece of nose) {
      assert.ok(penetrationConvex(shape, piece.shape) <= 1e-7, `${piece.id} runs into ${insert.id}`);
      const [low, high] = piece.bounds;
      if (
        [0, 1, 2].every(
          (axis) => (low[axis] ?? 0) <= (max[axis] ?? 0) + 1e-9 && (high[axis] ?? 0) >= (min[axis] ?? 0) - 1e-9,
        )
      ) {
        alongside += 1;
      }
    }
  }
  // The nose was cut around the inserts, so some of its pieces meet them; without one the test looks at nothing.
  assert.ok(alongside > 0, 'no piece of the nose is beside an insert');
});
