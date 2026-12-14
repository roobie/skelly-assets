// Voxel fit, face-contact and wheel-only full-turn clearance tests for centre-datum wheel-kit brakes.
// Face-datum pairs (light, medium, heavy) and face-datum probes stay out: light's parts sit 1.25 mm off the rim's
// lattice and share voxels on main (B-6GRY2CNLVT7SEB6W).
/** @import { Piece } from '../pieceSolid.mjs' */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { lookup } from '../../site/lookup.mjs';
import { evaluateJsonnet } from '../jsonnet/index.mjs';
import { meshForSolid } from '../packages/construct/src/shapes/mesh.ts';
import { compound } from '../packages/thing-authoring-tool/src/families/compound.ts';
import { fillVoxels, voxelize } from '../packages/thing-export/src/voxelize.ts';

/** @typedef {readonly [number, number, number]} Cell */
/** @typedef {{ readonly cells: readonly Cell[]; readonly keys: ReadonlySet<string> }} VoxelSet */
/** @typedef {{ readonly wheel: string; readonly rim: string; readonly class: string; readonly kind: 'disc' | 'drum'; readonly parts: readonly string[]; readonly salvage?: { readonly plate: string; readonly shoes: string; readonly cylinder: string } }} CentrePair */
/** @typedef {{ readonly grain: number; readonly paramsById: Readonly<Record<string, Readonly<Record<string, string>>>>; readonly admitted: readonly CentrePair[]; readonly probes: readonly CentrePair[]; readonly clashes: readonly CentrePair[] }} VoxelData */

/** @type {VoxelData} */
const data = JSON.parse(
  evaluateJsonnet(`
    local k = import 'models/vehicles/kit.libsonnet';
    local grains = import 'models/voxel-grains.libsonnet';
    local classes = import 'models/vehicles/wheel-classes.libsonnet';
    local wheels = import 'models/vehicles/wheels.libsonnet';
    local wheel = (import 'models/vehicles/wheel-kit.libsonnet') + {
      classes+:: {
        probe_centre: {
          disc: classes.light.disc + {
            mount: { datum: 'centre', face: 0.030, axle: -2 * k.grain, wheelClasses: ['light'] },
            disc+: { id: 'probe_centre_disc', radius: 0.115 },
            caliper+: { id: 'probe_centre_caliper', outer: 0.145 },
          },
          drum: classes.light.drum + {
            mount: { datum: 'centre', face: 0.030, axle: -2 * k.grain, wheelClasses: ['light'] },
            drum+: { id: 'probe_centre_drum' },
            backingPlate+: { id: 'probe_centre_plate' },
            shoes+: { id: 'probe_centre_shoes' },
            wheelCylinder+: { id: 'probe_centre_cyl' },
            shoeAssembly+: { id: 'probe_centre_shoe_assembly' },
          },
        },
      },
    };
    local base = import 'models/vehicles/wheel-kit.libsonnet';
    local isCentre(cls, kind) =
      local b = wheel.classes[cls][kind];
      std.objectHas(b, 'mount') && b.mount.datum == 'centre';
    local pairEntry(wName, cls, kind) =
      local b = wheel.classes[cls][kind];
      {
        wheel: wName,
        rim: wheels[wName].rim.id,
        class: cls,
        kind: kind,
        parts: if kind == 'disc' then [b.disc.id, b.caliper.id] else [b.drum.id, b.shoeAssembly.id],
      } + (if kind == 'drum' then {
        salvage: { plate: b.backingPlate.id, shoes: b.shoes.id, cylinder: b.wheelCylinder.id },
      } else {});
    {
      grain: grains.classes.vehicle.grain,
      paramsById: { [row.id]: row.parts[0].params for row in wheel.rows },
      admitted: [
        pairEntry(wName, opt.class, opt.kind)
        for wName in std.objectFields(wheels)
        for opt in base.brakeOptions(wName)
        if isCentre(opt.class, opt.kind)
      ],
      probes: [
        pairEntry(wName, 'probe_centre', kind)
        for wName in ['wheel_205_55r16', 'wheel_205_55r16_steel']
        for kind in ['disc', 'drum']
      ],
      clashes: [
        pairEntry(wName, 'compact', 'disc')
        for wName in ['wheel_165_65r15', 'wheel_185_60r15']
      ],
    }
  `),
);

const GRAIN = data.grain;
const FACE_AREA_MM2 = GRAIN * GRAIN * 1e6;
/** @type {readonly Cell[]} */
const NEIGHBOURS = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
  [0, 0, -1],
];

/** @type {Map<string, VoxelSet>} */
const cache = new Map();

/**
 * Voxelize a compound part's pieces at `GRAIN` about `[0, 0, 0]` using `thing-export`.
 * @param {Readonly<Record<string, string>>} params
 * @param {string} label
 * @param {boolean} [checkNoBridge]
 * @returns {VoxelSet}
 */
function voxelizeParams(params, label, checkNoBridge = true) {
  const solids = compound(params);
  const sources = solids.map((s) => meshForSolid(s, 0));
  const fill = fillVoxels(sources, GRAIN, [0, 0, 0]);
  if (checkNoBridge) {
    const meshed = voxelize(fill);
    assert.equal(meshed.stats.voxels, fill.cells.size, `${label}: bridging changed voxel count`);
  }
  /** @type {Cell[]} */
  const cells = [];
  /** @type {Set<string>} */
  const keys = new Set();
  for (const key of fill.cells.keys()) {
    const cell = fill.cells.voxelOf(key);
    cells.push(cell);
    keys.add(`${cell[0]},${cell[1]},${cell[2]}`);
  }
  return { cells, keys };
}

/**
 * @param {string} id
 * @param {boolean} [checkNoBridge]
 * @returns {VoxelSet}
 */
function voxelsOf(id, checkNoBridge = true) {
  let found = cache.get(id);
  if (found === undefined) {
    found = voxelizeParams(lookup(data.paramsById, id, 'model params'), id, checkNoBridge);
    cache.set(id, found);
  }
  return found;
}

/**
 * Voxelize a subset of pieces of a compound model (e.g. a rim's `hub` or a disc's `hat`).
 * @param {string} id
 * @param {(piece: Piece) => boolean} predicate
 * @returns {VoxelSet}
 */
function subsetVoxelsOf(id, predicate) {
  const raw = lookup(data.paramsById, id, 'model params');
  /** @type {Piece[]} */
  const pieces = JSON.parse(lookup(raw, 'pieces', 'pieces param')).filter(predicate);
  assert.ok(pieces.length > 0, `${id}: piece subset is empty`);
  return voxelizeParams({ pieces: JSON.stringify(pieces) }, `${id}:subset`, false);
}

/**
 * @param {VoxelSet} a
 * @param {VoxelSet} b
 * @returns {number}
 */
function sharedCells(a, b) {
  let count = 0;
  for (const key of a.keys) if (b.keys.has(key)) count += 1;
  return count;
}

/**
 * Count shared 6-adjacent voxel faces between two disjoint voxel sets.
 * @param {VoxelSet} a
 * @param {VoxelSet} b
 * @returns {number}
 */
function contactFaces(a, b) {
  let faces = 0;
  for (const [ix, iy, iz] of a.cells) {
    for (const [dx, dy, dz] of NEIGHBOURS) {
      if (b.keys.has(`${ix + dx},${iy + dy},${iz + dz}`)) faces += 1;
    }
  }
  return faces;
}

/**
 * Inner and outer radial extent (in metres) of voxel cell `(ix, iy)` when swept 360 degrees around the z axis.
 * @param {number} ix
 * @param {number} iy
 * @returns {readonly [number, number]}
 */
function radialSpan(ix, iy) {
  const minX = Math.min(Math.abs(ix), Math.abs(ix + 1));
  const minY = Math.min(Math.abs(iy), Math.abs(iy + 1));
  const maxX = Math.max(Math.abs(ix), Math.abs(ix + 1));
  const maxY = Math.max(Math.abs(iy), Math.abs(iy + 1));
  return [Math.hypot(minX, minY) * GRAIN, Math.hypot(maxX, maxY) * GRAIN];
}

/**
 * Wheel-only full-turn radial clearance (in metres), evaluated per axial cell layer (`iz`). The axial bearing plane at
 * the rim face sits between adjacent `iz` layers and is a required contact, not a radial clash.
 * @param {VoxelSet} wheel
 * @param {readonly VoxelSet[]} brakeParts
 * @returns {number}
 */
function fullTurnClearance(wheel, brakeParts) {
  /** @type {Map<number, (readonly [number, number])[]>} */
  const wheelByLayer = new Map();
  for (const [ix, iy, iz] of wheel.cells) {
    let layer = wheelByLayer.get(iz);
    if (layer === undefined) {
      layer = [];
      wheelByLayer.set(iz, layer);
    }
    layer.push(radialSpan(ix, iy));
  }
  let minGap = Number.POSITIVE_INFINITY;
  for (const brake of brakeParts) {
    for (const [ix, iy, iz] of brake.cells) {
      const wheelLayer = wheelByLayer.get(iz);
      if (wheelLayer === undefined) continue;
      const [bMin, bMax] = radialSpan(ix, iy);
      for (const [wMin, wMax] of wheelLayer) {
        const gap = Math.max(wMin - bMax, bMin - wMax);
        if (gap < minGap) minGap = gap;
      }
    }
  }
  return minGap;
}

test('admitted centre-datum pairs share no voxels, meet at every required face and clear a full wheel turn', () => {
  assert.equal(data.admitted.length, 6, 'expected 6 admitted compact pairs');
  for (const pair of data.admitted) {
    const label = `${pair.wheel} ${pair.class} ${pair.kind}`;
    const wheel = voxelsOf(pair.wheel);
    const brakeParts = pair.parts.map((id) => voxelsOf(id));
    const [primary, secondary] = brakeParts;
    assert.ok(primary !== undefined && secondary !== undefined, label);

    // No shared cells between wheel and brake parts, or between brake parts.
    assert.equal(sharedCells(wheel, primary), 0, `${label}: wheel shares cells with ${pair.parts[0]}`);
    assert.equal(sharedCells(wheel, secondary), 0, `${label}: wheel shares cells with ${pair.parts[1]}`);
    assert.equal(sharedCells(primary, secondary), 0, `${label}: ${pair.parts[0]} shares cells with ${pair.parts[1]}`);

    // Required face contacts: bearing plane at rim.face + brake-to-brake contact.
    const bearingFaces = contactFaces(wheel, primary);
    assert.ok(bearingFaces > 0, `${label}: no voxel bearing contact between wheel and ${pair.parts[0]}`);
    assert.ok(
      contactFaces(primary, secondary) > 0,
      `${label}: no voxel contact between ${pair.parts[0]} and ${pair.parts[1]}`,
    );

    if (pair.kind === 'disc') {
      const rimHub = subsetVoxelsOf(pair.rim, (p) => p.id === 'hub');
      const discHat = subsetVoxelsOf(pair.parts[0] ?? '', (p) => p.id === 'hat');
      assert.ok(contactFaces(rimHub, discHat) > 0, `${label}: disc hat has no voxel contact with rim hub`);
    } else {
      const rim = voxelsOf(pair.rim, false);
      const drumFace = subsetVoxelsOf(pair.parts[0] ?? '', (p) => p.id === 'face');
      assert.ok(contactFaces(rim, drumFace) > 0, `${label}: drum face has no voxel contact with rim`);

      // Drum salvage parts: disjoint from each other, from drum and from wheel; face contacts hold; union matches fused.
      assert.ok(pair.salvage !== undefined, `${label}: missing drum salvage`);
      const plate = voxelsOf(pair.salvage.plate);
      const shoes = voxelsOf(pair.salvage.shoes);
      const cylinder = voxelsOf(pair.salvage.cylinder);
      /** @type {readonly (readonly [string, VoxelSet])[]} */
      const salvageParts = [
        ['plate', plate],
        ['shoes', shoes],
        ['cylinder', cylinder],
      ];
      for (const [name, part] of salvageParts) {
        assert.equal(sharedCells(wheel, part), 0, `${label}: wheel shares cells with ${name}`);
        assert.equal(sharedCells(primary, part), 0, `${label}: drum shares cells with ${name}`);
      }
      assert.equal(sharedCells(plate, shoes), 0, `${label}: plate shares cells with shoes`);
      assert.equal(sharedCells(plate, cylinder), 0, `${label}: plate shares cells with cylinder`);
      assert.equal(sharedCells(shoes, cylinder), 0, `${label}: shoes share cells with cylinder`);
      assert.ok(contactFaces(primary, plate) > 0, `${label}: drum has no voxel contact with backing plate`);
      assert.ok(contactFaces(plate, shoes) > 0, `${label}: backing plate has no voxel contact with shoes`);
      assert.ok(contactFaces(plate, cylinder) > 0, `${label}: backing plate has no voxel contact with cylinder`);
      const union = new Set([...plate.keys, ...shoes.keys, ...cylinder.keys]);
      assert.equal(secondary.keys.size, union.size, `${label}: shoe assembly voxel count differs from salvage union`);
    }

    // Wheel-only full-turn radial clearance per axial layer.
    const clearance = fullTurnClearance(wheel, brakeParts);
    assert.ok(
      clearance > 0,
      `${label}: wheel turn clashes by ${(-clearance * 1000).toFixed(3)} mm (bearing ${(bearingFaces * FACE_AREA_MM2).toFixed(1)} mm²)`,
    );
  }
});

// `probe_centre` keeps light's sub-grain axial thicknesses (25 mm ring, 55 mm drum depth) and 60° caliper span under
// the centre datum: its wheel-to-brake interface shares no voxels and meets at the bearing face, while its internal
// brake-to-brake faces fall mid-grain (sharing 4 cells disc/caliper and 20 cells drum/shoes) and `fillAlong` fills a
// 60° caliper cell touching the 16-inch lattice bore at 0.000 mm clearance.
test('probe_centre shares no voxels with the 16-inch wheels, bears on the rim face and does not clash in a turn', () => {
  assert.equal(data.probes.length, 4);
  for (const pair of data.probes) {
    const label = `${pair.wheel} ${pair.class} ${pair.kind}`;
    const wheel = voxelsOf(pair.wheel);
    const brakeParts = pair.parts.map((id) => voxelsOf(id));
    const [primary, secondary] = brakeParts;
    assert.ok(primary !== undefined && secondary !== undefined, label);

    assert.equal(sharedCells(wheel, primary), 0, `${label}: wheel shares cells with ${pair.parts[0]}`);
    assert.equal(sharedCells(wheel, secondary), 0, `${label}: wheel shares cells with ${pair.parts[1]}`);
    assert.ok(
      contactFaces(wheel, primary) > 0,
      `${label}: no voxel bearing contact between wheel and ${pair.parts[0]}`,
    );
    if (pair.kind === 'disc') {
      const rimHub = subsetVoxelsOf(pair.rim, (p) => p.id === 'hub');
      const discHat = subsetVoxelsOf(pair.parts[0] ?? '', (p) => p.id === 'hat');
      assert.ok(contactFaces(rimHub, discHat) > 0, `${label}: disc hat has no voxel contact with rim hub`);
    } else {
      const rim = voxelsOf(pair.rim, false);
      const drumFace = subsetVoxelsOf(pair.parts[0] ?? '', (p) => p.id === 'face');
      assert.ok(contactFaces(rim, drumFace) > 0, `${label}: drum face has no voxel contact with rim`);
    }
    const clearance = fullTurnClearance(wheel, brakeParts);
    assert.ok(
      pair.kind === 'drum' ? clearance > 0 : clearance >= 0,
      `${label}: unexpected negative clearance ${(clearance * 1000).toFixed(3)} mm`,
    );
  }
});

test('voxel test catches the 3.094 mm 15-inch compact-disc lattice turn clash', () => {
  assert.equal(data.clashes.length, 2);
  const expectedClashMm = 3.09436;
  for (const pair of data.clashes) {
    const wheel = voxelsOf(pair.wheel);
    const brakeParts = pair.parts.map((id) => voxelsOf(id));
    const clearance = fullTurnClearance(wheel, brakeParts);
    const clashMm = -clearance * 1000;
    assert.ok(
      Math.abs(clashMm - expectedClashMm) < 0.01,
      `${pair.wheel} compact disc: expected ~${expectedClashMm.toFixed(3)} mm clash, got ${clashMm.toFixed(3)} mm`,
    );
  }
});
