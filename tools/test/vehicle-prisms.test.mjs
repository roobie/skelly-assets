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
/** @typedef {{ sites: Site[]; rows: Record<string, ToolItem>; thickness: number; plates: string[] }} Vehicle */

/** @type {{ vehicles: Record<string, Vehicle>; settings: unknown; grain: number }} */
const { vehicles, settings, grain } = JSON.parse(
  evaluateJsonnet(`
local placements = import 'models/vehicles/placements.libsonnet';
local vehicle(sites, rows, s, plates) = {
  sites: sites,
  rows: { [row.id]: row for row in rows },
  thickness: s.roofTop - s.roof,
  plates: plates,
};
{
  vehicles: {
    cv9040: vehicle(placements.cv9040.sites, import 'models/vehicles/cv9040.libsonnet',
                    import 'models/vehicles/cv9040.spec.libsonnet', ['roof', 'nose']),
    main_battle_tank: vehicle(placements.main_battle_tank.sites, import 'models/vehicles/main_battle_tank.libsonnet',
                              import 'models/vehicles/main_battle_tank.spec.libsonnet', ['roof', 'nose']),
    apc: vehicle(placements.apc.sites, import 'models/vehicles/apc.libsonnet', import 'models/vehicles/apc.spec.libsonnet', ['roof']),
  },
  settings: import 'models/item-settings.libsonnet',
  grain: (import 'models/vehicles/kit.libsonnet').grain,
}`),
);

const siteOf = (/** @type {Vehicle} */ vehicle, /** @type {string} */ id) => {
  const site = vehicle.sites.find((found) => found.id === id);
  assert.ok(site, `no site ${id}`);
  return site;
};
const solidsOf = (/** @type {Vehicle} */ vehicle, /** @type {Site} */ site) => {
  const params = vehicle.rows[site.part]?.parts[0]?.params;
  assert.ok(params);
  return compound(params);
};
const bankOf = (/** @type {Vehicle} */ vehicle) => [0, 1, 2].map((i) => siteOf(vehicle, `driver_periscope_${i}`));
/** The periscopes a vehicle's occupants look through. */
const fittingsOf = (/** @type {Vehicle} */ vehicle) =>
  vehicle.sites.filter((site) => vehicle.rows[site.part]?.observations);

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

/** The way a fitting's picture looks in the model frame, where +z is ahead and +x left; a mirrored site reflects x. */
const lookOf = (/** @type {Vehicle} */ vehicle, /** @type {Site} */ site) => {
  const loaded = loadSettings(settings);
  const row = vehicle.rows[site.part];
  assert.ok(row);
  const [path] = buildItem(loadItem(row, loaded), loaded, { voxelGrain: grain }).observations ?? [];
  assert.ok(path, `${site.id} has nothing to look through`);
  const [x, y, z] = path.direction;
  return /** @type {const} */ ([site.mirror ? -x : x, y, z]);
};

for (const [name, vehicle] of Object.entries(vehicles)) {
  test(`each of the ${name} driver's side periscopes, mirrored or not, looks out to its own side`, () => {
    const bank = bankOf(vehicle);
    const [left, middle, right] = bank.map((site) => {
      const [x, , z] = lookOf(vehicle, site);
      assert.ok(z > 0, `${site.id} looks back`);
      return x;
    });
    // The vehicle's z runs to the near side, which is the driver's right, so the site of least z is the left one.
    assert.ok(bank[0]?.at && bank[2]?.at && bank[0].at[2] < bank[2].at[2]);
    assert.ok((left ?? 0) > 0);
    assert.ok(Math.abs(middle ?? 1) < 1e-9);
    assert.ok((right ?? 0) < 0);
  });
}

test("each of the APC's bench periscopes looks out over its own side", () => {
  const { apc } = vehicles;
  assert.ok(apc);
  for (const id of ['periscope_rear_near', 'periscope_rear_far']) {
    const site = siteOf(apc, id);
    const [x] = lookOf(apc, site);
    // The near side is +z in the vehicle, which is -x in the model.
    assert.ok(x * site.at[2] < 0, `${id} looks inboard`);
  }
});

/** A block of space in the vehicle frame. */
/** @typedef {{ x: readonly number[]; y: readonly number[]; z: readonly number[] }} Region */

/** The footprint of solids of a fitting, set at its site, between two heights. */
const under = (
  /** @type {Site} */ site,
  /** @type {readonly (readonly [Vec3, Vec3])[]} */ bounds,
  /** @type {readonly number[]} */ y,
) => {
  const span = (/** @type {0 | 2} */ axis) => [
    Math.min(...bounds.map(([min]) => min[axis])),
    Math.max(...bounds.map(([, max]) => max[axis])),
  ];
  const [x = 0, , z = 0] = site.at;
  const [x0 = 0, x1 = 0] = span(0);
  const [z0 = 0, z1 = 0] = site.mirror
    ? span(2)
        .map((value) => -value)
        .reverse()
    : span(2);
  return { x: [x + x0, x + x1], y, z: [z + z0, z + z1] };
};

/**
 * The plate a fitting with `solids` covers: under the footprint of what stands on the roof, from the fitting's origin on
 * the roof's top down to the top of what hangs under it, which must meet the plate there. Where the insert reaches
 * deeper than the roof's plate, into sloped armour, the rest is probed over the insert's own footprint.
 */
const coveredBy = (
  /** @type {Vehicle} */ vehicle,
  /** @type {Site} */ site,
  /** @type {readonly Solid[]} */ solids = solidsOf(vehicle, site),
) => {
  const bounds = solids.map(localSolidBounds);
  const standing = bounds.filter(([min]) => min[1] >= -1e-9);
  const depth = Math.max(...bounds.filter(([, max]) => max[1] < -1e-9).map(([, max]) => max[1]));
  assert.ok(standing.length > 0 && Number.isFinite(depth), `${site.id} does not stand through a plate`);
  const top = site.at[1];
  const plate = top - vehicle.thickness;
  /** @type {Region[]} */
  const regions = [under(site, standing, [Math.max(top + depth, plate), top])];
  if (top + depth < plate - 1e-9) {
    const inserts = solidsOf(vehicle, siteOf(vehicle, 'roof'))
      .filter((solid) => solid.id.startsWith('prism_relay_'))
      .map(localSolidBounds);
    const [x = 0, , z = 0] = site.at;
    const own = inserts.filter(
      ([min, max]) => Math.abs((min[0] + max[0]) / 2 - x) < 0.14 && Math.abs((min[2] + max[2]) / 2 - z) < 0.14,
    );
    assert.equal(own.length, 1, `${site.id} has no insert of its own`);
    // The inserts are the roof's pieces, so they are placed already.
    regions.push(under({ id: site.id, part: site.part, at: [0, 0, 0] }, own, [top + depth, plate]));
  }
  return regions;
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

/** The points of a grid over the covered regions that `filled` does not hold. */
const openIn = (
  /** @type {readonly Region[]} */ regions,
  /** @type {number} */ step,
  /** @type {(point: Vec3) => boolean} */ filled,
) =>
  regions.flatMap(({ x: across, y: upward, z: aside }) => {
    const [xs, ys, zs] = [across, upward, aside].map(([from = 0, to = 0]) => middles(from, to, step, 0));
    assert.ok(xs?.length && ys?.length && zs?.length, 'nothing to probe');
    return xs.flatMap((x) =>
      ys.flatMap((y) => zs.flatMap((z) => (filled([x, y, z]) ? [] : [/** @type {Vec3} */ ([x, y, z])]))),
    );
  });

/**
 * What closes the hull under the periscopes with every fitting absent: the roof, and on a tracked hull the upper
 * glacis, which meets it in a mitre the heads stand over. They stand at the vehicle's origin.
 */
const plateSolids = (/** @type {Vehicle} */ vehicle) =>
  vehicle.plates.map((id) => {
    const site = siteOf(vehicle, id);
    assert.deepEqual(site.at, [0, 0, 0]);
    return solidsOf(vehicle, site);
  });

/** Where the authored solids of the plates leave the region open. */
const openAsAuthored = (
  /** @type {readonly (readonly Solid[])[]} */ plates,
  /** @type {readonly Region[]} */ regions,
) => {
  const fields = plates.flat().map((solid) => distanceFieldConvex(shapeOf(solid)));
  return openIn(regions, 0.005, (point) => fields.some((distance) => distance(point) <= 1e-9));
};

/** The fill of the row at `id` with `solids` for its pieces, baked as the build bakes it. */
const bake = (/** @type {Vehicle} */ vehicle, /** @type {string} */ id, /** @type {readonly Solid[]} */ solids) => {
  const loaded = loadSettings(settings);
  const row = vehicle.rows[siteOf(vehicle, id).part];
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
const openAsBaked = (/** @type {readonly Set<string>[]} */ fills, /** @type {readonly Region[]} */ regions) =>
  openIn(regions, grain, (point) => {
    const cell = point.map((v) => Math.floor(v / grain)).join();
    return fills.some((filled) => filled.has(cell));
  });

const shiftedZ = (/** @type {Vec3} */ [x, y, z], /** @type {number} */ by) => /** @type {Vec3} */ ([x, y, z + by]);
const shiftedY = (/** @type {Vec3} */ [x, y, z], /** @type {number} */ by) => /** @type {Vec3} */ ([x, y + by, z]);

for (const [name, vehicle] of Object.entries(vehicles)) {
  test(`the ${name} roof stays closed, as authored and as baked, where a periscope is taken out`, () => {
    const plates = plateSolids(vehicle);
    const fills = vehicle.plates.map((id, i) => bake(vehicle, id, plates[i] ?? []));
    const fittings = fittingsOf(vehicle);
    assert.ok(fittings.length >= bankOf(vehicle).length);
    for (const site of fittings) {
      const region = coveredBy(vehicle, site);
      assert.equal(openAsAuthored(plates, region)[0], undefined, `${site.id}: the authored roof is open`);
      assert.equal(openAsBaked(fills, region)[0], undefined, `${site.id}: the baked roof is open`);
    }

    // What the probe must see, shown on the middle periscope: its insert gone, and a slot left along one side of it, two
    // voxels wide so that a whole voxel lies in it wherever the lattice falls.
    const [, middle] = bankOf(vehicle);
    const [roof, ...others] = plates;
    assert.ok(middle && roof);
    const region = coveredBy(vehicle, middle);
    const relay = 'prism_relay_1';
    const without = roof.filter(({ id }) => id !== relay);
    assert.equal(without.length, roof.length - 1);
    const slotted = roof.map((solid) =>
      solid.id === relay && solid.kind === 'box'
        ? {
            ...solid,
            box: {
              center: shiftedZ(solid.box.center, grain),
              half: shiftedZ(solid.box.half, -grain),
            },
          }
        : solid,
    );
    for (const [fault, broken] of /** @type {const} */ ([
      ['a missing insert', without],
      ['a slot', slotted],
    ])) {
      assert.ok(openAsAuthored([broken, ...others], region).length > 0, `${fault} passes as authored`);
      assert.ok(
        openAsBaked([bake(vehicle, 'roof', broken), ...fills.slice(1)], region).length > 0,
        `${fault} passes as baked`,
      );
    }

    // A fitting whose lower part hangs a voxel too low leaves air between itself and the roof.
    const lowered = solidsOf(vehicle, middle).map((solid) =>
      solid.kind === 'box' && solid.box.center[1] < 0
        ? { ...solid, box: { ...solid.box, center: shiftedY(solid.box.center, -grain) } }
        : solid,
    );
    assert.ok(openAsAuthored(plates, coveredBy(vehicle, middle, lowered)).length > 0, 'a low hood passes');
  });
}

// The upper glacis of a tracked hull reaches back over the inserts.
for (const [name, vehicle] of Object.entries(vehicles).filter(([, { plates }]) => plates.includes('nose'))) {
  test(`no piece of the ${name} nose shares space with a periscope's insert`, () => {
    const nose = solidsOf(vehicle, siteOf(vehicle, 'nose')).map((solid) => ({
      id: solid.id,
      shape: shapeOf(solid),
      bounds: localSolidBounds(solid),
    }));
    const inserts = solidsOf(vehicle, siteOf(vehicle, 'roof')).filter((solid) => solid.id.startsWith('prism_relay_'));
    assert.equal(inserts.length, bankOf(vehicle).length);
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
}
