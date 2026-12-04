// @ts-check
/** @import { Vec3 } from '../packages/construct/src/foundation/math.ts' */
/** @import { SlottedPiece } from '../pieceSolid.mjs' */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { perAxis } from '../packages/construct/src/foundation/math.ts';
import { rankedQueue, reviewedIds, rowRunFindings } from '../review-probe.mjs';
import { stairRuns, thinRuns } from '../runProbe.mjs';
import { cellGrid, pieces, shapeFindings } from '../shapeProbe.mjs';

/** @typedef {{ cell: Vec3; slot: number }} Drawn A lattice cell and the slot drawn there. */
/** @typedef {Extract<SlottedPiece, { kind: 'box' }>} SlottedBox */
/** @typedef {Extract<SlottedPiece, { kind: 'prism' }>} SlottedPrism */

// The cells of a solid block of lattice cells from `min` up to but not including `max`, all of one slot.
/**
 * @param {Vec3} min
 * @param {Vec3} max
 * @param {number} [slot]
 */
const block = (min, max, slot = 0) => {
  /** @type {Drawn[]} */
  const cells = [];
  for (let i = min[0]; i < max[0]; i++)
    for (let j = min[1]; j < max[1]; j++)
      for (let k = min[2]; k < max[2]; k++) {
        cells.push({ cell: [i, j, k], slot });
      }
  return cells;
};
/** @param {...Drawn[]} blocks */
const grid = (...blocks) => {
  const drawn = blocks.flat();
  return cellGrid(drawn, ['body', 'cap'].slice(0, Math.max(...drawn.map(({ slot }) => slot)) + 1));
};
/** @param {readonly { probe: string; slot?: string }[]} findings */
const probes = (findings) => findings.map(({ probe, slot }) => `${probe} ${slot ?? ''}`.trim());

// A tin of one slot: a square body and a lid on it, `shift` cells along x.
/** @param {number} shift */
const tin = (shift) => grid(block([0, 0, 0], [12, 6, 12]), block([shift, 6, 0], [12 + shift, 8, 12]));

test('a piece apart from the rest by empty cells is floating, and touching across a corner is not', () => {
  assert.deepEqual(pieces(grid(block([0, 0, 0], [4, 4, 4]), block([4, 4, 4], [6, 6, 6]))).length, 1);
  const apart = shapeFindings(grid(block([0, 0, 0], [4, 4, 4]), block([0, 6, 0], [2, 8, 2])));
  assert.deepEqual(
    apart.filter(({ probe }) => probe === 'floating').map((finding) => ('gap' in finding ? finding.gap : undefined)),
    [2],
  );
});

test('a piece apart as large as half the largest is one of a pair, not floating', () => {
  assert.deepEqual(probes(shapeFindings(grid(block([0, 0, 0], [4, 4, 4]), block([0, 6, 0], [4, 8, 4])))), []);
});

test('a lid set a cell or two off its body misses the mirror, and a centred lid does not', () => {
  assert.deepEqual(probes(shapeFindings(tin(0))), []);
  for (const shift of [1, 2])
    assert.ok(probes(shapeFindings(tin(shift))).includes('mirror body'), `shifted by ${shift}`);
});

test('a cross with one arm two cells short misses its quarter turn, and an even cross does not', () => {
  /** @param {number} short */
  const cross = (short) =>
    grid(
      block([-1, 0, -1], [2, 1, 2]),
      block([2, 0, -1], [6, 1, 2]),
      block([-5, 0, -1], [-1, 1, 2]),
      block([-1, 0, 2], [2, 1, 6]),
      block([-1, 0, -5 + short], [2, 1, -1]),
    );
  assert.ok(!probes(shapeFindings(cross(0))).includes('quarter body'));
  assert.ok(probes(shapeFindings(cross(2))).includes('quarter body'));
});

test('a grid that names a slot nothing is drawn in is refused, naming the slot', () => {
  const drawnInBody = cellGrid(block([0, 0, 0], [4, 4, 4]), ['body', 'cap']);
  assert.throws(() => shapeFindings(drawnInBody), { message: 'slot cap draws no cell' });
});

test('a model that is its own mirror and quarter turn has no findings', () => {
  assert.deepEqual(shapeFindings(grid(block([-6, 0, -6], [6, 4, 6]), block([-2, 4, -2], [2, 6, 2], 1))), []);
});

const GRAIN = 0.004;
/**
 * @param {string} id
 * @param {Vec3} min
 * @param {Vec3} max
 * @param {string} [slot]
 * @returns {SlottedBox}
 */
const box = (id, min, max, slot = 'copper') => ({ id, kind: 'box', slot, min, max });
// `n` boxes from `from`, each `step` on from the last.
/**
 * @param {number} n
 * @param {Vec3} step
 * @param {Vec3} [from]
 * @param {number} [size]
 */
const run = (n, step, from = [0, 0, 0], size = 0.01) =>
  Array.from({ length: n }, (_, k) => {
    const min = perAxis((a) => from[a] + k * step[a]);
    return box(
      `arm-${k}`,
      min,
      perAxis((a) => min[a] + size),
    );
  });

test('boxes that step along a slant, each touching the next, are a staircase run', () => {
  assert.deepEqual(stairRuns(run(4, [0.008, -0.006, 0]), GRAIN), [{ prefix: 'arm', slot: 'copper', pieces: 4 }]);
});

test('a stack along one axis, boxes that step apart or boxes whose steps change are not a staircase run', () => {
  assert.deepEqual(stairRuns(run(4, [0.012, 0, 0]), GRAIN), []);
  assert.deepEqual(stairRuns(run(4, [0.02, -0.02, 0]), GRAIN), []);
  const fingers = run(4, [0.008, -0.006, 0]).map(
    /** @returns {SlottedBox} */ (piece, k) =>
      k === 2
        ? {
            ...piece,
            min: [piece.min[0], piece.min[1] - 0.006, 0],
            max: [piece.max[0], piece.max[1] - 0.006, piece.max[2]],
          }
        : piece,
  );
  assert.deepEqual(stairRuns(fingers, GRAIN), []);
});

// A run of wire segments along a slant, each a prism of section `width` square extruded along z.
/**
 * @param {number} n
 * @param {number} width
 * @returns {SlottedPrism[]}
 */
const wire = (n, width) =>
  Array.from({ length: n }, (_, k) => ({
    id: `bail-${k}`,
    kind: 'prism',
    slot: 'bail',
    axis: 'z',
    profile: [
      [k * 0.01, k * 0.01],
      [k * 0.01 + width, k * 0.01],
      [(k + 1) * 0.01 + width, (k + 1) * 0.01],
      [(k + 1) * 0.01, (k + 1) * 0.01],
    ],
    start: 0,
    end: width,
  }));

test('slanted prisms thinner than the grain are a thin run, and ones a few grains wide are not', () => {
  assert.equal(thinRuns(wire(4, GRAIN / 2), GRAIN).length, 1);
  assert.deepEqual(thinRuns(wire(4, GRAIN * 3), GRAIN), []);
});

test('thin slanted prisms that do not touch, such as strings side by side, are not a thin run', () => {
  const strings = wire(4, GRAIN / 2).map((piece, k) => ({ ...piece, start: k * 0.01, end: k * 0.01 + GRAIN / 2 }));
  assert.deepEqual(thinRuns(strings, GRAIN), []);
});

// A half shell of radius `r` round the z axis, `t` thick, in `n` flat facets, each a prism extruded 20 mm along z.
/**
 * @param {string} id
 * @param {number} n
 * @param {number} r
 * @param {number} t
 * @returns {SlottedPrism[]}
 */
const shell = (id, n, r, t) =>
  Array.from({ length: n }, (_, k) => {
    const a = (Math.PI * k) / n,
      b = (Math.PI * (k + 1)) / n;
    return {
      id: `${id}-${k}`,
      kind: 'prism',
      slot: id,
      axis: 'z',
      profile: [
        [r * Math.cos(a), r * Math.sin(a)],
        [(r + t) * Math.cos(a), (r + t) * Math.sin(a)],
        [(r + t) * Math.cos(b), (r + t) * Math.sin(b)],
        [r * Math.cos(b), r * Math.sin(b)],
      ],
      start: 0,
      end: 0.02,
    };
  });

test('a faceted shell drawn one grain thick is not a thin run, and a thinner layer flush on it still is', () => {
  assert.deepEqual(thinRuns(shell('plate', 8, 0.05, GRAIN), GRAIN), []);
  assert.deepEqual(
    thinRuns(shell('strap', 8, 0.05 + GRAIN, GRAIN * 0.75), GRAIN).map(({ slot }) => slot),
    ['strap'],
  );
});

test('the queue puts rows with more kinds of defect first, then the surest finding, and leaves out rows with none', () => {
  const queue = rankedQueue({
    clean: [],
    lopsided: [
      { probe: 'mirror', slot: 'body', axis: 0, cells: 30, of: 100 },
      { probe: 'quarter', slot: 'body', axis: 1, cells: 30, of: 100 },
    ],
    nudged: [{ probe: 'mirror', slot: 'body', axis: 0, cells: 5, of: 100 }],
    loose: [
      { probe: 'floating', pieces: 1, cells: 5, of: 100 },
      { probe: 'mirror', slot: 'body', axis: 0, cells: 5, of: 100 },
    ],
  });
  assert.deepEqual(
    queue.map(({ id }) => id),
    ['loose', 'lopsided', 'nudged'],
  );
});

test('a verdict on a row since renamed marks the row under its current id reviewed', () => {
  const verdicts = '{"id":"old_kettle","verdict":"ok"}\n{"batch":true}\n{"id":"pot","verdict":"fix"}\n';
  assert.deepEqual([...reviewedIds(verdicts, { old_kettle: 'kettle' })].sort(), ['kettle', 'pot']);
});

test('a compound part with no pieces is refused, naming its row', () => {
  assert.throws(() => rowRunFindings({ id: 'kettle', parts: [{ family: 'compound', params: {} }] }), {
    message: 'kettle has a compound part with no pieces',
  });
});
