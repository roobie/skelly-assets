// @ts-check
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { familySlice } from '../packages/vehicle-authoring-tool/server/vehicleApi.mjs';

/** @import { SitePieces, SiteVehicle } from '../siteOverlap.mjs' */

/**
 * A vehicle with nothing drawn, which only its parent tells apart.
 * @param {string | null} parent
 * @returns {SiteVehicle}
 */
const vehicle = (parent) => ({
  parent,
  forward: '+z',
  sites: [],
  overlaps: [],
  unjudged: [],
  swingContacts: [],
  swingUnjudged: [],
});

/**
 * @param {SitePieces['vehicles']} vehicles
 * @returns {SitePieces}
 */
const piecesOf = (vehicles) => ({ grain: 0.01, fits: [], roles: [], motions: {}, vehicles });

test('a vehicle with a parent is sliced with the parent and no other', () => {
  const pieces = piecesOf({ car: vehicle('base'), base: vehicle(null), truck: vehicle(null) });
  const slice = familySlice(pieces, 'car');
  assert.deepEqual(Object.keys(slice.vehicles).sort(), ['base', 'car']);
  assert.equal(slice.grain, pieces.grain);
});

test('a vehicle without a parent is sliced alone', () => {
  const pieces = piecesOf({ car: vehicle('base'), base: vehicle(null) });
  assert.deepEqual(Object.keys(familySlice(pieces, 'base').vehicles), ['base']);
});

test('a vehicle the pieces do not hold is refused by name', () => {
  assert.throws(() => familySlice(piecesOf({ base: vehicle(null) }), 'ghost'), /no vehicle named ghost/);
});

test('a parent the pieces do not hold is refused by name', () => {
  assert.throws(() => familySlice(piecesOf({ car: vehicle('base') }), 'car'), /no vehicle named base/);
});
