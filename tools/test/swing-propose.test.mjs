import assert from 'node:assert/strict';
import { test } from 'node:test';
import { lookup } from '../../site/lookup.mjs';
import { shiftPiece } from '../packages/thing-core/src/motion.ts';
import { sweepTasks, swingReport } from '../swingClearance.mjs';
import { proposeFix } from '../swingPropose.mjs';
import { sweepVehicle } from '../vehicleSweep.mjs';
import { itemAt } from './itemAt.mjs';

/** @import { Vec3 } from '../packages/construct/src/foundation/math.ts' */
/** @import { Piece } from '../pieceSolid.mjs' */
/** @import { PartMotion, PiecedSite, SitePieces, SiteVehicle } from '../siteOverlap.mjs' */
/** @import { Adjust } from '../vehicleSweep.mjs' */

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
 * @param {number} z
 * @param {number} y
 * @param {number} x
 * @returns {Piece}
 */
const pin = (id, z, y, x = 0) => ({
  id,
  kind: 'turned',
  axis: 'z',
  origin: [x, y, z],
  profile: [
    [-GRAIN, 0],
    [-GRAIN, GRAIN],
    [GRAIN, GRAIN],
    [GRAIN, 0],
    [-GRAIN, 0],
  ],
});
const stops = [
  { name: 'rest', clock: 0 },
  { name: 'open', clock: 1 },
];
// A lid four grains thick, hinged along its x = 0 edge at the height of its underside and opening up.
const LIFT = 0.2;
/** @type {PartMotion} */
const lid = {
  pieces: [
    box('skin', [0, LIFT, -0.125], [0.4, LIFT + 4 * GRAIN, 0.125]),
    pin('pin_a', 0.125, LIFT),
    pin('pin_b', -0.125, LIFT),
  ],
  grain: GRAIN,
  stages: [{ kind: 'hinge', pins: ['pin_a', 'pin_b'], open: 90, toward: 'up' }],
  stops,
};
/**
 * @param {string} id
 * @param {readonly Piece[]} pieces
 * @returns {PiecedSite}
 */
const placed = (id, pieces) => ({ id, part: id, at: [0, 0, 0], pieces });
const lidSite = placed('lid', lid.pieces);
// A lip behind the hinge that the lid's thick back edge sweeps through as it opens.
const lip = placed('lip', [box('edge', [-3 * GRAIN, LIFT, -0.125], [-2 * GRAIN, LIFT + 0.3, 0.125])]);
/**
 * A vehicle `v` of the given sites, over the parts that move.
 * @param {readonly PiecedSite[]} sites
 * @param {Partial<Pick<SiteVehicle, 'swingContacts'>>} extra
 * @param {Readonly<Record<string, PartMotion>>} motions
 * @returns {SitePieces}
 */
const vehicle = (sites, extra = {}, motions = { lid }) => ({
  grain: GRAIN,
  fits: [],
  roles: [],
  motions,
  vehicles: {
    v: {
      parent: null,
      forward: '+x',
      sites,
      overlaps: [],
      unjudged: [],
      swingContacts: [],
      swingUnjudged: [],
      ...extra,
    },
  },
});

// What the lid does once an adjustment is applied, judged by the checker alone rather than by the proposer's own say.
/**
 * What the checker says of a site of vehicle `v` once its vehicle is swept.
 * @param {SitePieces} pieces
 * @param {Adjust} adjust
 */
const verdictAfter = (pieces, adjust) => {
  const task = lookup(sweepTasks(pieces), 'v', 'swept vehicle');
  const result = sweepVehicle({ ...task, adjust: { lid: adjust } });
  return lookup(lookup(swingReport(pieces, { v: result }).verdicts, 'v', 'verdicts of vehicle'), 'lid', 'verdict');
};
/**
 * The checker's report on vehicle `v` swept as drawn.
 * @param {SitePieces} pieces
 */
const reportOf = (pieces) => swingReport(pieces, { v: sweepVehicle(lookup(sweepTasks(pieces), 'v', 'swept vehicle')) });

test('a lid that hits a lip is given a hinge line that clears it, which the checker confirms', () => {
  const pieces = vehicle([lidSite, lip]);
  assert.equal(verdictAfter(pieces, {}).status, 'fails');
  const proposal = proposeFix(pieces, 'v', 'lid');
  assert.equal(proposal.status, 'moved');
  const { offset } = proposal;
  assert.ok(offset !== undefined, 'a moved lid carries the offset of its hinge line');
  assert.notEqual(verdictAfter(pieces, { offset }).status, 'fails');
});

test('a lid that clears already is left as it is', () => {
  assert.equal(proposeFix(vehicle([lidSite]), 'v', 'lid').status, 'ok');
});

test('a lid under a low ceiling that no hinge line within reach clears gets a shorter stop that does', () => {
  const ceiling = placed('ceiling', [box('slab', [-0.5, LIFT + 0.13, -0.2], [1, LIFT + 0.17, 0.2])]);
  const pieces = vehicle([lidSite, ceiling]);
  const proposal = proposeFix(pieces, 'v', 'lid');
  assert.equal(proposal.status, 'shortened');
  const { stop } = proposal;
  assert.ok(stop !== undefined, 'a shortened lid carries its stop');
  assert.ok(stop.value < stop.total);
  assert.notEqual(verdictAfter(pieces, { scale: stop.value / stop.total }).status, 'fails');
});

/**
 * A spoke along +x from a column along +z, turning `turns` each way, in a vehicle with a block below and ahead of the
 * column that the spoke reaches near 35° past rest, on the way to its second lock.
 * @param {number} turns
 */
const steered = (turns) => {
  /** @type {PartMotion} */
  const wheel = {
    pieces: [
      box('spoke', [0, 0.5, -0.05], [0.4, 0.5 + GRAIN, 0.05]),
      pin('pin_a', -0.05, 0.5),
      pin('pin_b', 0.05, 0.5),
    ],
    grain: GRAIN,
    stages: [{ kind: 'turn', pins: ['pin_a', 'pin_b'], turns }],
    stops: [
      { name: 'rest', clock: 0 },
      { name: 'first_lock', clock: 1 / 3 },
      { name: 'second_lock', clock: 1 },
    ],
  };
  const block = placed('block', [box('block', [0.2, 0.15, -0.2], [0.3, 0.3, 0.2])]);
  return vehicle([placed('wheel', wheel.pieces), block], {}, { wheel });
};

test('a wheel that turns into a block past rest gets a shorter lock each way, read off where its clock met the block', () => {
  const proposal = proposeFix(steered(0.25), 'v', 'wheel');
  assert.equal(proposal.status, 'shortened');
  const { stop } = proposal;
  assert.ok(stop !== undefined, 'a shortened wheel carries its lock');
  assert.equal(stop.unit, '°');
  assert.equal(stop.kind, 'turn');
  assert.equal(stop.total, 90);
  assert.ok(stop.value > 15 && stop.value < 35, `a lock of ${stop.value}°`);
});

test('a lock of no whole degree is shortened to the lock the check posed, which clears once written back', () => {
  // A lock of 89.64°, whose spoke meets the block from about 34.93° on: a candidate checked as a share of the lock
  // rounded to 90° would pass 35° at 34.86° and tell the author a lock that meets the block.
  const proposal = proposeFix(steered(0.249), 'v', 'wheel');
  assert.equal(proposal.status, 'shortened');
  const { stop } = proposal;
  assert.ok(stop !== undefined, 'a shortened wheel carries its lock');
  assert.equal(stop.total, 89.64);
  // The author writes the proposed lock back as turns, and the checker alone sweeps the source so revised.
  const verdict = lookup(lookup(reportOf(steered(stop.value / 360)).verdicts, 'v', 'verdicts'), 'wheel', 'verdict');
  assert.notEqual(verdict.status, 'fails', `a lock of ${stop.value}° still fails`);
});

/**
 * The checker's verdict on `part` of vehicle `v`, swept on its own.
 * @param {SitePieces} pieces
 * @param {string} part
 */
const verdictOf = (pieces, part) => lookup(lookup(reportOf(pieces).verdicts, 'v', 'verdicts'), part, 'verdict');

test('an opening of no whole degree is shortened to the angle the check posed, which clears once written back', () => {
  // A lid opening 89.6° under a ceiling that no pin line within reach clears, which it meets from about 9.99° on: a
  // candidate checked as a share of 90° would pass 10° at 9.96° and tell the author an angle that meets the ceiling.
  const ceiling = placed('ceiling', [box('slab', [-0.5, LIFT + 0.1847, -0.2], [1, LIFT + 0.2247, 0.2])]);
  /** @param {number} open */
  const opening = (open) => {
    /** @type {PartMotion} */
    const motion = { ...lid, stages: [{ kind: 'hinge', pins: ['pin_a', 'pin_b'], open, toward: 'up' }] };
    return vehicle([lidSite, ceiling], {}, { lid: motion });
  };
  const proposal = proposeFix(opening(89.6), 'v', 'lid');
  assert.equal(proposal.status, 'shortened');
  const { stop } = proposal;
  assert.ok(stop !== undefined, 'a shortened lid carries its stop');
  assert.equal(stop.total, 89.6);
  assert.notEqual(verdictOf(opening(stop.value), 'lid').status, 'fails', `an opening of ${stop.value}° still fails`);
});

test('a travel of no whole millimetre is shortened to the travel the check posed, which clears once written back', () => {
  // A panel sliding 158.5 mm up that meets a slab from about 157.81 mm on: a candidate checked as a share of 159 mm
  // would pass 158 mm at 157.5 mm and tell the author a travel that meets the slab.
  const slab = placed('slab', [box('slab', [-0.1, 0.2, -0.2], [0.3, 0.25, 0.2])]);
  /** @param {number} travel */
  const sliding = (travel) => {
    /** @type {PartMotion} */
    const slider = {
      pieces: [box('panel', [0, 0, -0.1], [0.2, 0.05, 0.1])],
      grain: GRAIN,
      stages: [{ kind: 'slide', toward: 'up', travel }],
      stops,
    };
    return vehicle([placed('slider', slider.pieces), slab], {}, { slider });
  };
  const proposal = proposeFix(sliding(0.1585), 'v', 'slider');
  assert.equal(proposal.status, 'shortened');
  const { stop } = proposal;
  assert.ok(stop !== undefined, 'a shortened slider carries its stop');
  assert.equal(stop.unit, 'mm');
  assert.equal(stop.total, 158.5);
  const verdict = verdictOf(sliding(stop.value / 1000), 'slider');
  assert.notEqual(verdict.status, 'fails', `a travel of ${stop.value} mm still fails`);
});

test('a contact an entry covers is a judged verdict, not a failing one', () => {
  const pieces = vehicle([lidSite, lip], { swingContacts: [{ sites: ['lid', 'lip'], depth: 0.5, why: 'a lid stop' }] });
  assert.equal(verdictAfter(pieces, {}).status, 'judged');
});

// A lid part of `width` along x with its pins drawn `shift` further along x and y, and the site that places it at `at`,
// reflected when `mirror`, as the placed pieces read.
/**
 * @param {number} width
 * @param {Vec3} [shift]
 * @returns {PartMotion}
 */
const lidPart = (width, [dx, dy] = [0, 0, 0]) => ({
  pieces: [
    box('skin', [0, LIFT, -0.125], [width, LIFT + GRAIN, 0.125]),
    pin('pin_a', 0.125, LIFT + dy, dx),
    pin('pin_b', -0.125, LIFT + dy, dx),
  ],
  grain: GRAIN,
  stages: [{ kind: 'hinge', pins: ['pin_a', 'pin_b'], open: 90, toward: 'up' }],
  stops,
});
/**
 * A part's pieces drawn `z` further along z.
 * @param {number} z
 * @param {PartMotion} part
 */
const atZ = (z, { pieces }) => pieces.map((piece) => shiftPiece(piece, [0, 0, z]));
/**
 * @param {string} id
 * @param {number} z
 * @param {readonly [number, number]} span
 */
const lipAt = (id, z, [x0, x1] = [-0.04, -0.01]) =>
  placed(id, [box('edge', [x0, LIFT + GRAIN, z - 0.125], [x1, LIFT + 0.3, z + 0.125])]);
// The problems the checker reports once the part is drawn as the proposal says, swept with no adjustment at all.
/**
 * @param {number} width
 * @param {{ partOffset?: Vec3 }} proposal
 * @param {(part: PartMotion) => PiecedSite[]} sites
 */
const problemsAfter = (width, proposal, sites) => {
  const part = lidPart(width, proposal.partOffset);
  return reportOf(vehicle(sites(part), {}, { lid: part })).problems;
};

test('a hinge line moved past the middle of a narrow lid is proposed as the build would resolve its pins', () => {
  const part = lidPart(0.1);
  const pieces = vehicle([placed('lid', part.pieces), lipAt('lip', 0)], {}, { lid: part });
  const proposal = proposeFix(pieces, 'v', 'lid');
  assert.equal(proposal.status, 'moved');
  assert.deepEqual(
    problemsAfter(0.1, proposal, (drawn) => [placed('lid', drawn.pieces), lipAt('lip', 0)]),
    [],
  );
});

test('a proposal for one of two twins of a part is checked on both, so the twin that needs more sets the move', () => {
  /**
   * @param {PartMotion} part
   * @returns {PiecedSite}
   */
  const near = (part) => ({ id: 'near', part: 'lid', at: [0, 0, 0.5], pieces: atZ(0.5, part) });
  /**
   * @param {PartMotion} part
   * @returns {PiecedSite}
   */
  const far = (part) => ({ id: 'far', part: 'lid', at: [0, 0, -0.5], mirror: true, pieces: atZ(-0.5, part) });
  /** @param {PartMotion} part */
  const sites = (part) => [near(part), far(part), lipAt('near_lip', 0.5), lipAt('far_lip', -0.5, [-0.1, 0.02])];
  const part = lidPart(0.4);
  const proposal = proposeFix(vehicle(sites(part), {}, { lid: part }), 'v', 'near');
  assert.equal(proposal.status, 'moved');
  assert.deepEqual(problemsAfter(0.4, proposal, sites), []);
});

test('a stop is searched from the first contact nobody allows, so an allowed contact at the start of the swing does not end it', () => {
  const plate = placed('plate', [box('plate', [0.1, LIFT + GRAIN, -0.1], [0.3, LIFT + GRAIN + 0.06, 0.1])]);
  const ceiling = placed('ceiling', [box('slab', [-0.5, LIFT + 0.2, -0.2], [1, LIFT + 0.24, 0.2])]);
  const part = lidPart(0.4);
  const pieces = vehicle(
    [placed('lid', part.pieces), plate, ceiling],
    { swingContacts: [{ sites: ['lid', 'plate'], depth: 0.012, why: 'a lid stop' }] },
    { lid: part },
  );
  const proposal = proposeFix(pieces, 'v', 'lid');
  assert.equal(proposal.status, 'shortened');
  const { stop } = proposal;
  assert.ok(stop !== undefined, 'a shortened lid carries its stop');
  /** @param {number} value */
  const fails = (value) => verdictAfter(pieces, { scale: value / stop.total }).status === 'fails';
  assert.deepEqual([fails(stop.value), fails(stop.value + 1)], [false, true]);
});

test('a shorter stop that leaves a judged stop entry stale is still proposed, with the entry named to drop', () => {
  // The pad is met only as the lid nears upright, and the block mid-swing, out of reach of any hinge move.
  const pad = placed('pad', [box('pad', [-0.1, LIFT + 0.25, -0.1], [-0.05, LIFT + 0.35, 0.1])]);
  const block = placed('block', [box('slab', [0.02, LIFT + 0.2, -0.3], [1, LIFT + 0.34, 0.3])]);
  const bare = vehicle([lidSite, pad, block]);
  const padContact = lookup(
    lookup(reportOf(bare).verdicts, 'v', 'verdicts of vehicle'),
    'lid',
    'verdict',
  ).contacts.find(({ other }) => other === 'pad');
  assert.ok(padContact !== undefined, 'the lid meets the pad as it opens');
  const pieces = vehicle([lidSite, pad, block], {
    swingContacts: [{ sites: ['lid', 'pad'], depth: padContact.depth + 0.0005, why: 'a lid stop' }],
  });
  const proposal = proposeFix(pieces, 'v', 'lid');
  assert.equal(proposal.status, 'shortened');
  const { entries } = proposal;
  assert.ok(entries !== undefined, 'a shortened lid names the entries its stop leaves stale');
  assert.equal(entries.length, 1);
  assert.match(itemAt(entries, 0), /lid and pad is stale/);
});

test('a part that swings into the lid while it is closed does not stop the lid from being proposed a fix', () => {
  /** @type {PartMotion} */
  const flap = { ...lid, pieces: lid.pieces.map((piece) => shiftPiece(piece, [0, -0.3, 0])) };
  const pieces = vehicle([lidSite, lip, placed('flap', flap.pieces)], {}, { lid, flap });
  const { problems } = reportOf(pieces);
  assert.ok(problems.some((problem) => problem.includes('flap at flap swings into lid at lid')));
  assert.equal(proposeFix(pieces, 'v', 'lid').status, 'moved');
});
