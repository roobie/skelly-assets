// @ts-check
/** @import { Mat3, Transform, Vec3 } from '../packages/construct/src/foundation/math.ts' */
/** @import { Rest, RestPiece } from '../../site/clearance.mjs' */
/** @import { Rig } from '../../site/kinematics.mjs' */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  COINCIDENT,
  clearanceProbe,
  coverage,
  posedSolid,
  sampledSurface,
  signedDepth,
} from '../../site/clearance.mjs';
import { applyPoint, IDENTITY_M, length, rotAxis, rotZ } from '../../site/kinematics.mjs';
import { perAxis } from '../packages/construct/src/foundation/math.ts';
import { CLEAN, counted } from './findings.mjs';
import { itemAt } from './itemAt.mjs';

/**
 * A closed axis-aligned box of 12 triangles about `centre`.
 * @param {Vec3} size
 * @param {Vec3} [centre]
 * @returns {{ positions: number[]; indices: number[] }}
 */
const boxMesh = ([w, h, d], centre = [0, 0, 0]) => {
  /** @type {number[]} */
  const positions = [];
  for (const z of [-d / 2, d / 2])
    for (const y of [-h / 2, h / 2])
      for (const x of [-w / 2, w / 2]) positions.push(x + centre[0], y + centre[1], z + centre[2]);
  const indices = [
    0,
    2,
    1,
    1,
    2,
    3,
    4,
    5,
    6,
    5,
    7,
    6, // z faces
    0,
    1,
    4,
    1,
    5,
    4,
    2,
    6,
    3,
    3,
    6,
    7, // y faces
    0,
    4,
    2,
    2,
    4,
    6,
    1,
    3,
    5,
    3,
    7,
    5, // x faces
  ];
  return { positions, indices };
};

/**
 * Two meshes as one, as a part or a piece built of shells that overlap.
 * @param {{ positions: number[]; indices: number[] }} a
 * @param {{ positions: number[]; indices: number[] }} b
 */
const union = (a, b) => ({
  positions: [...a.positions, ...b.positions],
  indices: [...a.indices, ...b.indices.map((i) => i + a.positions.length / 3)],
});

// Two bones hanging down the y axis, an upper arm and a forearm below it, each a 0.1 m thick part.
/** @type {Rig} */
const rig = {
  bones: [
    { id: 'upper', parent: null, head: [0, 0, 0], tail: [0, -0.3, 0] },
    { id: 'fore', parent: 'upper', head: [0, -0.3, 0], tail: [0, -0.6, 0] },
  ],
};
/** @type {Rest['body']} */
const body = [
  { bone: 'upper', mesh: boxMesh([0.1, 0.3, 0.1], [0, -0.15, 0]) },
  { bone: 'fore', mesh: boxMesh([0.1, 0.3, 0.1], [0, -0.45, 0]) },
];
const upperArm = itemAt(body, 0);
/**
 * A sleeve from a centimetre above the shoulder, so the arm's end lies inside it, `length` down the arm.
 * @param {number} width
 * @param {number} [length]
 */
const sleeveMesh = (width, length = 0.3) => boxMesh([width, length + 0.01, width], [0, 0.005 - length / 2, 0]);
/**
 * @param {number} width
 * @param {number} [length]
 * @returns {RestPiece}
 */
const sleeve = (width, length) => ({ piece: 'sleeve', bone: 'upper', mesh: sleeveMesh(width, length) });
/** @type {Transform} */
const identity = { r: IDENTITY_M, t: [0, 0, 0] };
/** @type {Map<string, Transform>} */
const still = new Map(rig.bones.map(({ id }) => [id, identity]));

test('a sleeve that encloses its arm is clean at rest', () => {
  assert.deepEqual(counted(clearanceProbe(rig, { body, pieces: [sleeve(0.12)] })(still)), CLEAN);
});

test('a sleeve a millimetre narrower than its arm lets the arm poke through at rest', () => {
  const { pokes } = clearanceProbe(rig, { body, pieces: [sleeve(0.099)] })(still);
  assert.ok(pokes.length > 0);
  assert.ok(
    pokes.every(({ bone }) => bone === 'upper'),
    'only the sleeved bone is covered',
  );
});

test("a sleeve whose faces lie on its arm's is flush, not poked through", () => {
  const { pokes, flush } = clearanceProbe(rig, { body, pieces: [sleeve(0.1)] })(still);
  assert.equal(pokes.length, 0);
  assert.ok(flush.length > 0 && flush.every(({ bone }) => bone === 'upper'));
});

test("a forearm sleeve whose rim ends exactly on a row of the upper arm's samples crosses them edge-on, not flush", () => {
  // The rim meets the upper arm's sides along a line, which draws no tie: the side below it is inside the sleeve, the
  // side above it is bare and uncovered.
  const onSide = sampledSurface(upperArm.mesh).find(({ normal, point }) => normal[0] === 1 && point[1] < -0.25);
  assert.ok(onSide !== undefined, 'the upper arm has a sample on its side below the elbow row');
  const top = onSide.point[1];
  /** @type {RestPiece} */
  const cuffed = { piece: 'sleeve', bone: 'fore', mesh: boxMesh([0.12, top + 0.61, 0.12], [0, (top - 0.61) / 2, 0]) };
  assert.ok(signedDepth(posedSolid(cuffed.mesh, identity), onSide.point) <= COINCIDENT, 'the rim crosses the sample');
  assert.deepEqual(counted(clearanceProbe(rig, { body, pieces: [cuffed] })(still)), CLEAN);
});

test("a face turned away from the skin's side is not flush with it", () => {
  // A sleeve whose faces on the arm's sides are wound inwards, so they lie in the skin's plane facing the arm.
  const { positions, indices } = sleeveMesh(0.1);
  const inwards = indices.flatMap((_, i) => {
    if (i % 3) return [];
    const a = itemAt(indices, i),
      b = itemAt(indices, i + 1),
      c = itemAt(indices, i + 2);
    const onSide = [a, b, c].every((v) => Math.abs(itemAt(positions, v * 3)) === 0.05);
    return onSide ? [a, c, b] : [a, b, c];
  });
  /** @type {RestPiece} */
  const turned = { piece: 'sleeve', bone: 'upper', mesh: { positions, indices: inwards } };
  assert.equal(clearanceProbe(rig, { body, pieces: [turned] })(still).flush.length, 0);
});

test('an arm face shared with a shell inside the sleeve is hidden, not flush', () => {
  /** @type {RestPiece} */
  const lined = { piece: 'sleeve', bone: 'upper', mesh: union(sleeveMesh(0.12), sleeveMesh(0.1)) };
  assert.deepEqual(counted(clearanceProbe(rig, { body, pieces: [lined] })(still)), CLEAN);
});

test('a piece passing through a part beneath its face covers that face, and nothing beyond its end', () => {
  // A sleeve run past the elbow over a forearm wider than it: the forearm's sides poke out of the sleeve's lower end.
  const wide = [upperArm, { bone: 'fore', mesh: boxMesh([0.14, 0.3, 0.14], [0, -0.45, 0]) }];
  const { pokes } = clearanceProbe(rig, { body: wide, pieces: [sleeve(0.12, 0.4)] })(still);
  assert.ok(pokes.length > 0);
  assert.ok(
    pokes.every(({ bone, point }) => bone === 'fore' && point[1] >= -0.4),
    'the forearm below the cuff is not covered',
  );
});

test("a ray in the plane of a shell's foot leaves its part through the last face it meets, not never", () => {
  // A block with a slab standing on its middle and running on past it: the ray from the block's face straight in runs
  // along the slab's foot, which counts it inside the slab past the block's far face, where it meets no face again. A
  // piece the ray meets further on lies past the middle of the part, so it covers nothing of the block's face. The sizes
  // are powers of two, so the ray lies exactly in the foot's plane.
  const block = boxMesh([0.25, 0.25, 0.25]);
  const slab = boxMesh([0.5, 0.25, 0.25], [-0.125, 0.125, 0]);
  /** @type {Rig} */
  const spine = { bones: [{ id: 'spine', parent: null, head: [0, 0.125, 0], tail: [0, -0.125, 0] }] };
  /** @type {Rest} */
  const rest = {
    body: [{ bone: 'spine', part: 'torso', mesh: union(block, slab) }],
    pieces: [{ piece: 'bag', bone: 'spine', mesh: boxMesh([0.0625, 0.0625, 0.0625], [-0.25, 0, 0]) }],
  };
  assert.equal(coverage(spine, rest)('spine', { point: [0.125, 0, 0], normal: [1, 0, 0], region: undefined }), -1);
});

test('a piece passes beneath none of a part across its joint that it names bare', () => {
  // The sleeve runs past the elbow over the wider forearm, whose sides would poke out of it, but leaves the forearm bare.
  const named = { body: body.map((part) => ({ ...part, part: part.bone })), pieces: [sleeve(0.12, 0.4)] };
  const wide = [itemAt(named.body, 0), { ...itemAt(named.body, 1), mesh: boxMesh([0.14, 0.3, 0.14], [0, -0.45, 0]) }];
  const bare = { ...itemAt(named.pieces, 0), bare: ['fore'] };
  assert.ok(clearanceProbe(rig, { body: wide, pieces: named.pieces })(still).pokes.length > 0);
  assert.deepEqual(counted(clearanceProbe(rig, { body: wide, pieces: [bare] })(still)), CLEAN);
});

test("a piece hung against a part's side covers none of the rest of the part", () => {
  /** @type {RestPiece} */
  const bag = { piece: 'bag', bone: 'upper', mesh: boxMesh([0.06, 0.1, 0.06], [0.08, -0.153, 0.007]) };
  assert.deepEqual(counted(clearanceProbe(rig, { body, pieces: [bag] })(still)), CLEAN);
});

test('a joint that turns a covered part out of its piece pokes, and one that turns a part into a piece sinks', () => {
  // The sleeve runs past the elbow, covering the top of the forearm at rest. Swinging the forearm away pulls that out;
  // sliding the upper arm, sleeve and all, down and aside drives the sleeve's wall through the forearm.
  const probe = clearanceProbe(rig, { body, pieces: [sleeve(0.12, 0.4)] });
  assert.deepEqual(counted(probe(still)), CLEAN);
  /** @type {Vec3} */
  const elbow = [0, -0.3, 0];
  /**
   * @param {Mat3} r
   * @param {Vec3} about
   * @returns {Transform}
   */
  const about = (r, [x, y, z]) => ({
    r,
    t: [
      x - (r[0] * x + r[1] * y + r[2] * z),
      y - (r[3] * x + r[4] * y + r[5] * z),
      z - (r[6] * x + r[7] * y + r[8] * z),
    ],
  });
  const forearmOut = new Map(still).set('fore', about(rotZ(90), elbow));
  const { pokes } = probe(forearmOut);
  assert.ok(pokes.length > 0 && pokes.every(({ bone }) => bone === 'fore'));
  const shoulderIn = new Map(still).set('upper', { r: IDENTITY_M, t: [-0.06, -0.25, 0] });
  const { sinks } = probe(shoulderIn);
  assert.ok(sinks.length > 0 && sinks.every(({ piece, into }) => piece === 'sleeve' && into === 'fore'));
});

test('a piece already sunk into the body at rest is its fit, not a sink', () => {
  // A sleeve thinner than the arm along z but wider along x passes through the arm's sides by design.
  /** @type {Rest} */
  const sunk = { body, pieces: [{ piece: 'sleeve', bone: 'upper', mesh: boxMesh([0.12, 0.3, 0.06], [0, -0.15, 0]) }] };
  assert.equal(clearanceProbe(rig, sunk)(still).sinks.length, 0);
});

test('a piece driven into the body inside another piece is a seam, not a sink', () => {
  // A cuff riding the forearm inside the sleeve's lower end: sliding the upper arm aside drives the sleeve through the
  // forearm, but where it passes inside the cuff the garment only overlaps itself.
  /** @type {RestPiece} */
  const cuff = { piece: 'cuff', bone: 'fore', mesh: boxMesh([0.3, 0.1, 0.3], [0, -0.35, 0]) };
  const probe = clearanceProbe(rig, { body, pieces: [sleeve(0.12, 0.4), cuff] });
  const { sinks, seams } = probe(new Map(still).set('upper', { r: IDENTITY_M, t: [-0.06, -0.25, 0] }));
  assert.ok(seams.some(({ piece, into }) => piece === 'sleeve' && into === 'fore'));
  const sleeveSinks = sinks.filter(({ piece }) => piece === 'sleeve');
  assert.ok(
    sleeveSinks.length > 0 && sleeveSinks.every(({ point }) => point[1] < -0.4),
    'the sleeve sinks only below the cuff',
  );
});

test("a piece that declares the regions it covers passes beneath none of its part's other regions", () => {
  // A torso of a trunk and shoulders standing proud of it, as the export marks its regions, and a top over the trunk
  // whose side walls rise beneath the shoulders' sides, as a tank top's armholes lie beneath the deltoids.
  const trunk = boxMesh([0.4, 0.4, 0.2], [0, 0.2, 0]);
  const shoulders = boxMesh([0.5, 0.2, 0.2], [0, 0.5, 0]);
  /** @type {Rig} */
  const spine = { bones: [{ id: 'spine', parent: null, head: [0, 0, 0], tail: [0, 0.6, 0] }] };
  /** @type {Rest['body']} */
  const torsoBody = [
    {
      bone: 'spine',
      part: 'torso',
      mesh: {
        ...union(trunk, shoulders),
        pieces: [...Array.from({ length: 12 }, () => 'trunk'), ...Array.from({ length: 12 }, () => 'shoulders')],
      },
    },
  ];
  /**
   * @param {number} width
   * @param {readonly string[] | undefined} covers
   * @returns {RestPiece}
   */
  const top = (width, covers) => ({
    piece: 'top',
    bone: 'spine',
    covers,
    mesh: boxMesh([width, 0.517, 0.22], [0, 0.25, 0]),
  });
  /** @param {RestPiece} piece */
  const probe = (piece) => clearanceProbe(spine, { body: torsoBody, pieces: [piece] })(new Map([['spine', identity]]));
  assert.deepEqual(counted(probe(top(0.42, ['trunk']))), CLEAN, 'the bare shoulders are not meant to be covered');
  assert.ok(
    probe(top(0.42, undefined)).pokes.length > 0,
    'without a declaration the shoulders are meant to be covered',
  );
  const { pokes } = probe(top(0.38, ['trunk']));
  assert.ok(
    pokes.length > 0 && pokes.every(({ point }) => point[1] <= 0.4),
    'a top too narrow for the trunk it covers still lets it poke',
  );
});

test('a piece sunk into a part it is not meant to cover, or met only past the middle of a part, covers none of it', () => {
  // A leg standing on the ground with an arm hanging beside it, joined only through the hips: a shin with a foot
  // reaching forward from the ankle, and a hand whose glove cuff sinks into the thigh, as a gauntlet's cuff at the hip.
  // Each piece passes inside a part, and a ray from that part's far side, straight in, meets it: across the whole thigh
  // to the cuff, and up through the whole foot from the sole to the shin guard's rim sunk into its top, below the foot's
  // bone at the ankle. Neither is skin the garment fails to cover, however long the ray.
  /** @type {Rig} */
  const limbs = {
    bones: [
      { id: 'hips', parent: null, head: [0, 0, 0], tail: [0, 0.1, 0] },
      { id: 'thigh', parent: 'hips', head: [0, 0, 0], tail: [0, -0.4, 0] },
      { id: 'shin', parent: 'thigh', head: [0, -0.4, 0], tail: [0, -0.72, 0] },
      { id: 'foot', parent: 'shin', head: [0, -0.72, 0], tail: [0, -0.72, 0.2] },
      { id: 'hand', parent: 'hips', head: [0.13, -0.05, 0], tail: [0.13, -0.2, 0] },
    ],
  };
  /** @type {Rest['body']} */
  const legs = [
    { bone: 'thigh', mesh: boxMesh([0.14, 0.4, 0.14], [0, -0.2, 0]) },
    { bone: 'shin', mesh: boxMesh([0.1, 0.34, 0.1], [0, -0.57, 0]) },
    { bone: 'foot', mesh: boxMesh([0.08, 0.12, 0.26], [0, -0.76, 0.05]) },
    { bone: 'hand', mesh: boxMesh([0.04, 0.15, 0.08], [0.13, -0.125, 0]) },
  ];
  /** @type {RestPiece} */
  const cuff = { piece: 'cuff', bone: 'hand', mesh: boxMesh([0.1, 0.08, 0.1], [0.11, -0.08, 0]) };
  /**
   * @param {number} width
   * @returns {RestPiece}
   */
  const guard = (width) => ({ piece: 'guard', bone: 'shin', mesh: boxMesh([width, 0.3, width], [0, -0.58, 0]) });
  /** @type {Map<string, Transform>} */
  const rest = new Map(limbs.bones.map(({ id }) => [id, identity]));
  /** @param {readonly RestPiece[]} pieces */
  const probe = (pieces) => clearanceProbe(limbs, { body: legs, pieces })(rest);
  assert.deepEqual(counted(probe([cuff, guard(0.12)])), CLEAN, 'neither the thigh nor the sole pokes through');
  const { pokes } = probe([cuff, guard(0.096)]);
  assert.ok(
    pokes.length > 0 && pokes.every(({ bone, piece }) => bone === 'shin' && piece === 'guard'),
    'a shin guard too narrow for its shin still lets the shin poke through',
  );
});

test('a probe refuses a pose missing a bone', () => {
  const probe = clearanceProbe(rig, { body, pieces: [sleeve(0.12)] });
  assert.throws(() => probe(new Map([['upper', identity]])), /no transform for bone fore/);
});

test('a solid of many triangles gives every probe its exact signed distance within reach and only its side beyond', () => {
  // A cube of half-size 1, each face a grid of triangles, turned off the axes so the search over its triangles has
  // many levels to prune. Its signed distance is known in closed form.
  const n = 6;
  /** @type {number[]} */
  const positions = [];
  /** @type {number[]} */
  const indices = [];
  for (let a = 0; a < 3; a++)
    for (const side of [-1, 1]) {
      const base = positions.length / 3;
      for (let i = 0; i <= n; i++)
        for (let j = 0; j <= n; j++) {
          /** @type {number[]} */
          const corner = [0, 0, 0];
          corner[a] = side;
          corner[(a + 1) % 3] = -1 + (2 * i) / n;
          corner[(a + 2) % 3] = -1 + (2 * j) / n;
          positions.push(...corner);
        }
      /**
       * @param {number} i
       * @param {number} j
       */
      const at = (i, j) => base + i * (n + 1) + j;
      for (let i = 0; i < n; i++)
        for (let j = 0; j < n; j++)
          indices.push(at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j), at(i + 1, j + 1), at(i, j + 1));
    }
  /** @type {Transform} */
  const transform = { r: rotAxis([1, 2, 3], 37), t: [0.1, -0.2, 0.05] };
  const solid = posedSolid({ positions, indices }, transform);
  /** @param {Vec3} q */
  const exact = (q) => {
    const out = perAxis((i) => Math.max(Math.abs(q[i]) - 1, 0));
    return out.some((x) => x > 0) ? length(out) : -Math.min(...q.map((x) => 1 - Math.abs(x)));
  };
  const reach = 0.5;
  const steps = [-1.9, -1.3, -0.7, -0.15, 0.35, 0.9, 1.15, 1.6];
  for (const x of steps)
    for (const y of steps)
      for (const z of steps) {
        /** @type {Vec3} */
        const q = [x, y, z];
        const d = exact(q),
          depth = signedDepth(solid, applyPoint(transform, q), reach);
        if (Math.abs(d) <= reach) assert.ok(Math.abs(depth - d) < 1e-9, `${q}: ${depth}, not ${d}`);
        else assert.equal(depth, d < 0 ? -Infinity : Infinity, `${q}`);
      }
});
