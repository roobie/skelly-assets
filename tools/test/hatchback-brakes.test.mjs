/** @import { Vec3 } from '../packages/construct/src/foundation/math.ts' */
/** @import { SlottedPiece, Solid } from '../pieceSolid.mjs' */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { evaluateJsonnet } from '../jsonnet/index.mjs';
import { solid } from '../pieceSolid.mjs';
import { overlaps } from './pieces.mjs';

/**
 * @typedef {{ id: string; part: string; at: Vec3; mirror?: boolean; supportedBy?: string[] }} Fitting
 * @typedef {{ id: string; fittings: Fitting[] }} Blueprint
 */

const HATCHBACK_PATH = new URL('../../models/vehicle-blueprints/hatchback.json', import.meta.url);
const EPS = 1e-9;
const CONTACT_EPS = 1e-6;
const SLICE_STEP = 0.002;

/**
 * Placed pieces of selected fittings and the compact brake mount datums.
 * @param {Fitting[]} fittings
 * @returns {{
 *   pieces: Record<string, SlottedPiece[]>;
 *   compact: { discAxle: number; caliperHousing: number; drumAxle: number };
 * }}
 */
function loadHatchbackBrakeData(fittings) {
  return JSON.parse(
    evaluateJsonnet(`
      local k = import 'models/vehicles/kit.libsonnet';
      local wheel = import 'models/vehicles/wheel-kit.libsonnet';
      local rows = (import 'models/kits/vehicle-parts.libsonnet') + wheel.rows;
      local parts = { [r.id]: r for r in rows };
      local fittings = ${JSON.stringify(fittings)};
      local drawn(r) = if r.parts[0].family == 'compound' then std.parseJson(r.parts[0].params.pieces) else [];
      {
        pieces: {
          [f.id]: [k.moved(if std.get(f, 'mirror', false) then k.far(p) else p, f.at) for p in drawn(parts[f.part])]
          for f in fittings
          if std.objectHas(parts, f.part)
        },
        compact: {
          discAxle: wheel.classes.compact.disc.mount.axle,
          caliperHousing: wheel.classes.compact.disc.caliper.housing,
          drumAxle: wheel.classes.compact.drum.mount.axle,
        },
      }
    `),
  );
}

/**
 * @param {readonly Solid[]} solids
 * @returns {{ min: Vec3; max: Vec3 }}
 */
function boundsOf(solids) {
  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;
  for (const s of solids) {
    if (s.min[0] < minX) minX = s.min[0];
    if (s.min[1] < minY) minY = s.min[1];
    if (s.min[2] < minZ) minZ = s.min[2];
    if (s.max[0] > maxX) maxX = s.max[0];
    if (s.max[1] > maxY) maxY = s.max[1];
    if (s.max[2] > maxZ) maxZ = s.max[2];
  }
  return { min: [minX, minY, minZ], max: [maxX, maxY, maxZ] };
}

/**
 * Assert that `carrierPieces` (inboard) and `brakePieces` (outboard) abut on the exact axial plane `z = plane`
 * with positive transverse overlap on that plane.
 * @param {readonly SlottedPiece[]} carrierPieces
 * @param {readonly SlottedPiece[]} brakePieces
 * @param {number} plane
 * @param {'near' | 'far'} side
 * @param {string} label
 */
function assertAbutsAtAxialPlane(carrierPieces, brakePieces, plane, side, label) {
  const carrierSolids = carrierPieces.map(solid);
  const brakeSolids = brakePieces.map(solid);
  const cb = boundsOf(carrierSolids);
  const bb = boundsOf(brakeSolids);

  const carrierFace = side === 'near' ? cb.max[2] : cb.min[2];
  const brakeFace = side === 'near' ? bb.min[2] : bb.max[2];
  assert.ok(
    Math.abs(carrierFace - plane) < EPS,
    `${label}: carrier axial face ${carrierFace} differs from expected plane ${plane}`,
  );
  assert.ok(
    Math.abs(brakeFace - plane) < EPS,
    `${label}: brake axial face ${brakeFace} differs from expected plane ${plane}`,
  );

  const xLo = Math.max(cb.min[0], bb.min[0]);
  const xHi = Math.min(cb.max[0], bb.max[0]);
  const yLo = Math.max(cb.min[1], bb.min[1]);
  const yHi = Math.min(cb.max[1], bb.max[1]);
  assert.ok(xHi - xLo > 0 && yHi - yLo > 0, `${label}: no transverse bounding-box overlap on z = ${plane}`);

  let contactPoints = 0;
  for (let x = xLo + SLICE_STEP / 2; x < xHi; x += SLICE_STEP) {
    for (let y = yLo + SLICE_STEP / 2; y < yHi; y += SLICE_STEP) {
      /** @type {Vec3} */
      const pt = [x, y, plane];
      const inCarrier = carrierSolids.some((s) => s.distance(pt) <= CONTACT_EPS);
      if (!inCarrier) continue;
      if (brakeSolids.some((s) => s.distance(pt) <= CONTACT_EPS)) {
        contactPoints += 1;
      }
    }
  }
  assert.ok(contactPoints > 0, `${label}: no solid transverse overlap on axial plane z = ${plane}`);
}

test('hatchback compact brakes meet their hubs on exact axial planes without carrier-to-brake overlap', () => {
  /** @type {Blueprint} */
  const blueprint = JSON.parse(readFileSync(HATCHBACK_PATH, 'utf8'));
  const byId = new Map(blueprint.fittings.map((f) => [f.id, f]));

  const relevantIds = [
    'front_strut_near',
    'front_strut_far',
    'front_wheel_brake_disc_near',
    'front_wheel_brake_disc_far',
    'front_wheel_caliper_near',
    'front_wheel_caliper_far',
    'rear_axle',
    'rear_wheel_brake_shoes_near',
    'rear_wheel_brake_shoes_far',
    'rear_wheel_brake_drum_near',
    'rear_wheel_brake_drum_far',
  ];
  const relevant = relevantIds.map((id) => {
    const f = byId.get(id);
    assert.ok(f, `hatchback missing ${id}`);
    return f;
  });

  const { pieces, compact } = loadHatchbackBrakeData(relevant);
  const frontWheelNear = byId.get('front_wheel_near');
  const rearWheelNear = byId.get('rear_wheel_near');
  assert.ok(frontWheelNear && rearWheelNear, 'hatchback missing near wheel fittings');

  const frontHubPlane = frontWheelNear.at[2] + compact.discAxle;
  const frontLugPlane = frontHubPlane - compact.caliperHousing;
  const rearHubPlane = rearWheelNear.at[2] + compact.drumAxle;
  assert.ok(Math.abs(frontHubPlane - 0.6875) < EPS, `unexpected front hub plane ${frontHubPlane}`);
  assert.ok(Math.abs(frontLugPlane - 0.65625) < EPS, `unexpected front lug plane ${frontLugPlane}`);
  assert.ok(Math.abs(rearHubPlane - 0.6875) < EPS, `unexpected rear hub plane ${rearHubPlane}`);

  /** @param {string} id @param {(p: SlottedPiece) => boolean} pred */
  const select = (id, pred) => {
    const matched = (pieces[id] ?? []).filter(pred);
    assert.ok(matched.length > 0, `no pieces selected for ${id}`);
    return matched;
  };

  for (const side of /** @type {const} */ (['near', 'far'])) {
    const sign = side === 'near' ? 1 : -1;
    const suffix = side === 'far' ? '_far' : '';

    const bearing = select(`front_strut_${side}`, (p) => p.id === `bearing${suffix}`);
    const lug = select(`front_strut_${side}`, (p) => p.id === `caliper_lug${suffix}`);
    const hat = select(`front_wheel_brake_disc_${side}`, (p) => p.id === `hat${suffix}`);
    const housing = select(`front_wheel_caliper_${side}`, (p) => p.id.startsWith('housing_'));

    assertAbutsAtAxialPlane(bearing, hat, sign * frontHubPlane, side, `front_${side} bearing↔hat`);
    assertAbutsAtAxialPlane(lug, housing, sign * frontLugPlane, side, `front_${side} caliper_lug↔housing`);

    const stub = select('rear_axle', (p) => p.id === `stub_${side}`);
    const plate = select(`rear_wheel_brake_shoes_${side}`, (p) => p.id === `plate${suffix}`);
    assertAbutsAtAxialPlane(stub, plate, sign * rearHubPlane, side, `rear_${side} stub↔plate`);

    // No 3D overlap across the full placed carrier-to-brake fitting pairs.
    const strut = pieces[`front_strut_${side}`];
    const disc = pieces[`front_wheel_brake_disc_${side}`];
    const caliper = pieces[`front_wheel_caliper_${side}`];
    const rearAxle = pieces.rear_axle;
    const shoes = pieces[`rear_wheel_brake_shoes_${side}`];
    const drum = pieces[`rear_wheel_brake_drum_${side}`];
    assert.ok(strut && disc && caliper && rearAxle && shoes && drum, `missing placed pieces for ${side}`);

    assert.ok(!overlaps(strut, disc), `front_strut_${side} must not overlap front_wheel_brake_disc_${side}`);
    assert.ok(!overlaps(strut, caliper), `front_strut_${side} must not overlap front_wheel_caliper_${side}`);
    assert.ok(!overlaps(rearAxle, shoes), `rear_axle must not overlap rear_wheel_brake_shoes_${side}`);
    assert.ok(!overlaps(rearAxle, drum), `rear_axle must not overlap rear_wheel_brake_drum_${side}`);
  }
});
