import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { lookup, valueFor } from '../../site/lookup.mjs';
import { evenClocks, IDENTITY, poseAt } from '../../site/motionPose.mjs';
import { shiftPiece } from '../packages/thing-core/src/motion.ts';
import { key } from '../pairKey.mjs';
import { readSitePieces } from '../siteOverlap.mjs';
import { foundContacts, keyedTask, sweepTasks, swingReport, swingResults } from '../swingClearance.mjs';
import { shapeOf, sweepBody, sweepOpenPose } from '../swingSweep.mjs';
import { sweepVehicle } from '../vehicleSweep.mjs';
import { assertHermetic } from './hermetic.mjs';
import { itemAt } from './itemAt.mjs';

/** @import { Vec3 } from '../packages/construct/src/foundation/math.ts' */
/** @import { Motion } from '../packages/motion/src/motion.ts' */
/** @import { Toward } from '../packages/thing-core/src/motion.ts' */
/** @import { Pose } from '../../site/motionPose.mjs' */
/** @import { Piece, SlottedPiece } from '../pieceSolid.mjs' */
/** @import { Shape } from '../swingSweep.mjs' */
/** @import { ListedEntry, PartMotion, PiecedSite, SitePieces, SiteVehicle } from '../siteOverlap.mjs' */
/** @import { SweepResult, SweepTask } from '../vehicleSweep.mjs' */
/** @typedef {Extract<SlottedPiece, { kind: 'turned' }>} Pin */
/** @typedef {Pick<SitePieces, 'grain' | 'motions' | 'vehicles'>} Vehicles What a sweep is made of. */

const GRAIN = 0.03125;
/** @type {PartMotion['stops']} */
const stops = [
  { name: 'rest', clock: 0 },
  { name: 'open', clock: 1 },
];
/**
 * @param {Vec3} direction
 * @param {number} travel
 * @returns {Motion}
 */
const slide = (direction, travel) => ({ stages: [{ kind: 'slide', direction, travel, share: 1 }], stops });
/**
 * @param {string} id
 * @param {Vec3} min
 * @param {Vec3} max
 * @returns {SlottedPiece}
 */
const box = (id, min, max) => ({ id, kind: 'box', slot: 'paint', min, max });
/**
 * A pin turned about z, standing at (x, y, z).
 * @param {string} id
 * @param {number} z
 * @param {number} y
 * @param {number} x
 * @returns {Pin}
 */
const pin = (id, z, y = 0, x = 0) => ({
  id,
  kind: 'turned',
  slot: 'paint',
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
/**
 * A flat flap hinged along its x = 0 edge, which opens up by `open` degrees. It reaches `length` along x.
 * @param {number} length
 * @param {{ open?: number; toward?: Toward; y?: number }} [options]
 * @returns {PartMotion}
 */
const flap = (length, { open = 90, toward = 'up', y = 0 } = {}) => ({
  pieces: [box('skin', [0, y, -0.5], [length, y + GRAIN, 0.5]), pin('pin_a', 0.5, y), pin('pin_b', -0.5, y)],
  grain: GRAIN,
  stages: [{ kind: 'hinge', pins: ['pin_a', 'pin_b'], open, toward }],
  stops,
});
/**
 * @param {string} id
 * @param {string} part
 * @param {readonly Piece[]} pieces
 * @param {{ rides?: string; at?: Vec3 }} extra
 * @returns {PiecedSite}
 */
const site = (id, part, pieces, extra = {}) => ({ id, part, at: [0, 0, 0], pieces, ...extra });
/**
 * @param {Readonly<Record<string, PartMotion>>} motions
 * @param {readonly PiecedSite[]} sites
 * @returns {SweepTask}
 */
const task = (motions, sites) => ({ grain: GRAIN, forward: '+x', motions, sites });
const lid = flap(1);
/** @param {{ rides?: string; at?: Vec3 }} [extra] */
const lidSite = (extra) => site('lid', 'lid', lid.pieces, extra);
/**
 * The deepest reported contact of the pair, 0 when none.
 * @param {SweepResult} result
 * @param {string} a
 * @param {string} b
 */
const reached = (result, a, b) =>
  Math.max(
    0,
    ...[...foundContacts(result).values()]
      .filter(({ sites }) => sites.includes(a) && sites.includes(b))
      .map(({ depth }) => depth),
  );
/**
 * @param {Readonly<Record<string, PartMotion>>} motions
 * @param {readonly PiecedSite[]} sites
 */
const sweep = (motions, sites) => sweepVehicle(task(motions, sites));
/**
 * The sweep of a moving site, which the result must hold.
 * @param {SweepResult} result
 * @param {string} id
 */
const sweptSite = (result, id) => lookup(result.sites, id, 'swept site');
/**
 * @param {SweepResult} result
 * @param {string} id
 */
const contactsOf = (result, id) => sweptSite(result, id).contacts;

test('a thin lid swinging across a thin lip is reported', () => {
  const lip = site('lip', 'lip', [box('edge', [0.5, 0.05, -0.5], [0.5 + GRAIN, 0.8, 0.5])]);
  const result = sweep({ lid }, [lidSite(), lip]);
  assert.ok(contactsOf(result, 'lid').some(({ other }) => other === 'lip'));
  assert.ok(sweptSite(result, 'lid').clear < 1);
});

test('a lid that swings through empty air clears all the way', () => {
  const result = sweep({ lid }, [lidSite(), site('far', 'far', [box('block', [5, 0, -0.5], [6, 1, 0.5])])]);
  assert.equal(sweptSite(result, 'lid').clear, 1);
  assert.deepEqual(contactsOf(result, 'lid'), []);
});

test('a part drawn finer than its vehicle has its pins read at its own grain, as the build reads them', () => {
  const fine = 0.004;
  /** @type {(id: string, z: number) => Pin} */
  const finePin = (id, z) => ({
    ...pin(id, z),
    profile: [
      [-fine / 2, 0],
      [-fine / 2, fine / 2],
      [fine / 2, fine / 2],
      [fine / 2, 0],
      [-fine / 2, 0],
    ],
  });
  // Pins a centimetre apart: a grain apart and more at the needle's grain, closer than one at the vehicle's.
  /** @param {number} grain @returns {PartMotion} */
  const needle = (grain) => ({
    pieces: [box('blade', [0, 0, -0.005], [0.05, fine, 0.005]), finePin('pin_a', 0.005), finePin('pin_b', -0.005)],
    grain,
    stages: [{ kind: 'hinge', pins: ['pin_a', 'pin_b'], open: 90, toward: 'up' }],
    stops,
  });
  const swept = (/** @type {number} */ grain) =>
    sweep({ needle: needle(grain) }, [site('needle', 'needle', needle(grain).pieces)]);
  assert.equal(sweptSite(swept(fine), 'needle').clear, 1);
  assert.throws(() => swept(GRAIN), /closer than a grain/);
});

/**
 * A wheel's spoke along +x from a column along +z at y = 0.5, turning `turns` each way: the first lock carries it up
 * toward +y, the second down toward -y.
 * @param {number} turns
 * @returns {PartMotion}
 */
const spoke = (turns) => ({
  pieces: [box('spoke', [0, 0.5, -0.05], [0.4, 0.5 + GRAIN, 0.05]), pin('pin_a', -0.05, 0.5), pin('pin_b', 0.05, 0.5)],
  grain: GRAIN,
  stages: [{ kind: 'turn', pins: ['pin_a', 'pin_b'], turns }],
  stops: [
    { name: 'rest', clock: 0 },
    { name: 'first_lock', clock: 1 / 3 },
    { name: 'second_lock', clock: 1 },
  ],
});
/**
 * A block across the column between heights `low` and `high`, which a spoke turned straight up or down passes through.
 * @param {string} id
 * @param {readonly [number, number]} heights
 */
const crossing = (id, [low, high]) => site(id, id, [box('block', [-0.1, low, -0.2], [0.1, high, 0.2])]);

test('a turn is swept over both its locks, out to the first and back past rest to the second', () => {
  const swept = (/** @type {number} */ turns, /** @type {PiecedSite} */ obstacle) => {
    const wheel = spoke(turns);
    const result = sweep({ wheel }, [site('wheel', 'wheel', wheel.pieces), obstacle]);
    return contactsOf(result, 'wheel').find(({ other }) => other === obstacle.id);
  };
  // Above the column, met on the way to the first lock; below it, only past rest on the way to the second.
  const above = swept(0.25, crossing('above', [0.75, 0.85]));
  assert.ok(above !== undefined && above.at < 1 / 3, `met above at ${above?.at}`);
  const below = swept(0.25, crossing('below', [0.15, 0.25]));
  assert.ok(below !== undefined && below.at > 2 / 3, `met below at ${below?.at}`);
  // A lock of a tenth of a turn never brings the spoke near either.
  assert.equal(swept(0.1, crossing('below', [0.15, 0.25])), undefined);
});

test('every part open at once meets a turn at its first lock as well as its second', () => {
  // A quarter turn stands the spoke straight up at its first lock and straight down at its second, two different
  // places. A panel above the column slides down into where only the first lock puts the spoke.
  const wheel = spoke(0.25);
  /** @type {PartMotion} */
  const panel = {
    pieces: [box('panel', [-0.1, 1.5, -0.2], [0.1, 1.5 + GRAIN, 0.2])],
    grain: GRAIN,
    stages: [{ kind: 'slide', toward: 'down', travel: 0.75 }],
    stops,
  };
  const result = sweep({ wheel, panel }, [site('wheel', 'wheel', wheel.pieces), site('panel', 'panel', panel.pieces)]);
  // Neither meets the other as it moves with the other at rest, so only the all-open pose finds them.
  assert.ok(!contactsOf(result, 'wheel').some(({ other }) => other === 'panel'));
  assert.ok(!contactsOf(result, 'panel').some(({ other }) => other === 'wheel'));
  assert.deepEqual(
    result.open.map(({ sites }) => sites.toSorted()),
    [['panel', 'wheel']],
  );
});

test('two riders of a turning part stand open at the same lock of it, never one at each', () => {
  // Knobs above the spoke's tip and below its far end: a quarter turn each way stands the first straight up at the
  // first lock and the second straight up at the second, so only a pose with the wheel at both locks at once meets them.
  const wheel = spoke(0.25);
  /** @type {(id: string, min: Vec3, max: Vec3) => PartMotion} */
  const knob = (id, min, max) => ({
    pieces: [box(id, min, max)],
    grain: GRAIN,
    stages: [{ kind: 'slide', toward: 'up', travel: 0.01 }],
    stops,
  });
  const ahead = knob('ahead', [0.35, 0.53, -0.05], [0.4, 0.63, 0.05]);
  const behind = knob('behind', [-0.4, 0.37, -0.05], [-0.35, 0.47, 0.05]);
  const result = sweep({ wheel, ahead, behind }, [
    site('wheel', 'wheel', wheel.pieces),
    riderOf('ahead', ahead, 'wheel'),
    riderOf('behind', behind, 'wheel'),
  ]);
  assert.ok(!result.open.some(({ sites }) => sites.includes('ahead') && sites.includes('behind')));
});

test('two riders of a turning part that meet once both are open are caught, at the lock they share', () => {
  // Two knobs over the spoke's tip that slide toward each other and overlap at the end of their travel, wherever the
  // wheel stands, so a pose with both at either lock of it meets them.
  const wheel = spoke(0.25);
  /** @type {(id: string, y: number, toward: Toward) => PartMotion} */
  const knob = (id, y, toward) => ({
    pieces: [box(id, [0.3, y, -0.05], [0.4, y + 0.05, 0.05])],
    grain: GRAIN,
    stages: [{ kind: 'slide', toward, travel: 0.08 }],
    stops,
  });
  const lower = knob('lower', 0.7, 'up');
  const upper = knob('upper', 0.85, 'down');
  const result = sweep({ wheel, lower, upper }, [
    site('wheel', 'wheel', wheel.pieces),
    riderOf('lower', lower, 'wheel'),
    riderOf('upper', upper, 'wheel'),
  ]);
  assert.ok(result.open.some(({ sites }) => sites.includes('lower') && sites.includes('upper')));
});

test("a turn inside a stowing slide is hidden past the slide's plane as it stands at each of its locks", () => {
  // A plate that slides up half a metre and stows what passes its top, at y = 1, carries a spoke whose column stands
  // at y = 1 once the plate is up: its first lock points the spoke up past the plane, hidden, and its second down,
  // shown. A cover slides down into where the hidden spoke would be.
  /** @type {(stow: boolean) => PartMotion} */
  const plate = (stow) => ({
    pieces: [box('plate', [-0.6, 0, -0.3], [0.6, 1, -0.3 + GRAIN])],
    grain: GRAIN,
    stages: [{ kind: 'slide', toward: 'up', travel: 0.5, ...(stow ? { stow: true } : {}) }],
    stops,
  });
  const wheel = spoke(0.25);
  /** @type {PartMotion} */
  const cover = {
    pieces: [box('cover', [-0.1, 2, -0.2], [0.1, 2 + GRAIN, 0.2])],
    grain: GRAIN,
    stages: [{ kind: 'slide', toward: 'down', travel: 0.8 }],
    stops,
  };
  const met = (/** @type {boolean} */ stow) =>
    sweep({ plate: plate(stow), wheel, cover }, [
      site('plate', 'plate', plate(stow).pieces),
      riderOf('wheel', wheel, 'plate'),
      site('cover', 'cover', cover.pieces),
    ]).open.some(({ sites }) => sites.includes('wheel') && sites.includes('cover'));
  assert.equal(met(false), true);
  assert.equal(met(true), false);
});

test("a rider's rider meets a moving carrier at a lock that only the all-open pose stands it at", () => {
  // A carrier lifting a stop a centimetre, a quarter-turn spoke riding it, and a slider riding the spoke that runs out
  // 0.2 m along it. The stop stands where the first lock points the slider once it is fully out; on the one clock the
  // slider is only a third out at the first lock, and fully out at the second, pointing down.
  /** @type {PartMotion} */
  const carrier = {
    pieces: [box('stop', [-0.04, 0.92, 0.055], [0.02, 0.97, 0.12])],
    grain: GRAIN,
    stages: [{ kind: 'slide', toward: 'up', travel: 0.01 }],
    stops,
  };
  const wheel = spoke(0.25);
  /** @type {PartMotion} */
  const slider = {
    pieces: [box('slider', [0.2, 0.5, 0.06], [0.25, 0.5 + GRAIN, 0.1])],
    grain: GRAIN,
    stages: [{ kind: 'slide', toward: 'fore', travel: 0.2 }],
    stops,
  };
  const result = sweep({ carrier, wheel, slider }, [
    site('carrier', 'carrier', carrier.pieces),
    riderOf('wheel', wheel, 'carrier'),
    riderOf('slider', slider, 'wheel'),
  ]);
  assert.ok(!contactsOf(result, 'slider').some(({ other }) => other === 'carrier'), 'the one clock never meets it');
  assert.deepEqual(
    result.open.map(({ sites }) => sites.toSorted()),
    [['carrier', 'slider']],
  );
});

test("a rider's rider stands at its locks in the all-open pose and is hidden there past a stowing carrier's plane", () => {
  // The stowing plate of the test above carries the quarter-turn spoke, and the spoke a slider that runs out 0.2 m
  // along it. Fully out at the first lock the slider points up past the plate's plane at y = 1, hidden; a cover beside
  // the spoke slides down to just there, so it meets the slider in the all-open pose only when the plate does not stow.
  /** @type {(stow: boolean) => PartMotion} */
  const plate = (stow) => ({
    pieces: [box('plate', [-0.6, 0, -0.3], [0.6, 1, -0.3 + GRAIN])],
    grain: GRAIN,
    stages: [{ kind: 'slide', toward: 'up', travel: 0.5, ...(stow ? { stow: true } : {}) }],
    stops,
  });
  const wheel = spoke(0.25);
  /** @type {PartMotion} */
  const slider = {
    pieces: [box('slider', [0.2, 0.5, 0.06], [0.25, 0.5 + GRAIN, 0.1])],
    grain: GRAIN,
    stages: [{ kind: 'slide', toward: 'fore', travel: 0.2 }],
    stops,
  };
  /** @type {PartMotion} */
  const cover = {
    pieces: [box('cover', [-0.1, 2, 0.055], [0.1, 2 + GRAIN, 0.12])],
    grain: GRAIN,
    stages: [{ kind: 'slide', toward: 'down', travel: 0.58 }],
    stops,
  };
  const met = (/** @type {boolean} */ stow) =>
    sweep({ plate: plate(stow), wheel, slider, cover }, [
      site('plate', 'plate', plate(stow).pieces),
      riderOf('wheel', wheel, 'plate'),
      riderOf('slider', slider, 'wheel'),
      site('cover', 'cover', cover.pieces),
    ]).open.some(({ sites }) => sites.includes('slider') && sites.includes('cover'));
  assert.equal(met(false), true);
  assert.equal(met(true), false);
});

test('a turn past three turns is refused where the sweep reads the source, as the schemas refuse it', () => {
  const swept = (/** @type {number} */ turns) => {
    const wheel = spoke(turns);
    return () => sweep({ wheel }, [site('wheel', 'wheel', wheel.pieces)]);
  };
  assert.doesNotThrow(swept(3));
  assert.throws(swept(3.01), /wheel's motion: a turn locks more than 0 and at most 3 turns each way/);
  assert.throws(swept(1e6), /at most 3 turns/);
});

test('a site that moves with more than two turns is refused, naming it, before its stands are made', () => {
  const wheel = spoke(0.25);
  const sites = [
    site('wheel', 'wheel', wheel.pieces),
    site('dial', 'wheel', wheel.pieces, { rides: 'wheel' }),
    site('pointer', 'wheel', wheel.pieces, { rides: 'dial' }),
  ];
  const motions = { wheel };
  assert.doesNotThrow(() => sweep(motions, sites.slice(0, 2)));
  assert.throws(() => sweep(motions, sites), /pointer moves with 3 turns, .* at most 2/);
});

/**
 * A plate one grain thick along x from `from`.
 * @param {string} id
 * @param {number} from
 */
const plate = (id, from) => shapeOf(box(id, [from, 0, 0], [from + GRAIN, 0.2, 0.2]));

test('a plate that slides through a plate as thin as itself is reported, wherever the two sit along its way', () => {
  for (const offset of [0, 0.25, 0.5, 0.75]) {
    const x = (1 + offset) * GRAIN;
    const layers = [slide([1, 0, 0], 0.2)];
    const { contacts } = sweepBody({
      layers,
      movers: [{ site: 'plate', shape: plate('a', 0) }],
      obstacles: [{ site: 'other', shape: plate('b', x) }],
      step: GRAIN / 4,
      tolerance: GRAIN / 4,
    });
    assert.ok(contacts.has('other'), `offset ${offset}`);
  }
});

test('a motion whose pace is no finite number is refused rather than swept unseen', () => {
  // A lock too large for its arc to be a number, past what the schemas let a model carry.
  /** @type {Motion} */
  const spun = {
    stages: [{ kind: 'turn', axis: { from: [0, 0, 0], to: [0, 1, 0] }, lock: 1e308, share: 1 }],
    stops: [
      { name: 'rest', clock: 0 },
      { name: 'first_lock', clock: 1 / 3 },
      { name: 'second_lock', clock: 1 },
    ],
  };
  const swept = () =>
    sweepBody({
      layers: [spun],
      movers: [{ site: 'plate', shape: plate('a', 0.1) }],
      obstacles: [{ site: 'other', shape: plate('b', 1) }],
      step: GRAIN / 4,
      tolerance: GRAIN / 4,
    });
  assert.throws(swept, /no finite pace/);
});

test('a plate that a faster part carries through a nearly still one is reported, whichever of the two moves most', () => {
  const [still, fast] = [slide([1, 0, 0], 0.01), slide([-1, 0, 0], 0.3)];
  const { contacts } = sweepBody({
    layers: [still],
    movers: [{ site: 'plate', shape: plate('a', 0) }],
    obstacles: [{ site: 'other', shape: plate('b', 0.2), layers: [fast] }],
    step: GRAIN / 4,
    tolerance: GRAIN / 4,
  });
  assert.ok(contacts.has('other'));
});

// The contact floor, and a press between it and the depth the deepest point shared by a pressed corner has, which is
// 0.41 of the press, so a corner pressed this far is a contact only when the press itself is read.
const FLOOR = GRAIN / 4;
const PRESS = 1.5 * FLOOR;
// A square bar 0.1 m across along z, centred on the z axis, and the pose that turns it 45° about that axis, pointing
// a corner along +x out to `CORNER`.
const bar = shapeOf(box('bar', [-0.05, -0.05, -0.1], [0.05, 0.05, 0.1]));
/** @type {Motion[]} */
const quarterTurn = [
  { stages: [{ kind: 'hinge', axis: { from: [0, 0, -1], to: [0, 0, 1] }, angle: 45, share: 1 }], stops },
];
const CORNER = 0.05 * Math.SQRT2;
/**
 * A block whose -x face stands `depth` short of the turned bar's corner.
 * @param {number} depth
 */
const wall = (depth) => shapeOf(box('wall', [CORNER - depth, -0.2, -0.2], [CORNER + 0.2, 0.2, 0.2]));
/**
 * The depth the all-open pose reads between a body of `a` posed by `poseA` and one of `b` posed by `poseB`, 0 when none.
 * @param {Shape} a
 * @param {Pose} poseA
 * @param {Shape} b
 * @param {Pose} poseB
 */
const openDepth = (a, poseA, b, poseB) => {
  /**
   * @param {string} site
   * @param {Shape} shape
   * @param {Pose} pose
   */
  const body = (site, shape, pose) => ({ site, pose, shapes: [shape], planes: [] });
  const bodies = [body('a', a, poseA), body('b', b, poseB)];
  const found = sweepOpenPose({ bodies, step: FLOOR, tolerance: FLOOR, key });
  return found.get(key('a', 'b'))?.depth ?? 0;
};
/**
 * @param {number} actual
 * @param {number} expected
 */
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, `read ${actual}, not ${expected}`);

test('a square corner pressed into a face reads as deep as it is pressed, whichever of the two it belongs to', () => {
  const turned = poseAt(quarterTurn, evenClocks(quarterTurn, 1));
  near(openDepth(bar, turned, wall(PRESS), IDENTITY), PRESS);
  near(openDepth(wall(PRESS), IDENTITY, bar, turned), PRESS);
});

test('a swing that drives a corner into a face is reported as deep as the corner goes', () => {
  const { contacts } = sweepBody({
    layers: quarterTurn,
    movers: [{ site: 'bar', shape: bar }],
    obstacles: [{ site: 'wall', shape: wall(PRESS) }],
    step: FLOOR,
    tolerance: FLOOR,
  });
  near(contacts.get('wall')?.depth ?? 0, PRESS);
});

test('a piece thinner than twice the contact floor is read as deep as it sinks, on its edge or its face', () => {
  const stripe = shapeOf(box('stripe', [0, 0, -0.1], [0.01, 0.2, 0.1]));
  /**
   * @param {number} y
   * @returns {Pose}
   */
  const raised = (y) => [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, y, 0];
  const above = shapeOf(box('above', [-0.1, 0.25, -0.2], [0.1, 0.4, 0.2]));
  near(openDepth(stripe, raised(0.07), above, IDENTITY), 0.02);
  const beside = shapeOf(box('beside', [0.02, 0, -0.2], [0.2, 0.2, 0.2]));
  near(openDepth(stripe, [1, 0, 0, 0, 1, 0, 0, 0, 1, 0.02, 0, 0], beside, IDENTITY), 0.01);
});

test('the ground stops a lid that opens downward into it', () => {
  const down = flap(1, { toward: 'down', y: 0.2 });
  const result = sweep({ lid: down }, [site('lid', 'lid', down.pieces)]);
  assert.ok(contactsOf(result, 'lid').some(({ other }) => other === 'ground'));
});

/** @type {PartMotion} */
const thick = { ...lid, pieces: [box('skin', [0, 0, -0.5], [1, 4 * GRAIN, 0.5]), ...lid.pieces.slice(1)] };

test('an overlap that exists at rest is no contact until the swing sinks deeper than the fit allows', () => {
  const shallow = site('seat', 'seat', [box('step', [0.4, -0.2, -0.5], [0.6, GRAIN / 2, 0.5])]);
  const deep = site('seat', 'seat', [box('step', [0.4, 3.5 * GRAIN, -0.5], [0.6, 0.6, 0.5])]);
  const lidAt = site('lid', 'lid', thick.pieces);
  assert.deepEqual(contactsOf(sweep({ lid: thick }, [lidAt, shallow]), 'lid'), []);
  assert.ok(contactsOf(sweep({ lid: thick }, [lidAt, deep]), 'lid').some(({ other }) => other === 'seat'));
});

test("a rider is not tested against its carrier, though it stands in the carrier's way at rest", () => {
  const post = box('post', [0.4, 3.5 * GRAIN, -0.1], [0.6, 0.6, 0.1]);
  const asRider = sweep({ lid: thick }, [
    site('lid', 'lid', thick.pieces),
    site('handle', 'handle', [post], { rides: 'lid' }),
  ]);
  assert.deepEqual(contactsOf(asRider, 'lid'), []);
  assert.equal(asRider.sites.handle, undefined);
  const asPart = sweep({ lid: thick }, [site('lid', 'lid', thick.pieces), site('handle', 'handle', [post])]);
  assert.ok(contactsOf(asPart, 'lid').some(({ other }) => other === 'handle'));
});

test('a rider is carried with its carrier and meets what the carrier alone never would', () => {
  const rider = site('handle', 'handle', [box('grip', [0.4, 0, 0.5], [0.6, GRAIN, 0.7])], { rides: 'lid' });
  const wall = site('wall', 'wall', [box('slab', [0.45, 0.1, 0.55], [0.55, 0.5, 0.65])]);
  assert.equal(sweptSite(sweep({ lid }, [lidSite(), wall]), 'lid').clear, 1);
  const carried = sweep({ lid }, [lidSite(), rider, wall]);
  assert.ok(sweptSite(carried, 'lid').clear < 1);
  assert.ok(contactsOf(carried, 'lid').some(({ other }) => other === 'wall'));
});

/**
 * A piece hinged on the line through `hinge` (x, y) along z, turning `toward` by `open` degrees.
 * @param {SlottedPiece} skin
 * @param {readonly [number, number]} hinge
 * @param {{ open?: number; toward?: Toward }} [options]
 * @returns {PartMotion}
 */
const hinged = (skin, [x, y], { toward = 'up', open = 90 } = {}) => ({
  pieces: [skin, pin('pin_a', 0.5, y, x), pin('pin_b', -0.5, y, x)],
  grain: GRAIN,
  stages: [{ kind: 'hinge', pins: ['pin_a', 'pin_b'], open, toward }],
  stops,
});
/**
 * A flap one grain thick lying along x from its hinge at x0, `length` long (negative to lie back along -x), on the hinge
 * line at height y0.
 * @param {number} x0
 * @param {number} length
 * @param {{ y0?: number; open?: number }} [options]
 */
const fold = (x0, length, { y0 = 0, open = 90 } = {}) =>
  hinged(box('skin', [Math.min(x0, x0 + length), y0, -0.5], [Math.max(x0, x0 + length), y0 + GRAIN, 0.5]), [x0, y0], {
    open,
  });
/**
 * @param {string} id
 * @param {PartMotion} motion
 * @param {string} carrier
 */
const riderOf = (id, motion, carrier = 'lid') => site(id, id, motion.pieces, { rides: carrier });

test("a rider that moves is swept on its carrier's clock, nested in the carrier's motion", () => {
  const tip = fold(1.1, 1);
  const post = site('post', 'post', [box('post', [-0.6, 1, -0.2], [-0.5, 1.2, 0.2])]);
  const result = sweep({ lid, tip }, [lidSite(), riderOf('tip', tip), post]);
  assert.ok(contactsOf(result, 'tip').some(({ other }) => other === 'post'));
});

test('a rider that moves is swept against its carrier, which it folds onto', () => {
  const panel = fold(1.1, 1, { y0: GRAIN, open: 180 });
  const result = sweep({ lid, panel }, [lidSite(), riderOf('panel', panel)]);
  assert.ok(contactsOf(result, 'panel').some(({ other }) => other === 'lid'));
  assert.deepEqual(contactsOf(result, 'lid'), []);
});

test('a rider that moves does not meet its carrier at the rest pose it has left', () => {
  const cap = fold(0.3, -0.2, { y0: GRAIN, open: 10 });
  const result = sweep({ lid, cap }, [lidSite(), riderOf('cap', cap)]);
  assert.deepEqual([...contactsOf(result, 'lid'), ...contactsOf(result, 'cap')], []);
  assert.equal(sweptSite(result, 'lid').clear, 1);
});

test("riders of one carrier are swept against each other as they move together, not against each other's rest", () => {
  // The carrier only tilts. Both riders turn about one line, one lying along x and one standing along y, so each is where
  // the other started.
  const tilting = flap(1, { open: 5 });
  const flat = fold(0.2, 0.5, { y0: 4 * GRAIN });
  const standing = hinged(box('skin', [0.2 - GRAIN, 4 * GRAIN, -0.5], [0.2, 4 * GRAIN + 0.5, 0.5]), [0.2, 4 * GRAIN], {
    toward: 'rear',
  });
  const together = sweep({ lid: tilting, flat, standing }, [
    lidSite(),
    riderOf('flat', flat),
    riderOf('standing', standing),
  ]);
  assert.deepEqual([...contactsOf(together, 'flat'), ...contactsOf(together, 'standing')], []);
  const crossing = fold(0.8, -0.5, { y0: 8 * GRAIN });
  const crossed = sweep({ lid: tilting, flat, crossing }, [
    lidSite(),
    riderOf('flat', flat),
    riderOf('crossing', crossing),
  ]);
  assert.ok(reached(crossed, 'flat', 'crossing') > 0);
});

// Pinned so that a change meant only to make the sweep faster is caught if it changes what any pair measures: a
// carrier with a still and a moving rider, a body that shares nothing with them and a part at rest cover pairs that
// share no layers, that share some and move on both sides, and that share some and stand still on one.
test('a vehicle of several moving bodies sweeps to its pinned result', () => {
  const tip = fold(1.1, 1);
  const hatch = flap(0.6, { open: 120, toward: 'down', y: 1.2 });
  const result = sweep({ lid, tip, hatch }, [
    lidSite(),
    riderOf('tip', tip),
    site('handle', 'handle', [box('grip', [0.4, 0, 0.5], [0.6, GRAIN, 0.7])], { rides: 'lid' }),
    site('hatch', 'hatch', hatch.pieces),
    site('post', 'post', [box('post', [-0.6, 1, -0.2], [-0.5, 1.2, 0.2])]),
  ]);
  assert.deepEqual(result, {
    sites: {
      lid: { clear: 1, extent: { unit: '°', total: 90 }, contacts: [] },
      tip: {
        clear: 0.5609853948371877,
        extent: null,
        contacts: [
          { other: 'hatch', depth: 0.015621334828128183, at: 0.5620498832524385, pieces: ['skin', 'pin_a'] },
          { other: 'post', depth: 0.0499936306409291, at: 0.9346208285902409, pieces: ['skin', 'post'] },
        ],
      },
      hatch: { clear: 1, extent: { unit: '°', total: 120 }, contacts: [] },
    },
    open: [{ sites: ['tip', 'hatch'], depth: 0.015465501606095944, pieces: ['skin', 'skin'] }],
  });
});

test('two lids that clear alone but collide once both are open are caught by the all-open pose', () => {
  const low = flap(1, { open: 20 });
  const high = {
    ...flap(1, { open: 18, toward: 'down' }),
    pieces: [
      box('skin', [0.2, 0.4, -0.5], [1.2, 0.4 + GRAIN, 0.5]),
      pin('pin_a', 0.5, 0.4, 1.2),
      pin('pin_b', -0.5, 0.4, 1.2),
    ],
  };
  const sites = [site('low', 'low', low.pieces), site('high', 'high', high.pieces)];
  const result = sweep({ low, high }, sites);
  assert.deepEqual(contactsOf(result, 'low'), []);
  assert.deepEqual(contactsOf(result, 'high'), []);
  const meeting = itemAt([...foundContacts(result).values()], 0);
  assert.deepEqual([...meeting.sites].sort(), ['high', 'low']);
  assert.equal(meeting.sweep, false);
  assert.ok(meeting.depth > 0);
});

/**
 * A curtain one grain thick at x = -0.2, a metre wide and high, that slides up 0.8 m and, with `stow`, hides what
 * passes its top.
 * @param {{ stow: boolean }} options
 * @returns {PartMotion}
 */
const curtain = ({ stow }) => ({
  pieces: [box('slats', [-0.2, 0, -0.5], [-0.2 + GRAIN, 1, 0.5])],
  grain: GRAIN,
  stages: [{ kind: 'slide', toward: 'up', travel: 0.8, ...(stow ? { stow: true } : {}) }],
  stops,
});
// The curtain's part is drawn at the origin, and the vehicle places it, and what stands around it, a way up from there:
// its stow plane is the part's, carried by the same `at`.
/** @type {Vec3} */
const AT = [0, 0.25, 0];
/**
 * @param {string} id
 * @param {readonly Piece[]} pieces
 */
const placed = (id, pieces) =>
  site(
    id,
    id,
    pieces.map((piece) => shiftPiece(piece, AT)),
    { at: AT },
  );
const curtainSite = () => placed('shutter', curtain({ stow: true }).pieces);

test('a stowing curtain rises into its head without meeting it, where the same curtain left drawn would', () => {
  const head = placed('head', [box('cap', [-0.2 - GRAIN, 1, -0.5], [-0.2 + 2 * GRAIN, 1.3, 0.5])]);
  assert.ok(reached(sweep({ shutter: curtain({ stow: false }) }, [curtainSite(), head]), 'shutter', 'head') > 0);
  assert.equal(reached(sweep({ shutter: curtain({ stow: true }) }, [curtainSite(), head]), 'shutter', 'head'), 0);
});

test('the all-open pose leaves out what a curtain has stowed and still meets what it shows', () => {
  // Two lids lie beside the curtain's way and open up and back over it: the high one through where the stowed curtain
  // would stand drawn, the low one through the part still shown at its stop.
  const [high, low] = [flap(0.5, { y: 1.3, open: 120 }), flap(0.5, { y: 0.55, open: 120 })];
  const sites = [placed('high', high.pieces), placed('low', low.pieces), curtainSite()];
  /** @param {boolean} stow */
  const open = (stow) =>
    sweep({ high, low, shutter: curtain({ stow }) }, sites).open.map(({ sites: pair }) => pair.toSorted().join(' '));
  assert.ok(open(false).includes('high shutter'));
  assert.deepEqual(open(true), ['low shutter']);
});

const lip = site('lip', 'lip', [box('edge', [0.5, 0.05, -0.5], [0.5 + GRAIN, 0.8, 0.5])]);
/**
 * A vehicle `van` with the lid and the lip, over the parts that move, with its fields as `overrides` give them.
 * @param {Partial<SiteVehicle>} overrides
 * @returns {Vehicles}
 */
const data = (overrides = {}) => ({
  grain: GRAIN,
  motions: { lid },
  vehicles: {
    van: {
      parent: null,
      forward: '+x',
      sites: [lidSite(), lip],
      overlaps: [],
      unjudged: [],
      swingContacts: [],
      swingUnjudged: [],
      ...overrides,
    },
  },
});
/**
 * @param {number} depth
 * @param {readonly [string, string]} sites
 * @returns {ListedEntry}
 */
const entry = (depth, sites = ['lid', 'lip']) => ({ sites, depth, why: 'seated', note: 'by design' });
/** @typedef {NonNullable<Parameters<typeof swingResults>[1]>} SweepOptions */
/**
 * @param {Partial<SiteVehicle>} vehicle
 * @param {SweepOptions} options
 */
const report = async (vehicle, options = {}) => {
  const input = data(vehicle);
  return swingReport(input, (await swingResults(input, { workers: 1, ...options })).results);
};
/**
 * The sweep of vehicle `van`, which the results must hold.
 * @param {Awaited<ReturnType<typeof swingResults>>} swept
 */
const vanOf = ({ results }) => lookup(results, 'van', 'swept vehicle');
const measured = async () => reached(vanOf(await swingResults(data(), { workers: 1 })), 'lid', 'lip');

test('a swing into another part is reported with the vehicle, the parts and how far the lid got', async () => {
  const { problems } = await report({});
  assert.equal(problems.length, 1);
  assert.match(itemAt(problems, 0), /^van: lid at lid swings into lip at lip from /);
});

test('an entry covers the pair to its depth, and a swingUnjudged one is said again on every run', async () => {
  const depth = await measured();
  const judged = await report({ swingContacts: [entry(depth)] });
  assert.deepEqual([judged.problems, judged.notes], [[], []]);
  const unjudged = await report({ swingUnjudged: [entry(depth)] });
  assert.deepEqual(unjudged.problems, []);
  assert.equal(unjudged.notes.length, 1);
});

test('an entry is a depth cap: a swing deeper than it was written for is reported with the cap', async () => {
  const { problems } = await report({ swingContacts: [entry((await measured()) / 2)] });
  assert.equal(problems.length, 1);
  assert.match(itemAt(problems, 0), /more than the \d+ mm allowed/);
});

test('a stale entry fails: one for a pair that no longer touches is reported', async () => {
  const clear = site('lip', 'lip', [box('edge', [5, 0.05, -0.5], [5 + GRAIN, 0.8, 0.5])]);
  const { problems } = await report({ sites: [lidSite(), clear], swingContacts: [entry(0.01)] });
  assert.equal(problems.length, 1);
  assert.match(itemAt(problems, 0), /is stale/);
});

test('a vehicle where nothing moves any more still fails its allowances and its riders', async () => {
  const still = site('lid', 'lid', [box('skin', [0, 0, -0.5], [1, GRAIN, 0.5])]);
  const rider = site('handle', 'handle', [box('grip', [0.4, 0, 0.5], [0.6, GRAIN, 0.7])], { rides: 'lid' });
  const input = { ...data({ sites: [still, rider, lip], swingContacts: [entry(0.01)] }), motions: {} };
  const { problems } = swingReport(input, (await swingResults(input, { workers: 1 })).results);
  assert.match(problems.join('\n'), /allowed swing contact of lid and lip is stale/);
  assert.match(problems.join('\n'), /handle rides lid, and neither is a part that moves/);
});

test('an entry capped far above what it measures, or listed twice, is reported', async () => {
  const depth = await measured();
  const far = await report({ swingContacts: [entry(depth + 3 * GRAIN)] });
  assert.match(far.problems.join('\n'), /far above/);
  const twice = await report({ swingContacts: [entry(depth), entry(depth, ['lip', 'lid'])] });
  assert.match(twice.problems.join('\n'), /listed twice/);
});

test("a variant allows its parent's entries, and listing one again is reported", async () => {
  const depth = await measured();
  const parent = data({ swingContacts: [entry(depth)] });
  const van = lookup(parent.vehicles, 'van', 'vehicle');
  /** @param {SiteVehicle['swingContacts']} swingContacts */
  const variantProblems = async (swingContacts) => {
    const input = {
      ...parent,
      vehicles: { ...parent.vehicles, van_electric: { ...van, parent: 'van', swingContacts } },
    };
    return swingReport(input, (await swingResults(input, { workers: 1 })).results).problems;
  };
  assert.deepEqual(await variantProblems([]), []);
  assert.match((await variantProblems([entry(depth)])).join('\n'), /listed twice/);
});

test('each moving site is exported with the part of its way it opens clear', async () => {
  const { exports } = await report({});
  const lidExport = lookup(lookup(exports, 'van', 'exported vehicle'), 'lid', 'exported site');
  assert.ok(lidExport.clear > 0 && lidExport.clear < 1);
  assert.equal(lidExport.stop, 'lip');
});

// A sweep is keyed by its task as JSON, so the key holds all of what the worker is posted: the task must come back
// from JSON as the task it was, where undefined, NaN or a class instance would be lost. The fixture's sites carry what
// the real ones do not always, a negative zero, so the real vehicles are held to it too. A site that has no mirror or
// rides reaches the task as undefined whatever the input, as the task is built from each site's fields.
test('the task a sweep is keyed by holds all of what the worker is posted', () => {
  const { vehicles, ...rest } = data();
  const van = lookup(vehicles, 'van', 'vehicle');
  /** @type {Vehicles} */
  const bare = {
    ...rest,
    vehicles: { van: { ...van, sites: van.sites.map((each) => ({ ...each, at: [-0, 0, 0] })) } },
  };
  for (const input of [data(), bare, readSitePieces()]) {
    for (const task of Object.values(sweepTasks(input))) {
      /** @type {unknown} */
      const keyed = JSON.parse(keyedTask(task));
      assert.deepEqual(keyed, structuredClone(task));
    }
  }
});

test('a sweep returns the same from the files its key lists alone', async () => {
  await assertHermetic('vehicleSweep.mjs', 'sweepVehicle', lookup(sweepTasks(data()), 'van', 'sweep task'));
});

test('a vehicle keeps what sweepVehicle returns for it, from the cache as when swept', async () => {
  const cache = mkdtempSync(join(tmpdir(), 'swing-cache-'));
  try {
    const direct = sweepVehicle(lookup(sweepTasks(data()), 'van', 'sweep task'));
    assert.deepEqual(vanOf(await swingResults(data(), { cache, workers: 1 })), direct);
    assert.deepEqual(vanOf(await swingResults(data(), { cache, workers: 1 })), direct);
  } finally {
    rmSync(cache, { recursive: true });
  }
});

test('a vehicle swept once is read from the cache, and a changed input sweeps it again', async () => {
  const cache = mkdtempSync(join(tmpdir(), 'swing-cache-'));
  try {
    assert.equal((await swingResults(data(), { cache, workers: 1 })).swept, 1);
    assert.equal((await swingResults(data(), { cache, workers: 1 })).swept, 0);
    const moved = data({
      sites: [lidSite(), site('lip', 'lip', [box('edge', [0.6, 0.05, -0.5], [0.6 + GRAIN, 0.8, 0.5])])],
    });
    assert.equal((await swingResults(moved, { cache, workers: 1 })).swept, 1);
  } finally {
    rmSync(cache, { recursive: true });
  }
});

test('a cached sweep made by other checker code is not reused', async () => {
  const cache = mkdtempSync(join(tmpdir(), 'swing-cache-'));
  try {
    await swingResults(data(), { cache, workers: 1, checker: 'before' });
    assert.equal((await swingResults(data(), { cache, workers: 1, checker: 'before' })).swept, 0);
    assert.equal((await swingResults(data(), { cache, workers: 1, checker: 'after' })).swept, 1);
  } finally {
    rmSync(cache, { recursive: true });
  }
});

test('an allowance change takes effect on a cached sweep, because the allowances are applied on every run', async () => {
  const cache = mkdtempSync(join(tmpdir(), 'swing-cache-'));
  try {
    const depth = await measured();
    await swingResults(data(), { cache, workers: 1 });
    const input = data({ swingContacts: [entry(depth)] });
    const results = await swingResults(input, { cache, workers: 1 });
    assert.equal(results.swept, 0);
    assert.deepEqual(swingReport(input, results.results).problems, []);
  } finally {
    rmSync(cache, { recursive: true });
  }
});

test('a shard sweeps only its share of the vehicles', async () => {
  const alone = data();
  const van = lookup(alone.vehicles, 'van', 'vehicle');
  const input = {
    ...alone,
    vehicles: {
      ...alone.vehicles,
      van_b: {
        ...van,
        sites: [lidSite(), site('lip', 'lip', [box('edge', [0.6, 0.05, -0.5], [0.6 + GRAIN, 0.8, 0.5])])],
      },
    },
  };
  const first = await swingResults(input, { workers: 1, shard: { index: 1, count: 2 } });
  const second = await swingResults(input, { workers: 1, shard: { index: 2, count: 2 } });
  assert.deepEqual([first.swept, second.swept], [1, 1]);
  assert.deepEqual(Object.keys(first.results).concat(Object.keys(second.results)).sort(), ['van', 'van_b']);
});

// Two moving sites that each find the other, a shallower and a deeper reach, as `sweepVehicle` would report them.
test('a contact both moving sites hit is judged for each site on its own depth and clock', () => {
  const sites = ['a', 'b'].map((id) => site(id, id, []));
  /**
   * @param {string} other
   * @param {number} depth
   * @param {number} at
   * @returns {SweepResult['sites'][string]}
   */
  const reach = (other, depth, at) => ({
    clear: at,
    extent: null,
    contacts: [{ other, depth, at, pieces: ['x', 'y'] }],
  });
  /** @type {SweepResult} */
  const swept = { open: [], sites: { a: reach('b', 0.01, 0.3), b: reach('a', 0.02, 0.5) } };
  /**
   * @param {SiteVehicle['swingContacts']} swingContacts
   * @returns {Vehicles['vehicles']}
   */
  const vehicle = (swingContacts) => ({
    v: {
      parent: null,
      forward: '+x',
      sites,
      overlaps: [],
      unjudged: [],
      swingContacts,
      swingUnjudged: [],
    },
  });
  /**
   * The judgement of each of the two sites, given the vehicle's allowances.
   * @param {SiteVehicle['swingContacts']} swingContacts
   */
  const statuses = (swingContacts) => {
    const { verdicts } = swingReport({ grain: GRAIN, vehicles: vehicle(swingContacts) }, { v: swept });
    const ofVehicle = lookup(verdicts, 'v', 'vehicle verdicts');
    return ['a', 'b'].map((id) => lookup(ofVehicle, id, 'verdict').status);
  };
  assert.deepEqual(statuses([entry(0.015, ['a', 'b'])]), ['judged', 'fails']);
  assert.deepEqual(statuses([]), ['fails', 'fails']);
  const found = valueFor(foundContacts(swept), key('a', 'b'), 'contact');
  assert.ok(found.sweep, 'the contact is a swept one');
  assert.equal(found.at, 0.5);
});
