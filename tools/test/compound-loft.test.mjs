// @ts-check
/** @import { Vec3 } from '../packages/construct/src/foundation/math.ts' */
/** @import { Vec2 } from '../packages/construct/src/shapes/solid.ts' */
/** @import { Piece } from '../pieceSolid.mjs' */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { solid } from '../pieceSolid.mjs';
import { compileCompound } from './compound-harness.mjs';
import { itemAt } from './itemAt.mjs';

/**
 * @param {readonly { at: number; section: readonly Vec2[] }[]} stations
 * @param {'x' | 'y' | 'z'} [axis]
 * @returns {Piece[]}
 */
const loft = (stations, axis = 'z') =>
  JSON.parse(compileCompound(`h.loft('hull', 'hull', ${JSON.stringify(stations)}, '${axis}')`));
/**
 * @param {number} half
 * @param {number} [y]
 * @returns {Vec2[]}
 */
const square = (half, y = 0) => [
  [-half, y - half],
  [half, y - half],
  [half, y + half],
  [-half, y + half],
];
/**
 * @param {number} count
 * @param {number} radius
 * @returns {Vec2[]}
 */
const ring = (count, radius) =>
  Array.from({ length: count }, (_, i) => [
    radius * Math.cos((2 * Math.PI * i) / count),
    radius * Math.sin((2 * Math.PI * i) / count),
  ]);
// Points over [-1.5, 1.5] across the axis at `at` along it, as [x, y, z] for a loft along z.
/**
 * @param {number} at
 * @returns {Vec3[]}
 */
const grid = (at) =>
  Array.from({ length: 31 * 31 }, (_, k) => [-1.5 + 0.1 * (k % 31), -1.5 + 0.1 * Math.floor(k / 31), at]);
/**
 * @param {Piece} piece
 * @param {Vec3} p
 */
const inside = (piece, p) => solid(piece).distance(p) <= 1e-9;

test('a loft makes one piece between each pair of stations', () => {
  const pieces = loft([
    { at: 0, section: square(1) },
    { at: 1, section: square(0.5) },
    { at: 2, section: square(0.1) },
  ]);
  assert.deepEqual(
    pieces.map((p) => p.id),
    ['hull-0', 'hull-1'],
  );
});

// A frustum from a 2 m square at z = 0 to a 1 m square at z = 1: its sides lie halfway between at z = 0.5.
test('a loft piece is the convex hull of its two sections', () => {
  const piece = itemAt(
    loft([
      { at: 0, section: square(1) },
      { at: 1, section: square(0.5) },
    ]),
    0,
  );
  const { distance } = solid(piece);
  assert.ok(distance([0, 0, 0.5]) < 0);
  assert.ok(distance([0.7, 0, 0.5]) < 0);
  assert.ok(distance([0.8, 0, 0.5]) > 0);
  assert.ok(distance([0, -0.8, 0.5]) > 0);
  assert.ok(distance([0.9, 0.9, 0.05]) < 0);
  assert.ok(distance([0.6, 0.6, 0.95]) > 0);
});

// A section changing its shape, not only its size, still bounds the piece by both sections' outlines.
test('a loft piece follows a section that changes shape between stations', () => {
  const piece = itemAt(
    loft([
      { at: 0, section: square(1) },
      {
        at: 1,
        section: [
          [0, -1],
          [1, 0],
          [0, 1],
          [-1, 0],
        ],
      },
    ]),
    0,
  );
  const { distance } = solid(piece);
  assert.ok(distance([0.95, 0.95, 0.02]) < 0);
  assert.ok(distance([0.95, 0.95, 0.98]) > 0);
  assert.ok(distance([0, 0.98, 0.98]) < 0);
});

// The solid reads as one only if the pieces either side of a station both end on that station's own section.
test('neighbouring loft pieces share their station section as a face', () => {
  const middle = ring(7, 0.8);
  const pieces = loft([
    { at: 0, section: square(1) },
    { at: 1, section: middle },
    { at: 2, section: ring(5, 0.4) },
  ]);
  const before = itemAt(pieces, 0);
  const after = itemAt(pieces, 1);
  /** @type {Vec3[]} */
  const edge = middle.map(([x, y]) => [x, y, 1]);
  for (const p of [...grid(1), ...edge]) {
    assert.equal(inside(before, p), inside(after, p), `the pieces part at ${p}`);
  }
  assert.ok(grid(1).some((p) => inside(before, p)));
  assert.ok(grid(1).some((p) => !inside(before, p)));
});

test('a loft closes to a point section', () => {
  const piece = itemAt(
    loft([
      { at: 0, section: square(1) },
      { at: 1, section: [[0, 0]] },
    ]),
    0,
  );
  const { distance } = solid(piece);
  assert.ok(Math.abs(distance([0, 0, 1])) < 1e-9);
  assert.ok(distance([0.45, 0.45, 0.5]) < 0);
  assert.ok(distance([0.55, 0, 0.5]) > 0);
});

test('a loft closes to a line section, as a stem', () => {
  const piece = itemAt(
    loft([
      { at: 0, section: square(1) },
      {
        at: 1,
        section: [
          [-1, 0],
          [1, 0],
        ],
      },
    ]),
    0,
  );
  const { distance } = solid(piece);
  assert.ok(distance([0.9, 0, 0.9]) < 0);
  assert.ok(distance([0, 0.08, 0.9]) < 0);
  assert.ok(distance([0, 0.12, 0.9]) > 0);
});

// A section may start anywhere and wind either way, and neighbours need not have as many points.
test('a loft takes sections of any winding, start and point count alike', () => {
  const triangle = ring(3, 1);
  const given = itemAt(
    loft([
      { at: 0, section: triangle },
      { at: 1, section: ring(8, 0.5) },
    ]),
    0,
  );
  const rewound = itemAt(
    loft([
      { at: 0, section: triangle.toReversed() },
      { at: 1, section: [...ring(8, 0.5).slice(3), ...ring(8, 0.5).slice(0, 3)].reverse() },
    ]),
    0,
  );
  for (const at of [0, 0.25, 0.5, 0.75, 1]) {
    for (const p of grid(at)) assert.equal(inside(given, p), inside(rewound, p), `the lofts differ at ${p}`);
  }
  assert.ok(inside(given, [0.9, 0, 0.05]));
  assert.ok(!inside(given, [0.9, 0, 0.95]));
});

// Along x the sections are [y, z], as a prism's profile is.
test('a loft lies along the axis it is given', () => {
  const piece = itemAt(
    loft(
      [
        { at: 0, section: square(1) },
        { at: 2, section: square(0.5) },
      ],
      'x',
    ),
    0,
  );
  const { distance } = solid(piece);
  assert.ok(distance([1, 0.7, 0]) < 0);
  assert.ok(distance([1, 0.8, 0]) > 0);
  assert.ok(distance([1, 0, -0.7]) < 0);
  assert.ok(distance([1, 0, -0.8]) > 0);
  assert.ok(distance([-0.1, 0, 0]) > 0);
  assert.ok(distance([2.1, 0, 0]) > 0);
});

test('a loft refuses a single station', () => {
  assert.throws(() => loft([{ at: 0, section: square(1) }]), /loft hull needs at least two stations/);
});

test('a loft refuses stations that do not move on along its axis', () => {
  assert.throws(
    () =>
      loft([
        { at: 1, section: square(1) },
        { at: 1, section: square(0.5) },
      ]),
    /loft hull: station 1 does not lie past station 0/,
  );
});

test('a loft refuses an empty section', () => {
  assert.throws(
    () =>
      loft([
        { at: 0, section: square(1) },
        { at: 1, section: [] },
      ]),
    /loft hull: station 1 has an empty section/,
  );
});

test('a loft refuses a section that repeats a point', () => {
  assert.throws(
    () =>
      loft([
        { at: 0, section: [...square(1), [-1, 1]] },
        { at: 1, section: square(0.5) },
      ]),
    /loft hull: station 0 repeats a point/,
  );
});

// An L or a hull with its keel fin would otherwise be filled in to its convex hull without a word.
test('a loft refuses a section that is not convex', () => {
  /** @type {Vec2[]} */
  const ell = [
    [0, 0],
    [2, 0],
    [2, 1],
    [1, 1],
    [1, 2],
    [0, 2],
  ];
  assert.throws(
    () =>
      loft([
        { at: 0, section: square(1) },
        { at: 1, section: ell },
      ]),
    /loft hull: station 1 has a section that is not convex/,
  );
});
