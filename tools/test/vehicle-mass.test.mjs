import assert from 'node:assert/strict';
import test from 'node:test';
/** @import { PlacementSite } from '../placements.mjs' */
/** @import { Box } from '../dress.mjs' */
/** @import { PortFrame, Stowable } from '../stowage.mjs' */
/** @import { WeighedPart } from '../vehicle-mass.mjs' */
import { vehicleMass } from '../vehicle-mass.mjs';

/** @type {Record<string, WeighedPart[]>} */
const parts = {
  axle: [{ massKg: 50, centreOfMass: [0, 0, 0] }],
  body: [
    { massKg: 60, centreOfMass: [0, 0, 1] },
    { massKg: 40, centreOfMass: [0, 0, -0.25] },
  ],
  door: [{ massKg: 10, centreOfMass: [0.1, 0, 0] }],
  carrier: [{ massKg: 5, centreOfMass: [0, 0, 0] }],
  spare: [{ massKg: 20, centreOfMass: [0, 0.1, 0.2] }],
};
// The spare's seat and the carrier's slot share one frame, so the spare sits half a turn about the slot's up, x.
/** @type {PortFrame} */
const frame = { position: [0, 0, 0], normal: [0, 1, 0], up: [1, 0, 0] };
/** @type {Box} */
const bounds = { min: [-0.1, -0.1, -0.1], max: [0.1, 0.1, 0.1] };
/** @type {Map<string, Stowable>} */
const stowage = new Map([
  ['carrier', { slots: [{ id: 'hold', frame: { ...frame, position: [0, 0, -0.5] } }], seats: [], bounds }],
  ['spare', { slots: [], seats: [{ standard: undefined, frame }], bounds }],
]);
/** @type {PlacementSite[]} */
const sites = [
  { id: 'front_axle', part: 'axle', at: [0, 0, 1] },
  { id: 'rear_axle', part: 'axle', at: [0, 0, -1] },
  { id: 'body', part: 'body', at: [0, 0, 0] },
  { id: 'door_far', part: 'door', at: [0.5, 0, 0], mirror: true },
  { id: 'carrier', part: 'carrier', at: [0, 0, -1], stowed: { hold: 'spare' } },
];
const weight = vehicleMass(sites, (model) => parts[model] ?? [], stowage, { front: 'front_axle', rear: 'rear_axle' });

test('a vehicle weighs every placed part and the kit stowed in it', () => {
  assert.equal(weight.totalKg, 235);
  assert.deepEqual(
    weight.masses.map(({ site, massKg }) => [site, massKg]),
    [
      ['front_axle', 50],
      ['rear_axle', 50],
      ['body', 100],
      ['door_far', 10],
      ['carrier', 5],
      ['carrier/hold', 20],
    ],
  );
});

test("a part's centre is its parts' mass-weighted centre, mirrored and turned as it is placed", () => {
  const centre = (/** @type {string} */ id) => weight.masses.find(({ site }) => site === id)?.centre;
  assert.deepEqual(centre('body'), [0, 0, 0.5]);
  assert.deepEqual(centre('door_far'), [0.4, 0, 0]);
  const spare = centre('carrier/hold');
  assert.ok(spare);
  assert.deepEqual(
    spare.map((x) => Math.round(1000 * x) / 1000),
    [0, -0.1, -1.7],
  );
});

test('the axles carry the total by its moment about each axle line', () => {
  assert.ok(Math.abs(weight.frontKg - 123) < 1e-9);
  assert.ok(Math.abs(weight.rearKg - 112) < 1e-9);
  assert.ok(Math.abs(weight.frontShare - 123 / 235) < 1e-12);
});
