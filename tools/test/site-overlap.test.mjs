import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { solid } from '../pieceSolid.mjs';
import {
  fitDepth,
  overlapReport,
  overlapResults,
  roleOf,
  seatingProblems,
  sharedDepth,
  siteOverlaps,
} from '../siteOverlap.mjs';
import { itemAt } from './itemAt.mjs';

/** @import { Vec3 } from '../packages/construct/src/foundation/math.ts' */
/** @import { Piece } from '../pieceSolid.mjs' */
/** @import { Fit, ListedEntry, PiecedSite, SiteVehicle } from '../siteOverlap.mjs' */

const GRAIN = 0.03125;
/**
 * @param {string} id
 * @param {Vec3} min
 * @param {Vec3} max
 * @returns {Piece}
 */
const box = (id, min, max) => ({ id, kind: 'box', min, max });
/**
 * @param {string} id
 * @param {string} part
 * @param {Piece[]} pieces
 * @returns {PiecedSite}
 */
const site = (id, part, ...pieces) => ({ id, part, at: [0, 0, 0], pieces });
/**
 * @param {PiecedSite[]} sites
 * @param {{ overlaps?: ListedEntry[]; unjudged?: ListedEntry[]; ledger?: ListedEntry[]; parent?: string | null }} [listed]
 * @returns {SiteVehicle}
 */
const vehicle = (sites, { overlaps = [], unjudged = [], ledger = [], parent = null } = {}) => ({
  parent,
  forward: '+z',
  sites,
  overlaps,
  unjudged,
  ledger,
  swingContacts: [],
  swingUnjudged: [],
});
/**
 * @param {(readonly [string, string, number])[]} pairs
 * @returns {Fit}
 */
const fit = (...pairs) => ({ why: 'seated', pairs });
// A fit as a data file may carry it, pairs the seating check refuses included.
/** @param {unknown[]} pairs */
const looseFit = (...pairs) => ({ why: 'seated', pairs });
/**
 * @param {Record<string, SiteVehicle>} vehicles
 * @param {Fit[]} [fits]
 * @param {string[]} [roles]
 */
const report = (vehicles, fits = [], roles = []) => {
  const data = { grain: GRAIN, fits, roles, vehicles };
  return overlapReport(data, overlapResults(data).results);
};
const unit = box('block', [0, 0, 0], [1, 1, 1]);
/** @param {number} by */
const shifted = (by) => box('block', [by, 0, 0], [1 + by, 1, 1]);
const bodyAndLamp = [site('body', 'van_body', unit), site('lamp', 'van_lamp', shifted(0.5))];
/**
 * @param {number} [depth]
 * @param {readonly [string, string]} [sites]
 * @returns {ListedEntry}
 */
const allowance = (depth = 0.5 + GRAIN / 2, sites = ['body', 'lamp']) => ({ sites, depth, why: 'seated' });

test('parts at different sites sharing over a grain of depth are reported with the vehicle, parts and sites', () => {
  const { problems, notes } = report({ van: vehicle(bodyAndLamp) });
  assert.equal(problems.length, 1);
  assert.match(itemAt(problems, 0), /^van: van_body at body overlaps van_lamp at lamp\b/);
  assert.deepEqual(notes, []);
});

test('faces that touch, or sink less than a grain into each other, are contact and not an overlap', () => {
  for (const by of [1, 1 - GRAIN / 2]) {
    const sites = [site('body', 'van_body', unit), site('lamp', 'van_lamp', shifted(by))];
    assert.deepEqual(report({ van: vehicle(sites) }).problems, [], `shifted by ${by}`);
  }
});

test('a part drawn on a finer grain is contact only within the finer of the two grains', () => {
  const fine = GRAIN / 8;
  /** @param {number} by */
  const panel = (by) => ({ ...site('door', 'van_door', shifted(by)), grain: fine });
  assert.deepEqual(siteOverlaps([site('body', 'van_body', unit), panel(1 - fine / 2)], GRAIN), []);
  const overlap = itemAt(siteOverlaps([site('body', 'van_body', unit), panel(1 - GRAIN / 2)], GRAIN), 0);
  assert.ok(Math.abs(overlap.depth - GRAIN / 2) < fine / 8, `depth ${overlap.depth}`);
});

test('a piece passing right through a thin panel reads as deep as it passes, not as thin as the panel', () => {
  const floor = box('floor', [-1, -1, 0.4], [2, 2, 0.4 + 2 * GRAIN]);
  /** @type {Piece} */
  const rod = {
    id: 'rod',
    kind: 'turned',
    axis: 'z',
    origin: [0.5, 0.5, 0],
    profile: [
      [0, 0],
      [0, 0.1],
      [1, 0.1],
      [1, 0],
    ],
  };
  for (const engine of [unit, rod]) {
    const overlap = itemAt(
      siteOverlaps([site('floor', 'van_floor', floor), site('engine', 'van_engine', engine)], GRAIN),
      0,
    );
    assert.ok(Math.abs(overlap.depth - (0.4 + 2 * GRAIN)) < GRAIN / 8, `${engine.kind} depth ${overlap.depth}`);
  }
});

// Boxes are read exactly, so a sliver finer than the step is found, where a sampled solid reads only what its samples hit.
test('the deepest point two boxes share is half their thinnest shared span inside both, however fine', () => {
  const coarse = 0.1;
  const slab = solid(box('slab', [0, 0, 0], [1, 1, 0.004]));
  assert.ok(Math.abs(sharedDepth(slab, solid(unit), 1e-6, coarse) - 0.002) < 1e-12);
  assert.equal(sharedDepth(slab, solid(shifted(1)), 1e-6, coarse), 0, 'touching');
  assert.equal(sharedDepth(slab, solid(shifted(2)), 1e-6, coarse), 0, 'a gap');
  assert.equal(sharedDepth(slab, solid(unit), 0.002, coarse), 0, 'no deeper than the tolerance');
});

test('a solid that is not a box is sampled, not read as its bounds', () => {
  /** @type {Piece} */
  const tube = {
    id: 'tube',
    kind: 'turned',
    axis: 'z',
    origin: [0.5, 0.5, 0],
    profile: [
      [0, 0.3],
      [1, 0.3],
      [1, 0.4],
      [0, 0.4],
    ],
  };
  // The bar stands in the tube's hollow: inside its bounds, clear of its wall.
  const bar = box('bar', [0.45, 0.45, 0], [0.55, 0.55, 1]);
  assert.equal(sharedDepth(solid(bar), solid(tube), 1e-6, 0.05), 0);
  const bounds = box('bounds', [0.1, 0.1, 0], [0.9, 0.9, 1]);
  assert.ok(sharedDepth(solid(bar), solid(bounds), 1e-6, 0.05) > 0, 'read as a box it would overlap');
});

test('pieces of one site may overlap each other', () => {
  assert.deepEqual(report({ van: vehicle([site('body', 'van_body', unit, shifted(0.5))]) }).problems, []);
});

test('two sites with several piece pairs overlapping report the deepest pair, however the pieces sort', () => {
  const shallow = box('shallow', [0, 0, 0], [1, 1, 1]);
  const deep = box('deep', [0.5, 0, 0], [1.5, 1, 1]);
  const other = box('other', [0.9, 0, 0], [1.9, 1, 1]);
  const [overlap, ...rest] = siteOverlaps([site('a', 'pa', shallow, deep), site('b', 'pb', other)], GRAIN);
  assert.deepEqual(rest, []);
  assert.ok(overlap, 'the two sites overlap');
  assert.deepEqual(overlap.pieces, ['deep', 'other']);
});

test('each piece is named with its own part, whichever site the sweep meets first', () => {
  const early = box('early', [0, 0, 0], [1, 1, 1]);
  const late = box('late', [0.5, 0, 0], [1.5, 1, 1]);
  const overlap = itemAt(siteOverlaps([site('a', 'pa', late), site('b', 'pb', early)], GRAIN), 0);
  assert.deepEqual(overlap.parts, ['pa', 'pb']);
  assert.deepEqual(overlap.pieces, ['late', 'early']);
});

test('an allowance is silent whichever way round its sites are named, and covers only the pair it names', () => {
  /** @type {[string, string][]} */
  const orders = [
    ['body', 'lamp'],
    ['lamp', 'body'],
  ];
  for (const sites of orders) {
    assert.deepEqual(report({ van: vehicle(bodyAndLamp, { overlaps: [allowance(undefined, sites)] }) }).problems, []);
  }
  const withMirror = [...bodyAndLamp, site('mirror', 'van_mirror', shifted(-0.5))];
  const { problems } = report({ van: vehicle(withMirror, { overlaps: [allowance()] }) });
  assert.equal(problems.length, 1);
  assert.match(itemAt(problems, 0), /van_mirror at mirror/);
});

test('an allowance is a depth cap: an overlap deeper than it was written for is reported with the cap', () => {
  const { problems } = report({ van: vehicle(bodyAndLamp, { overlaps: [allowance(0.25)] }) });
  assert.equal(problems.length, 1);
  assert.match(itemAt(problems, 0), /more than the 250 mm allowed/);
});

test("a variant allows its parent's entries as well as its own, and listing one again is reported", () => {
  const parent = vehicle(bodyAndLamp, { overlaps: [allowance()] });
  assert.deepEqual(report({ van: parent, electric_van: vehicle(bodyAndLamp, { parent: 'van' }) }).problems, []);
  const bare = report({ van: vehicle(bodyAndLamp), electric_van: vehicle(bodyAndLamp, { parent: 'van' }) });
  assert.equal(bare.problems.length, 2);
  const again = report({ van: parent, electric_van: vehicle(bodyAndLamp, { parent: 'van', overlaps: [allowance()] }) });
  assert.match(again.problems.join('\n'), /electric_van: allowed overlap of body and lamp is listed twice/);
});

test('an entry whose pair no longer overlaps, that a pair already covers, or that repeats, is reported stale', () => {
  const apart = [site('body', 'van_body', unit), site('lamp', 'van_lamp', shifted(1))];
  const gone = report({ van: vehicle(apart, { overlaps: [allowance()] }) });
  assert.match(gone.problems.join(), /stale: the parts no longer overlap/);
  const fits = [fit(['lamp', 'body', 0.5 + GRAIN / 2])];
  const covered = report({ van: vehicle(bodyAndLamp, { overlaps: [allowance()] }) }, fits, ['body', 'lamp']);
  assert.match(covered.problems.join(), /stale: the seating already covers it/);
  const repeated = [allowance(), allowance(undefined, ['lamp', 'body'])];
  const twice = report({ van: vehicle(bodyAndLamp, { overlaps: repeated }) });
  assert.match(twice.problems.join(), /is listed twice/);
});

test('an unjudged overlap does not fail but is noted with its parts, depth and note every run', () => {
  /** @type {ListedEntry} */
  const entry = { sites: ['body', 'lamp'], depth: 0.5 + GRAIN / 2, note: 'nobody has looked at this' };
  const { problems, notes } = report({ van: vehicle(bodyAndLamp, { unjudged: [entry] }) });
  assert.deepEqual(problems, []);
  assert.equal(notes.length, 1);
  assert.match(
    itemAt(notes, 0),
    /^van: van_body at body and van_lamp at lamp overlap by \d+ mm and are not judged: nobody/,
  );
});

test('an unjudged entry is capped and goes stale like an allowance', () => {
  /**
   * @param {number} depth
   * @returns {ListedEntry}
   */
  const entry = (depth) => ({ sites: ['body', 'lamp'], depth, note: 'n' });
  const shallow = report({ van: vehicle(bodyAndLamp, { unjudged: [entry(0.25)] }) });
  assert.match(shallow.problems.join(), /more than the 250 mm allowed/);
  const apart = [site('body', 'van_body', unit), site('lamp', 'van_lamp', shifted(1))];
  assert.match(report({ van: vehicle(apart, { unjudged: [entry(1)] }) }).problems.join(), /stale/);
});

test('a family-listed overlap may stand over a shallower allowance, and goes stale once that allowance covers it', () => {
  /** @type {ListedEntry} */
  const row = { sites: ['body', 'lamp'], depth: 0.5 + GRAIN / 2, note: 'family not judged' };
  const over = report({ van: vehicle(bodyAndLamp, { overlaps: [allowance(0.25)], ledger: [row] }) });
  assert.deepEqual(over.problems, []);
  assert.match(over.notes.join('\n'), /not judged: family not judged/);
  const covered = report({ van: vehicle(bodyAndLamp, { overlaps: [allowance()], ledger: [row] }) });
  const stale = /family-listed overlap of body and lamp is stale: the seating or the vehicle/;
  assert.match(covered.problems.join('\n'), stale);
  const variant = vehicle(bodyAndLamp, { parent: 'van', ledger: [row] });
  const inherited = report({ van: vehicle(bodyAndLamp, { ledger: [row] }), electric_van: variant });
  assert.match(inherited.problems.join('\n'), /electric_van: family-listed overlap of body and lamp is listed twice/);
});

const lamps = [site('body', 'van_body', unit), site('lamp_near', 'van_lamp', shifted(0.5))];

test('a pair allows its roles to sink into each other up to its depth in either orientation, in every vehicle', () => {
  const roles = ['body', 'lamp_near'];
  const deep = [fit(['lamp', 'body', 0.5 + GRAIN / 2])];
  assert.deepEqual(report({ van: vehicle(lamps), truck: vehicle(lamps) }, deep, roles).problems, []);
  assert.deepEqual(report({ van: vehicle([...lamps].reverse()) }, deep, roles).problems, []);
  const shallow = report({ van: vehicle(lamps) }, [fit(['lamp', 'body', 0.25])], roles).problems.join('\n');
  assert.match(shallow, /more than the 250 mm allowed/);
  assert.match(shallow, /pair lamp and body is dead/);
});

test('a pair not listed is reported even when both its roles appear in other pairs', () => {
  const roles = ['body', 'lamp_near', 'trim'];
  const trim = box('block', [0.9, 0, 0], [1.1, 1, 1]);
  const sites = [...lamps, site('trim', 'van_trim', trim)];
  const listed = [fit(['lamp', 'body', 0.5 + GRAIN / 2], ['trim', 'body', 0.1 + GRAIN / 2])];
  const { problems } = report({ van: vehicle(sites) }, listed, roles);
  assert.equal(problems.length, 1);
  assert.match(
    itemAt(problems, 0),
    /lamp_near overlaps van_trim at trim|van_trim at trim overlaps van_lamp at lamp_near/,
  );
});

test('a pair names whole roles: a prefix or a pattern of a role seats nothing', () => {
  assert.equal(fitDepth([fit(['lam', 'body', 1])], 'lamp', 'body'), 0);
  assert.equal(fitDepth([fit(['la*', 'body', 1])], 'lamp', 'body'), 0);
  assert.equal(fitDepth([fit(['lamp', 'body', 1])], 'lamp_extra', 'body'), 0);
  assert.equal(fitDepth([fit(['lamp', 'body', 0.4])], 'body', 'lamp'), 0.4);
});

test('a pair whose deeper overlaps are unjudged is noted, not failed, until they are judged', () => {
  const roles = ['body', 'lamp_near'];
  const shallow = [fit(['lamp', 'body', 0.25])];
  /**
   * @param {'note' | 'why'} kind
   * @returns {ListedEntry}
   */
  const entry = (kind) => {
    /** @type {readonly [string, string]} */
    const sites = ['body', 'lamp_near'];
    const depth = 0.5 + GRAIN / 2;
    return kind === 'note' ? { sites, depth, note: 'n' } : { sites, depth, why: 'n' };
  };
  const pending = report({ van: vehicle(lamps, { unjudged: [entry('note')] }) }, shallow, roles);
  assert.deepEqual(pending.problems, []);
  assert.match(pending.notes.join('\n'), /pair lamp and body is dead.*until its unjudged overlaps are judged/);
  const judged = report({ van: vehicle(lamps, { overlaps: [entry('why')] }) }, shallow, roles);
  assert.match(judged.problems.join('\n'), /pair lamp and body is dead/);
});

test('a pair no vehicle overlaps on is reported unused', () => {
  const apart = [site('body', 'van_body', unit), site('lamp', 'van_lamp', shifted(1))];
  const { problems } = report({ van: vehicle(apart) }, [fit(['lamp', 'body', 1])], ['body', 'lamp']);
  assert.match(problems.join(), /pair lamp and body is unused/);
});

test('a pair or entry capped far above the overlap it covers is reported, one capped near it is not', () => {
  const roles = ['body', 'lamp'];
  const loose = report({ van: vehicle(bodyAndLamp) }, [fit(['lamp', 'body', 0.5 + 1.5 * GRAIN])], roles);
  assert.match(loose.problems.join(), /pair lamp and body is capped at \d+ mm, far above the \d+ mm it covers/);
  const near = report({ van: vehicle(bodyAndLamp) }, [fit(['lamp', 'body', 0.5 + GRAIN / 2])], roles);
  assert.deepEqual(near.problems, []);
  /** @param {number} depth */
  const entry = (depth) => allowance(depth);
  const capped = report({ van: vehicle(bodyAndLamp, { overlaps: [entry(0.5 + 1.5 * GRAIN)] }) });
  assert.match(capped.problems.join(), /far above/);
  assert.deepEqual(report({ van: vehicle(bodyAndLamp, { overlaps: [entry(0.5 + GRAIN / 2)] }) }).problems, []);
});

test('a vehicle measured once is read from the cache, and a changed piece, site or measure measures it again', () => {
  const cache = mkdtempSync(join(tmpdir(), 'overlap-cache-'));
  try {
    /** @param {PiecedSite[]} sites */
    const data = (sites) => ({ grain: GRAIN, vehicles: { van: vehicle(sites), twin: vehicle(sites) } });
    /**
     * @param {PiecedSite[]} sites
     * @param {string} [measure]
     */
    const measured = (sites, measure = 'code') => overlapResults(data(sites), { cache, measure });
    const first = measured(bodyAndLamp);
    assert.deepEqual([first.measured, first.reused], [1, 0]);
    const again = measured(bodyAndLamp);
    assert.deepEqual([again.measured, again.reused, again.results], [0, 1, first.results]);
    assert.equal(measured([itemAt(bodyAndLamp, 0), site('lamp', 'van_lamp', shifted(0.25))]).measured, 1);
    assert.equal(measured([itemAt(bodyAndLamp, 0), site('lamp', 'other_lamp', shifted(0.5))]).measured, 1);
    assert.equal(measured(bodyAndLamp, 'other code').measured, 1);
  } finally {
    rmSync(cache, { recursive: true });
  }
});

test('a field of a site the measure does not read leaves its cached overlaps as they were', () => {
  const cache = mkdtempSync(join(tmpdir(), 'overlap-cache-'));
  try {
    /** @param {PiecedSite[]} sites */
    const measured = (sites) => overlapResults({ grain: GRAIN, vehicles: { van: vehicle(sites) } }, { cache });
    const first = measured(bodyAndLamp);
    const moved = bodyAndLamp.map((placed) => ({ ...placed, at: /** @type {Vec3} */ ([9, 9, 9]) }));
    const again = measured(moved);
    assert.deepEqual([again.measured, again.reused, again.results], [0, 1, first.results]);
  } finally {
    rmSync(cache, { recursive: true });
  }
});

// CI measures a clean build's vehicles in shards, and the build then reads every one of them back.
test("the shards' measures together are every measure a full run reads", () => {
  const cache = mkdtempSync(join(tmpdir(), 'overlap-shards-'));
  try {
    const data = {
      grain: GRAIN,
      vehicles: {
        van: vehicle(bodyAndLamp),
        cart: vehicle([itemAt(bodyAndLamp, 0), site('lamp', 'van_lamp', shifted(0.25))]),
      },
    };
    for (const index of [1, 2]) {
      const share = overlapResults(data, { cache, shard: { index, count: 2 } });
      assert.deepEqual([share.measured, share.reused, Object.keys(share.results).length], [1, 0, 1]);
    }
    const full = overlapResults(data, { cache });
    assert.deepEqual([full.measured, full.reused], [0, 2]);
  } finally {
    rmSync(cache, { recursive: true });
  }
});

test('a role is a site id without its side and number segments, and a word that only contains a side is kept', () => {
  assert.equal(roleOf('wheel_front_near'), 'wheel_front');
  assert.equal(roleOf('headlamp_3_far'), 'headlamp');
  assert.equal(roleOf('near_side'), 'near_side');
  assert.equal(roleOf('nearside'), 'nearside');
});

test('the seating is reported when a fit or pair is malformed, names a role no site has, or lists a pair twice', () => {
  const roles = ['body', 'lamp_near', 'wheel'];
  assert.deepEqual(seatingProblems([fit(['lamp', 'body', 1])], roles), []);
  /**
   * @param {unknown} bad
   * @param {RegExp} pattern
   */
  const wrong = (bad, pattern) => assert.match(seatingProblems([bad], roles).join(), pattern);
  wrong({ why: 'x', pairs: [['lamp', 'body', 1]], extra: 1 }, /has keys/);
  wrong({ ...fit(['lamp', 'body', 1]), why: '' }, /needs a why/);
  wrong(fit(), /needs at least one pair/);
  wrong(fit(['lamp', 'body', 0]), /is not \[seated, into, depth\] with a depth above 0/);
  wrong(looseFit(['lamp', 'body']), /is not \[seated, into, depth\]/);
  wrong(looseFit(null), /is not \[seated, into, depth\]/);
  wrong(fit(['lamp', 'bodyy', 1]), /role bodyy is the role of no site/);
  const twice = seatingProblems([fit(['lamp', 'body', 1]), fit(['wheel', 'body', 1], ['body', 'lamp', 1])], roles);
  assert.match(twice.join(), /fit 2 .*: pair body and lamp is also listed in fit 1/);
});
