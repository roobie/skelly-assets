/** @import { Mesh, Object3D } from 'three' */
/** @import { Motion } from '../packages/motion/src/motion.ts' */
/** @import { Vec3 } from '../packages/construct/src/foundation/math.ts' */
/** @import { Rig } from '../../site/kinematics.mjs' */
/** @import { Loaded, ShowcaseModel, SitedEntry, WearableModel } from '../../site/render.mjs' */
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';

// site/ has no packages of its own, since the page takes three from its import map, so the test lends it the tools' copy.
/** @param {string} specifier */
const lent = (specifier) => specifier === 'three' || specifier.startsWith('three/');
registerHooks({
  resolve: (specifier, context, next) =>
    next(specifier, lent(specifier) ? { ...context, parentURL: import.meta.url } : context),
});
const THREE = await import('three');
const {
  atStop,
  attributeOf,
  carryShade,
  explodable,
  hasSmooth,
  itemAt,
  movers,
  registerModels,
  siteNode,
  smoothEntry,
  spread,
  stillInstance,
  swing,
  viewerClips,
  wornEntry,
} = await import('../../site/render.mjs');

/** @type {Motion} */
const door = {
  stages: [{ kind: 'hinge', axis: { from: [1, 0, 0], to: [1, 1, 0] }, angle: 90, share: 1 }],
  stops: [
    { name: 'rest', clock: 0 },
    { name: 'open', clock: 1 },
  ],
};

/**
 * A models.json model with what the filter reads of it; `own` is what the renderer reads.
 * @param {string} id
 * @param {Omit<ShowcaseModel, 'id' | 'title' | 'keywords' | 'form' | 'tags'>} own
 * @returns {ShowcaseModel}
 */
const modelOf = (id, own) => ({ id, title: id, keywords: [], form: 'atom', tags: {}, ...own });

/**
 * What loading a model gives, with no clips, body or materials but the ones `own` names.
 * @param {Partial<Loaded>} [own]
 * @returns {Loaded}
 */
const loadedOf = (own = {}) => ({
  scene: new THREE.Group(),
  clips: null,
  body: null,
  triangles: 0,
  materials: [],
  ...own,
});

/**
 * @param {string} name
 * @param {Vec3} at
 */
const placed = (name, at) => {
  const part = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.5));
  part.name = name;
  part.position.fromArray(at);
  return part;
};

test('a part that opens still comes apart in the exploded view, whatever its pose', () => {
  const scene = new THREE.Group();
  const shell = placed('shell', [0, 0, 0]);
  const panel = placed('door', [1.5, 0, 0]);
  scene.add(siteNode(shell, false), siteNode(panel, true));
  const moving = movers(scene, { moving: [{ index: 1, layers: [door] }] });
  for (const clock of [0, 1]) {
    swing(moving, clock);
    const parts = explodable(scene, { id: 'door', sites: [] });
    /** @param {number} share */
    const where = (share) => {
      spread(parts, share);
      scene.updateMatrixWorld(true);
      return panel.getWorldPosition(new THREE.Vector3());
    };
    const moved = where(1).sub(where(0));
    assert.ok(moved.length() > 0.01, `the door stays put when exploded at clock ${clock}`);
    assert.ok(moved.distanceTo(itemAt(parts, 1).offset) < 1e-9);
  }
});

test('a model, a vehicle or a worn view is drawn smooth only when everything it shows has a smooth copy', () => {
  /** @param {string} id */
  const copy = (id) => ({ file: `pack.smooth/${id}.glb`, bytes: 10 });
  const panelCopy = copy('panel');
  const panel = modelOf('panel', { file: 'pack/panel.glb', bytes: 30, smooth: panelCopy });
  const doll = modelOf('doll', { file: 'pack/doll.glb', bytes: 40, smooth: copy('doll') });
  const mob = modelOf('mob', { file: 'mobs/mob.glb', bytes: 50 });
  registerModels([panel, doll, mob]);
  const smooth = smoothEntry(panel);
  assert.deepEqual([smooth.file, smooth.bytes], [panelCopy.file, panelCopy.bytes]);
  assert.notEqual(smooth.id, panel.id, 'the smooth copy would share the voxel file in the load cache');
  assert.ok(!hasSmooth(mob));
  /** @type {SitedEntry} */
  const vehicle = {
    id: 'cart',
    sites: [
      { site: 'left', model: 'panel', at: [0, 0, 0] },
      { site: 'right', model: 'panel', at: [1, 0, 0] },
    ],
  };
  assert.ok(hasSmooth(vehicle));
  assert.ok(smoothEntry(vehicle).smoothSites);
  assert.deepEqual(smoothEntry(vehicle).sites, vehicle.sites);
  assert.ok(!hasSmooth({ id: 'mixed', sites: [...vehicle.sites, { site: 'rider', model: 'mob', at: [0, 1, 0] }] }));
  /** @type {WearableModel} */
  const vest = {
    ...modelOf('vest', { file: 'pack/vest.glb', bytes: 20 }),
    worn: [
      { model: 'doll', at: [0, 0, 0] },
      { model: 'panel', at: [0, 0, 0] },
    ],
  };
  assert.ok(hasSmooth(wornEntry(vest)));
});

test("a gun's stop stands its action and the parts that move outside it there, each by its own motion", () => {
  /**
   * @param {number} travel
   * @returns {Motion}
   */
  const slide = (travel) => ({
    stages: [{ kind: 'slide', direction: [1, 0, 0], travel, share: 1 }],
    stops: [
      { name: 'rest', clock: 0 },
      { name: 'open', clock: 1 },
    ],
  });
  const scene = new THREE.Group();
  /**
   * @param {string} id
   * @param {string} family
   */
  const part = (id, family) => {
    const node = placed(id, [0, 0, 0]);
    node.userData = { part: id, family };
    scene.add(node);
  };
  part('carrier', 'bolt-carrier');
  part('cover', 'port-cover');
  const entry = modelOf('gun', {
    file: 'pack/gun.glb',
    bytes: 1,
    action: { parts: { carrier: { node: 'carrier:bolt-carrier', motion: slide(-1) } } },
    moving: [{ node: 'cover:port-cover', motion: slide(2) }],
  });
  const posed = atStop(scene, loadedOf(), entry, 'open');
  posed.updateMatrixWorld(true);
  /** @param {string} id */
  const xOf = (id) => {
    const node = posed.getObjectByName(id);
    assert.ok(node, `the posed gun keeps its ${id} node`);
    return node.getWorldPosition(new THREE.Vector3()).x;
  };
  assert.ok(Math.abs(xOf('carrier') + 1) < 1e-9, 'the carrier strokes');
  assert.ok(Math.abs(xOf('cover') - 2) < 1e-9, 'the cover opens');
});

test('a stop only the carrier names stands the carrier there and leaves the rider at rest', () => {
  /** @type {Motion} */
  const carrier = {
    stages: [{ kind: 'slide', direction: [1, 0, 0], travel: 2, share: 1 }],
    stops: [
      { name: 'rest', clock: 0 },
      { name: 'out', clock: 0.5 },
    ],
  };
  const scene = new THREE.Group();
  const panel = placed('door', [0, 0, 0]);
  scene.add(siteNode(panel, true));
  const loaded = loadedOf({ moving: [{ index: 0, layers: [carrier, door] }] });
  const posed = atStop(scene, loaded, modelOf('cart', { file: 'pack/cart.glb', bytes: 1 }), 'out');
  posed.updateMatrixWorld(true);
  assert.ok(Math.abs(panel.getWorldPosition(new THREE.Vector3()).x - 1) < 1e-9);
  assert.ok(Math.abs(panel.getWorldQuaternion(new THREE.Quaternion()).w - 1) < 1e-9, 'the rider stays shut');
});

const posed = { kind: 'pose', loop: true, frames: [{ root: [0, 0, 0], rotations: {} }] };

test('the viewer offers a button for a clip and for each playable clip of a group, named for the clip', () => {
  const set = {
    idle: { slack: { base: {}, motion: [] } },
    move: { trudge: posed, shamble: posed },
    perceive: { unaware: posed, alerted: posed },
    attack: { 'lunge-grab': { kind: 'overlay' }, 'two-hand-swing': posed },
    jump: posed,
    flinch: { light: { kind: 'overlay' }, heavy: posed },
    death: { forward: posed },
    hit: posed,
    spitDraw: posed,
    walk: posed,
  };
  assert.deepEqual(
    viewerClips(set).map(({ path, label, group }) => [path, label, group]),
    [
      ['walk', 'Walk', undefined],
      ['move/trudge', 'Trudge', 'Move'],
      ['move/shamble', 'Shamble', 'Move'],
      ['perceive/unaware', 'Unaware', 'Perceive'],
      ['perceive/alerted', 'Alerted', 'Perceive'],
      ['attack/two-hand-swing', 'Two hand swing', 'Attack'],
      ['jump', 'Jump', undefined],
      ['flinch/heavy', 'Heavy', 'Flinch'],
    ],
  );
});

test('a set holding every viewer key lists them in CLIP_BUTTONS order', () => {
  const set = {
    idle: posed,
    flinch: posed,
    jump: posed,
    pounce: posed,
    attack: posed,
    perceive: posed,
    move: posed,
    walk: posed,
  };
  assert.deepEqual(
    viewerClips(set).map(({ path, label, group }) => [path, label, group]),
    [
      ['walk', 'Walk', undefined],
      ['move', 'Move', undefined],
      ['perceive', 'Perceive', undefined],
      ['attack', 'Attack', undefined],
      ['pounce', 'Pounce', undefined],
      ['jump', 'Jump', undefined],
      ['flinch', 'Flinch', undefined],
      ['idle', 'Idle', undefined],
    ],
  );
});

test('a still creature stands in its first clip, on a copy of its geometry that keeps the original at rest', () => {
  const rest = [0, 0, 0, 1, 0, 0, 0, 1, 0];
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(rest, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
  geometry.setAttribute('_bone', new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 0], 2));
  /** @type {Rig} */
  const body = { bones: [{ id: 'root', parent: null, head: [0, 0, 0], tail: [0, 1, 0] }] };
  const clips = { idle: { kind: 'pose', loop: true, frames: [{ root: [0, 2, 0], rotations: {} }] } };
  const loaded = loadedOf({ scene: new THREE.Group().add(new THREE.Mesh(geometry)), clips, body });
  /**
   * @param {Object3D} obj
   * @returns {Mesh}
   */
  const meshOf = (obj) => {
    const [mesh] = obj.children;
    assert.ok(mesh instanceof THREE.Mesh, 'the instance holds the model as its mesh');
    return mesh;
  };
  const still = meshOf(stillInstance(loaded, { body: 'creature.body.json' }));
  /** @type {unknown} */
  const kept = still.geometry.userData.rest;
  assert.ok(kept instanceof Float32Array, 'the copy keeps its rest');
  assert.deepEqual([...kept], rest, 'the copy keeps its rest');
  assert.deepEqual(
    [...attributeOf(still.geometry, 'position').array],
    [0, 2, 0, 1, 2, 0, 0, 3, 0],
    'the idle clip lifts it',
  );
  assert.deepEqual([...attributeOf(geometry, 'position').array], rest, 'the loaded geometry stays at rest');
  assert.equal(meshOf(stillInstance(loaded, { body: null })).geometry, geometry, 'a model with no body is not copied');
});

test('a painted severed part keeps its highlights: its exact shade becomes the vertex colour a repaint multiplies', () => {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('color', new THREE.Float32BufferAttribute([1, 1, 1, 0.72, 0.72, 0.72], 3));
  geometry.setAttribute('_shade', new THREE.Float32BufferAttribute([1.2, 0.72], 1));
  carryShade(geometry);
  assert.deepEqual([...attributeOf(geometry, 'color').array], [1.2, 1.2, 1.2, 0.72, 0.72, 0.72].map(Math.fround));
  const bare = new THREE.BufferGeometry();
  bare.setAttribute('color', new THREE.Float32BufferAttribute([0.5, 0.5, 0.5], 3));
  carryShade(bare);
  assert.deepEqual([...attributeOf(bare, 'color').array], [0.5, 0.5, 0.5], 'a model with no _shade keeps its colours');
});
