// @ts-check
// Where a posed garment stops enclosing the body it covers, shared by the pose page, the pose sheet and the clearance
// sweep. Nothing is forgiven by a margin: every finding is classified instead, so a fit that is merely flush or a
// seam where two pieces meet is told apart from a body part showing through. Why is in docs/decisions/0011-clearance-classified.md.
//
// The probe takes the doll at rest, as tools/dollRig.mjs, `restMeshes` gives it: `body`, a mesh per bone, and `pieces`,
// a mesh per worn piece with the bone it rides, all in the rig frame. A mesh is a closed triangle mesh
// { positions: xyz triples, indices }, and a body part's mesh may name each triangle's region in `pieces`
// (site/hiding.mjs). It takes bone transforms as site/kinematics.mjs, `boneTransforms` gives them.
//
// A body point is covered when a piece is meant to cover it at rest (`coverage`). A covered point outside every piece in
// a pose `pokes`, unless it is hidden inside the figure, as where one part meets the next, which no one sees; one on
// a piece's outer surface is `flush`, a coincident face. A piece point the pose drives into a body part `sinks`, unless
// it was already in there at rest, where pieces meet the next part by design, or it lies in another piece, a `seam`
// where the garment overlaps itself. The skin check (skin.mjs) draws the same covered surface, so what the probe finds and what a camera sees
// are told of one surface.
/** @import { AxisIndex, Transform, Vec3 } from '../tools/packages/construct/src/foundation/math.ts' */
/** @import { Box, Rig } from './kinematics.mjs' */
import { hides } from './hiding.mjs';
import {
  AXES,
  add,
  applyPoint,
  cross,
  distance,
  dot,
  IDENTITY_M,
  length,
  mulMV,
  norm,
  normalize,
  scale,
  sub,
  transpose,
} from './kinematics.mjs';

// Two surfaces closer than this are one: positions are stored as float32 and pass through a few transforms, which moves
// them by well under a micrometre at the doll's size, and a pixel of a review sheet spans millimetres, so a face this
// close cannot show in front of another.
export const COINCIDENT = 1e-5;
// The spacing body and piece surfaces are sampled at: coarse parts are a few large triangles, so their corners alone
// would miss a strip along an edge that passes out of its piece between two corners. It is about a pixel of a review
// sheet, so a poke too small to sample is too small to see there.
export const PITCH = 0.005;
// Two faces whose normals meet within a degree lie in one plane, as far as float storage and a few transforms can tell.
export const PARALLEL = Math.cos(Math.PI / 180);

// The ray that tells inside from outside leaves along a fixed direction with no axis-aligned component, so it misses the edges and vertices
// of the axis-aligned meshes parts are built from.
const RAY = normalize([0.123, 0.987, 0.345]);
const EPSILON = 1e-12;

/**
 * A closed triangle mesh; `pieces` names each triangle's region, where the export marks one.
 * @typedef {object} Mesh
 * @property {ArrayLike<number>} positions
 * @property {ArrayLike<number>} indices
 * @property {readonly (string | undefined)[]} [pieces]
 */
/** @typedef {readonly [Vec3, Vec3, Vec3]} Triangle */
/** @typedef {{ corners: Triangle; point: Vec3; normal: Vec3; region: string | undefined }} Sample */
/** @typedef {{ bounds: Box; faces: readonly Triangle[]; children?: undefined } | { bounds: Box; faces?: undefined; children: readonly [Tree, Tree] }} Tree */
/** @typedef {{ tree: Tree; local: (p: Vec3) => Vec3 }} Solid */
/**
 * The doll at rest, as tools/dollRig.mjs, `restMeshes` gives it.
 * @typedef {object} Rest
 * @property {readonly { bone: string; part?: string | undefined; mesh: Mesh }[]} body A part that names no doll part is hidden by region alone.
 * @property {readonly RestPiece[]} pieces
 */
/** @typedef {{ piece: string; bone: string; mesh: Mesh; covers?: readonly string[] | undefined; bare?: readonly string[] | undefined }} RestPiece */
/** @typedef {Sample & { cover: number; whole?: boolean }} CoveredSample */
/** @typedef {{ bone: string; samples: CoveredSample[] }[]} Surface */
/** @typedef {{ bone: string; piece: string; cover: number; point: Vec3; normal: Vec3 }} CoveredPoint */
/** @typedef {{ bone: string; piece: string; point: Vec3; depth: number }} Poke */
/**
 * Skin that shows as the doll is posed, whether or not a piece is meant to cover it: `rest` is the point at rest and
 * `point` where the pose carries it, `piece` is the piece meant to cover it, if any, and `seen` whether it shows to a viewer looking along `-toward`, the skin facing them with nothing of the
 * figure between.
 * @typedef {{ bone: string; piece: string | undefined; rest: Vec3; point: Vec3; normal: Vec3; area: number; seen: boolean }} Shown
 */
/** @typedef {{ bone: string; piece: string; point: Vec3 }} Flush */
/** @typedef {{ piece: string; into: string; point: Vec3; depth: number }} Sink */
/** @typedef {{ piece: string; into: string; point: Vec3 }} Seam */
/** @typedef {{ pokes: Poke[]; flush: Flush[]; sinks: Sink[]; seams: Seam[] }} Findings */

/** The axis after each, round the three. */
const NEXT = /** @type {const} */ ([1, 2, 0]);

/**
 * The item at `index` of a list that holds one there.
 * @template T
 * @param {ArrayLike<T>} list
 * @param {number} index
 */
const itemAt = (list, index) => {
  const item = list[index];
  if (item === undefined) throw new RangeError(`clearance: no item ${index} of ${list.length}`);
  return item;
};

/**
 * @param {Mesh} mesh
 * @param {number} corner
 * @returns {Vec3}
 */
const cornerPoint = ({ positions, indices }, corner) => {
  const i = itemAt(indices, corner) * 3;
  return [itemAt(positions, i), itemAt(positions, i + 1), itemAt(positions, i + 2)];
};
/**
 * @param {Mesh} mesh
 * @returns {Triangle[]}
 */
const triangles = (mesh) =>
  Array.from({ length: mesh.indices.length / 3 }, (_, t) => [
    cornerPoint(mesh, t * 3),
    cornerPoint(mesh, t * 3 + 1),
    cornerPoint(mesh, t * 3 + 2),
  ]);
/**
 * @param {Triangle} triangle
 * @returns {Vec3}
 */
const centroid = ([a, b, c]) => [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3];

/**
 * @param {Iterable<Vec3>} points
 * @returns {Box}
 */
function boundsOf(points) {
  /** @type {[number, number, number]} */
  const min = [Infinity, Infinity, Infinity];
  /** @type {[number, number, number]} */
  const max = [-Infinity, -Infinity, -Infinity];
  for (const p of points)
    for (const a of AXES) {
      min[a] = Math.min(min[a], p[a]);
      max[a] = Math.max(max[a], p[a]);
    }
  return { min, max };
}

// Whether the boxes overlap, the first widened by `margin`.
/**
 * @param {Box} a
 * @param {Box} b
 * @param {number} margin
 */
const boxesMeet = (a, b, margin) => AXES.every((k) => a.min[k] - margin <= b.max[k] && b.min[k] <= a.max[k] + margin);

// The per-point queries (boxDistance, rayHit, triangleDistance, nearest, rayMeets, winding, firstHit) run millions of
// times in a sweep, so they build no array per call: an intermediate vector is its components, a face list is a loop
// where a callback (`reduce`) would allocate a closure, and `nearest` recurses in both arms of its ternary rather than
// order a pair; folding them back into `sub` and `reduce` brings the garbage collector back.

// How far `p` lies outside the box, zero inside it.
/**
 * @param {Box} box
 * @param {Vec3} p
 */
function boxDistance({ min, max }, p) {
  let sum = 0;
  for (let i = 0; i < 3; i++) {
    const a = /** @type {AxisIndex} */ (i);
    const off = Math.max(min[a] - p[a], 0, p[a] - max[a]);
    sum += off * off;
  }
  return Math.sqrt(sum);
}

/**
 * Each triangle of the mesh halved across its longest side until no side is longer than `pitch`, as corner triples:
 * the surface the probe samples and the skin check draws. Halving the longest side keeps a long thin triangle to a
 * row of small ones rather than a grid.
 * @param {Mesh} mesh
 * @param {number} [pitch]
 */
export function subdivided(mesh, pitch = PITCH) {
  /** @type {Triangle[]} */
  const out = [];
  /** @param {Triangle} corners */
  const split = (corners) => {
    /** @param {AxisIndex} k */
    const side = (k) => distance(corners[NEXT[k]], corners[k]);
    const sides = /** @type {const} */ ([side(0), side(1), side(2)]);
    const longest = Math.max(...sides);
    const k = AXES.find((at) => sides[at] === longest);
    if (k === undefined) throw new RangeError('clearance: a triangle with a side of no length');
    if (longest <= pitch) {
      out.push(corners);
      return;
    }
    const [a, b, c] = [corners[k], corners[NEXT[k]], corners[NEXT[NEXT[k]]]];
    /** @type {Vec3} */
    const middle = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
    split([a, middle, c]);
    split([middle, b, c]);
  };
  triangles(mesh).forEach(split);
  return out;
}

// A mesh's surface as the probe samples it: its triangles subdivided to `pitch`, each as { corners, point, normal, region },
// sampled at its centroid with its outward normal, `region` the region its triangle is named in, if any. A centroid lies
// inside one face, so a step off it along that normal leaves the face's plane, where a corner's step along one of its
// faces could run along a plane another face lies in. A mirrored copy's faces are turned inside out, which its negative
// volume shows.
/**
 * @param {Mesh} mesh
 * @param {number} [pitch]
 * @returns {Sample[]}
 */
export function sampledSurface(mesh, pitch = PITCH) {
  const faces = triangles(mesh);
  const outward = faces.reduce((sum, [a, b, c]) => sum + dot(a, cross(b, c)), 0) < 0 ? -1 : 1;
  return faces.flatMap((face, t) => {
    const normal = scale(normalize(cross(sub(face[1], face[0]), sub(face[2], face[0]))), outward);
    const region = mesh.pieces?.[t];
    return subdivided({ positions: face.flat(), indices: [0, 1, 2] }, pitch).map((corners) => ({
      corners,
      point: centroid(corners),
      normal,
      region,
    }));
  });
}

// Möller–Trumbore: how far along the ray from `p` in direction `dir` it meets the triangle, and whether it leaves
// through the face's outer side (+1) or enters it (-1); null when it misses or meets it behind the point.
/**
 * @param {Vec3} p
 * @param {Vec3} dir
 * @param {Triangle} triangle
 */
function rayHit(p, dir, [a, b, c]) {
  // Every vector of the method as its components, since a ray meets each of a mesh's triangles and a miss allocates nothing:
  // e1 = b - a, e2 = c - a, h = dir × e2, s = p - a, q = s × e1.
  const e1x = b[0] - a[0],
    e1y = b[1] - a[1],
    e1z = b[2] - a[2];
  const e2x = c[0] - a[0],
    e2y = c[1] - a[1],
    e2z = c[2] - a[2];
  const hx = dir[1] * e2z - dir[2] * e2y,
    hy = dir[2] * e2x - dir[0] * e2z,
    hz = dir[0] * e2y - dir[1] * e2x;
  const det = e1x * hx + e1y * hy + e1z * hz;
  if (Math.abs(det) < EPSILON) return null;
  const sx = p[0] - a[0],
    sy = p[1] - a[1],
    sz = p[2] - a[2];
  const u = (sx * hx + sy * hy + sz * hz) / det;
  if (u < 0 || u > 1) return null;
  const qx = sy * e1z - sz * e1y,
    qy = sz * e1x - sx * e1z,
    qz = sx * e1y - sy * e1x;
  const v = (dir[0] * qx + dir[1] * qy + dir[2] * qz) / det;
  if (v < 0 || u + v > 1) return null;
  const t = (e2x * qx + e2y * qy + e2z * qz) / det;
  // det is the ray against the face's normal (e1 × e2), negated: positive when the ray enters the face's front.
  return t > EPSILON ? { t, side: det > 0 ? -1 : 1 } : null;
}

// The distance from `p` to the nearest point of the triangle (Ericson, Real-Time Collision Detection, 5.1.5).
/**
 * @param {Vec3} p
 * @param {Triangle} triangle
 */
function triangleDistance(p, [a, b, c]) {
  // With ab = b - a, ac = c - a, ap = p - a, bp = p - b and cp = p - c.
  const d1 = dotOfOffsets(b, a, p, a),
    d2 = dotOfOffsets(c, a, p, a);
  if (d1 <= 0 && d2 <= 0) return distance(p, a);
  const d3 = dotOfOffsets(b, a, p, b),
    d4 = dotOfOffsets(c, a, p, b);
  if (d3 >= 0 && d4 <= d3) return distance(p, b);
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) return distanceToLerp(p, a, b, d1 / (d1 - d3));
  const d5 = dotOfOffsets(b, a, p, c),
    d6 = dotOfOffsets(c, a, p, c);
  if (d6 >= 0 && d5 <= d6) return distance(p, c);
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) return distanceToLerp(p, a, c, d2 / (d2 - d6));
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) return distanceToLerp(p, b, c, (d4 - d3) / (d4 - d3 + (d5 - d6)));
  const denom = 1 / (va + vb + vc);
  return distanceToBarycentric(p, a, b, c, vb * denom, vc * denom);
}

// `dot(sub(a, b), sub(c, d))` without the arrays.
/**
 * @param {Vec3} a
 * @param {Vec3} b
 * @param {Vec3} c
 * @param {Vec3} d
 */
const dotOfOffsets = (a, b, c, d) =>
  (a[0] - b[0]) * (c[0] - d[0]) + (a[1] - b[1]) * (c[1] - d[1]) + (a[2] - b[2]) * (c[2] - d[2]);

// How far `p` lies from the point a fraction `k` of the way from `b` to `c`: `length(sub(sub(p, b), scale(sub(c, b), k)))`
// without the arrays.
/**
 * @param {Vec3} p
 * @param {Vec3} b
 * @param {Vec3} c
 * @param {number} k
 */
const distanceToLerp = (p, b, c, k) =>
  norm(p[0] - b[0] - (c[0] - b[0]) * k, p[1] - b[1] - (c[1] - b[1]) * k, p[2] - b[2] - (c[2] - b[2]) * k);

// How far `p` lies from the point of the triangle at weights `v` along ab and `w` along ac.
/**
 * @param {Vec3} p
 * @param {Vec3} a
 * @param {Vec3} b
 * @param {Vec3} c
 * @param {number} v
 * @param {number} w
 */
const distanceToBarycentric = (p, a, b, c, v, w) =>
  norm(
    p[0] - a[0] - ((b[0] - a[0]) * v + (c[0] - a[0]) * w),
    p[1] - a[1] - ((b[1] - a[1]) * v + (c[1] - a[1]) * w),
    p[2] - a[2] - ((b[2] - a[2]) * v + (c[2] - a[2]) * w),
  );

// ---- solids: a tree of boxes over a mesh's triangles, so a point's queries visit only the triangles near it ----

const LEAF = 8;

/**
 * @param {readonly Triangle[]} faces
 * @returns {Tree}
 */
function boxTree(faces) {
  const bounds = boundsOf(faces.flat());
  if (faces.length <= LEAF) return { bounds, faces };
  const centres = faces.map(centroid);
  const spread = boundsOf(centres);
  const axis = AXES.reduce((best, a) =>
    spread.max[a] - spread.min[a] > spread.max[best] - spread.min[best] ? a : best,
  );
  const order = faces
    .map((face, i) => ({ face, at: itemAt(centres, i)[axis] }))
    .sort((a, b) => a.at - b.at)
    .map(({ face }) => face);
  const half = order.length >> 1;
  return { bounds, children: [boxTree(order.slice(0, half)), boxTree(order.slice(half))] };
}

// The distance from `p` to the nearest triangle under `node`, if nearer than `best`.
/**
 * @param {Tree} node
 * @param {Vec3} p
 * @param {number} best
 * @returns {number}
 */
function nearest(node, p, best) {
  if (boxDistance(node.bounds, p) >= best) return best;
  if (node.faces) {
    let least = best;
    for (const face of node.faces) least = Math.min(least, triangleDistance(p, face));
    return least;
  }
  const a = node.children[0],
    b = node.children[1];
  return boxDistance(a.bounds, p) <= boxDistance(b.bounds, p)
    ? nearest(b, p, nearest(a, p, best))
    : nearest(a, p, nearest(b, p, best));
}

// Whether the ray from `p` in direction `dir` can meet the box nearer than `limit` (the slab test).
/**
 * @param {Box} box
 * @param {Vec3} p
 * @param {Vec3} dir
 * @param {number} [limit]
 */
function rayMeets({ min, max }, p, dir, limit = Infinity) {
  let near = 0,
    far = limit;
  for (let i = 0; i < 3; i++) {
    const a = /** @type {AxisIndex} */ (i);
    const t1 = (min[a] - p[a]) / dir[a],
      t2 = (max[a] - p[a]) / dir[a];
    near = Math.max(near, Math.min(t1, t2));
    far = Math.min(far, Math.max(t1, t2));
  }
  return near <= far;
}

// How many more times the ray from `p` leaves the surface under `node` than it enters it: the number of shells around
// the point, negative for a mirrored copy, whose faces are turned inside out. A part is built of shells that overlap
// and touch, so a crossing's parity alone would call a point inside two of them outside.
/**
 * @param {Tree} node
 * @param {Vec3} p
 * @returns {number}
 */
const winding = (node, p) => {
  if (!rayMeets(node.bounds, p, RAY)) return 0;
  if (node.faces) {
    let count = 0;
    for (const face of node.faces) count += rayHit(p, RAY, face)?.side ?? 0;
    return count;
  }
  return winding(node.children[0], p) + winding(node.children[1], p);
};

// How far the ray from `p` in direction `dir` runs before it first meets a triangle under `node` beyond a coincident
// face, if nearer than `best`.
/**
 * @param {Tree} node
 * @param {Vec3} p
 * @param {Vec3} dir
 * @param {number} best
 * @returns {number}
 */
function firstHit(node, p, dir, best) {
  if (!rayMeets(node.bounds, p, dir, best)) return best;
  if (node.faces) {
    let least = best;
    for (const face of node.faces) {
      const t = rayHit(p, dir, face)?.t ?? Infinity;
      if (t > COINCIDENT && t < least) least = t;
    }
    return least;
  }
  return firstHit(node.children[1], p, dir, firstHit(node.children[0], p, dir, best));
}

// A solid: a mesh's tree at rest, carried rigidly by a bone transform. A query takes its point back into the rest
// frame, so a pose moves no triangle and builds no tree.
/** @type {Transform} */
const STILL = { r: IDENTITY_M, t: [0, 0, 0] };
/** @param {Mesh} mesh */
const solidOf = (mesh) => boxTree(triangles(mesh));
/**
 * @param {Tree} tree
 * @param {Transform} transform
 * @returns {Solid}
 */
const carried = (tree, { r, t }) => {
  const back = transpose(r);
  return { tree, local: (p) => mulMV(back, sub(p, t)) };
};

// A mesh carried by a transform; a grip closes on one (site/fingers.mjs).
/**
 * @param {Mesh} mesh
 * @param {Transform} transform
 */
export const posedSolid = (mesh, transform) => carried(solidOf(mesh), transform);

// How far the ray from `p` in direction `dir` runs before it meets the solid's surface beyond a coincident face, or
// Infinity: from a point inside it, how far the point could move that way and stay enclosed.
/**
 * @param {Solid} solid
 * @param {Vec3} p
 * @param {Vec3} dir
 */
export function runAlong({ tree, local }, p, dir) {
  const q = local(p);
  return firstHit(tree, q, sub(local(add(p, dir)), q), Infinity);
}

/**
 * How far `p` lies outside the solid, negative inside. A point off the solid's box is outside it, so needs no ray. A
 * grip probes hundreds of points per joint step, so it can name a `reach` past which only the side matters: the
 * search gives up there, and the depth is ±Infinity.
 * @param {Solid} solid
 * @param {Vec3} p
 * @param {number} [reach]
 */
export function signedDepth({ tree, local }, p, reach = Infinity) {
  const q = local(p);
  const surface = nearest(tree, q, reach);
  const inside = boxDistance(tree.bounds, q) === 0 && winding(tree, q) !== 0;
  if (surface >= reach) return inside ? -Infinity : Infinity;
  return inside ? -surface : surface;
}

// Whether `p` lies inside the solid deeper than a coincident face.
/**
 * @param {Solid} solid
 * @param {Vec3} p
 */
function isInside({ tree, local }, p) {
  const q = local(p);
  return boxDistance(tree.bounds, q) === 0 && winding(tree, q) !== 0 && nearest(tree, q, COINCIDENT) >= COINCIDENT;
}

// How far `p` lies outside every one of the solids, or -Infinity when it lies inside one deeper than a coincident face,
// with the index of the solid that decides it. A solid whose box lies further off than the best so far cannot do better.
/**
 * @param {readonly Solid[]} solids
 * @param {Vec3} p
 */
function depthOutside(solids, p) {
  const placed = solids.map(({ tree, local }) => {
    const q = local(p);
    return { tree, q, off: boxDistance(tree.bounds, q) };
  });
  const within = placed.findIndex(
    ({ tree, q, off }) => off === 0 && winding(tree, q) !== 0 && nearest(tree, q, COINCIDENT) >= COINCIDENT,
  );
  if (within >= 0) return { depth: -Infinity, index: within };
  let best = { depth: Infinity, index: -1 };
  placed.forEach(({ tree, q, off }, index) => {
    if (off >= best.depth) return;
    const depth = nearest(tree, q, best.depth);
    if (depth < best.depth) best = { depth, index };
  });
  return best;
}

// A step off a face along its normal, past a coincident face: where the step lands tells whether the face is on the
// figure's outside, where it shows, or on a face inside it, where the shells a part or a piece is built from overlap
// or one part meets the next.
export const STEP = 2 * COINCIDENT;

// Whether `p` lies outside every one of the solids.
/**
 * @param {readonly Solid[]} solids
 * @param {Vec3} p
 */
const outsideAll = (solids, p) =>
  solids.every(({ tree, local }) => {
    const q = local(p);
    return boxDistance(tree.bounds, q) > 0 || winding(tree, q) === 0;
  });

// The bones whose parts a piece riding each bone is meant to cover: its own, and the next part up and down the limb across
// its joints, where a cuff, a collar or a hem reaches over the joint. A part further off only meets the piece by
// lying against it, as a hanging hand against a thigh guard, which is a clip of the garment into the body, not skin the
// garment fails to cover.
/** @param {Rig['bones']} bones */
function reachOf(bones) {
  const reach = new Map(bones.map(({ id }) => [id, new Set([id])]));
  for (const { id, parent } of bones) {
    if (parent === undefined || parent === null) continue;
    reach.get(id)?.add(parent);
    reach.get(parent)?.add(id);
  }
  return reach;
}

// How far the ray from `p` on the surface under `node`, pointing into it, runs before it leaves it: past the faces where
// the shells it is built of overlap, to the first beyond which none encloses it. A ray lying in the plane of a shell's
// side can count as inside that shell past the last face it meets, so where nothing lies further on, that face is where
// it leaves.
/**
 * @param {Tree} node
 * @param {Vec3} p
 * @param {Vec3} dir
 */
function runThrough(node, p, dir) {
  let t = firstHit(node, p, dir, Infinity);
  while (t < Infinity && winding(node, add(p, scale(dir, t + COINCIDENT))) !== 0) {
    const step = firstHit(node, add(p, scale(dir, t)), dir, Infinity);
    if (step === Infinity) break;
    t += step;
  }
  return t;
}

/**
 * Which piece is meant to cover a body point at rest: `cover(bone, { point, normal })`, the point with its face's
 * outward normal, gives the index into `rest.pieces` of the piece meant to cover it, or -1 when none is. Only a piece
 * riding the point's bone or a bone across one of its joints (`rig.bones`' `parent`) is meant to cover it, and it covers
 * the points
 * - it encloses at rest, flush included;
 * - it passes beneath: a ray from the point straight into its body part, across the part's bone, meets the piece before
 *   the ray is halfway through the part, as a jacket's yoke passes through a deltoid that stands proud of it, or a
 *   sleeve too narrow for its arm passes through the arm. What the ray meets further on lies nearer the far side.
 * A ray along the bone runs out through the part's end, where it nests into the next piece through that piece's
 * opening: a fingertip's ray meets the cuff its hand reaches into, and the cuff does not cover the fingertip. Nor does a
 * piece cover what it only sits beside, as a belt bag beside the waist it hangs on, or what lies beneath the part's far
 * side, as a sole beneath the shin guard's rim at the ankle. A piece that declares what it `covers` of the part copy it
 * rides passes beneath only that: a tank top that covers the trunk leaves the shoulders bare, though its armholes and
 * straps lie beneath the deltoids and the pectorals. Nor does it pass beneath a part across its joints that it names
 * `bare`, one holding the rest of a region it leaves bare, as the clavicles beside that tank top's straps
 * (tools/dress.mjs, `leftBare`).
 * The body part's `part` and a sample's `region` name what a declaration hides (site/hiding.mjs, `hides`).
 * @param {Rig} rig
 * @param {Rest} rest
 * @returns {(id: string, sample: Pick<Sample, 'point' | 'normal' | 'region'>) => number}
 */
export function coverage(rig, rest) {
  const pieceSolids = rest.pieces.map(({ mesh }) => carried(solidOf(mesh), STILL));
  const bodySolids = new Map(rest.body.map(({ bone, mesh }) => [bone, carried(solidOf(mesh), STILL)]));
  const parts = new Map(rest.body.map(({ bone, part }) => [bone, part]));
  const axes = new Map(rig.bones.map(({ id, head, tail }) => [id, normalize(sub(tail, head))]));
  const reach = reachOf(rig.bones);
  // The pieces meant to cover each part, which a part whose box misses all of theirs, a coincident face's width wide,
  // has none of.
  const meant = new Map(
    [...bodySolids].map(([id, { tree }]) => [
      id,
      rest.pieces.flatMap(({ bone }, index) =>
        reach.get(bone)?.has(id) && boxesMeet(tree.bounds, itemAt(pieceSolids, index).tree.bounds, COINCIDENT)
          ? [index]
          : [],
      ),
    ]),
  );
  /**
   * @param {RestPiece} piece
   * @param {string} id
   * @param {string | undefined} region
   */
  const declaresBare = ({ bone, covers, bare }, id, region) => {
    const part = parts.get(id);
    if (part === undefined)
      return bone === id && covers !== undefined && (region === undefined || !covers.includes(region));
    return (bone === id && covers !== undefined && !hides(covers, part, region)) || bare?.includes(part) === true;
  };
  /**
   * @param {string} id
   * @param {readonly number[]} indices
   * @param {Pick<Sample, 'point' | 'normal' | 'region'>} sample
   */
  const beneath = (id, indices, { point, normal, region }) => {
    const axis = axes.get(id);
    const solid = bodySolids.get(id);
    if (!axis || !solid) throw new Error(`clearance: no bone or no body part ${id}`);
    if (Math.abs(dot(normal, axis)) >= Math.SQRT1_2) return -1;
    const dir = scale(normal, -1);
    const part = solid.tree;
    let hit = { t: runThrough(part, point, dir) / 2, index: -1 };
    for (const index of indices) {
      if (declaresBare(itemAt(rest.pieces, index), id, region)) continue;
      const t = firstHit(itemAt(pieceSolids, index).tree, point, dir, hit.t);
      if (t < hit.t) hit = { t, index };
    }
    if (hit.index < 0) return -1;
    // A ray running along a face's edge can slip past the face it leaves the part through, and run on through a gap
    // into the next shell, so the hit must also lie inside the part.
    return winding(part, add(point, scale(dir, hit.t))) !== 0 ? hit.index : -1;
  };
  return (id, sample) => {
    const indices = meant.get(id) ?? [];
    if (indices.length === 0) return -1;
    const { depth, index } = depthOutside(
      indices.map((i) => itemAt(pieceSolids, i)),
      sample.point,
    );
    return depth <= COINCIDENT ? itemAt(indices, index) : beneath(id, indices, sample);
  };
}

/**
 * The body's surface with what covers it: for each body part { bone, samples }, its sampled surface as above, each
 * sample with `cover`, the index into `rest.pieces` of the piece meant to cover it, or -1. The probe tests the covered
 * samples. With `whole`, each sample also says whether its corners are covered too, which costs a query per corner of each
 * covered sample: the skin check draws the triangles of the whole ones, since a triangle a hem or a cuff crosses would
 * draw its uncovered part as showing, so only a caller that draws or counts them asks.
 * @param {Rig} rig
 * @param {Rest} rest
 * @param {{ whole?: boolean }} [options]
 * @returns {Surface}
 */
export function coveredSurface(rig, rest, { whole = false } = {}) {
  const cover = coverage(rig, rest);
  /**
   * @param {string} bone
   * @param {Sample} sample
   * @returns {CoveredSample}
   */
  const sampled = (bone, sample) => {
    const index = cover(bone, sample);
    if (!whole) return { ...sample, cover: index };
    return {
      ...sample,
      cover: index,
      whole: index >= 0 && sample.corners.every((point) => cover(bone, { ...sample, point }) >= 0),
    };
  };
  return rest.body.map(({ bone, mesh }) => ({
    bone,
    samples: sampledSurface(mesh).map((sample) => sampled(bone, sample)),
  }));
}

/**
 * A probe of the doll at rest, over its covered surface: given the bone transforms of a pose, its findings as { pokes, flush, sinks, seams }, each
 * a list of points in the rig frame. A poke is { bone, piece, point, depth }: the body part, the piece meant to cover
 * it and how far outside every piece it lies. A flush point, { bone, piece, point }, is a covered point on a piece's
 * outer surface, a coincident face lying in the skin's plane that draws in a tie with the piece's and so shows through
 * it in stripes; a piece face that only crosses the skin edge-on, as a cuff's rim does, is not flush. A covered
 * point that does not show, because a step off its face lands inside the figure, is neither. A sink is { piece, into, point,
 * depth }: how far the piece passes into the body part `into`; a seam is { piece, into, point }.
 * @param {Rig} rig
 * @param {Rest} rest
 * @param {Surface} [surface]
 * @returns {(transforms: ReadonlyMap<string, Transform>) => Findings}
 */
export function clearanceProbe(rig, rest, surface = coveredSurface(rig, rest)) {
  const covered = coveredPoints(rest, surface);
  const bodyTrees = rest.body.map(({ mesh }) => solidOf(mesh));
  const pieceTrees = rest.pieces.map(({ mesh }) => solidOf(mesh));
  const restBody = bodyTrees.map((tree) => carried(tree, STILL));
  // Each piece point with the body parts it is already sunk into at rest.
  const pieces = rest.pieces.map(({ piece, bone, mesh }) => ({
    piece,
    bone,
    points: sampledSurface(mesh).map(({ point }) => ({
      point,
      sunk: new Set(restBody.flatMap((solid, i) => (isInside(solid, point) ? [i] : []))),
    })),
  }));
  return (transforms) => {
    /** @param {string} id */
    const at = (id) => {
      const transform = transforms.get(id);
      if (!transform) throw new Error(`clearance: no transform for bone ${id}`);
      return transform;
    };
    const posedPieces = rest.pieces.map(({ bone }, i) => carried(itemAt(pieceTrees, i), at(bone)));
    const posedBody = rest.body.map(({ bone }, i) => carried(itemAt(bodyTrees, i), at(bone)));
    /** @type {Findings} */
    const findings = { ...bareFindings(covered, posedPieces, posedBody, at), sinks: [], seams: [] };
    pieces.forEach(({ piece, bone, points }, own) => {
      const others = posedPieces.filter((_, i) => i !== own);
      for (const { point, sunk } of points) {
        const posed = applyPoint(at(bone), point);
        const into = posedBody.findIndex((solid, i) => !sunk.has(i) && isInside(solid, posed));
        if (into < 0) continue;
        const bodyBone = itemAt(rest.body, into).bone;
        if (depthOutside(others, posed).depth <= COINCIDENT)
          findings.seams.push({ piece, into: bodyBone, point: posed });
        else
          findings.sinks.push({
            piece,
            into: bodyBone,
            point: posed,
            depth: -signedDepth(itemAt(posedBody, into), posed),
          });
      }
    });
    return findings;
  };
}

/**
 * The skin that shows as the doll is posed, given the bone transforms of a pose: every sample `watched` keeps, by its
 * bone and its point at rest, that no piece encloses and that lies on the figure's outside, as `Shown`. It is what a
 * report of the skin a moving doll bares reads, at a joint whose pieces part as it bends or on a part no piece is
 * meant to cover; `toward` is the way to the viewer it is judged for.
 * @param {Rest} rest
 * @param {Surface} surface the body's surface with what covers it (`coveredSurface`)
 * @param {{ watched: (bone: string, point: Vec3) => boolean; toward: Vec3 }} options
 * @returns {(transforms: ReadonlyMap<string, Transform>) => Shown[]}
 */
export function shownSkin(rest, surface, { watched, toward }) {
  const bodyTrees = rest.body.map(({ mesh }) => solidOf(mesh));
  const pieceTrees = rest.pieces.map(({ mesh }) => solidOf(mesh));
  const samples = surface.flatMap(({ bone, samples: own }) =>
    own
      .filter(({ point }) => watched(bone, point))
      .map(({ point, normal, cover, corners: [a, b, c] }) => ({
        bone,
        piece: cover < 0 ? undefined : itemAt(rest.pieces, cover).piece,
        point,
        normal,
        area: length(cross(sub(b, a), sub(c, a))) / 2,
      })),
  );
  return (transforms) => {
    /** @param {string} id */
    const at = (id) => {
      const transform = transforms.get(id);
      if (!transform) throw new Error(`clearance: no transform for bone ${id}`);
      return transform;
    };
    const posedPieces = rest.pieces.map(({ bone }, i) => carried(itemAt(pieceTrees, i), at(bone)));
    const figure = [...posedPieces, ...rest.body.map(({ bone }, i) => carried(itemAt(bodyTrees, i), at(bone)))];
    return samples.flatMap(({ bone, piece, point, normal, area }) => {
      const posed = applyPoint(at(bone), point);
      if (depthOutside(posedPieces, posed).depth <= COINCIDENT) return [];
      const outward = mulMV(at(bone).r, normal);
      const off = add(posed, scale(outward, STEP));
      if (!outsideAll(figure, off)) return [];
      const seen = dot(outward, toward) > 0 && figure.every((solid) => runAlong(solid, off, toward) === Infinity);
      return [{ bone, piece, rest: point, point: posed, normal: outward, area, seen }];
    });
  };
}

/**
 * The probe's findings with the doll at rest, as `clearanceProbe(...)` gives them for the identity pose, without the
 * work that pose cannot need: a piece point is sunk into exactly the body parts it already was at rest, so there are
 * no sinks or seams to look for and the pieces are never sampled.
 * @param {Rig} rig
 * @param {Rest} rest
 * @param {Surface} [surface]
 * @returns {Findings}
 */
export function restClearance(rig, rest, surface = coveredSurface(rig, rest)) {
  /** @param {readonly { mesh: Mesh }[]} parts */
  const solids = (parts) => parts.map(({ mesh }) => carried(solidOf(mesh), STILL));
  return {
    ...bareFindings(coveredPoints(rest, surface), solids(rest.pieces), solids(rest.body), () => STILL),
    sinks: [],
    seams: [],
  };
}

// The covered samples of a surface, each with the piece meant to cover it.
/**
 * @param {Rest} rest
 * @param {Surface} surface
 * @returns {CoveredPoint[]}
 */
const coveredPoints = (rest, surface) =>
  surface.flatMap(({ bone, samples }) =>
    samples.flatMap(({ point, normal, cover }) =>
      cover < 0 ? [] : [{ bone, piece: itemAt(rest.pieces, cover).piece, cover, point, normal }],
    ),
  );

// The pokes and flush points of covered samples against the posed pieces and body.
/**
 * @param {readonly CoveredPoint[]} covered
 * @param {readonly Solid[]} posedPieces
 * @param {readonly Solid[]} posedBody
 * @param {(bone: string) => Transform} at
 */
function bareFindings(covered, posedPieces, posedBody, at) {
  /** @type {Pick<Findings, 'pokes' | 'flush'>} */
  const findings = { pokes: [], flush: [] };
  const figure = [...posedPieces, ...posedBody];
  for (const { bone, piece, cover, point, normal } of covered) {
    const posed = applyPoint(at(bone), point);
    const { depth } = depthOutside(posedPieces, posed);
    if (depth === -Infinity) continue;
    const outward = mulMV(at(bone).r, normal);
    if (!outsideAll(figure, add(posed, scale(outward, STEP)))) continue;
    if (depth > COINCIDENT) findings.pokes.push({ bone, piece, point: posed, depth });
    else if (liesAlong(itemAt(posedPieces, cover), posed, outward)) findings.flush.push({ bone, piece, point: posed });
  }
  return findings;
}

// Whether a face of the covering piece's solid within a coincident distance of `p` lies in the plane of the skin there,
// whose normal is `normal`, and faces the way the skin does: only then do the two draw in a tie over an area. A face of
// another piece is no cover's, and a face turned away is the far side of a shell the skin lies inside. A face crossing
// the skin edge-on meets it along a line, with the skin to one side inside the piece and to the other outside it, where
// its own samples poke if it is covered.
/**
 * @param {Solid} solid
 * @param {Vec3} p
 * @param {Vec3} normal
 */
function liesAlong({ tree, local }, p, normal) {
  const q = local(p);
  const across = sub(local(add(p, normal)), q);
  return facesNear(tree, q).some(
    ([a, b, c]) => dot(normalize(cross(sub(b, a), sub(c, a))), normalize(across)) >= PARALLEL,
  );
}

// The triangles under `node` within a coincident distance of `p`.
/**
 * @param {Tree} node
 * @param {Vec3} p
 * @returns {readonly Triangle[]}
 */
const facesNear = (node, p) => {
  if (boxDistance(node.bounds, p) > COINCIDENT) return [];
  if (node.faces) return node.faces.filter((face) => triangleDistance(p, face) <= COINCIDENT);
  return node.children.flatMap((child) => facesNear(child, p));
};

/**
 * A closed mesh as a gear check reads it: `depth(p)`, how far `p` lies outside it, negative inside, and `reach(p, dir)`,
 * how far the ray from `p` along the unit vector `dir` runs before it meets the mesh beyond a coincident face, Infinity
 * when it misses. They answer a gear piece's question, how far a point stands off the surface beneath it.
 * @param {Mesh} mesh
 */
export function meshProbe(mesh) {
  const solid = carried(solidOf(mesh), STILL);
  return {
    /** @param {Vec3} p */
    depth: (p) => signedDepth(solid, p),
    /**
     * @param {Vec3} p
     * @param {Vec3} dir
     */
    reach: (p, dir) => firstHit(solid.tree, p, dir, Infinity),
  };
}
