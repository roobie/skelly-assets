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
    inner: 0.7725,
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

// A door in an end bulkhead faces the way its outer face lies from its inner face, and its volume runs inward from that
// face either way round.
test('an end door faces forward when its outer face is ahead of its inner face and rearward when behind', () => {
  const [forward, rearward] = JSON.parse(
    evaluateJsonnet(`
      local opening = import 'models/vehicles/opening.libsonnet';
      [
        opening.endDoor('ahead', { z: [-0.4, 0.4], y: [0.3, 1.2], inner: 1.9, outer: 2.0 }, ${GRAIN}),
        opening.endDoor('behind', { z: [-0.4, 0.4], y: [0.3, 1.2], inner: -1.9, outer: -2.0 }, ${GRAIN}),
      ]
    `),
  );
  for (const [door, sign] of /** @type {const} */ ([
    [forward, 1],
    [rearward, -1],
  ])) {
    assert.deepEqual(door.normal, [sign, 0, 0]);
    const [near, far] = [door.pos[0], door.pos[0] + sign * door.envelope.min[0]];
    assert.ok((near - far) * sign > 0, 'the volume runs inward from the outer face');
    assert.ok(door.envelope.max[0] - door.envelope.min[0] > 0, 'the volume has a positive depth');
  }
});

// The infantry fighting vehicle's troop hatch is cut through its roof plate, so its volume must stand in that plate with
// a positive depth from the plate's underside up: a lid-layer volume above the plate would prove nothing.
test("the troop hatch's volume lies inside the roof plate it is cut through", () => {
  const { roof, roofTop, port } = JSON.parse(
    evaluateJsonnet(`
      local spec = import 'models/vehicles/cv9040.spec.libsonnet';
      local rows = import 'models/vehicles/cv9040.libsonnet';
      {
        roof: spec.roof,
        roofTop: spec.roofTop,
        port: [p for row in rows if row.id == 'cv9040_hull_roof' for p in row.parts[0].ports if p.id == 'troop_hatch'][0],
      }
    `),
  );
  const [bottom, top] = [port.pos[1] + port.envelope.min[0], port.pos[1] + port.envelope.max[0]];
  assert.ok(top > bottom, 'the volume has a positive depth');
  // The plate's faces bake to the nearest lattice plane, and the port stands on the baked outer face.
  const cell = 0.03125;
  assert.ok(Math.abs(bottom - roof) <= cell / 2 + 1e-9, 'the volume starts at the plate underside');
  assert.ok(Math.abs(top - roofTop) <= cell / 2 + 1e-9, 'the volume ends on the plate top');
  assert.ok(Math.abs(port.pos[1] - top) < 1e-9, 'the port stands on the outer face');
});

// A wall too thin to hold two lattice planes still leaves its opening a depth to prove: one cell, reaching inward from
// the outer plane, which stays inside the authored wall.
test('an opening in a wall thinner than a cell gets one cell of depth from its outer plane', () => {
  const thin = {
    x: /** @type {Interval} */ ([-0.22, 0.75]),
    y: /** @type {Interval} */ ([0.3125, 1.03]),
    inner: 0.8625,
    outer: 0.9,
  };
  const { door } = extents(thin, { x: [0.1, 0.6875], z: [-0.3125, 0.3] });
  assert.ok(door.z.every(onLattice));
  assert.ok(Math.abs(door.z[1] - door.z[0] - GRAIN) < 1e-9, 'one cell deep');
  assert.ok(door.z[1] <= thin.outer && door.z[1] > thin.outer - GRAIN, 'the outer plane is inside the wall');
});

// A doorway that holds no lattice plane's width is a mistake in its rectangle, and the build says which opening.
test('a door whose rectangle holds no lattice cell is refused by name', () => {
  assert.throws(
    () =>
      evaluateJsonnet(`
        local opening = import 'models/vehicles/opening.libsonnet';
        opening.door('narrow_door', { x: [0.01, 0.05], y: [0.3, 1.2], inner: 0.7, outer: 0.9 }, ${GRAIN})
      `),
    /opening narrow_door: the interval 0\.01 to 0\.05 holds no lattice cell/,
  );
});
