import assert from 'node:assert/strict';
import { test } from 'node:test';
import { evaluateJsonnet } from '../jsonnet/index.mjs';
import { perAxis } from '../packages/construct/src/foundation/math.ts';
import {
  boundsOfPoints,
  clipPolygon,
  clippedExtrudedPolygonPolyhedron,
  distanceFieldConvex,
} from '../packages/construct/src/shapes/geometry.ts';
import { meshForSolid } from '../packages/construct/src/shapes/mesh.ts';
import { indicatedClock } from '../packages/motion/src/indication.ts';
import { posePoint } from '../packages/motion/src/motion.ts';
import { buildItem, itemMotion, loadCatalogue } from '../packages/thing-authoring-tool/src/catalogue.ts';
import { compound } from '../packages/thing-authoring-tool/src/families/compound.ts';
import { fillVoxels } from '../packages/thing-export/src/voxelize.ts';

/** @import { Authored } from './pieces.mjs' */
/** @import { ClipPlane } from '../packages/construct/src/shapes/solid.ts' */
/** @typedef {[number, number]} Point */
/** @import { Vec3 } from '../packages/construct/src/foundation/math.ts' */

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
 *   steeringSmooth: boolean;
 *   column: Authored;
 *   pads: { left: Authored; right: Authored };
 *   bonnet: Authored[];
 *   dashboard: Authored[];
 *   dials: Authored[];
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
  steeringSmooth: std.get(rows[sites.steering_wheel.part].parts[0], 'smooth', false),
  column: piece('dashboard', 'column'),
  pads: { left: piece('dashboard', 'clutch_pad'), right: piece('dashboard', 'brake_pad') },
  bonnet: placed('bonnet'),
  dashboard: placed('dashboard'),
  // The faces of the nacelle's two dials.
  dials: [piece('instruments', id) for id in ['face_speedometer', 'face_gauges']],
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

/**
 * The planes a piece is cut by, each keeping the side where dot(normal, p) <= offset.
 * @param {Authored} piece
 * @returns {ClipPlane[]}
 */
const clips = (piece) => (piece.kind === 'prism' ? /** @type {ClipPlane[]} */ (piece.clip ?? []) : []);

/** @type {WeakMap<Authored, { corners: readonly Vec3[]; low: Vec3; high: Vec3; field: (p: Vec3) => number }>} */
const cutSolids = new WeakMap();

/**
 * A z prism as the convex solid it draws once its planes cut it: its corners, the box round them and its distance field.
 * @param {Authored} piece
 */
function cutSolid(piece) {
  const known = cutSolids.get(piece);
  if (known) return known;
  if (piece.kind !== 'prism' || piece.axis !== 'z') return assert.fail(`piece ${piece.id} is not a z prism`);
  const shape = clippedExtrudedPolygonPolyhedron({
    id: piece.id,
    kind: 'extruded-polygon',
    axis: 'z',
    profile: /** @type {Point[]} */ (piece.profile),
    z: [piece.start, piece.end],
    clip: clips(piece),
  });
  if (!shape) return assert.fail(`piece ${piece.id} is cut away to nothing`);
  const [low, high] = boundsOfPoints(shape.vertices);
  const solid = { corners: shape.vertices, low, high, field: distanceFieldConvex(shape) };
  cutSolids.set(piece, solid);
  return solid;
}

/**
 * The Euclidean distance from `p` to a box or a prism along z, negative inside it. Where the box round a cut prism
 * already stands more than `cap` off, that is all it says, as the piece is then too far to matter to the caller.
 * @param {Authored} piece
 * @param {Vec3} p
 * @param {number} [cap]
 */
function distance(piece, p, cap = Infinity) {
  if (clips(piece).length > 0) {
    const { low, high, field } = cutSolid(piece);
    const off = Math.hypot(...perAxis((i) => Math.max(0, low[i] - p[i], p[i] - high[i])));
    // Strictly past `cap`, so a cap of nought still measures a point on the box, which may lie on the solid.
    return off > cap ? off : field(p);
  }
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
 * The corners of a box or of a z prism, which every point of it lies between.
 * @param {Authored} piece
 * @returns {readonly Vec3[]}
 */
function corners(piece) {
  if (piece.kind !== 'box') return cutSolid(piece).corners;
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
  // The wheel's pieces are what it draws and collides as only while it is drawn smooth; on the car's grain its slim
  // rim would round out to whole cells, nearer the legs than measured here.
  assert.ok(fit.steeringSmooth, 'the steering wheel is drawn smooth');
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
    return clips(piece)
      .reduce(
        (polygon, plane) => clipPolygon(polygon, plane),
        /** @type {Point[]} */ (piece.profile).map(([x, y]) => /** @type {Vec3} */ ([x, y, z])),
      )
      .map(([x, y]) => /** @type {Point} */ ([x, y]));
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

// Sample each dial's edge past the wheel at rest and the dash. This does not test the bezels or legibility.
test("the classic 4x4 wheel and dash leave the driver's sight lines to both dial edges clear on the straight", () => {
  /** @type {Vec3} */
  const eye = [pose.eye[0], pose.eye[1], fit.z];
  const pieces = [...steering.pieces, ...fit.dashboard];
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

// The fuel's needle is a part of its own, so its readings are posed from its motion and its scale, and its voxels
// turned with it, as a game draws it.
test('the classic 4x4 fuel needle stands on its marks, lifts off empty on a few litres and keeps a clear cell from the rest of its dial over sampled readings', (t) => {
  /** @type {{ row: any; instruments: any; turnedSides: number; facets: number; units: unknown; defaultMaterial: unknown }} */
  const source = JSON.parse(
    evaluateJsonnet(`
local settings = import 'models/item-settings.libsonnet';
local rows = { [row.id]: row for row in std.flattenArrays(std.objectValues(import 'models/vehicles/index.libsonnet')) };
settings { row: rows.classic_4x4_fuel_needle, instruments: rows.classic_4x4_instruments }`),
  );
  const { row, instruments } = source;
  const grain = row.voxelGrain;
  assert.equal(grain, instruments.voxelGrain, 'the needle is drawn on the grain of its dial');
  // Read in the vehicle's own frame, where the dial's pieces stand.
  const catalogue = loadCatalogue({
    units: source.units,
    facets: source.facets,
    defaultMaterial: source.defaultMaterial,
    items: [{ ...row, forward: '+z' }],
  });
  const item = /** @type {NonNullable<(typeof catalogue.items)[number]>} */ (catalogue.items[0]);
  const motion = itemMotion(item, catalogue, buildItem(item, catalogue, { voxelGrain: grain }), grain);
  assert.ok(motion, 'the needle moves');

  /** The (y, z) of each drawn cell of a row, by the kind its piece's id starts with. */
  const drawn = (/** @type {any} */ params) => {
    const solids = compound(params, source.turnedSides);
    const fill = fillVoxels(
      solids.map((solid) => meshForSolid(solid, 0, source.facets)),
      grain,
    );
    return [...fill.cells.keys()].map((key) => {
      const [, y, z] = fill.cells.voxelOf(key);
      return { id: solids[fill.cells.get(key) ?? -1]?.id ?? '', y, z };
    });
  };
  const dial = drawn(instruments.parts[0].params);
  const needle = drawn(row.parts[0].params).filter(({ id }) => id.startsWith('needle_'));
  assert.ok(needle.length > 0, 'the needle draws cells');

  /** @type {(Authored & { id: string })[]} */
  const pieces = JSON.parse(row.parts[0].params.pieces);
  const hub = pieces.find((piece) => piece.id === 'hub');
  const blade = pieces.find((piece) => piece.id === 'needle_fuel');
  if (hub?.kind !== 'turned' || !hub.origin || blade?.kind !== 'prism') return assert.fail('no hub and needle');
  const pivot = hub.origin;
  // The needle's tip is the middle of its two corners farthest from the pivot; an x prism's profile is (y, z).
  const [one, two] = /** @type {[Point, Point]} */ (
    /** @type {Point[]} */ (blade.profile)
      .toSorted((a, b) => Math.hypot(b[0] - pivot[1], b[1] - pivot[2]) - Math.hypot(a[0] - pivot[1], a[1] - pivot[2]))
      .slice(0, 2)
  );
  /** @type {Vec3} */
  const tip = [pivot[0], (one[0] + two[0]) / 2, (one[1] + two[1]) / 2];
  const reach = Math.hypot(tip[1] - pivot[1], tip[2] - pivot[2]);
  const bearing = (/** @type {number} */ y, /** @type {number} */ z) =>
    (Math.atan2(z - pivot[2], y - pivot[1]) * 180) / Math.PI;
  const at = (/** @type {number} */ value) => posePoint(motion, tip, indicatedClock(row.indicates, value));
  const outer = (/** @type {number} */ y, /** @type {number} */ z) =>
    Math.hypot(y - pivot[1], z - pivot[2]) > reach / 2;

  // The fuel's marks are those drawn on its half of the face, toward +z of the pivot, each one cell, from empty, the
  // farthest round from the top, up to full.
  const marks = dial
    .filter(({ id, z }) => id.startsWith('mark_gauges_') && z * grain > pivot[2])
    .map(({ y, z }) => bearing((y + 0.5) * grain, (z + 0.5) * grain))
    .toSorted((a, b) => b - a);
  const readings = /** @type {const} */ ([
    ['empty', 0],
    ['half', 0.5],
    ['full', 1],
  ]);
  assert.equal(marks.length, readings.length, 'the fuel has a mark each for empty, half and full');
  for (const [i, [reading, value]] of readings.entries()) {
    const [, y, z] = at(value);
    const off = Math.abs(/** @type {number} */ (marks[i]) - bearing(y, z));
    t.diagnostic(`${reading}: ${bearing(y, z).toFixed(1)} degrees from the top, ${off.toFixed(1)} off its mark`);
    // A mark stands in the cell its point falls in, so it may lie a few degrees off the point.
    assert.ok(off < 6, `the needle at ${reading} stands ${off.toFixed(1)} degrees off its mark`);
  }

  // A driver often runs on a few litres, a twentieth of a tank, which must not read as empty.
  const [, emptyY, emptyZ] = at(0);
  const [, lowY, lowZ] = at(0.05);
  const moved = Math.hypot(lowY - emptyY, lowZ - emptyZ);
  t.diagnostic(`a twentieth of a tank moves the tip ${(moved / grain).toFixed(1)} cells off empty`);
  assert.ok(moved >= grain, 'a twentieth of a tank moves the tip less than a cell off empty');

  // Each cell's corners, edges and middle, as offsets in cells; turned with the needle, they stand for its outline.
  const spots = [0, 0.5, 1].flatMap((u) => [0, 0.5, 1].map((v) => /** @type {Point} */ ([u, v])));
  const points = needle.flatMap(({ y, z }) =>
    spots.map(([u, v]) => /** @type {Vec3} */ ([pivot[0], (y + u) * grain, (z + v) * grain])),
  );
  assert.ok(!dial.some(({ id }) => id === 'needle_fuel'), 'the instruments draw no fuel needle of their own');
  // The two needles share their pivot, so they are held apart only where both stand half a reach out from it.
  const temperature = dial.filter(
    ({ id, y, z }) => id === 'needle_temperature' && outer((y + 0.5) * grain, (z + 0.5) * grain),
  );
  const bezel = dial.filter(({ id }) => id === 'bezel_gauges');
  assert.ok(temperature.length > 0 && bezel.length > 0, 'the dial draws its bezel and its temperature needle');
  const around = [...bezel, ...dial.filter(({ id }) => id.startsWith('mark_gauges_'))];
  const samples = 200;
  for (let i = 0; i <= samples; i++) {
    const value = i / samples;
    const clock = indicatedClock(row.indicates, value);
    for (const point of points) {
      const [, y, z] = posePoint(motion, point, clock);
      for (const cell of outer(y, z) ? [...around, ...temperature] : around) {
        const gap = Math.max(
          cell.y * grain - y,
          y - (cell.y + 1) * grain,
          cell.z * grain - z,
          z - (cell.z + 1) * grain,
        );
        assert.ok(gap >= grain - 1e-9, `at ${value} of a tank the fuel needle comes within a cell of ${cell.id}`);
      }
    }
  }
});

// A mark that touches a needle or a bezel, even corner to corner, merges with it into one blot on the lattice.
test('every classic 4x4 dial mark draws with a clear cell between it and each needle and bezel', () => {
  /** @type {{ params: Record<string, string>; grain: number; turnedSides: number; facets: number }} */
  const instruments = JSON.parse(
    evaluateJsonnet(`
local settings = import 'models/item-settings.libsonnet';
local rows = std.flattenArrays(std.objectValues(import 'models/vehicles/index.libsonnet'));
local row = [row for row in rows if row.id == 'classic_4x4_instruments'][0];
{ params: row.parts[0].params, grain: row.voxelGrain, turnedSides: settings.turnedSides, facets: settings.facets }`),
  );
  const solids = compound(instruments.params, instruments.turnedSides);
  // Filled on the lattice anchored at the part's origin, as the build fills it.
  const fill = fillVoxels(
    solids.map((solid) => meshForSolid(solid, 0, instruments.facets)),
    instruments.grain,
  );
  /** @type {Map<string, [number, number, number][]>} */
  const cells = new Map([
    ['mark', []],
    ['needle', []],
    ['bezel', []],
  ]);
  for (const key of fill.cells.keys()) {
    const source = fill.cells.get(key);
    const kind = source === undefined ? undefined : solids[source]?.id.split('_')[0];
    if (kind !== undefined) cells.get(kind)?.push([...fill.cells.voxelOf(key)]);
  }
  const marks = cells.get('mark') ?? [];
  assert.ok(marks.length > 0, 'the dials draw marks');
  for (const other of ['needle', 'bezel']) {
    for (const mark of marks) {
      for (const cell of cells.get(other) ?? []) {
        // Cells apart across the board, in its (up, across) plane; 1 is touching.
        const apart = Math.max(Math.abs(mark[1] - cell[1]), Math.abs(mark[2] - cell[2]));
        assert.ok(apart >= 2, `the mark's cell ${mark.join(',')} touches a ${other}'s cell ${cell.join(',')}`);
      }
    }
  }
});
