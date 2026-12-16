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

// The one allowance: float error, far above what a stored coordinate carries and far below a voxel. Nothing here is
// forgiven beyond it, since a game tests the same collision with none.
const SLACK = 1e-6;
// A part of a doorway left open that is smaller than this in area is float dust of the polygon cuts, not a gap.
const GAP_AREA = SLACK * SLACK;

/**
 * What a model's sidecar holds that the check reads.
 * @typedef {object} Entry
 * @property {Readonly<Record<string, { collision?: readonly Box[] }>> | undefined} [parts]
 * @property {readonly Opening[] | undefined} [openings]
 * @property {{ slots?: readonly { frame: Frame; envelope?: Box }[] } | undefined} [stowage]
 * @property {Motion | undefined} [motion]
 */
/** @typedef {{ position: Vec3; normal: Vec3; up: Vec3 }} Frame */
/** @typedef {{ id: string; frame: Frame; envelope: Box; exit?: Vec3 | undefined }} Opening */
/** @typedef {readonly Vec3[]} Corners the eight corners of a box, bit i of the index choosing max over min on axis i */
/** @typedef {readonly [number, number]} Point2 */

/**
 * What the placements need of the built models to bind openings: `ports`, the ids of the opening ports each placed part
 * holds, and `moving`, the placed parts that carry a motion and so can shut one.
 * @typedef {{ ports: ReadonlyMap<string, readonly string[]>; moving: ReadonlySet<string> }} LoadedOpenings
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
 * @param {Box} box
 * @returns {Corners}
 */
const cornersOf = ({ min, max }) =>
  [0, 1, 2, 3, 4, 5, 6, 7].map(
    (i) => /** @type {Vec3} */ ([i & 1 ? max[0] : min[0], i & 2 ? max[1] : min[1], i & 4 ? max[2] : min[2]]),
  );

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
 * A box-shaped piece against an axis-aligned `box`, both in the opening's frame: whether they share more than float
 * slack along every axis a separating plane could take, the box's, the piece's and the edges' crossings. Touching is
 * clear.
 * @param {Corners} piece
 * @param {Box} box
 */
function intrudes(piece, box) {
  const edges = [1, 2, 4].map((i) => minus(/** @type {Vec3} */ (piece[i]), /** @type {Vec3} */ (piece[0])));
  /** @type {Vec3[]} */
  const frameAxes = [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ];
  /** @type {Vec3[]} */
  const axes = [...frameAxes, ...edges.map(unit)];
  for (const edge of edges)
    for (const axis of frameAxes) {
      const normal = cross(edge, axis);
      if (length(normal) > 1e-9 * length(edge)) axes.push(unit(normal));
    }
  const volume = cornersOf(box);
  return axes.every((axis) => {
    const shadow = (/** @type {Corners} */ points) => {
      const along = points.map((p) => dot(p, axis));
      return [Math.min(...along), Math.max(...along)];
    };
    const [lowA = 0, highA = 0] = shadow(piece);
    const [lowB = 0, highB = 0] = shadow(volume);
    return Math.min(highA, highB) - Math.max(lowA, lowB) > SLACK;
  });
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
 * What of a piece lies between the planes `low` and `high` of axis x, projected along x onto the other two axes: the
 * hull of its corners inside the slab and of where its edges cross the slab's faces. A piece that only touches the
 * slab at a corner or an edge leaves a hull with no area.
 * @param {Corners} piece
 * @param {number} low
 * @param {number} high
 * @returns {Point2[]}
 */
function slice(piece, low, high) {
  /** @type {Point2[]} */
  const points = [];
  /** @param {Vec3} p */
  const flat = (p) => /** @type {Point2} */ ([p[1], p[2]]);
  for (const p of piece) if (p[0] >= low - SLACK && p[0] <= high + SLACK) points.push(flat(p));
  for (const [i, j] of [
    [0, 1],
    [2, 3],
    [4, 5],
    [6, 7],
    [0, 2],
    [1, 3],
    [4, 6],
    [5, 7],
    [0, 4],
    [1, 5],
    [2, 6],
    [3, 7],
  ]) {
    const p = /** @type {Vec3} */ (piece[/** @type {number} */ (i)]);
    const q = /** @type {Vec3} */ (piece[/** @type {number} */ (j)]);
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
/** @param {Corners} corners */
const footprint = (corners) => `, which spans mm ${extent(corners)}`;
/** @param {readonly Point2[]} gap */
const describe = (gap) =>
  `mm up [${mm(Math.min(...gap.map((p) => p[0])))}, ${mm(Math.max(...gap.map((p) => p[0])))}], across [${mm(Math.min(...gap.map((p) => p[1])))}, ${mm(Math.max(...gap.map((p) => p[1])))}]`;

/**
 * A part's solids in its own frame, or why they cannot be read: its collision boxes, every part's, as a game flattens
 * them, and its stowage slots' envelopes. A model without parts, or with a part without collision, is refused rather
 * than read as empty, since a gap would then pass for clear doorway that a game refuses to load.
 * @param {string} part
 * @param {Entry | undefined} entry
 * @returns {{ body?: { pieces: Corners[]; envelopes: Corners[] }; problem?: string }}
 */
function readBody(part, entry) {
  if (entry === undefined) return { problem: `${part} has no built model` };
  const parts = Object.entries(entry.parts ?? {});
  if (parts.length === 0) return { problem: `${part} has no parts, so no collision` };
  const bare = parts.filter(([, { collision }]) => !Array.isArray(collision)).map(([name]) => name);
  if (bare.length > 0) return { problem: `${part} has no collision on ${bare.join(', ')}` };
  return {
    body: {
      pieces: parts.flatMap(([, { collision }]) => (collision ?? []).map(cornersOf)),
      envelopes: (entry.stowage?.slots ?? []).flatMap(({ frame, envelope }) =>
        envelope === undefined ? [] : [cornersOf(envelope).map(([x, y, z]) => inFrame(frame, [x, y, z]))],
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
 * The clocks sites moving as one stop at when opened: the stop, and wherever any one's swing stays clear, rest included,
 * since a swing clear only at rest leaves the closure shut in its opening.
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
 * Every opening of every vehicle that a closure shuts, proved shut, clear and free, as the problems found. `vehicles` are
 * the model-frame sites the placements export writes (`exportPlacements`), `entries` the built models they place
 * (`readEntries`), so what is proved is what a consumer is given.
 * @param {{ vehicles: Readonly<Record<string, readonly ModelSite[]>>; entries: ReadonlyMap<string, Entry> }} input
 * @returns {string[]}
 */
export function openingProblems({ vehicles, entries }) {
  return Object.entries(vehicles).flatMap(([vehicle, sites]) => vehicleProblems(vehicle, sites, entries));
}

/**
 * @param {string} vehicle
 * @param {readonly ModelSite[]} sites
 * @param {ReadonlyMap<string, Entry>} entries
 * @returns {string[]}
 */
function vehicleProblems(vehicle, sites, entries) {
  const bound = sites.flatMap((owner) =>
    Object.entries(owner.openings ?? {}).map(([port, closure]) => ({ owner, port, closure })),
  );
  if (bound.length === 0) return [];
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
  /** @type {Map<string, { pieces: Corners[]; envelopes: Corners[] } | undefined>} */
  const bodies = new Map();
  /** @param {ModelSite} site */
  const bodyOf = (site) => {
    if (!bodies.has(site.part)) {
      const { body, problem } = readBody(site.part, entries.get(site.part));
      if (problem !== undefined) unread.push(`${vehicle}/${site.id}: ${problem}`);
      bodies.set(site.part, body);
    }
    return bodies.get(site.part);
  };
  const problems = bound.flatMap(({ owner, port, closure }) => {
    const where = `${vehicle}/${owner.id}.${port}`;
    const opening = entries.get(owner.part)?.openings?.find(({ id }) => id === port);
    const shut = (closure ?? []).flatMap((id) => byId.get(id) ?? []);
    if (opening === undefined || shut.length !== (closure ?? []).length) {
      return [`${where}: has no opening or closure to prove`];
    }
    const rest = new Map();
    const frame = frameIn(opening.frame, poseOf(owner, rest));
    /** @param {Corners} corners */
    const local = (corners) => corners.map((p) => toFrame(frame, p));
    /**
     * @param {ModelSite} site
     * @param {ReadonlyMap<string, number>} clocks
     */
    const solidsOf = (site, clocks) => {
      const body = bodyOf(site);
      if (body === undefined) return [];
      const pose = poseOf(site, clocks);
      return [
        ...body.pieces.map((piece) => ({ piece, kind: 'collision' })),
        ...body.envelopes.map((piece) => ({ piece, kind: 'stowage slot' })),
      ].map(({ piece, kind }) => ({ kind, corners: local(piece.map((p) => place(pose, p))) }));
    };
    // An opening open by design has no closure to cover it or open assembly to clear, but all else still stands at rest.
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
     * @param {{ kind: string; site: string; corners: Corners }[]} found
     */
    const standing = (rule, pose, found) =>
      found.map(
        ({ kind, site, corners }) =>
          `${where}: ${rule} (${pose}): ${site} ${kind} reaches into the opening${footprint(corners)}`,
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
              .filter(({ kind }) => kind === 'collision')
              .map(({ corners }) => slice(corners, volume.min[0], volume.max[0]))
              .filter((polygon) => polygon.length >= 3);
            const rectangle = /** @type {Point2[]} */ ([
              [volume.min[1], volume.min[2]],
              [volume.max[1], volume.min[2]],
              [volume.max[1], volume.max[2]],
              [volume.min[1], volume.max[2]],
            ]);
            return uncovered(rectangle, polygons).map(
              (gap) =>
                `${where}: the shut closure leaves a gap (${poseName(clocks)}): ${label} does not cover ${describe(gap)}`,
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
        posed(clocks).filter(({ corners }) => intrudes(corners, volume)),
      ),
    );
    // 3. Nothing else stands in it, the owner's own boxes included.
    const others = sites
      .filter(({ id }) => !ids.has(id))
      .flatMap((site) => solidsOf(site, rest).map((solid) => ({ ...solid, site: site.id })))
      .filter(({ corners }) => intrudes(corners, volume));
    return [...coverage, ...intrusion, ...standing('something else stands in the opening', 'at rest', others)];
  });
  return [...new Set(unread), ...problems];
}
