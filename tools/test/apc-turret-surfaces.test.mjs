// @ts-check
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { lookup } from '../../site/lookup.mjs';
import { evaluateJsonnet } from '../jsonnet/index.mjs';
import { AXES, applyPoint, dot, perAxis, scale } from '../packages/construct/src/foundation/math.ts';
import { buildItem, loadCatalogue } from '../packages/thing-authoring-tool/src/catalogue.ts';
import { exportItem } from '../packages/thing-authoring-tool/src/exports.ts';
import { compound, compoundPieces } from '../packages/thing-authoring-tool/src/families/compound.ts';
import { solid } from '../pieceSolid.mjs';
import { itemAt, withId } from './itemAt.mjs';
import { coplanarArea, trianglesOf } from './surface-helpers.mjs';

/** @import { Authored, AuthoredPrism } from './pieces.mjs' */
/** @import { Vec3 } from '../packages/construct/src/foundation/math.ts' */
/** @import { CatalogueSettings, ToolItem } from '../packages/thing-authoring-tool/src/catalogue.ts' */
/** @typedef {{ id: string; parts: readonly [{ massKg: number; params: Readonly<Record<string, string>> }] }} TurretRow */
/** @typedef {{ key: string; site: string; at: Vec3 }} Fitting */
/**
 * @typedef {object} TurretSpec
 * @property {number} height
 * @property {number} bands
 * @property {number} wall
 * @property {number} massKg
 * @property {{ sides: number; baseRadius: number; roofRadius: number }} shell
 * @property {{ across: readonly [number, number]; front: number }} mask
 * @property {Fitting[]} fittings
 */
/** @typedef {{ radius: number; receiver: { height: number }; barrel: { radius: number } }} FittingClass */

// What the Jsonnet below evaluates to, which is the models' own output, so it is typed by what this test reads of it.
/** @type {{ spec: TurretSpec; fittingClass: Record<string, FittingClass>; grain: number; rows: TurretRow[]; settings: CatalogueSettings; otherTurrets: Record<string, TurretRow> }} */
const {
  spec: s,
  fittingClass,
  grain,
  rows,
  settings,
  otherTurrets,
} = JSON.parse(
  evaluateJsonnet(`{
  spec: (import 'models/vehicles/turrets.libsonnet').apc_turret,
  fittingClass: (import 'models/vehicles/turret-classes.libsonnet')[self.spec.class],
  grain: (import 'models/vehicles/kit.libsonnet').grain,
  rows: import 'models/vehicles/apc.libsonnet',
  settings: import 'models/item-settings.libsonnet',
  otherTurrets: local kit = import 'models/vehicles/turret-kit.libsonnet';
    { [name]: kit.turretRows(name)[0] for name in kit.names if name != 'apc_turret' },
}`),
);
const core = withId(rows, 'apc_turret_core', 'APC row');
const fused = withId(rows, 'apc_turret', 'APC row');
/** @param {TurretRow} r */
const pieces = (r) => compoundPieces(r.parts[0].params);
/**
 * @param {Authored} p
 * @param {Vec3} point
 */
const contains = (p, point) => solid(p).distance(point) <= 1e-9;
/**
 * @param {Authored} p
 * @returns {p is AuthoredPrism}
 */
const isPrism = (p) => p.kind === 'prism';
const corePieces = pieces(core);
const walls = corePieces.filter((p) => p.id.startsWith('face_'));
const roof = corePieces.filter((p) => p.id.startsWith('roof_'));
const roofLow = s.height - s.wall;
/** @param {number} y */
const apothem = (y) =>
  (s.shell.baseRadius + ((s.shell.roofRadius - s.shell.baseRadius) * y) / s.height) * Math.cos(Math.PI / s.shell.sides);
// The wall courses of one sloped face, bottom first.
/** @param {string} face */
const courses = (face) =>
  walls
    .filter(isPrism)
    .filter((p) => p.id.match(/^(face_.+)_\d+$/)?.[1] === face)
    .sort((a, b) => a.start - b.start);
const faces = [...new Set(walls.map((p) => p.id.replace(/_\d+$/, '')))];
const guns = s.fittings.filter((f) => ['heavyGun', 'coaxGun'].includes(f.key));
const hatches = s.fittings.filter((f) => f.key === 'hatch');
// The mask opening spans the bands the tallest receiver reaches, as the kit's gunBands picks them.
const bandHeight = s.height / s.bands;
const bore = itemAt(guns, 0).at[1];
const receiverHalf = Math.max(...guns.map((g) => lookup(fittingClass, g.key, 'fitting class').receiver.height / 2));
const gunLow = Math.floor((bore - receiverHalf) / bandHeight) * bandHeight;

test('APC turret has continuous clipped armour faces rather than seven stacked rings', () => {
  assert.deepEqual(
    faces.sort(),
    [
      ...Array.from({ length: s.shell.sides - 1 }, (_, j) => `face_${j + 1}`),
      'face_front_far',
      'face_front_high',
      'face_front_low',
    ].sort(),
  );
  assert.ok(!corePieces.some((p) => p.id.startsWith('band_')));
  assert.ok(walls.every((p) => p.kind === 'prism' && (p.clip?.length ?? 0) >= 2));
  const side = courses('face_3');
  for (const y of [0.01, 0.06, 0.1, 0.19, 0.26, 0.33, 0.4]) {
    const outside = apothem(y);
    /** @param {Vec3} point */
    const inSide = (point) => side.some((p) => contains(p, point));
    assert.ok(inSide([0, y, outside - 0.0001]), `outer face at ${y}`);
    assert.ok(!inSide([0, y, outside + 0.0001]), `outside at ${y}`);
    assert.ok(inSide([0, y, outside - s.wall + 0.0001]), `inner face at ${y}`);
    assert.ok(!inSide([0, y, outside - s.wall - 0.0001]), `cavity at ${y}`);
  }
});

test('each sloped face is stacked in courses cut on the voxel lattice, so its collision boxes hug the slope', () => {
  for (const face of faces.filter((f) => courses(f).length > 0)) {
    const stack = courses(face);
    for (let i = 1; i < stack.length; i++) {
      const cut = itemAt(stack, i).start;
      assert.equal(itemAt(stack, i - 1).end, cut, `${face} courses meet`);
      assert.ok(Math.abs(cut / grain - Math.round(cut / grain)) < 1e-9, `${face} cut at ${cut} lies on the lattice`);
      assert.deepEqual(
        itemAt(stack, i).clip,
        itemAt(stack, 0).clip,
        `${face} courses share one pair of sloping planes`,
      );
    }
    for (const p of stack) assert.ok(p.end - p.start <= 3 * grain, `${p.id} is about two voxel layers tall`);
  }
  const side = courses('face_3');
  assert.equal(itemAt(side, 0).start, 0);
  assert.equal(side.at(-1)?.end, s.height);
});

test('roof fills the walls’ inner planes and retains the hatch opening', () => {
  const hatch = itemAt(hatches, 0);
  assert.ok(roof.length > 1);
  assert.ok(roof.every((p) => p.kind === 'prism' && p.start === roofLow && p.end === s.height));
  const side = courses('face_3');
  for (const y of [roofLow + 0.001, s.height - 0.001]) {
    const inner = apothem(y) - s.wall;
    assert.ok(
      roof.some((p) => contains(p, [0, y, inner - 0.0001])),
      `roof reaches the inner face at ${y}`,
    );
    assert.ok(!roof.some((p) => contains(p, [0, y, inner + 0.0001])), `roof stays within the walls at ${y}`);
    assert.ok(
      side.some((p) => contains(p, [0, y, inner + 0.0001])),
      `wall runs up beside the roof at ${y}`,
    );
    assert.ok(!corePieces.some((p) => contains(p, [hatch.at[0], y, hatch.at[2]])), 'hatch remains open');
  }
});

test('front cheek closes beside the mask while both gun ports remain open', () => {
  // The cheek is the front face's sliver between the mask's far edge and the face's corner. Mid-wall, it narrows
  // upward from the mask opening's bottom until the corner meets the mask's edge; the probe stands halfway up it.
  const half = Math.tan(Math.PI / s.shell.sides);
  /** @param {number} y */
  const midWall = (y) => apothem(y) - s.wall / 2;
  const slope = apothem(1) - apothem(0);
  const closes = (-s.mask.across[0] / half + s.wall / 2 - apothem(0)) / slope;
  assert.ok(closes > gunLow, 'the front face is wider than the mask at the opening, so a cheek is needed');
  const y = (gunLow + closes) / 2;
  const x = midWall(y);
  assert.ok(
    corePieces.some((p) => contains(p, [x, y, (s.mask.across[0] - x * half) / 2])),
    'far mask corner is backed by armour',
  );
  for (const gun of guns) {
    for (const x of [gun.at[0] + 0.001, s.mask.front - 0.001]) {
      assert.ok(!corePieces.some((p) => contains(p, [x, gun.at[1], gun.at[2]])), `${gun.site} bore at ${x}`);
    }
  }
});

test('opaque turret core has no duplicated same-facing planar surfaces', () => {
  const surfaces = corePieces.map((piece) => ({
    id: piece.id,
    triangles: trianglesOf(itemAt(compound({ pieces: JSON.stringify([piece]) }), 0)),
  }));
  /** @type {string[]} */
  const conflicts = [];
  for (let i = 0; i < surfaces.length; i++) {
    for (const b of surfaces.slice(i + 1)) {
      const a = itemAt(surfaces, i);
      let area = 0;
      for (const t of a.triangles) {
        const aligned = b.triangles.filter((u) => dot(t.normal, u.normal) > 0.999999);
        area += coplanarArea([t], aligned);
      }
      if (area > 1e-8) conflicts.push(`${a.id} vs ${b.id}: ${area}`);
    }
  }
  assert.deepEqual(conflicts, []);
});

test('other turret designs retain their legacy shell until explicitly migrated', () => {
  assert.deepEqual(Object.keys(otherTurrets), ['cv9040_turret', 'mbt_turret']);
  for (const row of Object.values(otherTurrets)) {
    assert.ok(
      pieces(row).some((p) => p.id.startsWith('band_')),
      row.id,
    );
    assert.ok(!pieces(row).some((p) => p.id.startsWith('face_')), row.id);
  }
});

const selected = loadCatalogue({ ...settings, items: [core, fused] }).items;
const voxel = { voxelGrain: grain };
/** @param {ToolItem} item */
const exported = (item) =>
  exportItem(item, settings, { id: item.id, file: `assets/models/${item.id}.glb` }, voxel, { collision: true });

test('core and fused turret export on production grain with their original IDs and mass', () => {
  assert.equal(fused.id, 'apc_turret');
  for (const item of selected) {
    const out = exported(item);
    assert.ok(out.glb.length > 0);
    assert.ok(out.smoothGlb.length > 0);
  }
  assert.equal(fused.parts[0].massKg, s.massKg);
  assert.equal(core.parts[0].massKg, 363.5);
  const fittingPieces = pieces(fused).filter((p) => !corePieces.some((c) => c.id === p.id));
  assert.ok(fittingPieces.length > 0, 'fused copy retains its fittings');
});

const coreItem = selected.find((item) => item.id === core.id);
if (coreItem === undefined) throw new Error(`the catalogue loaded no ${core.id}`);
const built = buildItem(coreItem, settings, voxel);
const fill = built.drawn.voxels('body');
if (fill === undefined) throw new Error(`${core.id} draws no voxels for its body`);
/** @param {Vec3} cell */
const cellCentre = (cell) => perAxis((axis) => itemAt(fill.origin, axis) + (cell[axis] + 0.5) * fill.grain);

test('core voxels keep a closed shell of about the legacy volume', () => {
  // Main's banded shell drew 4605 voxels; the continuous one drops the bands' overhangs and stays within a few percent.
  assert.ok(fill.cells.size > 4400 && fill.cells.size < 4700, `${fill.cells.size} voxels`);
  const all = fill.cells.keys().map((key) => fill.cells.voxelOf(key));
  const filled = new Set(all.map((cell) => cell.join(',')));
  const lo = perAxis((a) => Math.min(...all.map((c) => c[a])) - 1);
  const hi = perAxis((a) => Math.max(...all.map((c) => c[a])) + 1);
  // The intended openings, widened by a voxel so the lattice cannot slip a cell round their edges: the open bottom on
  // the turret ring, each roof hatch and each gun port through the mask.
  /** @param {Vec3} cell */
  const opening = (cell) => {
    const [x, y, z] = cellCentre(cell);
    if (y < 0) return true;
    /** @param {Fitting} h */
    const lid = (h) => lookup(fittingClass, h.key, 'fitting class').radius + grain;
    if (hatches.some((h) => y > roofLow - grain && Math.hypot(x - h.at[0], z - h.at[2]) < lid(h))) return true;
    return guns.some((g) => {
      const half = lookup(fittingClass, g.key, 'fitting class').barrel.radius + grain;
      return x > g.at[0] - grain && Math.abs(y - g.at[1]) < half && Math.abs(z - g.at[2]) < half;
    });
  };
  /** @type {Vec3} */
  const middle = [0, s.height / 2, 0];
  const seed = perAxis((axis) => Math.floor((middle[axis] - itemAt(fill.origin, axis)) / fill.grain));
  const seen = new Set([seed.join(',')]);
  const queue = [seed];
  for (const cell of queue) {
    assert.ok(
      AXES.every((a) => cell[a] > lo[a] && cell[a] < hi[a]),
      `the cavity leaks out at ${cellCentre(cell)}`,
    );
    for (const axis of AXES) {
      for (const step of [-1, 1]) {
        const next = perAxis((a) => (a === axis ? cell[a] + step : cell[a]));
        const key = next.join(',');
        if (!(seen.has(key) || filled.has(key) || opening(next))) {
          seen.add(key);
          queue.push(next);
        }
      }
    }
  }
});

test('the sloped walls and roof draw their voxels in terraces two layers tall', () => {
  const terraced = corePieces.filter((p) => p.kind === 'prism' && p.terrace !== undefined);
  assert.deepEqual(
    [...walls, ...roof].filter((p) => !(p.kind === 'prism' && p.terrace === 2)).map((p) => p.id),
    [],
    'every wall and roof piece terraces by two layers',
  );
  // Only the terraced pieces, so the mask boxes and the jacket, which draw as authored, do not mask a broken step.
  const [part] = core.parts;
  const row = { ...core, parts: [{ ...part, params: { ...part.params, pieces: JSON.stringify(terraced) } }] };
  const item = itemAt(loadCatalogue({ ...settings, items: [row] }).items, 0);
  const body = buildItem(item, settings, voxel).drawn.voxels('body');
  assert.ok(body, 'the terraced pieces draw voxels for the body');
  const { cells } = body;
  /** @type {Map<number, string[]>} */
  const layers = new Map();
  for (const key of cells.keys()) {
    const [x, y, z] = cells.voxelOf(key);
    layers.set(y, [...(layers.get(y) ?? []), `${x},${z}`]);
  }
  // Every step below the roof: the roof plate's own thickness does not span whole steps.
  for (let y = 0; (y + 2) * grain <= roofLow; y += 2) {
    assert.deepEqual(layers.get(y + 1)?.sort(), layers.get(y)?.sort(), `layers ${y} and ${y + 1} hold the same cells`);
  }
});

test('core collision boxes leave the turret interior about as open as the banded shell did', () => {
  const { parts } = exported(coreItem).modelEntry;
  assert.ok(parts, 'the core exports its parts');
  const { collision: boxes } = lookup(parts, 'body', 'exported part');
  assert.ok(boxes, 'the core exports baked collision');
  const placed = built.report.resolved.placed.get('body');
  assert.ok(placed, 'the core places its body');
  /** @param {Vec3} point */
  const toModel = (point) => scale(applyPoint(placed, point), settings.units.metresPerUnit);
  /** @param {Vec3} p */
  const inBox = (p) => boxes.some((b) => AXES.every((a) => p[a] >= b.min[a] && p[a] <= b.max[a]));
  const back = itemAt(guns, 0).at[0];
  const step = 0.01;
  let samples = 0;
  let covered = 0;
  // A 1 cm sample of the cavity inside the inner wall, under the roof and behind the mask.
  for (let x = -s.shell.baseRadius; x < back; x += step) {
    for (let z = -s.shell.baseRadius; z <= s.shell.baseRadius; z += step) {
      for (let y = step / 2; y < roofLow; y += step) {
        const inner = apothem(y) - s.wall;
        const inside = Array.from({ length: s.shell.sides }, (_, j) => (j * 2 * Math.PI) / s.shell.sides).every(
          (a) => x * Math.cos(a) + z * Math.sin(a) < inner,
        );
        if (!inside) continue;
        samples++;
        if (inBox(toModel([x, y, z]))) covered++;
      }
    }
  }
  // On this sample the banded shell covered 17.1% of the cavity, full-height sloped plates 43.9%, the terraced
  // courses 16.6%.
  assert.ok(covered / samples < 0.19, `${((100 * covered) / samples).toFixed(1)}% of the cavity is inside a box`);
});
