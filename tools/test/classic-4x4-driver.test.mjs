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
 *   bonnet: Authored[];
 *   dashboard: Authored[];
 *   dials: Authored[];
 *   cowls: Authored[];
 *   grain: number;
 *   seatBack: {
 *     pieces: Authored[];
 *     tip: [{ kind: string; pins: string[]; toward: string; open: number }];
 *     slide: [{ kind: string; toward: string; travel: number }];
 *   };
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
// The driver's seat back, the twin on the driver's side, which rides its seat's cushion.
local back = [site for site in std.objectValues(sites) if std.startsWith(site.id, 'front_seat_back_') && site.at[2] == driver.z][0];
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
  bonnet: placed('bonnet'),
  dashboard: placed('dashboard'),
  // The faces of the nacelle's two dials.
  dials: [piece('instruments', id) for id in ['face_speedometer', 'face_gauges']],
  // The cowls standing out over them.
  cowls: [p for p in placed('instruments') if std.startsWith(p.id, 'cowl_')],
  grain: k.grain,
  seatBack: { pieces: placed(back.id), tip: rows[back.part].motion.stages, slide: rows[sites[back.rides].part].motion.stages },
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

/** @typedef {{ normal: Vec3; offset: number }} Plane */

/**
 * The planes a piece is cut by, each keeping the side where dot(normal, p) <= offset.
 * @param {Authored} piece
 * @returns {Plane[]}
 */
const clips = (piece) => (piece.kind === 'prism' ? /** @type {Plane[]} */ (piece.clip ?? []) : []);

/**
 * How far `p` stands outside a plane, negative inside it.
 * @param {Plane} plane
 * @param {Vec3} p
 */
const beyond = ({ normal, offset }, p) =>
  (normal[0] * p[0] + normal[1] * p[1] + normal[2] * p[2] - offset) / Math.hypot(...normal);

/**
 * The Euclidean distance from `p` to a box or a prism along z or x, negative inside it. Where it is at least `cap`, a cut
 * prism may give any figure from `cap` up to it, as it is then too far to matter to the caller.
 * @param {Authored} piece
 * @param {Vec3} p
 * @param {number} [cap]
 */
function distance(piece, p, cap = Infinity) {
  if (clips(piece).length > 0) return cutDistance(polytope(piece), p, cap);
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
        : piece.kind === 'prism' && piece.axis === 'x'
          ? [
              [outline(/** @type {Point[]} */ (piece.profile), [p[1], p[2]]), -Infinity],
              [piece.start - p[0], p[0] - piece.end],
            ]
          : assert.fail(`piece ${piece.id} is neither a box nor a prism along z or x`);
  const gaps = across.map(([low, high]) => Math.max(low, high));
  const outside = gaps.filter((gap) => gap > 0);
  return outside.length > 0 ? Math.hypot(...outside) : Math.max(...gaps);
}

/** @typedef {{ planes: Plane[]; corners: Vec3[]; edges: [Vec3, Vec3][]; centre: Vec3; reach: number }} Polytope */

/** @type {WeakMap<Authored, Polytope>} */
const polytopes = new WeakMap();

/**
 * A z prism as the convex solid its profile, its ends and the planes cutting it bound: its corners, where three of
 * those planes meet inside all the rest, its edges, between two corners on the same two planes, and the sphere about
 * its corners' middle that holds them all.
 * @param {Authored} piece
 * @returns {Polytope}
 */
function polytope(piece) {
  const known = polytopes.get(piece);
  if (known) return known;
  if (piece.kind !== 'prism' || piece.axis !== 'z') return assert.fail(`piece ${piece.id} is not a z prism`);
  const profile = /** @type {Point[]} */ (piece.profile);
  // Each profile edge's plane faces out of the profile, whichever way round it runs.
  const turning = profile.reduce((sum, [bx, by], i) => {
    const [ax, ay] = /** @type {Point} */ (profile.at(i - 1));
    return sum + ax * by - bx * ay;
  }, 0);
  /** @type {Plane[]} */
  const planes = [
    ...profile.map(([bx, by], i) => {
      const [ax, ay] = /** @type {Point} */ (profile.at(i - 1));
      /** @type {Vec3} */
      const normal = turning > 0 ? [by - ay, ax - bx, 0] : [ay - by, bx - ax, 0];
      return { normal, offset: normal[0] * ax + normal[1] * ay };
    }),
    { normal: [0, 0, -1], offset: -piece.start },
    { normal: [0, 0, 1], offset: piece.end },
    ...clips(piece),
  ];
  /** @type {{ at: Vec3; on: Set<number> }[]} */
  const found = [];
  planes.forEach((a, i) => {
    planes.slice(i + 1).forEach((b, j) => {
      planes.slice(i + j + 2).forEach((c, k) => {
        const bc = cross(b.normal, c.normal);
        const det = dot(a.normal, bc);
        if (Math.abs(det) < 1e-12) return;
        const at = times(
          plus(
            plus(times(bc, a.offset), times(cross(c.normal, a.normal), b.offset)),
            times(cross(a.normal, b.normal), c.offset),
          ),
          1 / det,
        );
        if (planes.some((plane) => beyond(plane, at) > 1e-9)) return;
        // Where more than three planes meet, each three of them find the same corner.
        const same = found.find((corner) => Math.hypot(...minus(corner.at, at)) < 1e-9);
        const on = [i, i + j + 1, i + j + k + 2];
        if (same) for (const plane of on) same.on.add(plane);
        else found.push({ at, on: new Set(on) });
      });
    });
  });
  const corners = found.map(({ at }) => at);
  /** @type {[Vec3, Vec3][]} */
  const edges = found.flatMap((a, i) =>
    found
      .slice(i + 1)
      .filter((b) => [...a.on].filter((plane) => b.on.has(plane)).length >= 2)
      .map((b) => /** @type {[Vec3, Vec3]} */ ([a.at, b.at])),
  );
  const centre = times(
    corners.reduce((sum, corner) => plus(sum, corner), [0, 0, 0]),
    1 / corners.length,
  );
  const reach = Math.max(...corners.map((corner) => Math.hypot(...minus(corner, centre))));
  const solid = { planes, corners, edges, centre, reach };
  polytopes.set(piece, solid);
  return solid;
}

/**
 * The Euclidean distance from `p` to a convex solid, negative inside it: inside, how near the nearest face is; outside,
 * the nearest of the faces `p` stands square over and of the edges. Where the sphere about the solid already keeps `p`
 * `cap` off, that is all it says.
 * @param {Polytope} solid
 * @param {Vec3} p
 * @param {number} cap
 */
function cutDistance({ planes, edges, centre, reach }, p, cap) {
  const far = Math.hypot(...minus(p, centre)) - reach;
  if (far >= cap) return far;
  const over = planes.map((plane) => ({ plane, gap: beyond(plane, p) }));
  const deepest = Math.max(...over.map(({ gap }) => gap));
  if (deepest <= 0) return deepest;
  let least = Infinity;
  for (const { plane, gap } of over) {
    if (gap <= 0) continue;
    const foot = minus(p, times(plane.normal, gap / Math.hypot(...plane.normal)));
    if (planes.every((other) => other === plane || beyond(other, foot) <= 1e-9)) least = Math.min(least, gap);
  }
  for (const [a, b] of edges) {
    const d = minus(b, a);
    const t = Math.max(0, Math.min(1, dot(minus(p, a), d) / dot(d, d)));
    least = Math.min(least, Math.hypot(...minus(minus(p, a), times(d, t))));
  }
  return least;
}

/**
 * The corners of a box or of a z prism, which every point of it lies between.
 * @param {Authored} piece
 * @returns {Vec3[]}
 */
function corners(piece) {
  if (piece.kind !== 'box') return polytope(piece).corners;
  const [min, max] = [piece.min, piece.max];
  return [min[0], max[0]].flatMap((x) =>
    [min[1], max[1]].flatMap((y) => [min[2], max[2]].map((z) => /** @type {Vec3} */ ([x, y, z]))),
  );
}

/**
 * Points in the car's side view, (x, y), whose outline holds all of `piece` seen from the side: a box's corners, a z
 * prism's profile, or the square round a pin turned along z.
 * @param {Authored} piece
 * @returns {Point[]}
 */
function sideCorners(piece) {
  if (piece.kind === 'box')
    return [
      [piece.min[0], piece.min[1]],
      [piece.min[0], piece.max[1]],
      [piece.max[0], piece.min[1]],
      [piece.max[0], piece.max[1]],
    ];
  if (piece.kind === 'prism' && piece.axis === 'z') return /** @type {Point[]} */ (piece.profile);
  if (piece.kind === 'turned' && piece.axis === 'z' && piece.origin) {
    const [x, y] = piece.origin;
    const r = Math.max(.../** @type {Point[]} */ (piece.profile).map(([, radius]) => radius));
    return [
      [x - r, y - r],
      [x - r, y + r],
      [x + r, y - r],
      [x + r, y + r],
    ];
  }
  return assert.fail(`piece ${piece.id} is neither a box nor a prism or pin along z`);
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
    for (const piece of pieces) least = Math.min(least, distance(piece, p, least + radius) - radius);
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
 * @param {Vec3} a
 * @param {Vec3} b
 */
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/**
 * @param {Vec3} a
 * @param {Vec3} b
 * @returns {Vec3}
 */
const plus = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
/**
 * @param {Vec3} a
 * @param {Vec3} b
 * @returns {Vec3}
 */
const minus = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
/**
 * @param {Vec3} a
 * @param {number} k
 * @returns {Vec3}
 */
const times = (a, k) => [a[0] * k, a[1] * k, a[2] * k];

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
  const pieces = fit.steering.filter((piece) => !pins.includes(piece.id));
  // Every point of a convex piece lies between its corners, so the corners bound how far the turning wheel reaches.
  return { on: first, axis, turns, pieces, corners: pieces.flatMap(corners) };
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
// The room the tipping seat back keeps from the wheel: a cell of the car's voxel grain, so the gap is not left to the
// export's rounding of each part to its cells.
const SEAT_BACK_ROOM = fit.grain;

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
    ...steering.corners.map(([x, y, z]) => Math.hypot(...cross(axis, [x - on[0], y - on[1], z - on[2]]))),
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

// For the way into the rear the driver's seat back tips forward while its cushion slides forward, and the wheel may stand
// turned anywhere meanwhile; nothing ties one motion to another, so every tip goes with every slide and every turn. A
// plane square to the side view with all the back can reach on one side and all the wheel can reach on the other keeps
// them apart however the motions combine. Along the plane's normal each bound is the farthest a corner gets through its
// whole motion, worked out rather than sampled, so only the planes tried are sampled, and any one that separates is
// proof.
test("the classic 4x4 driver's seat back clears the wheel however far it tips and slides and the wheel turns", (t) => {
  const { pieces, tip: tips, slide: slides } = fit.seatBack;
  assert.equal(tips.length, 1, 'the seat back moves in one stage');
  assert.equal(slides.length, 1, 'the seat moves in one stage');
  const [tip, slide] = [tips[0], slides[0]];
  // The car's fore is +x, and the back's hinge pins lie along z, so it tips in the side view.
  assert.ok(tip.kind === 'hinge' && tip.toward === 'fore', 'the seat back tips forward');
  assert.ok(slide.kind === 'slide' && slide.toward === 'fore', 'the seat slides forward');
  // Clearing the wheel by shortening either motion would narrow the way into the rear.
  assert.ok(slide.travel >= 0.1, 'rear entry needs the full 100 mm slide');
  assert.ok(tip.open >= 26, 'rear entry needs at least 26 degrees of tip');
  const pins = pieces.filter((piece) => tip.pins.includes(piece.id));
  assert.equal(pins.length, tip.pins.length, 'the seat back draws its hinge pins');
  const ends = pins.map((pin) =>
    pin.kind === 'turned' && pin.axis === 'z' && pin.origin
      ? pin.origin
      : assert.fail(`the seat back's ${pin.id} is not a pin along z`),
  );
  const hinge = /** @type {Vec3} */ (ends[0]);
  assert.ok(
    ends.every((end) => end[0] === hinge[0] && end[1] === hinge[1]),
    'the seat back hinges about a line across the car',
  );
  // Each corner of the back's side view as its distance and bearing from the hinge; tipping turns it clockwise.
  const arms = pieces.flatMap(sideCorners).map(([x, y]) => ({
    r: Math.hypot(x - hinge[0], y - hinge[1]),
    bearing: Math.atan2(y - hinge[1], x - hinge[0]),
  }));
  const open = (tip.open * Math.PI) / 180;
  const { on, axis } = steering;
  let best = { gap: -Infinity, normal: 0 };
  for (let i = 0; i < 1440; i++) {
    const normal = (2 * Math.PI * i) / 1440;
    /** @type {Vec3} */
    const d = [Math.cos(normal), Math.sin(normal), 0];
    // A corner swept clockwise from `bearing` reaches farthest along `d` where it points along it if it passes there,
    // otherwise at one end of its sweep; the slide adds the most at whichever end moves along `d`.
    const back =
      d[0] * hinge[0] +
      d[1] * hinge[1] +
      Math.max(0, d[0] * slide.travel) +
      Math.max(
        ...arms.map(({ r, bearing }) => {
          const off = bearing - normal - 2 * Math.PI * Math.floor((bearing - normal) / (2 * Math.PI));
          return off <= open ? r : r * Math.max(Math.cos(off), Math.cos(off - open));
        }),
      );
    // A wheel corner turning a full turn keeps its offset along the axis and its distance out from it, so its least
    // reach along `d` takes all that distance against the part of `d` square to the axis.
    const square = Math.hypot(...cross(axis, d));
    const wheel = Math.min(
      ...steering.corners.map((corner) => {
        /** @type {Vec3} */
        const v = [corner[0] - on[0], corner[1] - on[1], corner[2] - on[2]];
        const along = v[0] * axis[0] + v[1] * axis[1] + v[2] * axis[2];
        return (
          d[0] * on[0] +
          d[1] * on[1] +
          along * (d[0] * axis[0] + d[1] * axis[1]) -
          Math.hypot(...cross(axis, v)) * square
        );
      }),
    );
    if (wheel - back > best.gap) best = { gap: wheel - back, normal };
  }
  const degrees = ((best.normal * 180) / Math.PI).toFixed(2);
  t.diagnostic(`seat back to the wheel: ${(best.gap * 1000).toFixed(1)} mm across a plane facing ${degrees} degrees`);
  assert.ok(
    best.gap >= SEAT_BACK_ROOM,
    `no plane keeps the seat back ${(SEAT_BACK_ROOM * 1000).toFixed(0)} mm from the turning wheel; the best leaves ${(best.gap * 1000).toFixed(1)} mm`,
  );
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
  const met = blocking(eye, dial, steering.pieces);
  assert.equal(met, undefined, `the sight line meets ${met?.id}`);
});

/**
 * The first of `pieces` the sight line from `eye` to `target` meets, sampled along it.
 * @param {Vec3} eye
 * @param {Vec3} target
 * @param {readonly Authored[]} pieces
 */
function blocking(eye, target, pieces) {
  const steps = 400;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    /** @type {Vec3} */
    const p = [eye[0] + t * (target[0] - eye[0]), eye[1] + t * (target[1] - eye[1]), eye[2] + t * (target[2] - eye[2])];
    const met = pieces.find((piece) => distance(piece, p, 0) <= 0);
    if (met) return met;
  }
  return undefined;
}

/**
 * The outline of `piece` in the (x, y) plane across the car at `z`, as its corners; none where it does not reach `z`.
 * A turned piece is a pin or a shaft inside the parts round it, so it has none either. A prism along y is a convex
 * level plate, its profile in (z, x); a prism along z cut by planes keeps what of its profile they keep at `z`.
 * @param {Authored} piece
 * @param {number} z
 * @returns {Point[]}
 */
function section(piece, z) {
  if (piece.kind === 'turned') return [];
  if (piece.kind === 'prism' && piece.axis === 'y') {
    const profile = /** @type {Point[]} */ (piece.profile);
    const xs = profile.flatMap(([bz, bx], i) => {
      const [az, ax] = /** @type {Point} */ (profile.at(i - 1));
      if (az === bz) return az === z ? [ax, bx] : [];
      const t = (z - az) / (bz - az);
      return t >= 0 && t <= 1 ? [ax + t * (bx - ax)] : [];
    });
    return xs.flatMap((x) => [
      [x, piece.start],
      [x, piece.end],
    ]);
  }
  if (piece.kind === 'box')
    return piece.min[2] <= z && z <= piece.max[2]
      ? [
          [piece.min[0], piece.min[1]],
          [piece.min[0], piece.max[1]],
          [piece.max[0], piece.min[1]],
          [piece.max[0], piece.max[1]],
        ]
      : [];
  if (piece.kind === 'prism' && piece.axis === 'z') {
    if (z < piece.start || z > piece.end) return [];
    // Each plane cutting the prism cuts its profile at `z` along a line, keeping the side the plane keeps.
    return clips(piece).reduce(
      (polygon, { normal, offset }) => {
        const over = (/** @type {Point} */ [x, y]) => normal[0] * x + normal[1] * y + normal[2] * z - offset;
        return polygon.flatMap((b, i) => {
          const a = /** @type {Point} */ (polygon.at(i - 1));
          const [oa, ob] = [over(a), over(b)];
          /** @type {Point[]} */
          const kept =
            oa * ob < 0 ? [[a[0] + (oa / (oa - ob)) * (b[0] - a[0]), a[1] + (oa / (oa - ob)) * (b[1] - a[1])]] : [];
          return ob <= 0 ? [...kept, b] : kept;
        });
      },
      /** @type {Point[]} */ (piece.profile),
    );
  }
  return assert.fail(`piece ${piece.id} is neither a box, a prism along z nor turned`);
}

// Straight ahead, the seated eye's view of the road ends at the bonnet. The wheel at rest and the dash, which stand
// nearer, must stay under that line, so neither hides road the bonnet does not.
test('the seated classic 4x4 driver sees over the wheel and the dash as far down the road as over the bonnet', (t) => {
  const [ex, ey] = pose.eye;
  // The steepest rise from the eye to any point of `pieces` ahead of it, in the driver's upright plane.
  const rise = (/** @type {readonly Authored[]} */ pieces) =>
    Math.max(
      ...pieces.flatMap((piece) =>
        section(piece, fit.z)
          .filter(([x]) => x > ex)
          .map(([x, y]) => (y - ey) / (x - ex)),
      ),
    );
  const bonnet = rise(fit.bonnet);
  assert.ok(Number.isFinite(bonnet), "the bonnet does not reach the driver's plane");
  const degrees = (/** @type {number} */ slope) => ((Math.atan(slope) * 180) / Math.PI).toFixed(1);
  for (const [name, pieces] of /** @type {const} */ ([
    ['wheel', steering.pieces],
    ['dash', fit.dashboard],
  ])) {
    const top = rise(pieces);
    t.diagnostic(`${name}'s top ${degrees(top)} degrees, the bonnet's ${degrees(bonnet)} degrees from the eye`);
    assert.ok(top <= bonnet, `the ${name} stands over the eye's line over the bonnet`);
  }
});

// Sample each dial's edge past the wheel at rest, the dash and the dials' cowls. This does not test the bezels or
// legibility.
test("the classic 4x4 wheel, dash and cowls leave the driver's sight lines to both dial edges clear on the straight", () => {
  /** @type {Vec3} */
  const eye = [pose.eye[0], pose.eye[1], fit.z];
  const pieces = [...steering.pieces, ...fit.dashboard, ...fit.cowls];
  for (const face of fit.dials) {
    if (face.kind !== 'turned' || face.axis !== 'x') return assert.fail(`the dial ${face.id} is not turned along x`);
    assert.ok(face.origin, `the dial ${face.id} has no origin`);
    const profile = /** @type {Point[]} */ (face.profile);
    const front = Math.min(...profile.map(([x]) => x)) + face.origin[0];
    const radius = Math.max(...profile.map(([, r]) => r));
    for (let i = 0; i < 72; i++) {
      const angle = (2 * Math.PI * i) / 72;
      /** @type {Vec3} */
      const edge = [front, face.origin[1] + radius * Math.cos(angle), face.origin[2] + radius * Math.sin(angle)];
      const met = blocking(eye, edge, pieces);
      assert.equal(met, undefined, `${met?.id} hides the ${face.id}'s edge at ${(angle * 180) / Math.PI} degrees`);
    }
  }
});
