// @ts-check
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { evaluateJsonnet } from '../jsonnet/index.mjs';
import { AXES, perAxis } from '../packages/construct/src/foundation/math.ts';
import { loadCatalogue } from '../packages/thing-authoring-tool/src/catalogue.ts';
import { exportItem } from '../packages/thing-authoring-tool/src/exports.ts';
import { compound, compoundPieces } from '../packages/thing-authoring-tool/src/families/compound.ts';
import { itemAt } from './itemAt.mjs';
import { coplanarArea, trianglesOf } from './surface-helpers.mjs';

/** @import { Vec3 } from '../packages/construct/src/foundation/math.ts' */
/** @import { CatalogueSettings } from '../packages/thing-authoring-tool/src/catalogue.ts' */
/** @import { SurfaceTriangle } from './surface-helpers.mjs' */
/** @typedef {ReturnType<typeof compoundPieces>[number]} Authored A piece as a compound part's params author it. */
/** @typedef {Extract<Authored, { kind: 'prism' }>} AuthoredPrism */
/** @typedef {{ id: string; motion?: unknown; parts: readonly [{ params: { pieces: string } }] }} CarRow */
/** @typedef {{ waist: number; roof: number; cowl: number; aLean: number; glassIn: number; tumble: number; skin: number; cWaist: number; cLean: number; bRear: number }} CarSpec */

// What the Jsonnet below evaluates to, which is the models' own output, so it is typed by what this test reads of it.
/** @type {{ spec: CarSpec; rows: CarRow[]; settings: CatalogueSettings; legacy: unknown; placed: Record<string, (Authored & { owner: string })[]>; legacyDoor: CarRow }} */
const { spec, rows, settings, legacy, placed, legacyDoor } = JSON.parse(
  evaluateJsonnet(`
local s = import 'models/vehicles/city_car.spec.libsonnet';
local shape = import 'models/vehicles/car-shape.libsonnet';
local k = import 'models/vehicles/kit.libsonnet';
local placements = import 'models/vehicles/placements.libsonnet';
local drawn = {
  [row.id]: std.parseJson(row.parts[0].params.pieces)
  for row in std.flattenArrays(std.objectValues(import 'models/vehicles/index.libsonnet'))
};
{
  legacyDoor: [r for r in (import 'models/vehicles/car-body.libsonnet').rows('city_car', 'City car', s + { continuousCabin: false }) if r.id == 'city_car_front_door'][0],
  placed: {
    [car]: std.flattenArrays([
      [k.moved(if std.objectHas(site, 'mirror') then k.far(p) else p, site.at) + { owner: site.id } for p in drawn[site.part]]
      for site in placements[car].sites
      if std.objectHas(drawn, site.part)
    ])
    for car in ['city_car', 'electric_city_car']
  },
  spec: s,
  rows: import 'models/vehicles/city_car.libsonnet',
  settings: import 'models/item-settings.libsonnet',
  legacy: shape(s + { continuousCabin: false }).across('glass', 'glass',
    [[s.cowl, s.waist], [s.cowl + 0.08, s.waist],
     [s.cowl + 0.08 - s.aLean, s.roof], [s.cowl - s.aLean, s.roof]], s.glassIn - 0.02),
}`),
);
/**
 * The pieces a row draws.
 * @param {CarRow} row
 */
const piecesOf = (row) => compoundPieces(row.parts[0].params);
/**
 * The row `id` of the city car's rows.
 * @param {string} id
 */
const rowOf = (id) => {
  const row = rows.find((r) => r.id === id);
  if (row === undefined) throw new Error(`the city car has no row ${id}`);
  return row;
};
/**
 * The piece `id` of a list, which the test expects to be there.
 * @param {readonly Authored[]} list
 * @param {string} id
 */
const pieceOf = (list, id) => {
  const piece = list.find((p) => p.id === id);
  if (piece === undefined) throw new Error(`no piece ${id} among ${list.map((p) => p.id).join(', ')}`);
  return piece;
};
/** @param {string} id */
const pieces = (id) => piecesOf(rowOf(id));
/**
 * A piece the test expects to be a prism.
 * @param {Authored} piece
 * @returns {AuthoredPrism}
 */
const prismOf = (piece) => {
  if (piece.kind !== 'prism') throw new Error(`piece ${piece.id} is a ${piece.kind}, not a prism`);
  return piece;
};
/**
 * The clipping planes of a piece, which the test expects to be a clipped prism.
 * @param {Authored} piece
 */
const clipOf = (piece) => {
  const { id, clip } = prismOf(piece);
  if (clip === undefined) throw new Error(`piece ${id} is not clipped`);
  return clip;
};
/**
 * The outline of a piece, which the test expects to be a prism or a turned piece.
 * @param {Authored} piece
 */
const profileOf = (piece) => {
  if (piece.kind === 'box') throw new Error(`piece ${piece.id} is a box, which has no profile`);
  return piece.profile;
};
/**
 * @param {Vec3} a
 * @param {Vec3} b
 */
const dot = (a, b) => a.reduce((sum, v, i) => sum + v * itemAt(b, i), 0);
/**
 * @param {number} a
 * @param {number} b
 */
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-8, `${a} != ${b}`);

// Intersect a line parallel to z with the two clipping planes.
/**
 * @param {Authored} p
 * @param {number} x
 * @param {number} y
 * @returns {[number, number]}
 */
const spanAt = (p, x, y) => {
  const [low, high] = clipOf(p)
    .map(({ normal: n, offset }) => (offset - n[0] * x - n[1] * y) / n[2])
    .sort((a, b) => a - b);
  if (low === undefined || high === undefined) throw new Error(`piece ${p.id} is not clipped by two planes`);
  return [low, high];
};

test('city car windscreen and pillars are single continuous clipped prisms', () => {
  const glass = pieces('city_car_windscreen');
  assert.equal(glass.length, 1);
  assert.equal(itemAt(glass, 0).kind, 'prism');
  assert.equal(clipOf(itemAt(glass, 0)).length, 2);
  const shell = pieces('city_car_shell');
  for (const name of ['a_pillar', 'b_pillar_head', 'c_pillar', 'd_pillar', 'quarter_light']) {
    const matching = shell.filter((p) => p.id === `${name}_near`);
    assert.equal(matching.length, 1, name);
    assert.equal(clipOf(itemAt(matching, 0)).length, 2, name);
    assert.ok(!shell.some((p) => p.id.startsWith(`${name}_0`)), name);
  }
  assert.equal(pieces('city_car_front_door').filter((p) => p.id === 'glass').length, 1);
  assert.equal(pieces('city_car_tailgate').filter((p) => p.id === 'glass').length, 1);
});

test('glass tapers linearly from authored waist to roof without changing pane thickness', () => {
  const windscreen = itemAt(pieces('city_car_windscreen'), 0);
  const side = pieceOf(pieces('city_car_front_door'), 'glass');
  for (const t of [0.01, 0.13, 0.25, 0.51, 0.75, 0.9]) {
    const y = spec.waist + t * (spec.roof - spec.waist);
    const [left, right] = spanAt(windscreen, spec.cowl - t * spec.aLean, y);
    near(right, spec.glassIn - 0.02 - 0.002 - t * spec.tumble);
    near(left, -right);
    const [inner, outer] = spanAt(side, 0, y);
    near(outer, spec.skin + 0.01 - t * spec.tumble);
    near(outer - inner, 2 * 0.03125);
    for (const z of [left, right]) {
      assert.ok(clipOf(windscreen).every(({ normal, offset }) => dot(normal, [0, y, z]) <= offset + 1e-8));
    }
  }
});

test('door pane follows the A-pillar opening without moving the hinges or lower trim', () => {
  const door = rowOf('city_car_front_door');
  const pane = pieceOf(piecesOf(door), 'glass');
  const pillarBack = spec.cowl - 0.14;
  for (const i of [1, 2]) {
    const [x, y] = itemAt(profileOf(pane), i);
    const boundary = pillarBack - ((y - spec.waist) * spec.aLean) / (spec.roof - spec.waist);
    near(boundary - x, 0.002);
  }
  assert.deepEqual(door.motion, legacyDoor.motion);
  /** @param {CarRow} r */
  const opaque = (r) => piecesOf(r).filter((p) => p.slot !== 'glass');
  assert.deepEqual(opaque(door), opaque(legacyDoor));
});

test('pane/frame end faces have their declared sub-voxel assembly clearance', () => {
  const windscreen = itemAt(pieces('city_car_windscreen'), 0);
  const tailgate = pieceOf(pieces('city_car_tailgate'), 'glass');
  for (const pane of [windscreen, tailgate]) {
    near(spec.roof - Math.max(...profileOf(pane).map((p) => p[1])), 0.002);
  }
  const quarter = profileOf(pieceOf(pieces('city_car_shell'), 'quarter_light_near'));
  const [x, y] = itemAt(quarter, 0);
  near(x - spec.cWaist - ((y - spec.waist) * spec.cLean) / (spec.roof - spec.waist), 0.002);
  near(y - spec.waist, 0.002);
  near(spec.bRear - itemAt(itemAt(quarter, 1), 0), 0.002);
});

// Pieces whose bounding boxes are apart cannot share a face, so only touching pairs pay for the planar comparison.
/** @param {readonly SurfaceTriangle[]} triangles */
const boundsOf = (triangles) => {
  const points = triangles.flatMap((t) => t.points);
  return {
    min: perAxis((i) => Math.min(...points.map((p) => p[i]))),
    max: perAxis((i) => Math.max(...points.map((p) => p[i]))),
  };
};
/**
 * @param {ReturnType<typeof boundsOf>} a
 * @param {ReturnType<typeof boundsOf>} b
 */
const touching = (a, b) => AXES.every((i) => a.min[i] <= b.max[i] + 1e-6 && b.min[i] <= a.max[i] + 1e-6);

test('smooth city car panes share no positive-area face with any other piece at any site, on either side', () => {
  for (const [car, pieces] of Object.entries(placed)) {
    const surfaces = pieces.map(({ owner, ...piece }) => {
      const triangles = trianglesOf(itemAt(compound({ pieces: JSON.stringify([piece]) }), 0));
      return { owner, ...piece, triangles, bounds: boundsOf(triangles) };
    });
    const panes = surfaces.filter((p) => p.slot === 'glass');
    assert.deepEqual(
      panes.map((p) => `${p.owner}/${p.id}`).sort(),
      [
        'front_door_far/glass_far',
        'front_door_near/glass',
        'shell/quarter_light_far',
        'shell/quarter_light_near',
        'tailgate/glass',
        'windscreen/glass',
      ],
      car,
    );
    /** @type {string[]} */
    const conflicts = [];
    for (const pane of panes) {
      for (const other of surfaces) {
        if (other === pane || !touching(pane.bounds, other.bounds)) continue;
        const area = coplanarArea(pane.triangles, other.triangles);
        if (area > 1e-8) conflicts.push(`${pane.owner}/${pane.id} vs ${other.owner}/${other.id}: ${area}`);
      }
    }
    assert.deepEqual(conflicts, [], car);
  }
});

test('coplanar detector catches both winding senses, but not edge contact or a setback', () => {
  /**
   * @param {SurfaceTriangle['points']} points
   * @returns {SurfaceTriangle[]}
   */
  const triangle = (points) => [{ points, normal: [0, 0, 1] }];
  const a = triangle([
    [0, 0, 0],
    [1, 0, 0],
    [0, 1, 0],
  ]);
  near(coplanarArea(a, a), 0.5);
  const [p, q, r] = itemAt(a, 0).points;
  /** @type {SurfaceTriangle[]} */
  const opposite = [{ points: [r, q, p], normal: [0, 0, -1] }];
  near(coplanarArea(a, opposite), 0.5);
  const edgeOnly = triangle([
    [0, 0, 0],
    [0, 1, 0],
    [-1, 0, 0],
  ]);
  const recessed = triangle([
    [0, 0, 0.002],
    [1, 0, 0.002],
    [0, 1, 0.002],
  ]);
  near(coplanarArea(a, edgeOnly), 0);
  near(coplanarArea(a, recessed), 0);
});

test('a continuous lean holds the waist and roof spans past the profile ends, and refuses a flat profile', () => {
  /**
   * The three pieces of a post leaning with the cabin, as the Jsonnet draws them.
   * @param {readonly (readonly [number, number])[]} profile
   * @returns {[Authored, Authored, Authored]}
   */
  const lean = (profile) =>
    JSON.parse(
      evaluateJsonnet(`
local s = import 'models/vehicles/city_car.spec.libsonnet';
(import 'models/vehicles/car-shape.libsonnet')(s).side('post', 'paint', ${JSON.stringify(profile)}, [0.5, 0.6])`),
    );
  const [low, high] = [spec.waist - 0.1, spec.roof + 0.1];
  const [foot, post, head] = lean([
    [0, low],
    [0.2, low],
    [0.2, high],
    [0, high],
  ]);
  assert.deepEqual([foot.id, post.id, head.id], ['post_foot', 'post', 'post_head']);
  const [footPrism, headPrism] = [prismOf(foot), prismOf(head)];
  assert.deepEqual([footPrism.start, footPrism.end], [0.5, 0.6]);
  assert.deepEqual([headPrism.start, headPrism.end], [0.5 - spec.tumble, 0.6 - spec.tumble]);
  for (const y of [spec.waist, spec.roof]) {
    const [inner, outer] = spanAt(post, 0, y);
    near(outer, y === spec.waist ? 0.6 : 0.6 - spec.tumble);
    near(outer - inner, 0.1);
  }
  assert.throws(
    () =>
      lean([
        [0, 1],
        [1, 1],
        [2, 1],
      ]),
    /flat profile/,
  );
});

test('other cars retain the legacy band construction until explicitly migrated', () => {
  const drawn = compoundPieces({ pieces: JSON.stringify(legacy) });
  assert.equal(drawn.length, 4);
  assert.ok(drawn.every((p) => p.kind !== 'prism' || p.clip === undefined));
});

test('continuous cabin exports as both voxel and smooth production meshes', () => {
  const selected = rows.filter((r) =>
    ['city_car_windscreen', 'city_car_front_door', 'city_car_shell', 'city_car_tailgate'].includes(r.id),
  );
  const catalogue = loadCatalogue({ ...settings, items: selected });
  for (const item of catalogue.items) {
    const out = exportItem(
      item,
      settings,
      { id: item.id, file: `assets/models/${item.id}.glb` },
      { voxelGrain: 0.03125 },
    );
    assert.ok(out.glb.length > 0, item.id);
    assert.ok(out.smoothGlb.length > 0, item.id);
  }
});
