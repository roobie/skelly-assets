import assert from 'node:assert/strict';
import { test } from 'node:test';
import { evaluateJsonnet } from '../jsonnet/index.mjs';

const GRAIN = 0.0625;
const onLattice = (/** @type {number} */ value) => Math.abs(value / GRAIN - Math.round(value / GRAIN)) < 1e-9;

/** @typedef {[number, number]} Interval */
/**
 * The near door and the hatch the helpers make from the given edges, as the extents they clear in the vehicle frame.
 * @param {{ x: Interval; y: Interval; inner: number; outer: number }} rect
 * @param {{ x: Interval; z: Interval }} hole
 */
const extents = (rect, hole) => {
  const [door, hatch] = JSON.parse(
    evaluateJsonnet(`
      local opening = import 'models/vehicles/opening.libsonnet';
      [
        opening.door('door', ${JSON.stringify(rect)}, ${GRAIN}),
        opening.hatch('hatch', ${JSON.stringify(hole)}, ${rect.outer}, ${rect.inner}, [0, 0, 1], ${GRAIN}),
      ]
    `),
  );
  const around = (/** @type {number} */ centre, /** @type {number} */ extent) =>
    /** @type {Interval} */ ([centre - extent, centre + extent]);
  const { min: dMin, max: dMax } = door.envelope;
  const { min: hMin, max: hMax } = hatch.envelope;
  return {
    door: {
      x: around(door.pos[0], dMax[2]),
      y: around(door.pos[1], dMax[1]),
      z: /** @type {Interval} */ ([door.pos[2] + dMin[0], door.pos[2]]),
    },
    hatch: {
      x: around(hatch.pos[0], hMax[1]),
      z: around(hatch.pos[2], hMax[2]),
      y: /** @type {Interval} */ ([hatch.pos[1] + hMin[0], hatch.pos[1]]),
    },
  };
};

/**
 * Each edge of `inside` lies on the lattice and on the authored interval's inner side of the authored edge: an edge
 * already on the lattice stays, and any other moves inward by less than a grain.
 * @param {Interval} inside
 * @param {Interval} authored
 */
const narrowed = (inside, authored) => {
  assert.ok(inside.every(onLattice), `${inside} is off the lattice`);
  for (const [moved, edge, inwards] of /** @type {const} */ ([
    [inside[0], authored[0], 1],
    [inside[1], authored[1], -1],
  ])) {
    const shift = (moved - edge) * inwards;
    assert.ok(shift > -1e-12 && shift < GRAIN, `${inside} is not ${authored} narrowed to the lattice`);
    if (onLattice(edge)) assert.ok(Math.abs(shift) < 1e-12, `${edge} is on the lattice and must stay`);
  }
};

// A volume rounded outward would stand in the voxels beside the cutout; one rounded inward by a whole grain too many
// would waste the opening. Each interval has an edge on the lattice and one off it, so both the stay and the move show.
test('an opening volume has every face on the collision lattice and inside the authored cutout', () => {
  const rect = {
    x: /** @type {Interval} */ ([-0.22, 0.75]),
    y: /** @type {Interval} */ ([0.3125, 1.03]),
    inner: 0.8225,
    outer: 0.9,
  };
  const hole = { x: /** @type {Interval} */ ([0.1, 0.6875]), z: /** @type {Interval} */ ([-0.3125, 0.3]) };
  const { door, hatch } = extents(rect, hole);
  narrowed(door.x, rect.x);
  narrowed(door.y, rect.y);
  narrowed(door.z, [rect.inner, rect.outer]);
  narrowed(hatch.x, hole.x);
  narrowed(hatch.z, hole.z);
  narrowed(hatch.y, [rect.inner, rect.outer]);
});
