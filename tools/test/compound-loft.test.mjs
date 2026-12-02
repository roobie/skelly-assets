import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { evaluateJsonnet } from '../jsonnet/index.mjs';
import { solid } from '../pieceSolid.mjs';

const repo = resolve(import.meta.dirname, '../..');
const loft = (stations) =>
  JSON.parse(
    evaluateJsonnet(
      `
  local h = import 'tools/packages/thing-authoring-tool/compound.libsonnet';
  h.loft('hull', 'hull', ${JSON.stringify(stations)})`,
      repo,
    ),
  );
const square = (half, y = 0) => [
  [-half, y - half],
  [half, y - half],
  [half, y + half],
  [-half, y + half],
];

test('a loft makes one piece between each pair of stations', () => {
  const pieces = loft([
    { z: 0, section: square(1) },
    { z: 1, section: square(0.5) },
    { z: 2, section: square(0.1) },
  ]);
  assert.deepEqual(
    pieces.map((p) => p.id),
    ['hull-0', 'hull-1'],
  );
});

// A frustum from a 2 m square at z = 0 to a 1 m square at z = 1: its sides lie halfway between at z = 0.5.
test('a loft piece is the convex hull of its two sections', () => {
  const [piece] = loft([
    { z: 0, section: square(1) },
    { z: 1, section: square(0.5) },
  ]);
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
  const [piece] = loft([
    { z: 0, section: square(1) },
    {
      z: 1,
      section: [
        [0, -1],
        [1, 0],
        [0, 1],
        [-1, 0],
      ],
    },
  ]);
  const { distance } = solid(piece);
  assert.ok(distance([0.95, 0.95, 0.02]) < 0);
  assert.ok(distance([0.95, 0.95, 0.98]) > 0);
  assert.ok(distance([0, 0.98, 0.98]) < 0);
});
