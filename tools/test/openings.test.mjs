import assert from 'node:assert/strict';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { makeBuildDir } from '../buildDir.mjs';
import { thingEntryFile } from '../layout.mjs';
import { openingProblems, underHatchProblems } from '../openings.mjs';
import { blueprintOpeningProblems } from '../placements.mjs';

/** @import { Entry, Opening } from '../openings.mjs' */
/** @import { ModelSite } from '../placements.mjs' */

// A doorway on the +x side of a fixture body: a volume 0.1 deep, 1 high and 0.8 across, in a wall 0.1 thick, shut by a
// door that hinges outward about its +z edge. Every figure is the fixture's own; nothing here is a vehicle's.
const [INNER, OUTER] = [0.9, 1];
/** @typedef {[number, number, number]} Triple */
/** @param {Triple} min @param {Triple} max */
const box = (min, max) => ({ min, max });
/** @type {Opening} */
const doorway = {
  id: 'door',
  frame: { position: [OUTER, 0, 0], normal: [1, 0, 0], up: [0, 1, 0] },
  envelope: box([-0.1, -0.5, -0.4], [0, 0.5, 0.4]),
};
/** Walls around the doorway, touching its volume and never reaching in. */
const wall = [
  box([INNER, -0.5, -0.6], [OUTER, 0.5, -0.4]),
  box([INNER, -0.5, 0.4], [OUTER, 0.5, 0.6]),
  box([INNER, 0.5, -0.6], [OUTER, 0.6, 0.6]),
  box([INNER, -0.6, -0.6], [OUTER, -0.5, 0.6]),
];
/** The door's leaf, filling the doorway. */
const leaf = box([INNER, -0.5, -0.4], [OUTER, 0.5, 0.4]);
/** @param {number} angle @param {number} [share] */
const hinge = (angle, share = 1) => ({
  kind: /** @type {const} */ ('hinge'),
  axis: { from: /** @type {Triple} */ ([OUTER, -0.5, 0.4]), to: /** @type {Triple} */ ([OUTER, 0.5, 0.4]) },
  angle,
  share,
});
/** @param {Triple} direction @param {number} travel @param {{ stow?: number; share?: number }} [more] */
const slide = (direction, travel, { stow, share = 1 } = {}) => ({
  kind: /** @type {const} */ ('slide'),
  direction,
  travel,
  share,
  ...(stow === undefined ? {} : { stow }),
});
/** @param {...(ReturnType<typeof hinge> | ReturnType<typeof slide>)} stages */
const motion = (...stages) => ({
  stages,
  stops: [
    { name: 'rest', clock: 0 },
    { name: 'open', clock: 1 },
  ],
});
/** @param {Entry['parts']} parts @param {Partial<Entry>} [more] @returns {Entry} */
const entry = (parts, more = {}) => ({ parts, ...more });
/**
 * The eight corners of a box as a convex piece, as the export bakes one, so a part's pieces fill what its boxes do.
 * @param {ReturnType<typeof box>} bounds
 */
const pieceOf = ({ min, max }) => ({
  vertices: [0, 1, 2, 3, 4, 5, 6, 7].map(
    (i) => /** @type {Triple} */ ([i & 1 ? max[0] : min[0], i & 2 ? max[1] : min[1], i & 4 ? max[2] : min[2]]),
  ),
  faces: [
    [0, 1, 3, 2],
    [4, 6, 7, 5],
    [0, 4, 5, 1],
    [2, 3, 7, 6],
    [0, 2, 6, 4],
    [1, 5, 7, 3],
  ],
});
/** A part collided with as the same boxes and as pieces filling them. @param {...ReturnType<typeof box>} boxes */
const solid = (...boxes) => ({ body: { collision: boxes, collisionPieces: boxes.map(pieceOf) } });

/**
 * One vehicle: the body with its doorway, the door that shuts it, and whatever else a case adds. `models` replaces or
 * adds built models; `sites` are the sites beyond the body's and door's.
 * @param {{ models?: Record<string, Entry>; sites?: Partial<ModelSite>[]; door?: Partial<ModelSite>; frame?: Partial<Entry>; swing?: ModelSite['swing'] }} [fixture]
 */
function vehicle({ models = {}, sites = [], door = {}, frame: bodyEntry = {}, swing } = {}) {
  /** @type {Map<string, Entry>} */
  const entries = new Map(
    Object.entries({
      body: entry(solid(...wall), { openings: [doorway], ...bodyEntry }),
      door: entry(solid(leaf), { motion: motion(hinge(-90)) }),
      ...models,
    }),
  );
  /** @type {ModelSite[]} */
  const laid = [
    { id: 'body', part: 'body', at: [0, 0, 0], openings: { door: ['door'] } },
    { id: 'door', part: 'door', at: [0, 0, 0], ...(swing ? { swing } : {}), ...door },
    .../** @type {ModelSite[]} */ (sites.map((site) => ({ at: [0, 0, 0], ...site }))),
  ];
  return { vehicles: { fixture: laid }, entries };
}
/** @param {ReturnType<typeof vehicle>} fixture */
const problems = (fixture) => openingProblems(fixture).join('\n');

test('a doorway that its door shuts, opens clear and that nothing else stands in has no problem', () => {
  assert.equal(problems(vehicle()), '');
});

/**
 * The fixture with its doorway open by design: no door, the doorway bound to null, and `panel` standing where given.
 * @param {number | undefined} x the panel's face, or undefined for no panel
 */
function openByDesign(x) {
  const fixture = vehicle(
    x === undefined
      ? {}
      : {
          sites: [{ id: 'panel', part: 'panel' }],
          models: { panel: entry(solid(box([x, -0.2, -0.2], [x + 0.004, 0.2, 0.2]))) },
        },
  );
  const sites = fixture.vehicles.fixture.filter(({ id }) => id !== 'door');
  const [owner] = sites;
  assert.ok(owner);
  owner.openings = { door: null };
  return { ...fixture, vehicles: { fixture: sites } };
}

test('a side bound to null needs no closure, yet whatever stands in its volume is still a problem', () => {
  assert.equal(problems(openByDesign(undefined)), '');
  assert.equal(problems(openByDesign(1.05)), '');
  assert.match(
    problems(openByDesign(0.95)),
    /fixture\/body\.door: something else stands in the opening \(at rest\): panel collision box/,
  );
});

// Rule 3: anything else in the volume. A sheet thinner than a voxel is as solid to a player as a wall.
test('a thin panel of another site standing in the opening is a problem, and the same panel outside it is none', () => {
  const panel = (/** @type {number} */ x) => ({ panel: entry(solid(box([x, -0.2, -0.2], [x + 0.004, 0.2, 0.2]))) });
  const sites = [{ id: 'panel', part: 'panel' }];
  assert.match(
    problems(vehicle({ sites, models: panel(0.95) })),
    /fixture\/body\.door: something else stands in the opening \(at rest\): panel collision box/,
  );
  assert.equal(problems(vehicle({ sites, models: panel(1.05) })), '');
});

test('a box of the owner itself reaching into the opening is a problem, so the owner has no exemption', () => {
  const creeping = [...wall, box([0.9, -0.5, 0.3], [1, 0.5, 0.4 + 0.01])];
  assert.match(
    problems(vehicle({ models: { body: entry(solid(...creeping), { openings: [doorway] }) } })),
    /body collision box reaches into the opening/,
  );
});

test('a stowage slot envelope of another site in the opening is a problem, and one outside it is none', () => {
  const slotted = (/** @type {number} */ x) =>
    entry(solid(box([5, 5, 5], [6, 6, 6])), {
      stowage: {
        slots: [
          {
            frame: { position: [x, 0, 0], normal: [1, 0, 0], up: [0, 1, 0] },
            envelope: box([-0.05, -0.1, -0.1], [0.05, 0.1, 0.1]),
          },
        ],
      },
    });
  const sites = [{ id: 'locker', part: 'locker' }];
  assert.match(
    problems(vehicle({ sites, models: { locker: slotted(0.95) } })),
    /locker stowage slot reaches into the opening/,
  );
  assert.equal(problems(vehicle({ sites, models: { locker: slotted(1.5) } })), '');
});

// Rule 1: the shut closure covers, as a union, and only what lies in the slab counts.
test('a closure of two boxes leaves a strip uncovered, and the same two abutting cover', () => {
  const split = (/** @type {number} */ gap) =>
    vehicle({
      models: {
        door: entry(solid(box([0.9, -0.5, -0.4], [1, 0.5, -gap / 2]), box([0.9, -0.5, gap / 2], [1, 0.5, 0.4])), {
          motion: motion(hinge(-90)),
        }),
      },
    });
  assert.match(problems(split(0.05)), /the shut closure leaves a gap \(door at 0\): door does not cover/);
  assert.equal(problems(split(0)), '');
});

test('a closure piece meeting the slab only at a corner covers nothing though its whole projection would', () => {
  // The port faces 45 degrees off the vehicle's axes. A box on its outer side touches the slab at one corner, yet along
  // the normal it shadows the whole opening; a lid lying flush on the outer face of an axial port is the control.
  const slanted = Math.SQRT1_2;
  const corner = vehicle({
    frame: { openings: [{ ...doorway, frame: { position: [0, 0, 0], normal: [slanted, 0, slanted], up: [0, 1, 0] } }] },
    models: { door: entry(solid(box([0, -0.5, 0], [3, 0.5, 3])), { motion: motion(slide([0, 0, 1], 5)) }) },
  });
  assert.match(problems(corner), /the shut closure leaves a gap/);
  const flush = vehicle({
    models: { door: entry(solid(box([1, -0.5, -0.4], [1.1, 0.5, 0.4])), { motion: motion(hinge(-90)) }) },
  });
  assert.equal(problems(flush), '');
});

test('a model without parts, or with a part lacking collision, is a problem and not an empty obstruction', () => {
  const owner = (/** @type {Entry['parts']} */ parts) => ({ body: entry(parts, { openings: [doorway] }) });
  assert.match(
    problems(vehicle({ models: owner({ frame: solid(...wall).body, trim: {} }) })),
    /body has no collision boxes on trim/,
  );
  assert.match(problems(vehicle({ models: owner({}) })), /body has no parts/);
  assert.equal(
    problems(vehicle({ models: owner({ frame: solid(...wall).body, trim: solid(box([5, 5, 5], [6, 6, 6])).body }) })),
    '',
  );
});

// A badge inside the leaf's hinge edge, which the opened door swings across the doorway when it lies at `z` of the leaf
// (0.4 to 0.5) and well outside it when it lies at 0.1 to 0.2.
/** @param {number} z */
const badgeAt = (z) => entry(solid(box([0.5, -0.2, z], [0.7, 0.2, z + 0.1])));
const SWINGS_IN = 0.4;
const SWINGS_PAST = 0.1;
const riding = (/** @type {string} */ part) => [{ id: part, part, rides: 'door' }];

// Rule 2: the open assembly, closure and what rides it.
test('a rider that stands in the opening when the door is open is a problem though the door alone clears', () => {
  assert.match(
    problems(vehicle({ sites: riding('badge'), models: { badge: badgeAt(SWINGS_IN) } })),
    /the open assembly stands in the opening \(door at 1\): badge collision box/,
  );
  assert.equal(problems(vehicle({ sites: riding('badge'), models: { badge: badgeAt(SWINGS_PAST) } })), '');
});

test('a door clear where it stops short but in the opening at its full stop is a problem, and so is the inverse', () => {
  const back = motion(hinge(-90, 0.5), hinge(90, 0.5));
  const outAndBack = vehicle({ models: { door: entry(solid(leaf), { motion: back }) }, swing: { clear: 0.5 } });
  assert.match(problems(outAndBack), /the open assembly stands in the opening \(door at 1\)/);
  const along = vehicle({
    models: { door: entry(solid(leaf), { motion: motion(slide([0, 0, 1], 1)) }) },
    swing: { clear: 0.5 },
  });
  assert.match(problems(along), /the open assembly stands in the opening \(door at 0.5\)/);
  assert.doesNotMatch(problems(along), /door at 1\)/);
});

test('a moving rider is posed at each of its own clocks beside the closure at its stop', () => {
  // The flap slides clear of the swinging door when it keeps pace with it, but not when the door is open and it is at rest.
  const flapAt = (/** @type {number} */ z) => ({
    ...badgeAt(z),
    motion: motion(slide([0, 0, -1], 1)),
  });
  assert.match(
    problems(vehicle({ sites: riding('flap'), models: { flap: flapAt(SWINGS_IN) } })),
    /the open assembly stands in the opening \(door at 1, flap at 0\)/,
  );
  assert.equal(problems(vehicle({ sites: riding('flap'), models: { flap: flapAt(SWINGS_PAST) } })), '');
});

test('a moving rider that covers a strip only at its own rest leaves the shut closure uncovered at its other clock', () => {
  const strip = box([0.9, -0.5, -0.05], [1, 0.5, 0.05]);
  const pieces = [box([0.9, -0.5, -0.4], [1, 0.5, -0.05]), box([0.9, -0.5, 0.05], [1, 0.5, 0.4])];
  const door = entry(solid(...pieces), { motion: motion(hinge(-90)) });
  const sites = [{ id: 'plug', part: 'plug', rides: 'door' }];
  const plug = (/** @type {number} */ travel) => entry(solid(strip), { motion: motion(slide([0, 1, 0], travel)) });
  assert.match(
    problems(vehicle({ sites, models: { door, plug: plug(2) } })),
    /the shut closure leaves a gap \(door at 0, plug at 1\)/,
  );
  assert.equal(problems(vehicle({ sites, models: { door, plug: plug(0) } })), '');
});

test('the shared pose of a closure and its movers at the exported clear is proved beside their independent ends', () => {
  // The door slides out of the doorway and the bar across it. The bar is clear at either end of its own clock whatever the
  // door does, yet stands in the opening when the door and it are both half way, the door's clear stop.
  const door = entry(solid(leaf), { motion: motion(slide([1, 0, 0], 1)) });
  const bar = entry(solid(box([0.4, -0.1, -1.1], [0.5, 0.1, -0.9])), { motion: motion(slide([0, 0, 1], 2)) });
  const models = { door, bar };
  assert.match(
    problems(vehicle({ sites: riding('bar'), models, swing: { clear: 0.5 } })),
    /\(door at 0.5, bar at 0.5\)/,
  );
  assert.equal(problems(vehicle({ sites: riding('bar'), models })), '');
});

// Coupled closures: several parts that shut one opening move as one, on one clock.
/**
 * The fixture with its doorway bound to the sites `closure`.
 * @param {ReturnType<typeof vehicle>} fixture
 * @param {string[]} closure
 */
function bindTo(fixture, closure) {
  const [owner] = fixture.vehicles.fixture;
  assert.ok(owner);
  owner.openings = { door: closure };
  return fixture;
}

test('the members of a coupled closure cover the opening together though neither covers it alone', () => {
  /** A leaf from z0 to z1 hinged out about its outer edge at z `edge`. @param {number} z0 @param {number} z1 @param {number} edge @param {number} angle */
  const half = (z0, z1, edge, angle) =>
    entry(solid(box([INNER, -0.5, z0], [OUTER, 0.5, z1])), {
      motion: motion({ ...hinge(angle), axis: { from: [OUTER, -0.5, edge], to: [OUTER, 0.5, edge] } }),
    });
  const halves = () =>
    vehicle({
      models: { door: half(0, 0.4, 0.4, -90), door2: half(-0.4, 0, -0.4, 90) },
      sites: [{ id: 'door2', part: 'door2' }],
    });
  assert.equal(problems(bindTo(halves(), ['door', 'door2'])), '');
  assert.match(
    problems(bindTo(halves(), ['door'])),
    /the shut closure leaves a gap \(door at 0\): door does not cover/,
  );
});

test('a member clear only at rest stops the whole closure shut, so it stands in the opening', () => {
  const free = entry(solid(box([INNER, -0.5, -0.4], [OUTER, 0.5, 0])), { motion: motion(hinge(-90)) });
  const stuck = vehicle({
    models: { door: entry(solid(box([INNER, -0.5, 0], [OUTER, 0.5, 0.4])), { motion: motion(hinge(-90)) }), free },
    sites: [{ id: 'free', part: 'free', swing: { clear: 0 } }],
  });
  assert.match(
    problems(bindTo(stuck, ['door', 'free'])),
    /the open assembly stands in the opening \(door at 0, free at 0\)/,
  );
});

test('a member riding another is posed on the closure clock, never shut beside an open carrier', () => {
  // A jamb panel and a free panel riding it both slide off the doorway along the wall. Coupled they clear it together;
  // a free panel at its own rest on the opened jamb would stand in the doorway, and opened on the shut jamb leave a gap.
  const panel = (/** @type {number} */ z0) =>
    entry(solid(box([INNER, -0.5, z0], [OUTER, 0.5, z0 + 0.4])), { motion: motion(slide([0, 0, 1], 0.4)) });
  const folding = () =>
    vehicle({
      models: { door: panel(0), free: panel(-0.4) },
      sites: [{ id: 'free', part: 'free', rides: 'door' }],
    });
  assert.equal(problems(bindTo(folding(), ['door', 'free'])), '');
  const uncoupled = problems(bindTo(folding(), ['door']));
  assert.match(uncoupled, /the open assembly stands in the opening \(door at 1, free at 0\)/);
  assert.match(uncoupled, /the shut closure leaves a gap \(door at 0, free at 1\)/);
});

test('a piece that a stowing slide would hide still counts, as a game collides with it', () => {
  const slidingDoor = (/** @type {number} */ travel) =>
    entry(solid(leaf), { motion: motion(slide([0, 0, 1], travel, { stow: -5 })) });
  assert.match(problems(vehicle({ models: { door: slidingDoor(0.5) } })), /the open assembly stands in the opening/);
  assert.equal(problems(vehicle({ models: { door: slidingDoor(1) } })), '');
});

// Far twins: a paired owner declares one port, and the twin on the far side reflects it with the part.
test('a fault that only the far twin of a paired opening has is found on the far side', () => {
  /** @param {boolean} intruded */
  const pair = (intruded) => {
    const fixture = vehicle({
      models: { panel: entry(solid(box([-0.954, -0.2, -0.2], [-0.95, 0.2, 0.2]))) },
      sites: intruded ? [{ id: 'panel', part: 'panel' }] : [],
    });
    const [body, door, ...rest] = fixture.vehicles.fixture;
    assert.ok(body && door);
    fixture.vehicles.fixture = [
      { ...body, id: 'body_near', openings: { door: ['door_near'] } },
      { ...door, id: 'door_near' },
      { ...body, id: 'body_far', mirror: true, openings: { door: ['door_far'] } },
      { ...door, id: 'door_far', mirror: true },
      ...rest,
    ];
    return fixture;
  };
  assert.equal(problems(pair(false)), '');
  const found = problems(pair(true));
  assert.match(found, /fixture\/body_far\.door: something else stands in the opening/);
  assert.doesNotMatch(found, /body_near/);
});

// Every expanded vehicle is checked as itself, so a variant's own rider is judged though its parent proves.
test('a variant that adds an intruding rider fails alone while its parent passes', () => {
  const parent = vehicle();
  const child = vehicle({ models: { badge: badgeAt(SWINGS_IN) }, sites: riding('badge') });
  const found = openingProblems({
    vehicles: { parent: parent.vehicles.fixture, child: child.vehicles.fixture },
    entries: new Map([...parent.entries, ...child.entries]),
  });
  assert.ok(found.length > 0 && found.every((message) => message.startsWith('child/')), found.join('\n'));
});

// The same doorway proved on the convex pieces a game may collide with instead of the boxes: a piece may reach where
// its solid's box does not, and may leave a slit that the box closes.
/**
 * A prism of a convex profile in the xz plane, between two heights, as a convex piece.
 * @param {readonly [number, number][]} profile
 */
const prism = (profile, bottom = -0.1, top = 0.1) => {
  const n = profile.length;
  return {
    vertices: [bottom, top].flatMap((y) => profile.map(([x, z]) => /** @type {Triple} */ ([x, y, z]))),
    faces: [
      profile.map((_, i) => i),
      profile.map((_, i) => n + i),
      ...profile.map((_, i) => [i, (i + 1) % n, n + ((i + 1) % n), n + i]),
    ],
  };
};
/** A sliver beside the doorway on the wall's inner side, whose hypotenuse cuts the doorway's corner from z0. */
const sliver = (/** @type {number} */ z0) =>
  prism([
    [0.8, z0],
    [0.8, 0.5],
    [0.95, 0.5],
  ]);

test('a piece that reaches into the opening is a problem though its boxes leave it clear', () => {
  const owner = (/** @type {number} */ z0) => ({
    body: entry(
      { body: { collision: wall, collisionPieces: [...wall.map(pieceOf), sliver(z0)] } },
      { openings: [doorway] },
    ),
  });
  // The sliver's bounding box overlaps the doorway in both, and only its slanted face tells reaching in from clear.
  assert.equal(problems(vehicle({ models: owner(0.3) })), '');
  const found = problems(vehicle({ models: owner(0.1) }));
  assert.match(
    found,
    /fixture\/body\.door: something else stands in the opening \(at rest\): body collision piece reaches/,
  );
  assert.doesNotMatch(found, /collision box/);
});

test('a closure whose pieces leave a slit its boxes close does not cover the opening', () => {
  const door = (/** @type {number} */ slit) => ({
    door: entry(
      {
        body: {
          collision: [leaf],
          collisionPieces: [
            pieceOf(box([0.9, -0.5, -0.4], [1, 0.5, -slit / 2])),
            pieceOf(box([0.9, -0.5, slit / 2], [1, 0.5, 0.4])),
          ],
        },
      },
      { motion: motion(hinge(-90)) },
    ),
  });
  assert.equal(problems(vehicle({ models: door(0) })), '');
  const found = problems(vehicle({ models: door(0.05) }));
  assert.match(found, /the shut closure leaves a gap \(door at 0\): door does not cover .* on its collision pieces/);
  assert.doesNotMatch(found, /collision boxes/);
});

test('a part with boxes but no pieces is a problem and not an empty set', () => {
  const trimmed = {
    body: entry(
      { frame: solid(...wall).body, trim: { collision: [box([5, 5, 5], [6, 6, 6])] } },
      { openings: [doorway] },
    ),
  };
  const found = problems(vehicle({ models: trimmed }));
  assert.match(found, /body has no collision pieces on trim/);
  assert.doesNotMatch(found, /no collision boxes/);
});

// A blueprint has no placements, so only reading it proves the doorways of its parts.
test("a blueprint's build is held to its doorways, with each fitting turned onto the model frame", () => {
  const dir = makeBuildDir('openings-blueprint');
  try {
    /** @param {string} file @param {unknown} value */
    const write = (file, value) => {
      mkdirSync(dirname(join(dir, file)), { recursive: true });
      writeFileSync(join(dir, file), JSON.stringify(value));
    };
    const models = Object.entries({
      body: entry(solid(...wall), { openings: [doorway] }),
      door: entry(solid(leaf), { motion: motion(hinge(-90)) }),
      crate: entry(solid(box([-0.02, -0.02, -0.02], [0.02, 0.02, 0.02]))),
      lid: entry(solid(box([-0.02, -0.02, -0.02], [0.02, 0.02, 0.02])), {
        fillers: [{ id: 'cap', frame: doorway.frame, envelope: box([0, -0.01, -0.01], [0.25, 0.01, 0.01]) }],
      }),
    }).map(([id, sidecar]) => {
      write(join('built', thingEntryFile('fixture', id)), sidecar);
      return { id, pack: 'fixture' };
    });
    /** @param {Record<string, unknown>} body @param {Record<string, unknown>[]} [more] */
    const found = (body, more = []) => {
      write('models/vehicle-blueprints/fixture.json', {
        fittings: [
          { part: 'body', at: [0, 0, 0], ...body, id: 'body' },
          { id: 'door', part: 'door', at: [0, 0, 0] },
          ...more,
        ],
      });
      return blueprintOpeningProblems({ root: dir, out: join(dir, 'built'), models }).problems.join('\n');
    };
    const bound = { openings: { door: ['door'] } };
    assert.equal(found(bound), '');
    assert.match(found({}), /vehicle-blueprints\/fixture\/body: opening door is not bound/);
    assert.equal(found({ part: 'unbuilt' }), 'vehicle-blueprints/fixture/body: unbuilt is not a built model');
    assert.match(
      found(bound, [{ id: 'lid', part: 'lid', at: [0, 2, 0] }]),
      /vehicle-blueprints\/fixture\/lid: filler cap is not bound to a tank or null/,
    );
    // A blueprint is laid out with x forward and z toward the near side, so this stands the crate at x 0.95.
    assert.match(
      found(bound, [{ id: 'crate', part: 'crate', at: [0, 0, -0.95] }]),
      /vehicle-blueprints\/fixture\/body\.door: something else stands in the opening \(at rest\): crate/,
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

/**
 * A panel behind a cap proud of it, the filler port on the cap's face at x = 1, facing +x. `slot` gives another site a
 * stowage envelope.
 * @param {{ pieces?: ReturnType<typeof box>[]; other?: ReturnType<typeof box>; slot?: ReturnType<typeof box> }} [fixture]
 */
function capped({ pieces, other, slot } = {}) {
  const panel = box([0.9, -0.5, -0.5], [0.97, 0.5, 0.5]);
  const cap = box([0.97, -0.05, -0.05], [1, 0.05, 0.05]);
  const filler = {
    id: 'filler',
    frame: {
      position: /** @type {Triple} */ ([1, 0, 0]),
      normal: /** @type {Triple} */ ([1, 0, 0]),
      up: /** @type {Triple} */ ([0, 1, 0]),
    },
    envelope: box([0, -0.05, -0.05], [0.25, 0.05, 0.05]),
  };
  /** @type {Map<string, Entry>} */
  const entries = new Map(
    Object.entries({
      body: entry(solid(...(pieces ?? [panel, cap])), { fillers: [filler] }),
      ...(other || slot
        ? {
            other: entry(solid(other ?? box([5, 5, 5], [6, 6, 6])), {
              stowage: {
                slots: slot
                  ? [{ frame: { position: [0, 0, 0], normal: [1, 0, 0], up: [0, 1, 0] }, envelope: slot }]
                  : [],
              },
            }),
          }
        : {}),
    }),
  );
  /** @type {ModelSite[]} */
  const sites = [
    { id: 'body', part: 'body', at: [0, 0, 0], fillers: { filler: null } },
    ...(other || slot ? [{ id: 'other', part: 'other', at: /** @type {Triple} */ ([0, 0, 0]) }] : []),
  ];
  return openingProblems({ vehicles: { fixture: sites }, entries }).join('\n');
}

test('a filler is a problem when its part is missing behind it or stands off what carries it', () => {
  const panel = box([0.9, -0.5, -0.5], [0.97, 0.5, 0.5]);
  const cap = box([0.97, -0.05, -0.05], [1, 0.05, 0.05]);
  assert.equal(capped(), '');
  assert.match(capped({ pieces: [panel] }), /body.filler: the filler stands off its part/, 'no cap is drawn');
  assert.match(capped({ pieces: [cap] }), /body.filler: the filler stands off its part/, 'the cap floats');
});

test('a filler is a problem when most of its face, not only some edge of it, lacks the part behind it', () => {
  const cap = box([0.97, -0.05, -0.05], [1, 0.05, 0.05]);
  /** A panel that stops at height `top`, under or across the cap. */
  const upTo = (/** @type {number} */ top) => capped({ pieces: [box([0.9, -0.5, -0.5], [0.97, top, 0.5]), cap] });
  assert.equal(upTo(0.04), '', 'a sliver of the round face overhangs');
  assert.match(upTo(0), /behind only \d+ % of its face/, 'half the face overhangs');
});

/**
 * A plate with a roof opening at height 1 over the square from -0.2 to 0.2, a seat under it at `seatX`, and whatever
 * else a case adds. `normal` and `up` turn the opening's frame; `owner` is the part that declares it.
 * @param {{ seatAt?: [number, number]; blocker?: ReturnType<typeof box>; normal?: Triple; up?: Triple; owner?: string; served?: Record<string, import('../openings.mjs').Served> }} [fixture]
 */
function roofed({
  seatAt: [seatX, seatZ] = [0, 0],
  blocker,
  normal = [0, 1, 0],
  up = [1, 0, 0],
  owner = 'roof',
  served = { 'roof.hatch': { seats: ['seat'] } },
} = {}) {
  /** @type {Opening} */
  const hatch = {
    id: 'hatch',
    frame: { position: [0, 1, 0], normal, up },
    envelope: box([-0.05, -0.2, -0.2], [0, 0.2, 0.2]),
  };
  const entries = new Map(
    Object.entries({
      roof: entry(solid(box([0.3, 0.95, -1], [1, 1, 1])), { openings: [hatch] }),
      seat: entry(solid(box([-0.15, 0, -0.15], [0.15, 0.3, 0.15]))),
      ...(blocker ? { blocker: entry(solid(blocker)) } : {}),
    }),
  );
  /** @type {ModelSite[]} */
  const sites = [
    { id: 'roof', part: owner, at: [0, 0, 0], openings: { hatch: null } },
    { id: 'seat', part: 'seat', at: [seatX, 0, seatZ] },
    ...(blocker ? [{ id: 'blocker', part: 'blocker', at: /** @type {Triple} */ ([0, 0, 0]) }] : []),
  ];
  return underHatchProblems({ vehicles: { fixture: sites }, entries, served: { fixture: served } }).join('\n');
}

test('a seat under a roof opening is met first looking down, and whatever stands over it or beside it instead is not', () => {
  assert.equal(roofed(), '');
  assert.match(roofed({ blocker: box([-0.1, 0.4, -0.1], [0.1, 0.5, 0.1]) }), /blocker is met first, 500 mm below/);
  assert.match(roofed({ seatAt: [2, 0] }), /no part of seat lies under the opening/);
});

test('a solid crossing a roof opening face is met first, and one wholly above the face is not met', () => {
  assert.match(roofed({ blocker: box([-0.1, 0.9, -0.1], [0.1, 1.1, 0.1]) }), /blocker is met first, 0 mm below/);
  assert.equal(roofed({ blocker: box([-0.1, 1, -0.1], [0.1, 1.2, 0.1]) }), '');
});

test('a turned roof opening is not judged over a seat that only its bounding rectangle covers', () => {
  const turned = /** @type {Triple} */ ([Math.SQRT1_2, 0, Math.SQRT1_2]);
  assert.match(roofed({ up: turned, seatAt: [0.3, 0.3] }), /cannot judge seat: .* lies outside the opening/);
});

test('a bound roof opening whose owner cannot be read is a problem, not no opening', () => {
  assert.match(roofed({ owner: 'unbuilt', served: {} }), /unbuilt has no built opening hatch to judge/);
});

test('the list of what stands under roof openings must name exactly the openings, with a seat or a reason', () => {
  const [sin, cos] = [Math.sin(0.1), Math.cos(0.1)];
  const tilted = roofed({ normal: [sin, cos, 0], up: [cos, -sin, 0], served: {} });
  assert.match(tilted, /an upward opening with nothing listed/);
  const gone = { 'roof.hatch': { seats: ['seat'] }, 'roof.lid': { indirect: 'gone' } };
  assert.match(roofed({ served: gone }), /roof\.lid: is listed and is not an upward opening/);
  assert.match(roofed({ served: { 'roof.hatch': { indirect: ' ' } } }), /gives no reason/);
  assert.equal(roofed({ served: { 'roof.hatch': { indirect: 'a standing gunner' } } }), '');
});

test('a filler is a problem when anything, its own part included, stands in front of it', () => {
  const panel = box([0.9, -0.5, -0.5], [0.97, 0.5, 0.5]);
  const cap = box([0.97, -0.05, -0.05], [1, 0.05, 0.05]);
  const sheet = box([1.1, -0.2, -0.2], [1.104, 0.2, 0.2]);
  assert.match(capped({ other: sheet }), /in front of the filler: other collision box/);
  assert.match(capped({ pieces: [panel, cap, sheet] }), /in front of the filler: body collision box/);
  assert.match(capped({ slot: box([1.1, -0.2, -0.2], [1.2, 0.2, 0.2]) }), /in front of the filler: other/);
  assert.equal(capped({ slot: box([1.5, -0.2, -0.2], [1.6, 0.2, 0.2]) }), '');
});
