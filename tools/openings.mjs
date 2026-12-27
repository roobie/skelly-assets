// Vehicle openings: the doorways and hatches a part declares as clear volumes, and the proof, on the baked collision a
// game loads, that each is shut by its closure, clear when that is open and free of everything else. A closure is one
// part or several coupled parts on one clock. The rules, the poses a game saves and why there is no tolerance are in
// docs/decisions/0028-vehicle-openings.md.
/** @import { Vec3 } from './packages/construct/src/foundation/math.ts' */
/** @import { Motion } from './packages/motion/src/motion.ts' */
/** @import { Box } from './dress.mjs' */
/** @import { ModelSite, Placements } from './placements.mjs' */
/** @import { Pose } from '../site/motionPose.mjs' */
import { compose, MODEL_LATERAL, motionAtSite, motionLayers, poseAt } from '../site/motionPose.mjs';
import { perAxis } from './packages/construct/src/foundation/math.ts';
import { thingEntry } from './stowage.mjs';

// The depths behind a filler's face, in metres, at which its part must have collision: the cap just under the face, and
// what the cap stands on just past the one grain it is proud.
const UNDER = /** @type {const} */ ([0, 0.01]);
const BEHIND = /** @type {const} */ ([0.035, 0.045]);
// The share of a filler's round face that must have the part behind it: a cap held by one edge reads as floating.
const BACKED = 0.9;
// The one allowance: float error, far above what a stored coordinate carries and far below a voxel. Nothing here is
// forgiven beyond it, since a game tests the same collision with none.
const SLACK = 1e-6;
// A part of a doorway left open that is smaller than this in area is float dust of the polygon cuts, not a gap.
const GAP_AREA = SLACK * SLACK;

/**
 * What a model's sidecar holds that the check reads.
 * @typedef {object} Entry
 * @property {Readonly<Record<string, { collision?: readonly Box[]; collisionPieces?: readonly Piece[] }>> | undefined} [parts]
 * @property {readonly Opening[] | undefined} [openings]
 * @property {readonly Filler[] | undefined} [fillers]
 * @property {{ slots?: readonly { frame: Frame; envelope?: Box }[] } | undefined} [stowage]
 * @property {Motion | undefined} [motion]
 */
/** @typedef {{ position: Vec3; normal: Vec3; up: Vec3 }} Frame */
/** @typedef {{ id: string; frame: Frame; envelope: Box; exit?: Vec3 | undefined }} Opening */
/** @typedef {{ id: string; frame: Frame; envelope: Box }} Filler */
/** @typedef {{ vertices: readonly Vec3[]; faces: readonly (readonly number[])[] }} Piece a baked convex collision piece */
/**
 * What a convex solid is made of apart from where it stands: the faces that bound it, as indices of its points, and the
 * edges between them, each once.
 * @typedef {{ faces: readonly (readonly number[])[]; edges: readonly (readonly [number, number])[] }} Shape
 */
/** @typedef {{ shape: Shape; points: readonly Vec3[] }} Convex a convex solid standing somewhere: its shape and its points */
/** @typedef {readonly [number, number]} Point2 */

/**
 * What the placements need of the built models to bind openings: `ports`, the ids of the opening ports each placed part
 * holds, `moving`, the placed parts that carry a motion and so can shut one, and `fillers`, the ids of the filler ports.
 * @typedef {object} LoadedOpenings
 * @property {ReadonlyMap<string, readonly string[]>} ports
 * @property {ReadonlySet<string>} moving
 * @property {ReadonlyMap<string, readonly string[]>} fillers
 */

/**
 * The model entry of every part the vehicles place, from the built tree.
 * @param {string} out
 * @param {readonly { id: string; pack: string }[]} models
 * @param {Placements | Readonly<Record<string, { sites?: readonly { part: string }[] }>>} vehicles
 * @returns {Map<string, Entry>}
 */
export function readEntries(out, models, vehicles) {
  const packOf = new Map(models.map((model) => [model.id, model.pack]));
  const parts = new Set(Object.values(vehicles).flatMap(({ sites }) => (sites ?? []).map((site) => site?.part)));
  /** @type {Map<string, Entry>} */
  const entries = new Map();
  for (const part of parts) {
    const pack = packOf.get(part);
    const entry = pack === undefined ? undefined : thingEntry(out, pack, part);
    if (entry !== undefined) entries.set(part, entry);
  }
  return entries;
}

/**
 * The opening ports and the moving parts of the placed models, for the placements check that binds them.
 * @param {ReadonlyMap<string, Entry>} entries
 * @returns {LoadedOpenings}
 */
export const loadOpenings = (entries) => ({
  ports: new Map(
    [...entries].flatMap(([part, { openings }]) => (openings ? [[part, openings.map(({ id }) => id)]] : [])),
  ),
  moving: new Set([...entries].filter(([, { motion }]) => motion !== undefined).map(([part]) => part)),
  fillers: new Map(
    [...entries].flatMap(([part, { fillers }]) => (fillers ? [[part, fillers.map(({ id }) => id)]] : [])),
  ),
});

// ---- geometry ----

/** @param {Vec3} a @param {Vec3} b @returns {Vec3} */
const minus = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
/** @param {Vec3} a @param {Vec3} b */
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** @param {Vec3} a @param {Vec3} b @returns {Vec3} */
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** @param {Vec3} a */
const length = (a) => Math.hypot(a[0], a[1], a[2]);

/** @param {Vec3} a @returns {Vec3} */
const unit = (a) => [a[0] / length(a), a[1] / length(a), a[2] / length(a)];
/**
 * @param {Pose} m
 * @param {Vec3} p
 * @returns {Vec3}
 */
const turn = (m, p) => [
  m[0] * p[0] + m[1] * p[1] + m[2] * p[2],
  m[3] * p[0] + m[4] * p[1] + m[5] * p[2],
  m[6] * p[0] + m[7] * p[1] + m[8] * p[2],
];
/**
 * @param {Pose} m
 * @param {Vec3} p
 * @returns {Vec3}
 */
const place = (m, p) => {
  const [x, y, z] = turn(m, p);
  return [x + m[9], y + m[10], z + m[11]];
};

/**
 * The shape of a convex solid whose faces are known: its edges are the sides its faces share, each once.
 * @param {readonly (readonly number[])[]} faces
 * @returns {Shape}
 */
function shapeOf(faces) {
  /** @type {Map<string, readonly [number, number]>} */
  const edges = new Map();
  for (const face of faces)
    face.forEach((from, i) => {
      const to = /** @type {number} */ (face[(i + 1) % face.length]);
      const edge = /** @type {const} */ ([Math.min(from, to), Math.max(from, to)]);
      edges.set(`${edge[0]}-${edge[1]}`, edge);
    });
  return { faces, edges: [...edges.values()] };
}

/** A box's shape, its corners numbered with bit i of the index choosing max over min on axis i. */
const BOX = shapeOf([
  [0, 1, 3, 2],
  [4, 5, 7, 6],
  [0, 1, 5, 4],
  [2, 3, 7, 6],
  [0, 2, 6, 4],
  [1, 3, 7, 5],
]);

/**
 * @param {Box} box
 * @returns {Convex}
 */
const convexOfBox = ({ min, max }) => ({
  shape: BOX,
  points: [0, 1, 2, 3, 4, 5, 6, 7].map(
    (i) => /** @type {Vec3} */ ([i & 1 ? max[0] : min[0], i & 2 ? max[1] : min[1], i & 4 ? max[2] : min[2]]),
  ),
});

/**
 * @param {Piece} piece
 * @returns {Convex}
 */
const convexOfPiece = ({ vertices, faces }) => ({ shape: shapeOf(faces), points: vertices });

/**
 * A face's normal in its points' own frame, by the winding of the face: Newell's sum, which holds for any planar
 * polygon. A face without area gives the zero vector.
 * @param {readonly Vec3[]} points
 * @param {readonly number[]} face
 * @returns {Vec3}
 */
function newell(points, face) {
  /** @type {Vec3} */
  let sum = [0, 0, 0];
  face.forEach((from, i) => {
    const p = /** @type {Vec3} */ (points[from]);
    const q = /** @type {Vec3} */ (points[/** @type {number} */ (face[(i + 1) % face.length])]);
    sum = [
      sum[0] + (p[1] - q[1]) * (p[2] + q[2]),
      sum[1] + (p[2] - q[2]) * (p[0] + q[0]),
      sum[2] + (p[0] - q[0]) * (p[1] + q[1]),
    ];
  });
  return sum;
}

/**
 * The directions a convex solid's faces face, each face's normal in the points' own frame. Faces without area, which
 * name no direction, are left out.
 * @param {Convex} solid
 * @returns {Vec3[]}
 */
function faceNormals({ shape, points }) {
  return shape.faces.flatMap((face) => {
    const sum = newell(points, face);
    return length(sum) > 0 ? [unit(sum)] : [];
  });
}

/**
 * The height at which a ray going straight down at (x, z) from height `from` first meets a convex solid, `from` itself
 * where it starts inside one, or nothing where it misses it.
 * @param {Convex} solid in the model frame
 * @param {number} x
 * @param {number} z
 * @param {number} from
 * @returns {number | undefined}
 */
function topAt({ shape, points }, x, z, from) {
  const middle = perAxis((i) => points.reduce((sum, p) => sum + p[i], 0) / points.length);
  let [low, high] = [-Infinity, from];
  for (const face of shape.faces) {
    const sum = newell(points, face);
    if (length(sum) === 0) continue;
    const on = /** @type {Vec3} */ (points[/** @type {number} */ (face[0])]);
    const out = unit(dot(sum, minus(on, middle)) < 0 ? [-sum[0], -sum[1], -sum[2]] : sum);
    // Inside is out . (p - on) <= 0, so along the ray out[1] * height <= limit.
    const limit = dot(out, on) - out[0] * x - out[2] * z + SLACK;
    if (out[1] > SLACK) high = Math.min(high, limit / out[1]);
    else if (out[1] < -SLACK) low = Math.max(low, limit / out[1]);
    else if (limit < 0) return undefined;
  }
  // A solid that only touches the start from above is clear of what is below it.
  return high - low > 2 * SLACK ? high : undefined;
}

/**
 * A site's own place, in the model frame: reflected across the centre plane when it is a far twin, then moved to `at`.
 * @param {ModelSite} site
 * @returns {Pose}
 */
export function placement({ at, mirror }) {
  const flip = (/** @type {number} */ axis) => (mirror && axis === MODEL_LATERAL ? -1 : 1);
  return [flip(0), 0, 0, 0, flip(1), 0, 0, 0, flip(2), at[0], at[1], at[2]];
}

/**
 * A convex solid against an axis-aligned `box`, both in the opening's frame: whether they share more than float slack
 * along every axis a separating plane could take, the box's, the solid's faces' and the crossings of its edges with the
 * box's. Touching is clear.
 * @param {Convex} solid
 * @param {Box} box
 */
function intrudes(solid, box) {
  /** @type {Vec3[]} */
  const frameAxes = [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ];
  /** @returns {Generator<Vec3>} the solid's own axes, worked out only if the frame's do not already part them */
  function* more() {
    yield* faceNormals(solid);
    for (const [from, to] of solid.shape.edges) {
      const edge = minus(/** @type {Vec3} */ (solid.points[to]), /** @type {Vec3} */ (solid.points[from]));
      for (const axis of frameAxes) {
        const normal = cross(edge, axis);
        if (length(normal) > 1e-9 * length(edge)) yield unit(normal);
      }
    }
  }
  const volume = convexOfBox(box).points;
  /** @param {Vec3} axis */
  const shares = (axis) => {
    const shadow = (/** @type {readonly Vec3[]} */ points) => {
      const along = points.map((p) => dot(p, axis));
      return [Math.min(...along), Math.max(...along)];
    };
    const [lowA = 0, highA = 0] = shadow(solid.points);
    const [lowB = 0, highB = 0] = shadow(volume);
    return Math.min(highA, highB) - Math.max(lowA, lowB) > SLACK;
  };
  if (!frameAxes.every(shares)) return false;
  for (const axis of more()) if (!shares(axis)) return false;
  return true;
}

// ---- cover: the union of what a closure leaves in the slab, as convex polygons ----

/**
 * The convex hull of 2D points, counter-clockwise.
 * @param {readonly Point2[]} points
 * @returns {Point2[]}
 */
function hull(points) {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  /** @param {Point2} o @param {Point2} a @param {Point2} b */
  const turnOf = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  /** @param {readonly Point2[]} ordered */
  const chain = (ordered) => {
    /** @type {Point2[]} */
    const half = [];
    for (const p of ordered) {
      while (
        half.length >= 2 &&
        turnOf(/** @type {Point2} */ (half.at(-2)), /** @type {Point2} */ (half.at(-1)), p) <= 0
      )
        half.pop();
      half.push(p);
    }
    half.pop();
    return half;
  };
  return [...chain(sorted), ...chain(sorted.reverse())];
}

/**
 * What of a convex solid lies between the planes `low` and `high` of axis x, projected along x onto the other two
 * axes: the hull of its points inside the slab and of where its edges cross the slab's faces. A solid that only touches
 * the slab at a corner or an edge leaves a hull with no area.
 * @param {Convex} solid
 * @param {number} low
 * @param {number} high
 * @returns {Point2[]}
 */
function slice({ shape, points: corners }, low, high) {
  /** @type {Point2[]} */
  const points = [];
  /** @param {Vec3} p */
  const flat = (p) => /** @type {Point2} */ ([p[1], p[2]]);
  for (const p of corners) if (p[0] >= low - SLACK && p[0] <= high + SLACK) points.push(flat(p));
  for (const [i, j] of shape.edges) {
    const p = /** @type {Vec3} */ (corners[i]);
    const q = /** @type {Vec3} */ (corners[j]);
    for (const plane of [low, high]) {
      if ((p[0] - plane) * (q[0] - plane) >= 0) continue;
      const t = (plane - p[0]) / (q[0] - p[0]);
      points.push([p[1] + t * (q[1] - p[1]), p[2] + t * (q[2] - p[2])]);
    }
  }
  return points.length < 3 ? [] : hull(points);
}

/**
 * The part of a convex polygon on one side of the line `normal . p = offset`, kept where `normal . p` is at most the
 * offset (`inside`) or at least it.
 * @param {readonly Point2[]} polygon
 * @param {Point2} normal
 * @param {number} offset
 * @param {boolean} inside
 * @returns {Point2[]}
 */
function cut(polygon, normal, offset, inside) {
  const sign = inside ? 1 : -1;
  /** @param {Point2} p */
  const depth = (p) => sign * (normal[0] * p[0] + normal[1] * p[1] - offset);
  /** @type {Point2[]} */
  const kept = [];
  polygon.forEach((p, i) => {
    const q = /** @type {Point2} */ (polygon[(i + 1) % polygon.length]);
    const [a, b] = [depth(p), depth(q)];
    if (a <= 0) kept.push(p);
    if ((a < 0 && b > 0) || (a > 0 && b < 0)) {
      const t = a / (a - b);
      kept.push([p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])]);
    }
  });
  return kept;
}

/** @param {readonly Point2[]} polygon */
const areaOf = (polygon) =>
  Math.abs(
    polygon.reduce((sum, p, i) => {
      const q = /** @type {Point2} */ (polygon[(i + 1) % polygon.length]);
      return sum + p[0] * q[1] - q[0] * p[1];
    }, 0),
  ) / 2;

/**
 * What of the rectangle the convex `polygons` leave uncovered, as the convex pieces it falls into. Each polygon is
 * grown by the slack first, so pieces that abut leave nothing between them.
 * @param {readonly Point2[]} rectangle
 * @param {readonly (readonly Point2[])[]} polygons
 */
function uncovered(rectangle, polygons) {
  let rest = [rectangle];
  for (const polygon of polygons) {
    rest = rest.flatMap((piece) => {
      /** @type {Point2[][]} */
      const outside = [];
      let inside = piece;
      polygon.forEach((p, i) => {
        const q = /** @type {Point2} */ (polygon[(i + 1) % polygon.length]);
        const size = Math.hypot(q[0] - p[0], q[1] - p[1]);
        /** @type {Point2} */
        const normal = [(q[1] - p[1]) / size, -(q[0] - p[0]) / size];
        const offset = normal[0] * p[0] + normal[1] * p[1] + SLACK;
        const beyond = cut(inside, normal, offset, false);
        if (beyond.length >= 3) outside.push(beyond);
        inside = cut(inside, normal, offset, true);
      });
      return outside;
    });
  }
  return rest.filter((piece) => areaOf(piece) > GAP_AREA);
}

// ---- the opening ----

/**
 * A frame's origin and orthonormal axes once its part stands in a pose.
 * @param {Frame} frame
 * @param {Pose} pose
 */
const frameIn = ({ position, normal, up }, pose) => ({
  origin: place(pose, position),
  axes: [turn(pose, normal), turn(pose, up), turn(pose, cross(normal, up))],
});

/**
 * A point in the coordinates of a frame: along its normal, its up and across both.
 * @param {ReturnType<typeof frameIn>} frame
 * @param {Vec3} point
 * @returns {Vec3}
 */
const toFrame = ({ origin, axes }, point) => {
  const d = minus(point, origin);
  return [
    dot(d, /** @type {Vec3} */ (axes[0])),
    dot(d, /** @type {Vec3} */ (axes[1])),
    dot(d, /** @type {Vec3} */ (axes[2])),
  ];
};

/** @param {number} metres */
const mm = (metres) => `${Math.round(metres * 1e3)}`;

/**
 * Where something lies in the opening's frame, for a message: the extent of its points along the frame's axes, in mm.
 * @param {readonly (readonly number[])[]} points
 */
function extent(points) {
  const axes = (points[0] ?? []).map((_, i) => {
    const along = points.map((p) => p[i] ?? 0);
    return `[${mm(Math.min(...along))}, ${mm(Math.max(...along))}]`;
  });
  return `along the normal ${axes[0] ?? ''}, up ${axes[1] ?? ''}, across ${axes[2] ?? ''}`;
}
/** @param {readonly Vec3[]} points */
const footprint = (points) => `, which spans mm ${extent(points)}`;
/** @param {readonly Point2[]} gap */
const describe = (gap) =>
  `mm up [${mm(Math.min(...gap.map((p) => p[0])))}, ${mm(Math.max(...gap.map((p) => p[0])))}], across [${mm(Math.min(...gap.map((p) => p[1])))}, ${mm(Math.max(...gap.map((p) => p[1])))}]`;

/** @typedef {{ solids: Convex[]; envelopes: Convex[] }} Body a part's solids in its own frame, and what stands beside them */

/**
 * A baked collision a game may collide with, and so each opening is proved on: where the sidecar keeps it, what to call
 * one solid of it and all of them in a message, and how to read one as a convex solid. The proof runs once for each,
 * since a game chooses between them and either must keep its promise.
 * @typedef {object} Collision
 * @property {'collision' | 'collisionPieces'} field
 * @property {string} one
 * @property {string} many
 * @property {(solid: any) => Convex} convexOf
 */
/** @type {readonly Collision[]} */
const COLLISIONS = [
  { field: 'collision', one: 'collision box', many: 'collision boxes', convexOf: convexOfBox },
  { field: 'collisionPieces', one: 'collision piece', many: 'collision pieces', convexOf: convexOfPiece },
];

/**
 * A part's solids in its own frame, or why they cannot be read: `collision`'s solids, every part's, as a game flattens
 * them, and its stowage slots' envelopes, which are authored boxes whichever collision is read. A model without parts,
 * or with a part without that collision, is refused rather than read as empty, since a gap would then pass for clear
 * doorway that a game refuses to load.
 * @param {string} part
 * @param {Entry | undefined} entry
 * @param {Collision} collision
 * @returns {{ body?: Body; problem?: string }}
 */
function readBody(part, entry, { field, many, convexOf }) {
  if (entry === undefined) return { problem: `${part} has no built model` };
  const parts = Object.entries(entry.parts ?? {});
  if (parts.length === 0) return { problem: `${part} has no parts, so no ${many}` };
  const bare = parts.filter(([, held]) => !Array.isArray(held[field])).map(([name]) => name);
  if (bare.length > 0) return { problem: `${part} has no ${many} on ${bare.join(', ')}` };
  return {
    body: {
      solids: parts.flatMap(([, held]) => (held[field] ?? []).map(convexOf)),
      envelopes: (entry.stowage?.slots ?? []).flatMap(({ frame, envelope }) =>
        envelope === undefined
          ? []
          : [{ shape: BOX, points: convexOfBox(envelope).points.map(([x, y, z]) => inFrame(frame, [x, y, z])) }],
      ),
    },
  };
}

/**
 * A point given in a frame, in the frame that holds it.
 * @param {Frame} frame
 * @param {Vec3} point
 * @returns {Vec3}
 */
function inFrame({ position, normal, up }, [x, y, z]) {
  const across = cross(normal, up);
  return perAxis((i) => position[i] + x * normal[i] + y * up[i] + z * across[i]);
}

/**
 * The clocks sites moving as one stop at when opened: the stop, and wherever any one's swing stays clear, rest
 * included, since a swing clear only at rest leaves the closure shut in its opening.
 * @param {readonly ModelSite[]} sites
 * @returns {number[]}
 */
const stopsOf = (sites) => [
  ...new Set([1, ...sites.flatMap(({ swing }) => (swing?.clear === undefined ? [] : [swing.clear]))]),
];

/**
 * Every clock a site stands at: rest and where it stops.
 * @param {ModelSite} site
 * @returns {number[]}
 */
const clockSet = (site) => [...new Set([0, ...stopsOf([site])])];

/** @template T @param {readonly (readonly T[])[]} lists @returns {T[][]} */
const product = (lists) =>
  lists.reduce((/** @type {T[][]} */ rows, list) => rows.flatMap((row) => list.map((item) => [...row, item])), [[]]);

/**
 * The sites of a vehicle that shut an opening, or move with what does: the closure's members and what rides them.
 * @param {readonly ModelSite[]} sites
 * @param {ReadonlySet<string>} members
 */
function carried(sites, members) {
  const byId = new Map(sites.map((site) => [site.id, site]));
  /** @param {ModelSite} site */
  const rides = (site) => {
    for (let at = site; ; ) {
      if (members.has(at.id)) return true;
      const next = at.rides === undefined ? undefined : byId.get(at.rides);
      if (next === undefined) return false;
      at = next;
    }
  };
  return sites.filter(rides);
}

/**
 * The share of a filler's round face, inscribed in its envelope, that the owner's solids stand behind.
 * @param {readonly Convex[]} own the owner's solids in the filler's frame
 * @param {Vec3} reach the envelope's far corner
 */
function backedShare(own, [, up, across]) {
  const face = Array.from({ length: 64 }, (_, i) => {
    const angle = (i * Math.PI) / 32;
    return /** @type {Point2} */ ([up * Math.cos(angle), across * Math.sin(angle)]);
  });
  const behind = own.map((solid) => slice(solid, -BEHIND[1], -BEHIND[0])).filter((polygon) => polygon.length >= 3);
  return 1 - uncovered(face, behind).reduce((sum, piece) => sum + areaOf(piece), 0) / areaOf(face);
}

/**
 * Every opening of every vehicle proved shut, clear and free, and every filler seated and unobstructed, as the problems
 * found. `vehicles`
 * are the model-frame sites the placements export writes (`exportPlacements`), `entries` the built models they place
 * (`readEntries`), so what is proved is what a consumer is given.
 * @param {{ vehicles: Readonly<Record<string, readonly ModelSite[]>>; entries: ReadonlyMap<string, Entry> }} input
 * @returns {string[]}
 */
export function openingProblems({ vehicles, entries }) {
  return [
    // Each collision's pass proves the stowage envelopes too, so the same message may come twice: the Set keeps one.
    ...new Set(
      Object.entries(vehicles).flatMap(([vehicle, sites]) =>
        COLLISIONS.flatMap((collision) => vehicleProblems(vehicle, sites, entries, collision)),
      ),
    ),
  ];
}

/**
 * A vehicle's sites posed: how each moves, where its solids stand at chosen clocks, and its part read once. `unread`
 * collects why a part asked for could not be read.
 * @param {string} vehicle
 * @param {readonly ModelSite[]} sites
 * @param {ReadonlyMap<string, Entry>} entries
 * @param {Collision} collision the baked collision every part is read as
 */
function posedVehicle(vehicle, sites, entries, collision) {
  const byId = new Map(sites.map((site) => [site.id, site]));
  /** @param {ModelSite} site */
  const motionOf = (site) => {
    const motion = entries.get(site.part)?.motion;
    return motion === undefined ? undefined : motionAtSite(motion, site, MODEL_LATERAL);
  };
  /**
   * Where a site's solids stand with each moving site of its chain at its clock, rest where unnamed.
   * @param {ModelSite} site
   * @param {ReadonlyMap<string, number>} clocks
   */
  const poseOf = (site, clocks) => {
    /** @type {string[]} */
    const chain = [];
    const layers = motionLayers(site, byId, (at) => {
      const motion = motionOf(at);
      if (motion !== undefined) chain.push(at.id);
      return motion;
    });
    return compose(
      poseAt(
        layers,
        chain.map((id) => clocks.get(id) ?? 0),
      ),
      placement(site),
    );
  };
  /** @type {string[]} */
  const unread = [];
  /** @type {Map<string, Body | undefined>} */
  const bodies = new Map();
  /** @param {ModelSite} site */
  const bodyOf = (site) => {
    if (!bodies.has(site.part)) {
      const { body, problem } = readBody(site.part, entries.get(site.part), collision);
      if (problem !== undefined) unread.push(`${vehicle}/${site.id}: ${problem}`);
      bodies.set(site.part, body);
    }
    return bodies.get(site.part);
  };
  return { byId, motionOf, poseOf, bodyOf, unread };
}

/** @param {readonly ModelSite[]} sites each opening a vehicle's sites bind, with its closure */
const boundOpenings = (sites) =>
  sites.flatMap((owner) => Object.entries(owner.openings ?? {}).map(([port, closure]) => ({ owner, port, closure })));

/**
 * What a player looking down through a roof opening is to find there: the sites of the seats it serves, or why it serves
 * none directly.
 * @typedef {{ seats: readonly string[] } | { indirect: string }} Served
 */

/**
 * The middle of where two spans overlap, or nothing where they do not.
 * @param {readonly number[]} a
 * @param {readonly number[]} b
 */
const sharedMiddle = (a, b) => {
  const low = Math.max(Math.min(...a), Math.min(...b));
  const high = Math.min(Math.max(...a), Math.max(...b));
  return high > low ? (low + high) / 2 : undefined;
};

/**
 * Every upward opening of the vehicles held to what `served` says stands under it, keyed by vehicle and `owner.port`,
 * as the problems found. An opening faces up when its normal, with its owner posed at rest, is within 45 degrees of
 * straight up. A list that does not name exactly those openings is a problem, and so is a bound opening that cannot be
 * read. With the closure open, a ray going straight down from the opening's face over the middle of where each seat lies
 * under the opening must meet that seat first, and over the opening's own middle too where it serves one seat, on each
 * baked collision; a point that falls outside the opening's face is a problem, not a judgement. Cover, clearance and
 * fillers are `openingProblems`.
 * @param {object} input
 * @param {Readonly<Record<string, readonly ModelSite[]>>} input.vehicles
 * @param {ReadonlyMap<string, Entry>} input.entries
 * @param {Readonly<Record<string, Readonly<Record<string, Served>>>>} input.served
 * @returns {string[]}
 */
export function underHatchProblems({ vehicles, entries, served }) {
  const found = Object.entries(vehicles).flatMap(([vehicle, sites]) =>
    COLLISIONS.flatMap((collision) => hatchProblems(vehicle, sites, entries, collision, served[vehicle] ?? {})),
  );
  const gone = Object.keys(served)
    .filter((vehicle) => vehicles[vehicle] === undefined)
    .map((vehicle) => `${vehicle}: is listed and is not one of the vehicles`);
  return [...new Set([...found, ...gone])];
}

/**
 * @param {string} vehicle
 * @param {readonly ModelSite[]} sites
 * @param {ReadonlyMap<string, Entry>} entries
 * @param {Collision} collision
 * @param {Readonly<Record<string, Served>>} served
 * @returns {string[]}
 */
function hatchProblems(vehicle, sites, entries, collision, served) {
  const { byId, poseOf, bodyOf, unread } = posedVehicle(vehicle, sites, entries, collision);
  const rest = new Map();
  /** @type {string[]} */
  const unjudged = [];
  const upward = boundOpenings(sites).flatMap(({ owner, port, closure }) => {
    const opening = entries.get(owner.part)?.openings?.find(({ id }) => id === port);
    if (opening === undefined) {
      unjudged.push(`${vehicle}/${owner.id}.${port}: ${owner.part} has no built opening ${port} to judge`);
      return [];
    }
    const frame = frameIn(opening.frame, poseOf(owner, rest));
    return /** @type {Vec3} */ (frame.axes[0])[1] > Math.SQRT1_2
      ? [{ key: `${owner.id}.${port}`, closure, opening, frame }]
      : [];
  });
  const keys = new Set(upward.map(({ key }) => key));
  const stale = Object.keys(served)
    .filter((key) => !keys.has(key))
    .map((key) => `${vehicle}/${key}: is listed and is not an upward opening of the vehicle`);
  const problems = upward.flatMap(({ key, closure, opening, frame }) => {
    const where = `${vehicle}/${key}`;
    const want = served[key];
    if (want === undefined) return [`${where}: an upward opening with nothing listed under it`];
    if ('indirect' in want) return want.indirect.trim() === '' ? [`${where}: gives no reason for serving no seat`] : [];
    if (want.seats.length === 0) return [`${where}: names no seat`];
    const open = new Map((closure ?? []).map((id) => [id, 1]));
    const standing = sites.flatMap((site) => {
      const pose = poseOf(site, open);
      return (bodyOf(site)?.solids ?? []).map(({ shape, points }) => ({
        site: site.id,
        solid: { shape, points: points.map((p) => place(pose, p)) },
      }));
    });
    // The opening's face in the model frame: its corners span the volume's two sides across the normal.
    const { min, max } = opening.envelope;
    const corners = [min[1], max[1]].flatMap((up) =>
      [min[2], max[2]].map((across) =>
        perAxis(
          (i) =>
            frame.origin[i] +
            up * /** @type {Vec3} */ (frame.axes[1])[i] +
            across * /** @type {Vec3} */ (frame.axes[2])[i],
        ),
      ),
    );
    /** @param {number} axis @param {readonly Vec3[]} points */
    const span = (axis, points) => points.map((p) => p[axis] ?? 0);
    const [normalX, normalY, normalZ] = /** @type {Vec3} */ (frame.axes[0]);
    /** @param {string} seat @param {number} x @param {number} z */
    const look = (seat, x, z) => {
      const face = frame.origin[1] - (normalX * (x - frame.origin[0]) + normalZ * (z - frame.origin[2])) / normalY;
      const [, up, across] = toFrame(frame, [x, face, z]);
      const inside = (/** @type {number} */ value, /** @type {1 | 2} */ axis) =>
        value >= min[axis] - SLACK && value <= max[axis] + SLACK;
      if (!inside(up, 1) || !inside(across, 2)) {
        return [`${where}: cannot judge ${seat}: x ${mm(x)}, z ${mm(z)} mm lies outside the opening`];
      }
      const hits = standing.flatMap(({ site, solid }) => {
        const top = topAt(solid, x, z, face);
        return top === undefined ? [] : [{ site, top }];
      });
      const first = hits.sort((a, b) => b.top - a.top)[0];
      if (first?.site === seat) return [];
      const met =
        first === undefined
          ? `nothing is met`
          : `${first.site} is met first, ${mm(face - first.top)} mm below the face`;
      return [`${where}: looking down at x ${mm(x)}, z ${mm(z)} mm, ${met} on its ${collision.many}, not ${seat}`];
    };
    return want.seats.flatMap((seat) => {
      if (!byId.has(seat)) return [`${where}: names the seat ${seat}, which is not a site of the vehicle`];
      const points = standing.filter(({ site }) => site === seat).flatMap(({ solid }) => solid.points);
      const x = sharedMiddle(span(0, corners), span(0, points));
      const z = sharedMiddle(span(2, corners), span(2, points));
      const beneath =
        x === undefined || z === undefined
          ? [`${where}: no part of ${seat} lies under the opening on its ${collision.many}`]
          : look(seat, x, z);
      const middle = want.seats.length === 1 ? look(seat, frame.origin[0], frame.origin[2]) : [];
      return [...beneath, ...middle];
    });
  });
  return [...unread, ...unjudged, ...stale, ...problems];
}

/**
 * @param {string} vehicle
 * @param {readonly ModelSite[]} sites
 * @param {ReadonlyMap<string, Entry>} entries
 * @param {Collision} collision the baked collision every part is read as
 * @returns {string[]}
 */
function vehicleProblems(vehicle, sites, entries, collision) {
  const bound = boundOpenings(sites);
  const fillers = sites.flatMap((owner) => Object.keys(owner.fillers ?? {}).map((port) => ({ owner, port })));
  if (bound.length === 0 && fillers.length === 0) return [];
  const { byId, motionOf, poseOf, bodyOf, unread } = posedVehicle(vehicle, sites, entries, collision);
  const problems = bound.flatMap(({ owner, port, closure }) => {
    const where = `${vehicle}/${owner.id}.${port}`;
    const opening = entries.get(owner.part)?.openings?.find(({ id }) => id === port);
    const shut = (closure ?? []).flatMap((id) => byId.get(id) ?? []);
    if (opening === undefined || shut.length !== (closure ?? []).length) {
      return [`${where}: has no opening or closure to prove`];
    }
    const rest = new Map();
    const frame = frameIn(opening.frame, poseOf(owner, rest));
    /** @param {Convex} solid @param {Pose} pose */
    const local = ({ shape, points }, pose) => ({ shape, points: points.map((p) => toFrame(frame, place(pose, p))) });
    /**
     * @param {ModelSite} site
     * @param {ReadonlyMap<string, number>} clocks
     */
    const solidsOf = (site, clocks) => {
      const body = bodyOf(site);
      if (body === undefined) return [];
      const pose = poseOf(site, clocks);
      return [
        ...body.solids.map((solid) => ({ solid, label: collision.one, covers: true })),
        ...body.envelopes.map((solid) => ({ solid, label: 'stowage slot', covers: false })),
      ].map(({ solid, label, covers }) => ({ label, covers, solid: local(solid, pose) }));
    };
    // An opening open by design has no closure to cover it or open assembly to clear, but all else
    // still stands at rest.
    const members = new Set(closure);
    const set = carried(sites, members);
    const ids = new Set(set.map(({ id }) => id));
    const movers = set.filter((site) => motionOf(site) !== undefined);
    // A rider that is no member of the closure is a fitting of its own, saved at its own clock. It is never a member of
    // another closure, whose coupling this would lose: see `tools/placements.mjs`, `nestedProblems`.
    const riders = movers.filter((site) => !members.has(site.id));
    // The members are coupled, so a game stops them together where any one of them would touch something.
    const closureStops = stopsOf(shut);
    const volume = opening.envelope;
    /**
     * @param {string} rule
     * @param {string} pose
     * @param {{ label: string; site: string; solid: Convex }[]} found
     */
    const standing = (rule, pose, found) =>
      found.map(
        ({ label, site, solid }) =>
          `${where}: ${rule} (${pose}): ${site} ${label} reaches into the opening${footprint(solid.points)}`,
      );
    /** @param {Map<string, number>} clocks */
    const posed = (clocks) =>
      set.flatMap((site) => solidsOf(site, clocks).map((solid) => ({ ...solid, site: site.id })));
    /** @param {Map<string, number>} clocks */
    const poseName = (clocks) => [...clocks].map(([id, clock]) => `${id} at ${clock}`).join(', ') || 'all at rest';
    /**
     * The closure's members at one clock, then the chosen clocks of its other riders.
     * @param {number} clock
     * @param {readonly (readonly [string, number])[]} chosen
     */
    const clocksOf = (clock, chosen) =>
      new Map([...[...members].map((id) => /** @type {const} */ ([id, clock])), ...chosen]);
    const riderClocks = riders.map((site) => clockSet(site).map((clock) => /** @type {const} */ ([site.id, clock])));
    const label = [...members].join(' + ');

    // 1. Shut, the closure with what rides it covers the opening.
    const coverage =
      closure === null
        ? []
        : product(riderClocks).flatMap((chosen) => {
            const clocks = clocksOf(0, chosen);
            const polygons = posed(clocks)
              .filter(({ covers }) => covers)
              .map(({ solid }) => slice(solid, volume.min[0], volume.max[0]))
              .filter((polygon) => polygon.length >= 3);
            const rectangle = /** @type {Point2[]} */ ([
              [volume.min[1], volume.min[2]],
              [volume.max[1], volume.min[2]],
              [volume.max[1], volume.max[2]],
              [volume.min[1], volume.max[2]],
            ]);
            return uncovered(rectangle, polygons).map(
              (gap) =>
                `${where}: the shut closure leaves a gap (${poseName(clocks)}): ${label} does not cover ${describe(gap)} on its ${collision.many}`,
            );
          });
    // 2. Open, nothing it carries stands in the opening.
    const independent =
      closure === null
        ? []
        : closureStops.flatMap((clock) => product(riderClocks).map((chosen) => clocksOf(clock, chosen)));
    // The full stop has every rider's ends among the independent poses already.
    const shared = closureStops
      .filter((clock) => clock !== 1)
      .map((clock) =>
        clocksOf(
          clock,
          riders.map((site) => /** @type {const} */ ([site.id, clock])),
        ),
      );
    const intrusion = [...independent, ...shared].flatMap((clocks) =>
      standing(
        'the open assembly stands in the opening',
        poseName(clocks),
        posed(clocks).filter(({ solid }) => intrudes(solid, volume)),
      ),
    );
    // 3. Nothing else stands in it, the owner's own collision included.
    const others = sites
      .filter(({ id }) => !ids.has(id))
      .flatMap((site) => solidsOf(site, rest).map((solid) => ({ ...solid, site: site.id })))
      .filter(({ solid }) => intrudes(solid, volume));
    return [...coverage, ...intrusion, ...standing('something else stands in the opening', 'at rest', others)];
  });
  // A filler, with every site at rest, stands on its owner and has the room in front of it that its envelope names.
  const rest = new Map();
  const capped = fillers.flatMap(({ owner, port }) => {
    const where = `${vehicle}/${owner.id}.${port}`;
    const filler = entries.get(owner.part)?.fillers?.find(({ id }) => id === port);
    if (filler === undefined) return [`${where}: has no filler to prove`];
    const frame = frameIn(filler.frame, poseOf(owner, rest));
    /** @param {ModelSite} site */
    const solidsOf = (site) => {
      const body = bodyOf(site);
      if (body === undefined) return [];
      const pose = poseOf(site, rest);
      return [...body.solids, ...body.envelopes].map(({ shape, points }) => ({
        site: site.id,
        shape,
        points: points.map((p) => toFrame(frame, place(pose, p))),
      }));
    };
    const { min, max } = filler.envelope;
    const own = solidsOf(owner);
    const drawn = own.some((solid) =>
      intrudes(solid, { min: [-UNDER[1], min[1], min[2]], max: [-UNDER[0], max[1], max[2]] }),
    );
    const backed = backedShare(own, max);
    const off = !drawn
      ? `with no ${collision.one} right behind it`
      : backed < BACKED
        ? `with ${collision.many} behind only ${Math.floor(backed * 100)} % of its face`
        : undefined;
    return [
      ...(off === undefined ? [] : [`${where}: the filler stands off its part, ${off}`]),
      ...sites
        .flatMap(solidsOf)
        .filter((solid) => intrudes(solid, filler.envelope))
        .map(
          ({ site, points }) =>
            `${where}: something stands in front of the filler: ${site} ${collision.one} reaches into it${footprint(points)}`,
        ),
    ];
  });
  return [...new Set(unread), ...problems, ...capped];
}
