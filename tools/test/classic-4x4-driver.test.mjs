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
 *   steeringMotion: { kind: string; pins: string[]; turns: number };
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
local rows = { [row.id]: row for row in std.flattenArrays(std.objectValues(import 'models/vehicles/index.libsonnet')) };
local sites = { [site.id]: site for site in (import 'models/vehicles/placements.libsonnet').classic_4x4.sites };
local placed(site) = [k.moved(p, sites[site].at) for p in std.parseJson(rows[sites[site].part].parts[0].params.pieces)];
local piece(site, id) = [p for p in placed(site) if p.id == id][0];
driver + {
  wheel: { hub: dash.wheel.hub, radius: dash.wheel.radius, rim: dash.wheel.rim, along: dash.wheel.along },
  speedometer: dash.speedometer,
  speedometerZ: [p for p in placed('instruments') if p.id == 'face_speedometer'][0].origin[2],
  carpet: s.floor + 0.01,
  headliner: s.roof - 0.02,
  steering: placed('steering_wheel'),
  steeringMotion: rows[sites.steering_wheel.part].motion.stages[0],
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
 * to stay on the safe side of the true least distance. `frame` carries a point of the limb into the pieces' frame.
 * @param {Point} from
 * @param {Point} to
 * @param {number} radius
 * @param {number} z
 * @param {readonly Authored[]} pieces
 * @param {(p: Vec3) => Vec3} [frame]
 */
function clearance(from, to, radius, z, pieces, frame = (p) => p) {
  const steps = 200;
  let least = Infinity;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const p = frame([from[0] + t * (to[0] - from[0]), from[1] + t * (to[1] - from[1]), z]);
    for (const piece of pieces) least = Math.min(least, distance(piece, p) - radius);
  }
  return least - Math.hypot(to[0] - from[0], to[1] - from[1]) / steps / 2;
}

/**
 * @param {Vec3} a
 * @param {Vec3} b
 * @returns {Vec3}
 */
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/**
 * `p` turned `angle` radians right-handedly about the line through `on` along the unit vector `axis`.
 * @param {Vec3} p
 * @param {Vec3} on
 * @param {Vec3} axis
 * @param {number} angle
 * @returns {Vec3}
 */
function turnedAbout(p, on, axis, angle) {
  /** @type {Vec3} */
  const v = [p[0] - on[0], p[1] - on[1], p[2] - on[2]];
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  const along = (1 - c) * (axis[0] * v[0] + axis[1] * v[1] + axis[2] * v[2]);
  const side = cross(axis, v);
  return [
    on[0] + c * v[0] + s * side[0] + along * axis[0],
    on[1] + c * v[1] + s * side[1] + along * axis[1],
    on[2] + c * v[2] + s * side[2] + along * axis[2],
  ];
}

// The wheel turns on the pins its motion names, the line from its first pin to its last; the pins lie inside the boss,
// so the rim, boss and spokes are what a leg can meet.
const steering = (() => {
  const { kind, pins, turns } = fit.steeringMotion;
  assert.equal(kind, 'turn', 'the steering wheel turns');
  assert.ok(turns > 0, 'the steering wheel turns some way to each lock');
  const ends = pins.map((id) => {
    const pin = fit.steering.find((piece) => piece.id === id);
    return pin?.kind === 'turned'
      ? /** @type {Vec3} */ (pin.origin)
      : assert.fail(`the steering wheel has no pin ${id}`);
  });
  const [first, last] = [/** @type {Vec3} */ (ends.at(0)), /** @type {Vec3} */ (ends.at(-1))];
  const span = Math.hypot(last[0] - first[0], last[1] - first[1], last[2] - first[2]);
  /** @type {Vec3} */
  const axis = [(last[0] - first[0]) / span, (last[1] - first[1]) / span, (last[2] - first[2]) / span];
  return { on: first, axis, turns, pieces: fit.steering.filter((piece) => !pins.includes(piece.id)) };
})();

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

test('the classic 4x4 steering wheel turns about its column, through its hub', () => {
  const { hub, along } = fit.wheel;
  // The turning line may run either way along the column, so it is held parallel to it rather than equal.
  const across = Math.hypot(...cross(steering.axis, [along[0], along[1], 0]));
  assert.ok(across < 1e-9, `the wheel turns about ${steering.axis}, not along the column`);
  const off = turnedAbout(hub, steering.on, steering.axis, Math.PI / 2);
  assert.ok(
    Math.hypot(off[0] - hub[0], off[1] - hub[1], off[2] - hub[2]) < 1e-9,
    'the hub stands off the turning line',
  );
});

test("the seated classic 4x4 driver's legs clear the wheel at every angle it turns to, and its column", (t) => {
  // A wheel stands the same a whole turn on, so locks past half a turn either way reach every angle it has.
  const span = Math.min(steering.turns, 0.5) * 2 * Math.PI;
  const samples = Math.ceil((span * 180) / Math.PI);
  // A point of the wheel moves at most its reach from the turning line times the angle between two samples, so half that
  // is taken off, as along the limb.
  const { on, axis } = steering;
  const reach = Math.max(
    ...steering.pieces.flatMap((piece) => {
      if (piece.kind !== 'box') return assert.fail(`the wheel's ${piece.id} is not a box`);
      const [min, max] = [piece.min, piece.max];
      return [min[0], max[0]].flatMap((x) =>
        [min[1], max[1]].flatMap((y) =>
          [min[2], max[2]].map((z) => Math.hypot(...cross(axis, [x - on[0], y - on[1], z - on[2]]))),
        ),
      );
    }),
  );
  const between = (reach * span) / samples / 2;
  for (const limb of limbs) {
    let least = { room: Infinity, angle: 0 };
    for (let i = -samples; i <= samples; i++) {
      const angle = (span * i) / samples;
      // The leg meets the wheel turned `angle` where it meets the wheel at rest with the leg turned back by `angle`.
      const back = (/** @type {Vec3} */ p) => turnedAbout(p, on, axis, -angle);
      const room = clearance(limb.from, limb.to, limb.radius, limb.z, steering.pieces, back) - between;
      if (room < least.room) least = { room, angle };
    }
    assert.ok(Number.isFinite(least.room), `the ${limb.name} was not measured against the turning wheel`);
    const degrees = ((least.angle * 180) / Math.PI).toFixed(0);
    t.diagnostic(`${limb.name} to the wheel: ${(least.room * 1000).toFixed(0)} mm, least at ${degrees} degrees`);
    assert.ok(
      least.room >= KNEE_ROOM,
      `the ${limb.name} comes within ${(least.room * 1000).toFixed(0)} mm of the wheel turned ${degrees} degrees`,
    );
  }
  for (const limb of limbs) {
    const room = clearance(limb.from, limb.to, limb.radius, limb.z, [fit.column]);
    t.diagnostic(`${limb.name} to the column: ${(room * 1000).toFixed(0)} mm`);
    assert.ok(room >= KNEE_ROOM, `the ${limb.name} comes within ${(room * 1000).toFixed(0)} mm of the column`);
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

// The speedometer is read on the straight, so the sight line is held clear of the wheel at rest; turned, a spoke may
// cross it, as on the real car.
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
    for (const piece of steering.pieces) assert.ok(distance(piece, p) > 0, `the sight line meets ${piece.id}`);
  }
});
