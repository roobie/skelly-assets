/** @import { FittedPart } from './pieces.mjs' */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { evaluateJsonnet } from '../jsonnet/index.mjs';
import { meeting, shapes } from './pieces.mjs';

// Each exhaust fitted both ways at one spot, with the rows each way fits. Pieces are compared in the vehicle frame,
// each part's moved to where its site puts it, so a mismatch is one fitting drawing something the other does not. An
// exhaust has no core, so it is held to its own run rather than to `tools/test/assembly-kits.test.mjs`.
/** @type {Record<string, { fused: FittedPart[]; assembly: FittedPart[] }>} */
const fittings = JSON.parse(
  evaluateJsonnet(
    `
  local kit = import 'models/vehicles/kit.libsonnet';
  local exhaust = import 'models/vehicles/exhaust-kit.libsonnet';
  local at = [1, 0.5, 0.25];
  local byId = { [row.id]: row for row in exhaust.rows };
  local drawn(placed) =
    local body = byId[placed.part].parts[0];
    { site: placed.id, mass: body.massKg, pieces: [kit.moved(p, placed.at) for p in std.parseJson(body.params.pieces)], finish: body.finish };
  {
    [name]: {
      fused: [drawn(p) for p in exhaust.sites(name, at, 'fused')],
      assembly: [drawn(p) for p in exhaust.sites(name, at, 'assembly')],
    }
    for name in exhaust.names
  }`,
  ),
);
const exhausts = Object.entries(fittings);

/**
 * @param {number} a
 * @param {number} b
 */
const near = (a, b) => Math.abs(a - b) < 1e-9;
// A heavy exhaust's run is metres long, so the sampling is coarser than a small part's, still finer than the grain.
const STEP = 0.004;

test('every exhaust is fitted either fused or as its parts', () => {
  assert.ok(exhausts.length > 0);
  for (const [name, { fused, assembly }] of exhausts) {
    assert.equal(fused.length, 1, name);
    assert.ok(assembly.length > 1, `${name}'s assembly has parts`);
    assert.equal(new Set(assembly.map((d) => d.site)).size, assembly.length, `${name}'s assembly sites are distinct`);
  }
});

test('an exhaust weighs the same fused as assembled', () => {
  for (const [name, { fused, assembly }] of exhausts) {
    const [whole] = fused;
    assert.ok(whole, `${name} is fitted fused`);
    const total = assembly.reduce((sum, d) => sum + d.mass, 0);
    assert.ok(near(whole.mass, total), `${name}: fused ${whole.mass} kg, assembly ${total} kg`);
  }
});

test('an exhaust looks the same fused as assembled', () => {
  for (const [name, { fused, assembly }] of exhausts) assert.deepEqual(shapes(fused), shapes(assembly), name);
});

test("an assembled exhaust's parts meet end to end along its run and cut into nothing", () => {
  for (const [name, { assembly }] of exhausts) {
    // The sites list the pipes and then the class's parts; along the run each pipe is followed by the next part.
    const pipes = assembly.filter((d) => d.site.startsWith('exhaust_'));
    const parts = assembly.filter((d) => !d.site.startsWith('exhaust_'));
    const run = pipes.flatMap((pipe, i) => {
      const part = parts[i];
      return part ? [pipe, part] : [pipe];
    });
    assert.equal(run.length, assembly.length, name);
    for (const [i, before] of run.entries()) {
      const after = run[i + 1];
      if (after)
        assert.ok(
          meeting(before.pieces, after.pieces, STEP).touches,
          `${name}: ${after.site} floats clear of ${before.site}`,
        );
    }
    for (const [i, part] of run.entries()) {
      for (const other of run.slice(i + 1))
        assert.ok(!meeting(part.pieces, other.pieces, STEP).overlaps, `${name}: ${part.site} cuts into ${other.site}`);
    }
  }
});

/** @param {string} body */
const withKit = (body) => evaluateJsonnet(`local exhaust = import 'models/vehicles/exhaust-kit.libsonnet'; ${body}`);

test('a point on a run lies back from its tail by the run between them, round its bends', () => {
  // The last leg doubles back alongside the first.
  const route = '[[0, 0, 0], [-2, 0, 0], [-2, 0.1, 0], [-1, 0.1, 0]]';
  /** @type {number[]} */
  const back = JSON.parse(
    withKit(
      `[exhaust.backFromTail('run', ${route}, p) for p in [[-1, 0, 0], [-2, 0, 0], [-2, 0.05, 0], [-1.5, 0.1, 0], [-1, 0.1, 0]]]`,
    ),
  );
  assert.deepEqual(
    back.map((d) => Math.round(d * 1e9) / 1e9),
    [2.1, 1.1, 1.05, 0.5, 0],
  );
  assert.throws(() => withKit(`exhaust.backFromTail('run', ${route}, [-3, 0.1, 0])`), /run does not pass through/);
});

test('a point a run passes more than once has no one place along it', () => {
  // The last leg crosses the first at x = -1.
  const route = '[[0, 0, 0], [-2, 0, 0], [-2, 0.1, 0], [-1, 0.1, 0], [-1, -0.1, 0]]';
  assert.throws(() => withKit(`exhaust.backFromTail('run', ${route}, [-1, 0, 0])`), /passes through .* more than once/);
});

test("a fused exhaust's bracket must name a pipe of its run", () => {
  /** @param {string} pipe */
  const spec = (pipe) =>
    `{ class: 'light', route: [[3, 0, 0], [-1, 0, 0]], cat: 2.5, muffler: 0.5, brackets: [{ pipe: '${pipe}', min: [0, 0.03, 0], max: [0.0625, 0.1, 0.03] }] }`;
  assert.doesNotThrow(() => withKit(`exhaust.fused('bracketed', ${spec('mid_pipe')})`));
  assert.throws(() => withKit(`exhaust.fused('bracketed', ${spec('mid')})`), /bracket names no pipe of its run/);
});
