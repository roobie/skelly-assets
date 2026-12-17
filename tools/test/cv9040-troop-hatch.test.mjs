import assert from 'node:assert/strict';
import { test } from 'node:test';
import { evaluateJsonnet } from '../jsonnet/index.mjs';
import { AXES, perAxis } from '../packages/construct/src/foundation/math.ts';
import { centreOf, hingeSense, piecesBounds, pinAxis } from '../packages/thing-core/src/motion.ts';
import { solid } from '../pieceSolid.mjs';
import { standing, standingBoxes } from './doll.mjs';
import { withId } from './itemAt.mjs';

/** @import { Vec3 } from '../packages/construct/src/foundation/math.ts' */
/** @import { Piece, Solid } from '../pieceSolid.mjs' */
/** @import { Box } from './doll.mjs' */
/** @typedef {{ id: string; part: string; at: Vec3; pieces?: Piece[] }} DrawnSite */
/** @typedef {{ min: Vec3; max: Vec3 }} Bounds */

// The CV9040's sites, each with its part's pieces drawn where the site puts them when the part is a vehicle row, and
// its troop hatch's figures, hole and motion. It is the models' own output, so it is typed by what this test reads of
// it.
/**
 * @type {{
 *   hatch: { x: number; length: number; width: number };
 *   hole: { x: [number, number]; z: [number, number] };
 *   floor: number;
 *   roofTop: number;
 *   grain: number;
 *   sites: DrawnSite[];
 *   turret: { axis: [number, number]; sites: string[] };
 *   motion: { stages: [{ kind: string; pins: string[]; toward: 'up'; open: number }] };
 * }}
 */
const fit = JSON.parse(
  evaluateJsonnet(`
local k = import 'models/vehicles/kit.libsonnet';
local hull = import 'models/vehicles/armoured-hull-kit.libsonnet';
local s = import 'models/vehicles/cv9040.spec.libsonnet';
local rows = { [row.id]: row for row in std.flattenArrays(std.objectValues(import 'models/vehicles/index.libsonnet')) };
local placed(site) = [k.moved(if std.objectHas(site, 'mirror') then k.far(p) else p, site.at)
  for p in std.parseJson(rows[site.part].parts[0].params.pieces)];
{
  hatch: s.troopHatch,
  hole: k.panelHatchHole(s.troopHatch.x, 0, s.troopHatch.length, s.troopHatch.width),
  floor: hull.floorTop(s),
  roofTop: s.roofTop,
  grain: k.grain,
  sites: [site + (if std.objectHas(rows, site.part) then { pieces: placed(site) } else {})
    for site in (import 'models/vehicles/placements.libsonnet').cv9040.sites],
  // The sites that traverse with the turret, about its ring's axis.
  turret: {
    axis: [s.turretX, 0],
    sites: [site.id for site in (import 'models/vehicles/turret-kit.libsonnet').sites(s.turret, [s.turretX, 0, 0], 'assembly')],
  },
  motion: rows.cv9040_troop_hatch.motion,
}`),
);
const { hatch } = fit;

// The player doll stands upright on the floor deck under the middle of the troop hatch, facing forward.
/** @type {Vec3} */
const stance = [hatch.x, fit.floor, 0];
/**
 * The standing doll's boxes, moved `by` from its stance.
 * @param {Vec3} [by]
 * @returns {Box[]}
 */
const doll = (by = [0, 0, 0]) => standingBoxes(perAxis((i) => stance[i] + by[i]));
const over = (/** @type {number} */ height) => fit.floor + height - fit.roofTop;
const mm = (/** @type {number} */ metres) => `${(metres * 1000).toFixed(0)} mm`;

// The room the doll keeps from every part, a cell of the vehicle's grain, so the gap is not left to the export's
// rounding of each part to its cells.
const ROOM = fit.grain;
// How finely the doll's boxes are sampled: at most a step apart along each axis, both faces included, so every point
// of a box lies within half a step of a sample along each axis. A solid's distance changes no faster than the point
// moves, so half a step's diagonal comes off what the samples measure to keep the true least distance above it.
const STEP = 0.01;
const SLACK = (STEP * Math.sqrt(3)) / 2;

/**
 * The positions along `[from, to]` at most a step apart, both ends included.
 * @param {number} from
 * @param {number} to
 */
function steps(from, to) {
  const n = Math.max(1, Math.ceil((to - from) / STEP));
  return Array.from({ length: n + 1 }, (_, i) => from + ((to - from) * i) / n);
}

/**
 * The least distance from any of the doll's boxes to any of `solids`, each point carried by `frame` first.
 * @param {readonly Box[]} body
 * @param {readonly Solid[]} solids
 * @param {(p: Vec3) => Vec3} [frame]
 */
function room(body, solids, frame = (p) => p) {
  let least = Infinity;
  for (const { min, max } of body)
    for (const x of steps(min[0], max[0]))
      for (const y of steps(min[1], max[1]))
        for (const z of steps(min[2], max[2])) {
          const p = frame([x, y, z]);
          for (const s of solids) least = Math.min(least, s.distance(p));
        }
  return least - SLACK;
}

/**
 * The solids of `pieces` whose box comes within `reach` of the doll's boxes, as no other can be nearer.
 * @param {readonly Piece[]} pieces
 * @param {readonly Box[]} body
 * @param {number} reach
 */
function near(pieces, body, reach) {
  return pieces
    .map(solid)
    .filter((s) => body.some((b) => AXES.every((i) => s.min[i] - reach < b.max[i] && s.max[i] + reach > b.min[i])));
}

const troopHatch = withId(fit.sites, 'troop_hatch', 'site');
// Every site standing still with the hull, with its pieces above the floor. The doll stands on the deck, which covers
// the belly's plate a deck's thickness under its soles, the troop hatch's lid moves and the turret traverses, so each
// is held to the doll apart.
const fixed = fit.sites
  .filter(({ id }) => id !== 'troop_hatch' && !fit.turret.sites.includes(id))
  .map((site) => ({ ...site, pieces: (site.pieces ?? []).filter((p) => solid(p).max[1] > fit.floor + 1e-9) }));

// Standing on the floor deck, the doll already looks and aims out over the roof, so the troop hatch needs no step: a
// plinth under it would lift the doll further out of the hull.
test("the player doll standing on the CV9040's floor under the troop hatch has its eyes and shoulders over the roof", (t) => {
  const [eye, shoulder, crown] = [over(standing.eye), over(standing.shoulderJoint), over(standing.crown)];
  t.diagnostic(`eyes ${mm(eye)}, shoulder joints ${mm(shoulder)} and crown ${mm(crown)} over the roof`);
  assert.ok(eye > 0, `the eyes stand ${mm(eye)} over the roof`);
  // A rifle's butt rests at the shoulder joint, so above the roof the doll aims over it rather than through it.
  assert.ok(shoulder > 0, `the shoulder joints stand ${mm(shoulder)} over the roof`);
});

test("the standing doll's legs stand on the CV9040's floor deck", () => {
  const deck = withId(withId(fit.sites, 'belly', 'site').pieces ?? [], 'deck', 'piece');
  if (deck.kind !== 'box') return assert.fail('the deck is not a box');
  assert.ok(Math.abs(deck.max[1] - fit.floor) < 1e-9, 'the deck stands at the hull floor');
  const [legs] = doll();
  if (!legs) return assert.fail('the doll has no legs');
  assert.ok(Math.abs(legs.min[1] - deck.max[1]) < 1e-9, 'the soles are off the deck');
  for (const i of /** @type {const} */ ([0, 2]))
    assert.ok(deck.min[i] <= legs.min[i] && legs.max[i] <= deck.max[i], 'the legs stand off the deck');
});

test('the standing doll passes up through the troop hatch clear of the roof and every fitting in the hull', (t) => {
  // The parts this test cannot draw, which come from the catalogue rather than the vehicle rows, stand well forward.
  for (const site of fit.sites.filter(({ pieces }) => !pieces)) {
    const off = Math.hypot(site.at[0] - stance[0], site.at[2] - stance[2]);
    assert.ok(
      off > 1,
      `${site.id} stands ${off.toFixed(2)} m from the doll, which this test does not measure it against`,
    );
  }
  const body = doll();
  const measured = fixed.map((site) => ({ site, solids: near(site.pieces, body, 0.5) })).filter((m) => m.solids.length);
  assert.ok(
    measured.some(({ site }) => site.id === 'roof'),
    'vacuous: the roof is not measured',
  );
  for (const { site, solids } of measured) {
    const least = room(body, solids);
    t.diagnostic(`${site.id}: ${mm(least)}`);
    assert.ok(least >= ROOM, `the doll comes within ${mm(least)} of ${site.id}`);
  }
});

// Moved across just far enough that its shoulders pass the hole's side by a grain, so the roof's edge stands over them.
test('a doll standing a little off the troop hatch, its shoulder under the roof, meets it, so the fitting check can fail', () => {
  const body = doll([0, 0, fit.hole.z[1] - standing.shoulders / 2 + fit.grain]);
  assert.ok(room(body, near(withId(fixed, 'roof', 'site').pieces, body, ROOM)) < ROOM);
});

// A part turning with the turret passes everything within its reach of the ring's axis in plan at its own heights, so
// it clears what stands at those heights further off the axis at every traverse.
/**
 * How far each of `sites` turning with the turret stays off `boxes` at every traverse; a site wholly above or below them
 * is left out.
 * @param {readonly DrawnSite[]} sites
 * @param {readonly Bounds[]} boxes
 */
function sweepRoom(sites, boxes) {
  const [ax, az] = fit.turret.axis;
  return sites.flatMap((site) => {
    const solids = (site.pieces ?? assert.fail(`${site.id} draws nothing`)).map(solid);
    const [low, high] = [Math.min(...solids.map((s) => s.min[1])), Math.max(...solids.map((s) => s.max[1]))];
    const level = boxes.filter((b) => b.min[1] < high && b.max[1] > low);
    if (level.length === 0) return [];
    const reach = Math.max(
      ...solids.flatMap((s) =>
        [s.min[0], s.max[0]].flatMap((x) => [s.min[2], s.max[2]].map((z) => Math.hypot(x - ax, z - az))),
      ),
    );
    const off = Math.min(
      ...level.map((b) =>
        Math.hypot(Math.max(0, b.min[0] - ax, ax - b.max[0]), Math.max(0, b.min[2] - az, az - b.max[2])),
      ),
    );
    return [{ site: site.id, room: off - reach }];
  });
}
const turning = fit.sites.filter(({ id }) => fit.turret.sites.includes(id));
// The main gun is held apart: its barrel reaches over the rear deck, so traversed aft it sweeps through the open lid and
// anyone standing in the hatch. That is a known defect, deferred, and the test below holds it open.
const turningButGun = turning.filter(({ id }) => id !== 'main_gun');

test("the CV9040's turret traverses all round clear of the doll standing in the troop hatch", (t) => {
  const rooms = sweepRoom(turningButGun, doll());
  assert.ok(
    rooms.some(({ site }) => site === 'turret'),
    "vacuous: the turret's shell is not measured",
  );
  for (const { site, room: least } of rooms) {
    t.diagnostic(`${site}: ${mm(least)}`);
    assert.ok(least >= ROOM, `${site} sweeps within ${mm(least)} of the doll`);
  }
});

test("a doll standing at the troop hatch's front edge is swept by the turret, so the traverse check can fail", () => {
  assert.ok(sweepRoom(turningButGun, doll([hatch.length / 2, 0, 0])).some(({ room: least }) => least < ROOM));
});

// The lid turns up about its pins by the hinge's sense; a point meets the lid turned `angle` where the point turned back
// by `angle` meets it closed.
const lid = (() => {
  const pieces = troopHatch.pieces ?? assert.fail('the troop hatch draws nothing');
  const [stage] = fit.motion.stages;
  assert.equal(stage.kind, 'hinge', 'the troop hatch hinges');
  const pins = stage.pins.map((id) => withId(pieces, id, 'pin'));
  const axis = pinAxis(pins, fit.grain);
  const sense = hingeSense(axis, centreOf(piecesBounds(pieces)), stage.toward, fit.grain);
  const along = perAxis((i) => axis.to[i] - axis.from[i]);
  const unit = perAxis((i) => along[i] / Math.hypot(...along));
  return { solids: pieces.map(solid), from: axis.from, unit, sense, open: (stage.open * Math.PI) / 180 };
})();

/**
 * `p` turned `angle` radians right-handedly about the lid's hinge line.
 * @param {Vec3} p
 * @param {number} angle
 * @returns {Vec3}
 */
function aboutHinge(p, angle) {
  const { from, unit: u } = lid;
  /** @type {Vec3} */
  const v = [p[0] - from[0], p[1] - from[1], p[2] - from[2]];
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  const along = (1 - c) * (u[0] * v[0] + u[1] * v[1] + u[2] * v[2]);
  /** @type {Vec3} */
  const side = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  return perAxis((i) => from[i] + c * v[i] + s * side[i] + along * u[i]);
}

/**
 * The box round the lid's pieces turned `angle` radians about the hinge, from the corners of each piece's box.
 * @param {number} angle
 * @returns {Bounds}
 */
function lidTurned(angle) {
  const corners = lid.solids.flatMap((s) =>
    [0, 1, 2, 3, 4, 5, 6, 7].map((n) =>
      aboutHinge(
        perAxis((i) => ((n >> i) & 1 ? s.max[i] : s.min[i])),
        angle,
      ),
    ),
  );
  return {
    min: perAxis((i) => Math.min(...corners.map((c) => c[i]))),
    max: perAxis((i) => Math.max(...corners.map((c) => c[i]))),
  };
}

test("the CV9040's troop hatch lid opens up out of the hull, over the roof", () => {
  const open = lidTurned(lid.sense * lid.open);
  assert.ok(open.min[1] > fit.roofTop, `the open lid reaches ${mm(fit.roofTop - open.min[1])} under the roof`);
});

test('the lid turned the other way reaches into the hull, so the opening sense check can fail', () => {
  assert.ok(lidTurned(-lid.sense * lid.open).min[1] < fit.roofTop);
});

test("the CV9040's open troop hatch lid clears the standing doll's head and trunk", (t) => {
  const least = room(doll(), lid.solids, (p) => aboutHinge(p, -lid.sense * lid.open));
  t.diagnostic(`open lid: ${mm(least)}`);
  assert.ok(least >= ROOM, `the open lid comes within ${mm(least)} of the doll`);
});

test('the closed troop hatch lid meets the standing doll, so the open lid check can fail', () => {
  assert.ok(room(doll(), lid.solids) < ROOM);
});

test("the CV9040's main gun traverses all round clear of the open troop hatch lid and the doll standing in it", {
  todo: "the gun's sweep crosses the open lid and the trooper; deferred",
}, (t) => {
  const rooms = sweepRoom(
    turning.filter(({ id }) => id === 'main_gun'),
    [...doll(), lidTurned(lid.sense * lid.open)],
  );
  assert.equal(rooms.length, 1, 'vacuous: the main gun is not measured');
  for (const { room: least } of rooms) {
    t.diagnostic(`main gun: ${mm(least)}`);
    assert.ok(least >= ROOM, `the main gun sweeps within ${mm(least)} of the open lid or the doll`);
  }
});
