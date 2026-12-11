import assert from 'node:assert/strict';
import { test } from 'node:test';
import { evaluateJsonnet } from '../jsonnet/index.mjs';

/** @import { Authored } from './pieces.mjs' */
/** @typedef {[number, number]} Point */
/** @typedef {[number, number, number]} Vec3 */

// What the Jsonnet below evaluates to, which is the models' own output, so it is typed by what this test reads of it.
/**
 * @type {{
 *   doll: { hipOut: number; thighDepth: number; shinDepth: number; shoulderOut: number; reach: number };
 *   z: number;
 *   pose: Record<'hip' | 'knee' | 'ankle' | 'heel' | 'ball' | 'shoulder' | 'eye', Point> & {
 *     crown: number; pitch: number; ballAlong: number;
 *   };
 *   wheel: { hub: Vec3; radius: number; rim: number; along: Point };
 *   speedometer: Point;
 *   speedometerZ: number;
 *   carpet: number;
 *   headliner: number;
 *   steering: Authored[];
 *   column: Authored;
 *   pads: { left: Authored; right: Authored };
 * }}
 */
const fit = JSON.parse(
  evaluateJsonnet(`
local s = import 'models/vehicles/classic_4x4.spec.libsonnet';
local driver = import 'models/vehicles/classic_4x4.driver.libsonnet';
local dash = import 'models/vehicles/classic_4x4.dash.libsonnet';
local k = import 'models/vehicles/kit.libsonnet';
local drawn = {
  [row.id]: std.parseJson(row.parts[0].params.pieces)
  for row in std.flattenArrays(std.objectValues(import 'models/vehicles/index.libsonnet'))
};
local sites = { [site.id]: site for site in (import 'models/vehicles/placements.libsonnet').classic_4x4.sites };
local placed(site) = [k.moved(p, sites[site].at) for p in drawn[sites[site].part]];
local piece(site, id) = [p for p in placed(site) if p.id == id][0];
driver + {
  wheel: { hub: dash.wheel.hub, radius: dash.wheel.radius, rim: dash.wheel.rim, along: dash.wheel.along },
  speedometer: dash.speedometer,
  speedometerZ: [p for p in placed('instruments') if p.id == 'face_speedometer'][0].origin[2],
  carpet: s.floor + 0.01,
  headliner: s.roof - 0.02,
  steering: placed('steering_wheel'),
  column: piece('dashboard', 'column'),
  pads: { left: piece('dashboard', 'clutch_pad'), right: piece('dashboard', 'brake_pad') },
}`),
);
assert.ok(
  fit.steering.some((piece) => piece.id.startsWith('rim_')),
  'the steering wheel draws its rim',
);

/**
 * The Euclidean distance from `p` to a polygon's outline in its plane, negative inside it.
 * @param {readonly Point[]} polygon
 * @param {Point} p
 */
function outline(polygon, [u, v]) {
  let inside = false;
  let nearest = Infinity;
  polygon.forEach(([bx, by], i) => {
    const [ax, ay] = /** @type {Point} */ (polygon.at(i - 1));
    if (ay > v !== by > v && u < ax + ((v - ay) / (by - ay)) * (bx - ax)) inside = !inside;
    const [dx, dy] = [bx - ax, by - ay];
    const t = Math.max(0, Math.min(1, ((u - ax) * dx + (v - ay) * dy) / (dx * dx + dy * dy)));
    nearest = Math.min(nearest, Math.hypot(u - ax - t * dx, v - ay - t * dy));
  });
  return inside ? -nearest : nearest;
}

/**
 * The Euclidean distance from `p` to a box or a prism along z, negative inside it.
 * @param {Authored} piece
 * @param {Vec3} p
 */
function distance(piece, p) {
  /** @type {[number, number][]} */
  const across =
    piece.kind === 'box'
      ? [
          [piece.min[0] - p[0], p[0] - piece.max[0]],
          [piece.min[1] - p[1], p[1] - piece.max[1]],
          [piece.min[2] - p[2], p[2] - piece.max[2]],
        ]
      : piece.kind === 'prism' && piece.axis === 'z'
        ? [
            [outline(/** @type {Point[]} */ (piece.profile), [p[0], p[1]]), -Infinity],
            [piece.start - p[2], p[2] - piece.end],
          ]
        : assert.fail(`piece ${piece.id} is neither a box nor a prism along z`);
  const gaps = across.map(([low, high]) => Math.max(low, high));
  const outside = gaps.filter((gap) => gap > 0);
  return outside.length > 0 ? Math.hypot(...outside) : Math.max(...gaps);
}

/**
 * The least distance from a limb, a segment of radius `radius` across the car at `z`, to any of `pieces`. It is sampled
 * along the segment, and a distance changes no faster than the point moves, so half the samples' spacing is taken off
 * to stay on the safe side of the true least distance.
 * @param {Point} from
 * @param {Point} to
 * @param {number} radius
 * @param {number} z
 * @param {readonly Authored[]} pieces
 */
function clearance(from, to, radius, z, pieces) {
  const steps = 200;
  let least = Infinity;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    /** @type {Vec3} */
    const p = [from[0] + t * (to[0] - from[0]), from[1] + t * (to[1] - from[1]), z];
    for (const piece of pieces) least = Math.min(least, distance(piece, p) - radius);
  }
  return least - Math.hypot(to[0] - from[0], to[1] - from[1]) / steps / 2;
}

const { doll, pose } = fit;
// Each leg's thigh and shin, either side of the driver's centre line.
const limbs = [-1, 1].flatMap((side) => {
  const leg = { side: side < 0 ? 'left' : 'right', z: fit.z + side * doll.hipOut };
  return [
    { name: `${leg.side} thigh`, from: pose.hip, to: pose.knee, radius: doll.thighDepth / 2, z: leg.z },
    { name: `${leg.side} shin`, from: pose.knee, to: pose.ankle, radius: doll.shinDepth / 2, z: leg.z },
  ];
});
// The room a knee keeps under the wheel and its column, so a seated driver's legs move without brushing them.
const KNEE_ROOM = 0.025;

test("the seated classic 4x4 driver's legs clear the wheel and its column", (t) => {
  for (const [what, pieces] of /** @type {const} */ ([
    ['wheel', fit.steering],
    ['column', [fit.column]],
  ])) {
    for (const limb of limbs) {
      const room = clearance(limb.from, limb.to, limb.radius, limb.z, pieces);
      t.diagnostic(`${limb.name} to the ${what}: ${(room * 1000).toFixed(0)} mm`);
      assert.ok(room >= KNEE_ROOM, `the ${limb.name} comes within ${(room * 1000).toFixed(0)} mm of the ${what}`);
    }
  }
});

test("the seated classic 4x4 driver's heels rest on the carpet and the balls of the feet on the clutch and brake", (t) => {
  assert.ok(Math.abs(pose.heel[1] - fit.carpet) < 1e-9, 'the heels are on the carpet');
  for (const [side, pad] of Object.entries(fit.pads)) {
    // The sole's point under the ball, `ballAlong` from the heel along the pitched sole, under its leg.
    /** @type {Vec3} */
    const sole = [
      pose.heel[0] + pose.ballAlong * Math.cos(pose.pitch),
      pose.heel[1] + pose.ballAlong * Math.sin(pose.pitch),
      fit.z + (side === 'left' ? -1 : 1) * doll.hipOut,
    ];
    const gap = distance(pad, sole);
    t.diagnostic(`${side} sole under the ball to the ${pad.id}: ${(gap * 1000).toFixed(1)} mm`);
    assert.ok(Math.abs(gap) < 1e-6, `the ${side} ball's sole stands ${gap} m off the ${pad.id}'s face`);
  }
});

test("the seated classic 4x4 driver's head clears the headliner and both hands reach the wheel's grips", (t) => {
  const headroom = fit.headliner - pose.crown;
  t.diagnostic(`headroom: ${(headroom * 1000).toFixed(0)} mm`);
  assert.ok(headroom >= 0.02, `the crown comes within ${(headroom * 1000).toFixed(0)} mm of the headliner`);
  const { hub, radius } = fit.wheel;
  for (const side of [-1, 1]) {
    const reach = Math.hypot(
      hub[0] - pose.shoulder[0],
      hub[1] - pose.shoulder[1],
      hub[2] + side * radius - (fit.z + side * doll.shoulderOut),
    );
    t.diagnostic(`${side < 0 ? 'left' : 'right'} grip reach: ${reach.toFixed(3)} m of ${doll.reach.toFixed(3)} m`);
    assert.ok(reach <= doll.reach, `the ${side < 0 ? 'left' : 'right'} grip stands ${reach} m from its shoulder`);
  }
});

test('the seated classic 4x4 driver sees the speedometer through the wheel', (t) => {
  /** @type {Vec3} */
  const eye = [pose.eye[0], pose.eye[1], fit.z];
  /** @type {Vec3} */
  const dial = [fit.speedometer[0], fit.speedometer[1], fit.speedometerZ];
  // Where the sight line crosses the wheel's plane, square to the column, must lie inside the rim.
  const { hub, radius, rim, along } = fit.wheel;
  const height = (/** @type {Vec3} */ p) => (p[0] - hub[0]) * along[0] + (p[1] - hub[1]) * along[1];
  const s = height(eye) / (height(eye) - height(dial));
  assert.ok(s > 0 && s < 1, 'the wheel stands between the eye and the speedometer');
  const crossing = Math.hypot(
    eye[0] + s * (dial[0] - eye[0]) - hub[0],
    eye[1] + s * (dial[1] - eye[1]) - hub[1],
    eye[2] + s * (dial[2] - eye[2]) - hub[2],
  );
  t.diagnostic(
    `sight line crosses the wheel ${(crossing * 1000).toFixed(0)} mm from the hub, inside ${((radius - rim) * 1000).toFixed(0)} mm`,
  );
  assert.ok(crossing < radius - rim, 'the sight line passes outside the rim');
  for (let i = 0; i <= 400; i++) {
    const t = i / 400;
    /** @type {Vec3} */
    const p = [eye[0] + t * (dial[0] - eye[0]), eye[1] + t * (dial[1] - eye[1]), eye[2] + t * (dial[2] - eye[2])];
    for (const piece of fit.steering) assert.ok(distance(piece, p) > 0, `the sight line meets ${piece.id}`);
  }
});
