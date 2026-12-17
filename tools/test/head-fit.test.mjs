/** @import { BoxesMesh, PointBounds } from './boxes.mjs' */
/** @import { Vec3 } from '../packages/construct/src/foundation/math.ts' */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  closureFindings,
  entryFindings,
  helmetFindings,
  listingFindings,
  seatFindings,
  treeClosureFindings,
  treeHelmetFindings,
  treeSeatFindings,
} from '../head-fit.mjs';
import { boxes } from './boxes.mjs';

// A box head 40 mm wide and 50 mm deep, standing 40 mm tall up to its top at y = 1, and a box shell of 4 mm walls round
// it that leaves `gap` of room at the sides and over the top when its origin sits at the head's foot.
const HEAD = boxes([
  [-0.02, 0.96, -0.025],
  [0.02, 1, 0.025],
]);
/** @param {number} gap */
const shell = (gap) => {
  const x = 0.02 + gap,
    z = 0.025 + gap,
    top = 0.04 + gap,
    wall = 0.004;
  return [
    boxes(
      [
        [-x - wall, 0, -z - wall],
        [-x, top, z + wall],
      ],
      [
        [x, 0, -z - wall],
        [x + wall, top, z + wall],
      ],
      [
        [-x, 0, -z - wall],
        [x, top, -z],
      ],
      [
        [-x, 0, z],
        [x, top, z + wall],
      ],
      [
        [-x - wall, top, -z - wall],
        [x + wall, top + wall, z + wall],
      ],
    ),
  ];
};
/**
 * @param {number} at
 * @param {number} turn
 */
const findings = (at, turn) =>
  seatFindings({
    head: HEAD,
    meshes: shell(0.004),
    frame: { height: 0.75, turn: 90 },
    worn: { at, turn },
    model: 'shell',
  });

test('a shell clears the head where the head frame and its worn place seat it', () => {
  assert.deepEqual(findings(0.21, 90), []);
});

test('a shell seated into the head is reported, whether too low or turned across it', () => {
  /** @type {[at: number, turn: number][]} */
  const seats = [
    [0.2, 90],
    [0.21, 0],
  ];
  for (const [at, turn] of seats) {
    const [only, ...rest] = findings(at, turn);
    assert.deepEqual(rest, []);
    assert.ok(only, 'the shell is reported');
    assert.match(only, /^shell: \d+ of \d+ points of its surface lie inside the head/);
  }
});

test('an empty seat table is a finding, not a pass', () => {
  assert.deepEqual(treeSeatFindings('', { models: [] }, undefined, {}), ['models/head-seats.libsonnet seats no shell']);
});

// A solid helmet 10 mm off the head at the sides, standing up to `top` in its own frame, with its brow anchor seated 30
// mm under the head's top, so the head stands up to 0.07 in the helmet's frame.
/** @type {Vec3} */
const HEAD_BROW = [0, 0.97, 0];
/** @param {readonly BoxesMesh[]} meshes */
const helmetFindingsOf = (meshes) =>
  helmetFindings({ head: HEAD, headBrow: HEAD_BROW, meshes, brow: [0, 0.04, 0], model: 'helmet' });
/**
 * @param {number} bottom
 * @param {number} top
 * @returns {PointBounds}
 */
const block = (bottom, top) => [
  [-0.03, bottom, -0.035],
  [0.03, top, 0.035],
];

test('a solid helmet round the head hides it', () => {
  assert.deepEqual(helmetFindingsOf([boxes(block(0, 0.08))]), []);
});

test('a solid helmet too short for the head shows the head over its top', () => {
  const [only, ...rest] = helmetFindingsOf([boxes(block(0, 0.06))]);
  assert.deepEqual(rest, []);
  assert.ok(only, 'the helmet is reported');
  assert.match(only, /^helmet: \d+ points of the head show outside it, the highest at \(-?0\.0\d+, 0\.070, /);
});

test('a hollow the helmet closes round the head hides what of the head it holds', () => {
  const cap = shell(0.006).map(({ positions, indices }) => ({
    positions: positions.map((value, i) => (i % 3 === 1 ? value + 0.055 : value)),
    indices,
  }));
  assert.deepEqual(helmetFindingsOf([boxes(block(0, 0.055)), ...cap]), []);
});

test('an empty helmet list is a finding, not a pass', () => {
  assert.deepEqual(treeHelmetFindings('', { models: [] }, undefined, []), [
    'models/head-helmets.libsonnet lists no helmet',
  ]);
});

/**
 * @param {readonly BoxesMesh[]} meshes
 * @param {import('../head-fit.mjs').Closure} closure
 */
const closureFindingsOf = (meshes, closure) =>
  closureFindings({ head: HEAD, headBrow: HEAD_BROW, meshes, brow: [0, 0.04, 0], closure, model: 'piece' });

test('a hollow piece seated by its brow clears the head, and one seated into it is reported', () => {
  // The shell's origin sits at the head's foot when its brow at 0.01 meets the head's at 0.97.
  /** @param {number} y */
  const clearAt = (y) =>
    closureFindings({
      head: HEAD,
      headBrow: HEAD_BROW,
      meshes: shell(0.004),
      brow: [0, y, 0],
      closure: 'clear',
      model: 'piece',
    });
  assert.deepEqual(clearAt(0.01), []);
  const [only, ...rest] = clearAt(0.02);
  assert.deepEqual(rest, []);
  assert.ok(only, 'the piece is reported');
  assert.match(only, /^piece: \d+ of \d+ points of its surface lie inside the head/);
});

test('a solid piece that hides the head passes, and one too short for it is reported', () => {
  assert.deepEqual(closureFindingsOf([boxes(block(0, 0.08))], 'hide'), []);
  assert.equal(closureFindingsOf([boxes(block(0, 0.06))], 'hide').length, 1);
});

test('a cap holds only the head above the hairline', () => {
  // A cap standing from the brow up, which leaves the head below the hairline bare.
  const cap = [boxes(block(0.04, 0.08))];
  assert.deepEqual(closureFindingsOf(cap, 'cap'), []);
  assert.equal(closureFindingsOf(cap, 'hide').length, 1);
});

test('the parts a cap names under clear must keep out of the head, and must be drawn', () => {
  // A cap above the hairline, with a strap that runs under the head's foot (at 0.03 in the cap's frame) or up into it.
  const cap = [boxes(block(0.04, 0.08))];
  /**
   * @param {readonly BoxesMesh[]} strap
   * @param {import('../head-fit.mjs').ClosureEntry} entry
   */
  const strapped = (strap, entry) =>
    entryFindings({
      head: HEAD,
      headBrow: HEAD_BROW,
      meshes: [...cap, ...strap],
      slotMeshes: (slot) => (slot === 'strap' ? strap : []),
      brow: [0, 0.04, 0],
      entry,
      model: 'piece',
    });
  const under = [boxes(block(0, 0.01))],
    into = [boxes(block(0.02, 0.04))];
  assert.deepEqual(strapped(under, { meets: 'cap', clear: ['strap'] }), []);
  const [only, ...rest] = strapped(into, { meets: 'cap', clear: ['strap'] });
  assert.deepEqual(rest, []);
  assert.ok(only, 'the strap is reported');
  assert.match(only, /^piece strap: \d+ of \d+ points of its surface lie inside the head/);
  assert.deepEqual(strapped(into, 'cap'), [], 'a strap the entry does not name goes unchecked');
  assert.deepEqual(strapped([], { meets: 'cap', clear: ['strap'] }), [
    'piece: models/head-closures.libsonnet names its strap parts, but it draws none',
  ]);
});

test('a piece seated by its brow that no list names is a finding', () => {
  const anchors = { listed: { brow: HEAD_BROW }, stray: { brow: HEAD_BROW } };
  /** @param {string} id */
  const anchorsOf = (id) => anchors[/** @type {keyof typeof anchors} */ (id)] ?? {};
  const models = [
    { id: 'listed', wornOn: { part: 'head', anchor: 'brow' } },
    { id: 'stray', wornOn: { part: 'head', anchor: 'brow' } },
    { id: 'stray', wornOn: { part: 'head', anchor: 'brow' } },
  ];
  assert.deepEqual(listingFindings(models, anchorsOf, ['listed'], new Set(['listed'])), [
    'stray: seated by its brow anchor, but models/head-closures.libsonnet does not say how it meets the head',
  ]);
});

test('a piece the closure table names without a brow anchor is a finding', () => {
  const models = [{ id: 'bare', wornOn: { part: 'head', anchor: 'brow' } }];
  assert.deepEqual(
    listingFindings(models, () => ({}), ['bare'], new Set(['bare'])),
    ['bare: models/head-closures.libsonnet names it, but it has no brow anchor to seat it by'],
  );
});

test('a piece worn by its brow with no brow anchor goes unseen, by design', () => {
  const models = [{ id: 'unanchored', wornOn: { part: 'head', anchor: 'brow' } }];
  assert.deepEqual(
    listingFindings(models, () => ({}), [], new Set()),
    [],
  );
});

test('an empty closure table is a finding, not a pass', () => {
  assert.deepEqual(treeClosureFindings('', { models: [] }, undefined, {}, [], {}), [
    'models/head-closures.libsonnet lists no head piece',
  ]);
});
