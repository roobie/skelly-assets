import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { dot, sub } from '../../site/kinematics.mjs';
import { perAxis } from '../../site/modelFrame.mjs';
import { movingSites } from '../../site/motionPose.mjs';
import { stowedSites } from '../../site/stowed.mjs';
/** @import { Box } from '../dress.mjs' */
/** @import { Vec3 } from '../packages/construct/src/foundation/math.ts' */
/** @import { Motion } from '../packages/motion/src/motion.ts' */
/** @import { Piece } from '../pieceSolid.mjs' */
/** @import { LoadedOpenings } from '../openings.mjs' */
/** @import { PlacementSite, Placements } from '../placements.mjs' */
/** @import { LoadOutStowage, PortFrame, Slot, Stowable } from '../stowage.mjs' */
/** @import { Vocabulary } from '../taxonomy.mjs' */
import { evaluateJsonnet } from '../jsonnet/index.mjs';
import { AXES } from '../packages/construct/src/foundation/math.ts';
import { placementProblems } from '../placements.mjs';
import { farSlot, loadOutStowage, seatedBounds, slotProblems, slotRowProblems, stowedPose } from '../stowage.mjs';
import { itemAt } from './itemAt.mjs';

const GRAIN = 0.02;
// A shelf slot: its normal up out of the shelf, its up along the vehicle, so its envelope's y runs along the vehicle.
/**
 * @param {string} id
 * @param {number} x
 * @param {Box} [envelope]
 * @returns {Slot}
 */
const shelfSlot = (id, x, envelope = { min: [0, -0.2, -0.15], max: [0.4, 0.2, 0.15] }) => ({
  id,
  accepts: ['can'],
  envelope,
  frame: { position: [x, 1, 0.5], normal: [0, 1, 0], up: [1, 0, 0] },
});
/** @type {Piece} */
const shelf = { id: 'shelf', kind: 'box', min: [-0.5, 0.97, 0.3], max: [1, 1, 0.7] };
/**
 * @param {readonly Slot[]} slots
 * @param {readonly Piece[]} [pieces]
 */
const locker = (slots, pieces = [shelf]) => slotProblems({ id: 'fixture_locker', slots, pieces }, GRAIN).join('\n');

test('slots that hold their kit apart and clear of the fit-out are sound, touching included', () => {
  assert.equal(locker([shelfSlot('left', 0), shelfSlot('right', 0.4)]), '');
});

// Kit stowed in the one would stand in the other's, or in the shelf, and only a game spawning both would show it.
test('a slot whose envelope reaches into another or into the fit-out at all is a problem', () => {
  assert.match(locker([shelfSlot('left', 0), shelfSlot('right', 0.395)]), /envelopes of left and right overlap/);
  const sunk = shelfSlot('left', 0, { min: [-0.005, -0.2, -0.15], max: [0.4, 0.2, 0.15] });
  assert.match(locker([sunk]), /left: its envelope reaches 5 mm into shelf/);
});

// A slot at the origin: its envelope spans x -0.2..0.2, y 0..0.4 and z -0.15..0.15 of the vehicle.
/** @type {Slot} */
const ENVELOPE_AT_ORIGIN = {
  id: 'jack',
  accepts: ['machine'],
  envelope: { min: [0, -0.2, -0.15], max: [0.4, 0.2, 0.15] },
  frame: { position: [0, 0, 0], normal: [0, 1, 0], up: [1, 0, 0] },
};
/**
 * Assert what the envelope reaches into a box pad, at each grain a build may draw on: the problems it reports, none
 * when `mm` is omitted. The slot and the pad may both be moved by `by`, which must not change the reach.
 * @param {Vec3} min
 * @param {Vec3} max
 * @param {string | undefined} mm
 * @param {Vec3} [by]
 */
const assertReach = (min, max, mm, by = [0, 0, 0]) => {
  const { frame } = ENVELOPE_AT_ORIGIN;
  /** @type {Slot} */
  const slot = { ...ENVELOPE_AT_ORIGIN, frame: { ...frame, position: perAxis((a) => frame.position[a] + by[a]) } };
  /** @type {Piece} */
  const pad = {
    id: 'pad',
    kind: 'box',
    min: perAxis((a) => min[a] + by[a]),
    max: perAxis((a) => max[a] + by[a]),
  };
  const expected = mm === undefined ? [] : [`fixture_locker.jack: its envelope reaches ${mm} mm into pad`];
  for (const grain of [0.03125, 0.002])
    assert.deepEqual(slotProblems({ id: 'fixture_locker', slots: [slot], pieces: [pad] }, grain), expected);
};

// A sliver thinner than a sampling step fell between the samples, so the jack slot sank into the pad unseen.
test('an envelope sunk into a box piece is measured exactly along each axis, whatever the grain', () => {
  assertReach([0.196, -1, -1], [1, 2, 1], '4');
  assertReach([-1, 0.396, -1], [1, 2, 1], '4');
  assertReach([-1, -1, 0.146], [1, 2, 1], '4');
  assertReach([0.196, 0.396, 0.146], [1, 1, 1], '4');
});

test('a sliver is measured wherever the box piece sits', () => {
  assertReach([0.196, -1, -1], [1, 2, 1], '4', [-7, 1.5, 0.25]);
  assertReach([-0.1, 0.1, -0.001], [0.1, 0.2, 0.001], '2');
  assertReach([-0.05, 0.1, -0.05], [0.05, 0.2, 0.05], '100');
  assertReach([-1, -1, -1], [1, 2, 1], '300');
});

test('an envelope that touches a box piece, or stands clear of it, reaches nothing', () => {
  assertReach([0.2, -1, -1], [1, 2, 1], undefined);
  assertReach([0.201, -1, -1], [1, 2, 1], undefined);
});

// A reach is reported once it exceeds 2 µm, twice the numerical tolerance of a point's depth. The pad crosses the
// envelope's y = 0 face, so its reach is its top, with no subtraction to round.
test('a reach within the numerical tolerance is none, and a little over it is a problem', () => {
  assertReach([-1, -1, -1], [1, 2e-6, 1], undefined);
  assertReach([-1, -1, -1], [1, 3e-6, 1], '<1');
});

// Its slots are checked against one part's fit-out, which a row of several parts has not.
test('a row of several parts with stowage slots is a problem', () => {
  assert.match(
    slotRowProblems({ id: 'fixture_locker', partCount: 2, ports: [], pieces: [] }, GRAIN).join('\n'),
    /built of 2 parts, not one/,
  );
});

// A part that stows by a seat, as a road wheel does, offers no slot: the check would fault its seat for accepting no
// word and having no envelope.
test('a slot part holds only its female stowage ports, and a row with only a seat is none', () => {
  const parts = JSON.parse(
    evaluateJsonnet(`
      local stow = import 'models/stowage.libsonnet';
      local part(ports) = { ports: ports, params: { pieces: '[]' } };
      local slot = stow.wheelSlot('wheel', 'wheel-265-75r16', 0, 0.4, 0.15);
      local hub = stow.hub('wheel-265-75r16');
      stow.slotParts([
        { id: 'fixture_wheel', parts: [part([hub])] },
        { id: 'fixture_carrier', parts: [part([slot, hub])] },
      ])
    `),
  );
  assert.deepEqual(
    parts.map((/** @type {{ id: string; ports: { id: string }[] }} */ { id, ports }) => [
      id,
      ports.map((port) => port.id),
    ]),
    [['fixture_carrier', ['wheel']]],
  );
});

// A carrier holds the vehicle's own road wheel: a game reads only the words a slot accepts, not its envelope, so a
// carrier that accepted another wheel size would let that wheel in.
test("a spare carrier's slot accepts its own wheel's seat word and no other wheel's", () => {
  const { accepts, own, other } = JSON.parse(
    evaluateJsonnet(`
      local carrier = import 'models/vehicles/spare-carrier.libsonnet';
      local port(row) = ({ parts: [{ ports: [] }] } + row).parts[0].ports[0];
      local seat(wheel) = port(carrier.hub(wheel)).standard;
      {
        accepts: port(carrier.slot(carrier.wheels.wheel_265_75r16)).accepts,
        own: seat(carrier.wheels.wheel_265_75r16),
        other: seat(carrier.wheels.wheel_military_16),
      }
    `),
  );
  assert.ok(accepts.includes(own));
  assert.ok(!accepts.includes(other));
});

// The far twin's kit stands turned, not reflected, so only an envelope centred along the vehicle comes out reflected.
test('a slot whose envelope is not centred on it along the vehicle is a problem', () => {
  assert.match(
    locker([shelfSlot('left', 0, { min: [0, -0.1, -0.15], max: [0.4, 0.3, 0.15] })]),
    /not centred on it along the vehicle/,
  );
});

// The item model is rigid; posing it must put each corner where the fit check measured it.
test('an item posed by its seat fills the box the fit check measures', () => {
  const slot = farSlot(shelfSlot('left', 0.2).frame, 2);
  /** @type {PortFrame} */
  const seat = { position: [0.05, 0, 0.02], normal: [0, -1, 0], up: [0, 0, 1] };
  /** @type {Box} */
  const bounds = { min: [-0.1, 0, -0.08], max: [0.3, 0.3, 0.2] };
  const { rotation, at } = stowedPose(slot, seat);
  const posed = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
    const p = perAxis((a) => ((i >> a) & 1 ? bounds.max : bounds.min)[a]);
    return perAxis(
      (row) =>
        at[row] +
        dot(
          perAxis((col) => itemAt(rotation, row * 3 + col)),
          p,
        ),
    );
  });
  const filled = seatedBounds(seat, bounds);
  /** @type {readonly [Vec3, Vec3, Vec3]} */
  const axes = [
    slot.normal,
    slot.up,
    [
      slot.normal[1] * slot.up[2] - slot.normal[2] * slot.up[1],
      slot.normal[2] * slot.up[0] - slot.normal[0] * slot.up[2],
      slot.normal[0] * slot.up[1] - slot.normal[1] * slot.up[0],
    ],
  ];
  const inSlot = posed.map((p) => perAxis((i) => dot(axes[i], sub(p, slot.position))));
  for (const a of AXES) {
    assert.ok(Math.abs(Math.min(...inSlot.map((p) => p[a])) - filled.min[a]) < 1e-9);
    assert.ok(Math.abs(Math.max(...inSlot.map((p) => p[a])) - filled.max[a]) < 1e-9);
  }
});

// ---- load-outs ----

/** @type {Vocabulary} */
const vocabulary = {
  untaggedPacks: new Set(),
  categories: new Map(),
  facets: new Map(),
  dimensions: { keyword: { meaning: 'fixture' }, form: { meaning: 'fixture', terms: new Map() } },
  keywords: new Map(),
};
/** @param {string} id @param {string} pack */
const model = (id, pack) => ({ id, pack, path: `assets/models/${id}.glb` });
const models = [
  model('fixture_body', 'fixture.vans'),
  model('fixture_locker', 'fixture.vans'),
  model('fixture_shutter', 'fixture.vans'),
  model('fixture_can', 'fixture.kit'),
  model('fixture_flush_can', 'fixture.kit'),
  model('fixture_tall_can', 'fixture.kit'),
  model('fixture_crate', 'fixture.kit'),
  model('fixture_loose', 'fixture.loose'),
];
const vehicleRows = { van: ['fixture_body', 'fixture_locker', 'fixture_shutter'] };
const dependsOn = { 'fixture.vans': ['fixture.kit'] };
// Items stand on their base, the seat's normal down out of it.
/**
 * @param {string} standard
 * @returns {Stowable['seats'][number]}
 */
const seat = (standard) => ({ standard, frame: { position: [0, 0, 0], normal: [0, -1, 0], up: [1, 0, 0] } });
/**
 * @param {string} standard
 * @param {number} height
 * @returns {Stowable}
 */
const item = (standard, height) => ({
  slots: [],
  seats: [seat(standard)],
  bounds: { min: [-0.1, 0, -0.1], max: [0.1, height, 0.1] },
});
/** @type {[string, Stowable][]} */
const stowables = [
  ['fixture_locker', { slots: [shelfSlot('left', 0)], seats: [], bounds: { min: [-1, 0, 0], max: [1, 2, 1] } }],
  ['fixture_can', item('can', 0.3)],
  ['fixture_flush_can', item('can', 0.4)],
  ['fixture_tall_can', item('can', 0.402)],
  ['fixture_crate', item('crate', 0.3)],
  ['fixture_loose', item('can', 0.3)],
];
/** @type {LoadOutStowage} */
const stowage = { items: new Map(stowables), moving: new Set(['fixture_shutter']) };
/** @type {LoadedOpenings} */
const noOpenings = { ports: new Map(), moving: new Set(), fillers: new Map() };
/**
 * @param {Partial<PlacementSite>} site
 * @returns {Placements}
 */
const van = (site) => ({
  van: {
    title: 'Fixture Van',
    forward: '+z',
    sites: [
      { id: 'body', part: 'fixture_body', at: [0, 0, 0] },
      { id: 'door', part: 'fixture_shutter', at: [0, 0, 0] },
      { id: 'locker', part: 'fixture_locker', at: [0, 0, 0], ...site },
    ],
  },
});
/** @param {Partial<PlacementSite>} site */
const loaded = (site) =>
  placementProblems({
    placements: van(site),
    models,
    vehicleRows,
    dependsOn,
    vocabulary,
    finishes: {},
    stowage,
    openings: noOpenings,
  }).join('\n');

test('a load-out of built items that a slot accepts and holds stows without problems, flush included', () => {
  assert.equal(loaded({ stowed: { left: 'fixture_can' }, behind: 'door' }), '');
  assert.equal(loaded({ stowed: { left: 'fixture_flush_can' } }), '');
});

// Each would spawn kit nowhere, through the locker, or from a pack a game may not have loaded.
test('a load-out that cannot be stowed is a problem', () => {
  assert.match(loaded({ stowed: { right: 'fixture_can' } }), /fixture_locker has no stowage slot right/);
  assert.match(loaded({ stowed: { left: 'fixture_crate' } }), /stows as crate, which the slot does not accept/);
  assert.match(loaded({ stowed: { left: 'fixture_tall_can' } }), /does not fit the slot's envelope along its x/);
  assert.match(loaded({ stowed: { left: 'fixture_loose' } }), /locker stowed: fixture_loose is in fixture.loose/);
  assert.match(loaded({ stowed: { left: 'fixture_gone' } }), /fixture_gone is not a built model/);
  // A hand-written load-out that is a list, which the types forbid: the refusal is what is under test.
  const list = /** @type {NonNullable<PlacementSite['stowed']>} */ (/** @type {unknown} */ (['fixture_can']));
  assert.match(loaded({ stowed: list }), /stowed is not slot -> item/);
});

// A slot read from a model without its fields would leave nothing to check the item against.
test('a load-out into a slot without accepts or envelope is a problem', () => {
  /** @type {[string, Stowable][]} */
  const bareItems = [
    ...stowage.items,
    [
      'fixture_locker',
      {
        slots: [{ id: 'left', frame: shelfSlot('left', 0).frame }],
        seats: [],
        bounds: { min: [-1, 0, 0], max: [1, 2, 1] },
      },
    ],
  ];
  const bare = { ...stowage, items: new Map(bareItems) };
  const problems = placementProblems({
    placements: van({ stowed: { left: 'fixture_can' } }),
    models,
    vehicleRows,
    dependsOn,
    vocabulary,
    finishes: {},
    stowage: bare,
    openings: noOpenings,
  }).join('\n');
  assert.match(problems, /the slot has no accepts or envelope/);
});

// A consumer skips drawing kit behind its closure until the closure opens, so a closure that is not a site, or cannot
// open, would hide the kit for good.
test('behind names another site of the vehicle that opens', () => {
  assert.match(loaded({ behind: 'hatch' }), /behind names another site of the vehicle, not hatch/);
  assert.match(loaded({ behind: 'locker' }), /behind names another site/);
  assert.match(loaded({ behind: 'body' }), /behind names body, whose part has no motion to open it/);
});

// A closure moves when its built sidecar gives it a motion; kit behind one that does not would be hidden for good.
test('the closures that open are those whose built model has a motion', () => {
  const out = mkdtempSync(join(tmpdir(), 'stowage-'));
  try {
    /**
     * @param {string} id
     * @param {Motion | undefined} motion
     */
    const sidecar = (id, motion) => {
      mkdirSync(join(out, 'fixture.vans', 'things'), { recursive: true });
      writeFileSync(join(out, 'fixture.vans', 'things', `${id}.model.json`), JSON.stringify({ motion }));
    };
    sidecar('fixture_shutter', {
      stages: [{ kind: 'slide', direction: [0, 1, 0], travel: 1, stow: 0, share: 1 }],
      stops: [
        { name: 'rest', clock: 0 },
        { name: 'open', clock: 1 },
      ],
    });
    sidecar('fixture_body', undefined);
    /** @type {Placements} */
    const placements = {
      van: {
        forward: '+z',
        sites: [
          { id: 'body', part: 'fixture_body', at: [0, 0, 0] },
          { id: 'door', part: 'fixture_shutter', at: [0, 0, 0] },
          { id: 'locker', part: 'fixture_locker', at: [0, 0, 0], behind: 'door' },
          { id: 'boot', part: 'fixture_locker', at: [0, 0, 0], behind: 'body' },
        ],
      },
    };
    assert.deepEqual([...loadOutStowage(out, models, placements).moving], ['fixture_shutter']);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

// A carrier that rides a door swings with it, and its kit must swing too rather than hang where the door was shut.
test('a stowed item rides the site it is stowed in, and through it whatever that site rides', () => {
  /** @type {Motion} */
  const swing = {
    stages: [{ kind: 'hinge', axis: { from: [0, 0, 0], to: [0, 1, 0] }, angle: 90, share: 1 }],
    stops: [
      { name: 'rest', clock: 0 },
      { name: 'open', clock: 1 },
    ],
  };
  /** @type {PlacementSite[]} */
  const sites = [
    { id: 'door', part: 'fixture_shutter', at: [0, 0, 0] },
    { id: 'carrier', part: 'fixture_locker', at: [0.5, 0, 0], rides: 'door', stowed: { left: 'fixture_can' } },
  ];
  const drawn = [
    ...sites.map(({ id, part, at, rides }) => ({ site: id, model: part, at, ...(rides ? { rides } : {}) })),
    ...stowedSites(sites, stowage.items),
  ];
  const moving = movingSites(drawn, new Map([['fixture_shutter', swing]]));
  const can = drawn.findIndex((site) => site.model === 'fixture_can');
  assert.equal(moving.find(({ index }) => index === can)?.layers.length, 1);
});
