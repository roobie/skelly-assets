// @ts-check
/** @import { Vec3 } from '../packages/construct/src/foundation/math.ts' */
/** @import { LooseSite, PartMesh, PieceSite, WornSite } from '../dress.mjs' */
/** @import { MeshesOf, PartBoundRig } from '../dollRig.mjs' */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { hideCovered } from '../../site/hiding.mjs';
import { lookup } from '../../site/lookup.mjs';
import { coverGaps, coverMargins } from '../dollRig.mjs';

/** @typedef {{ positions: number[]; indices: number[] }} BoxMesh */
/** @typedef {BoxMesh & { part: string; piece?: string }} BoxPart A box a model draws as one primitive of `part`. */

/**
 * A closed axis-aligned box of 12 triangles from `min` to `max`, in tenths of a metre, so the probe's sampling at its
 * pitch stays quick.
 * @param {Vec3} min
 * @param {Vec3} max
 * @returns {BoxMesh}
 */
const boxMesh = (min, max) => {
  /** @type {number[]} */
  const positions = [];
  for (const z of [min[2], max[2]])
    for (const y of [min[1], max[1]]) for (const x of [min[0], max[0]]) positions.push(x / 10, y / 10, z / 10);
  const indices = [
    0, 2, 1, 1, 2, 3, 4, 5, 6, 5, 7, 6, 0, 1, 4, 1, 5, 4, 2, 6, 3, 3, 6, 7, 0, 4, 2, 2, 4, 6, 1, 3, 5, 3, 7, 5,
  ];
  return { positions, indices };
};
/** @type {Omit<PartMesh, 'part'>} */
const NOTHING = { positions: [], indices: [], pieces: [] };
/** @param {readonly BoxPart[]} meshes */
const merged = (meshes) =>
  meshes.reduce(
    (a, b) => ({
      positions: [...a.positions, ...b.positions],
      indices: [...a.indices, ...b.indices.map((i) => i + a.positions.length / 3)],
      pieces: [...a.pieces, ...Array.from({ length: b.indices.length / 3 }, () => b.piece)],
    }),
    NOTHING,
  );

// A torso of two closed regions, as the export keeps them: the trunk below the armpit and the shoulders above it, and
// an arm beside it on its own bone.
/** @type {Record<'trunk' | 'shoulders', BoxMesh>} */
const regions = {
  trunk: boxMesh([-0.2, 0, -0.1], [0.2, 0.4, 0.1]),
  shoulders: boxMesh([-0.25, 0.4, -0.1], [0.25, 0.6, 0.1]),
};
/** @type {PartBoundRig} */
const rig = {
  bones: [
    { id: 'spine', parent: null, head: [0, 0, 0], tail: [0, 0.06, 0], bind: { part: 'torso', side: 'centre' } },
    { id: 'arm', parent: 'spine', head: [0.03, 0.06, 0], tail: [0.03, 0, 0], bind: { part: 'arm', side: 'right' } },
  ],
};
/** @type {Readonly<Record<string, readonly BoxPart[]>>} */
const meshes = {
  doll: [
    ...Object.entries(regions).map(([piece, mesh]) => ({ part: 'torso', piece, ...mesh })),
    { part: 'arm', ...boxMesh([0.26, 0, -0.04], [0.34, 0.6, 0.04]) },
  ],
  // A coat over the whole torso, a tank top over the trunk with its neckline above the armpit, one whose hem stops
  // short of the armpit, and a cape the arm wears beside the torso, as big as the coat.
  coat: [{ part: 'coat', ...boxMesh([-0.27, -0.02, -0.12], [0.27, 0.62, 0.12]) }],
  tank: [{ part: 'tank', ...boxMesh([-0.21, -0.02, -0.11], [0.21, 0.45, 0.11]) }],
  crop: [{ part: 'crop', ...boxMesh([-0.21, 0.1, -0.11], [0.21, 0.45, 0.11]) }],
  cape: [{ part: 'cape', ...boxMesh([-0.27, -0.02, -0.12], [0.27, 0.62, 0.12]) }],
};
// `meshesOf` as tools/dress.mjs, `modelMeshes`, gives it: the kept primitives merged per part.
/** @type {MeshesOf} */
const meshesOf = (id, keep = () => true) => {
  const kept = lookup(meshes, id, 'model').filter(({ part, piece }) => keep(part, piece));
  return [...new Set(kept.map(({ part }) => part))].map((part) => ({
    part,
    ...merged(kept.filter((primitive) => primitive.part === part)),
  }));
};
/** @type {LooseSite} */
const doll = { model: 'doll', at: [0, 0, 0] };
/**
 * @param {string} model
 * @param {readonly string[]} covers
 * @param {string} [part]
 * @param {string} [side]
 * @returns {PieceSite}
 */
const worn = (model, covers, part = 'torso', side = 'centre') => ({
  model,
  part,
  side,
  at: [0, 0, 0],
  covers,
  bodySite: 0,
});
/** @param {...WornSite} pieces */
const gaps = (...pieces) =>
  coverGaps(rig, [doll, ...pieces], meshesOf).map(({ piece, name, open }) => [piece, name, typeof open]);

test('a piece that encloses the whole part may hide it, or each region of it', () => {
  assert.deepEqual(gaps(worn('coat', ['torso'])), []);
  assert.deepEqual(gaps(worn('coat', ['trunk', 'shoulders'])), []);
});

test('a partial garment may hide the region it encloses, and not the regions it leaves bare', () => {
  assert.deepEqual(gaps(worn('tank', ['trunk'])), []);
  assert.deepEqual(gaps(worn('tank', ['shoulders'])), [['tank', 'shoulders', 'number']]);
  assert.deepEqual(gaps(worn('tank', ['torso'])), [['tank', 'torso', 'number']]);
});

test("a hem that stops short of a hidden region's edge opens a gap", () => {
  assert.deepEqual(gaps(worn('crop', ['trunk'])), [['crop', 'trunk', 'number']]);
});

test('only the pieces riding the hidden part copy cover it, since only they move with it', () => {
  /** @type {PieceSite} */
  const onArm = { model: 'cape', part: 'arm', side: 'right', at: [0, 0, 0] };
  assert.deepEqual(gaps(worn('crop', ['trunk']), onArm), [['crop', 'trunk', 'number']]);
});

test('a name that hides nothing of the part copy is refused', () => {
  assert.deepEqual(gaps(worn('coat', ['hood'])), [['coat', 'hood', 'string']]);
});

test("a declaration's margin is the least depth its pieces enclose the hidden surface by, negative where skin shows", () => {
  /**
   * @param {...WornSite} pieces
   * @returns {[name: string, margin: number, end: number, open: number][]}
   */
  const margin = (...pieces) =>
    coverMargins(rig, [doll, ...pieces], meshesOf).map(({ name, margin: m, end, open }) => [
      name,
      +m.toFixed(4),
      +end.toFixed(4),
      open,
    ]);
  // The coat stands 2 mm off every face of the torso, the tank 1 mm off the trunk's sides and 2 mm below its foot, the
  // face along the spine, and the crop's hem 1 cm above that foot.
  assert.deepEqual(margin(worn('coat', ['torso'])), [['torso', 0.002, 0.002, 0]]);
  assert.deepEqual(margin(worn('tank', ['trunk'])), [['trunk', 0.001, 0.002, 0]]);
  const [crop] = margin(worn('crop', ['trunk']));
  assert.ok(crop, 'the crop top declares one cover, whose margin is read');
  const [, across, end, open] = crop;
  assert.ok(across < 0 && open > 0);
  assert.equal(end, -0.01);
});

test('a drawer hides the covered regions of the part copy a piece is drawn on, and nothing else', () => {
  /** @param {string} [piece] */
  const mesh = (piece) => Object.assign(new THREE.Mesh(new THREE.BufferGeometry()), piece ? { name: piece } : {});
  /**
   * @param {string} name
   * @param {THREE.Mesh[]} children
   */
  const part = (name, children) => Object.assign(new THREE.Group(), { userData: { part: name } }).add(...children);
  const bust = new THREE.Group().add(
    part(
      'torso',
      ['trunk', 'shoulders'].map((piece) => {
        const m = mesh(piece);
        m.geometry.userData.piece = piece;
        return m;
      }),
    ),
    part('arm', [mesh()]),
  );
  const shown = () => {
    /** @type {string[]} */
    const names = [];
    bust.traverse((o) => {
      if (!(o instanceof THREE.Mesh && o.visible)) return;
      const owner = o.parent?.userData.part;
      if (typeof owner !== 'string') throw new Error('every mesh of the bust sits in a part group that names its part');
      names.push(o.name || owner);
    });
    return names.sort();
  };
  hideCovered([bust, new THREE.Group()], [doll, worn('tank', ['trunk'])]);
  assert.deepEqual(shown(), ['arm', 'shoulders']);
  hideCovered([bust, new THREE.Group()], [doll, worn('coat', ['torso'])]);
  assert.deepEqual(shown(), ['arm']);
});
