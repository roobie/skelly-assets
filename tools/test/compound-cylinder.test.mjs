import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { evaluateJsonnet } from '../jsonnet/index.mjs';

const repo = resolve(import.meta.dirname, '../..');
const evaluate = (call) =>
  JSON.parse(
    evaluateJsonnet(
      `
  local h = import 'tools/packages/thing-authoring-tool/compound.libsonnet';
  ${call}`,
      repo,
    ),
  );

// The off-axis position follows the order a profile's axes take: x gives [y, z], y gives [z, x], z gives [x, y].
test('a cylinder starts at `from` on its axis and sits at `at` across it', () => {
  const solid = (axis, at) => evaluate(`h.cylinder('c', 's', '${axis}', 0.5, 1, 3, ${at})`);
  const profile = [
    [0, 0],
    [0, 0.5],
    [2, 0.5],
    [2, 0],
  ];
  assert.deepEqual(solid('x', '[10, 20]'), {
    id: 'c',
    slot: 's',
    kind: 'turned',
    axis: 'x',
    profile,
    origin: [1, 10, 20],
  });
  assert.deepEqual(solid('y', '[10, 20]').origin, [20, 1, 10]);
  assert.deepEqual(solid('z', '[10, 20]').origin, [10, 20, 1]);
});

test('a cylinder stands on its axis through the origin unless `at` moves it', () => {
  assert.deepEqual(evaluate("h.cylinder('c', 's', 'z', 1, 0, 2).origin"), [0, 0, 0]);
});

test('a cylinder may run toward the negative end of its axis', () => {
  assert.deepEqual(evaluate("h.cylinder('c', 's', 'x', 1, 3, 1)").profile[2], [-2, 1]);
});

test('a hollow cylinder closes its ring on its first point', () => {
  assert.deepEqual(evaluate("h.hollowCylinder('t', 's', 'y', 0.2, 0.5, 1, 4, [7, 8])"), {
    id: 't',
    slot: 's',
    kind: 'turned',
    axis: 'y',
    profile: [
      [0, 0.2],
      [0, 0.5],
      [3, 0.5],
      [3, 0.2],
      [0, 0.2],
    ],
    origin: [8, 1, 7],
  });
});

test('a cylinder refuses what cannot be a cylinder', () => {
  assert.throws(() => evaluate("h.cylinder('c', 's', 'w', 1, 0, 1)"), /cylinder c: axis w is not x, y or z/);
  assert.throws(() => evaluate("h.cylinder('c', 's', 'x', 0, 0, 1)"), /cylinder c: radius 0 is not above 0/);
  assert.throws(() => evaluate("h.cylinder('c', 's', 'x', 1, 2, 2)"), /cylinder c: it has no length/);
  assert.throws(() => evaluate("h.cylinder('c', 's', 'x', 1, 0, 1, [0])"), /cylinder c: `at` is not two numbers/);
});

test('a hollow cylinder refuses what cannot be a tube', () => {
  assert.throws(
    () => evaluate("h.hollowCylinder('t', 's', 'q', 0.1, 1, 0, 1)"),
    /hollow cylinder t: axis q is not x, y or z/,
  );
  assert.throws(
    () => evaluate("h.hollowCylinder('t', 's', 'x', 0.5, 0.5, 0, 1)"),
    /hollow cylinder t: inner radius 0.5 is not below outer radius 0.5/,
  );
  assert.throws(
    () => evaluate("h.hollowCylinder('t', 's', 'x', -0.1, 0.5, 0, 1)"),
    /hollow cylinder t: inner radius -0.1 is below 0/,
  );
  assert.throws(
    () => evaluate("h.hollowCylinder('t', 's', 'x', 0.1, 0.5, 1, 1)"),
    /hollow cylinder t: it has no length/,
  );
});
