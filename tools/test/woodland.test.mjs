// @ts-check
/** @import { Vec3 } from '../packages/construct/src/foundation/math.ts' */
/** @import { CatalogueSettings, ToolItem } from '../packages/thing-authoring-tool/src/catalogue.ts' */
/** @import { ComposedModel, RecipeEntry } from './architecture-helpers.mjs' */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DoubleSide, Group, Mesh, Raycaster, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { emptyFilter, matches } from '../../site/filter.mjs';
import { lookup, valueFor } from '../../site/lookup.mjs';
import { sourceReport } from '../check-sources.mjs';
import { formOf } from '../components.mjs';
import { glbItem, glbJson } from '../glb.mjs';
import { evaluateJsonnet } from '../jsonnet/index.mjs';
import { AXES, dot } from '../packages/construct/src/foundation/math.ts';
import { loadCatalogue } from '../packages/thing-authoring-tool/src/catalogue.ts';
import { exportItem } from '../packages/thing-authoring-tool/src/exports.ts';
import { compoundPieces } from '../packages/thing-authoring-tool/src/families/compound.ts';
import { grown } from '../packages/thing-authoring-tool/src/families/grown.ts';
import { manifestTaxonomy, readVocabulary } from '../taxonomy.mjs';
import { glbBounds } from './architecture-helpers.mjs';
import { itemAt, withId } from './itemAt.mjs';
import { clipOf, isPrism } from './pieces.mjs';

/** @typedef {ComposedModel & { readonly scale?: unknown }} WoodlandSite A model of an example, where its site puts it. */
/** @typedef {readonly [number, number]} Range */

/** @type {{ rows: ToolItem[]; recipe: RecipeEntry[]; edge: { sites: WoodlandSite[] }; lineup: { sites: WoodlandSite[] }; settings: CatalogueSettings }} */
const { rows, recipe, edge, lineup, settings } = JSON.parse(
  evaluateJsonnet(`{
  rows: import 'models/catalogue/sets/woodland.libsonnet',
  recipe: import 'models/recipes/skelly.nature.jsonnet',
  edge: import 'models/nature/woodland-edge.example.jsonnet',
  lineup: import 'models/nature/woodland-lineup.example.jsonnet',
  settings: import 'models/item-settings.libsonnet',
}`),
);
const ids = new Set(rows.map(({ id }) => id));
/** @param {string} id */
const rowOf = (id) => withId(rows, id, 'woodland row');
/**
 * The row's own voxel grain, which every woodland row names.
 * @param {ToolItem} row
 */
const grainOf = ({ id, voxelGrain }) => {
  assert.ok(voxelGrain !== undefined, `${id} names no voxel grain`);
  return voxelGrain;
};
/**
 * What the row's first part draws, whichever family draws it.
 * @param {string} id
 */
const drawn = (id) => {
  const { family, params } = itemAt(rowOf(id).parts, 0);
  return family === 'grown' ? grown(params) : compoundPieces(params);
};
/**
 * The pieces a compound row authors, which a grown row does not.
 * @param {string} id
 */
const authored = (id) => {
  const { family, params } = itemAt(rowOf(id).parts, 0);
  assert.notEqual(family, 'grown', `${id} is grown, so it authors no pieces`);
  return compoundPieces(params);
};
/** @type {Record<string, ReturnType<typeof exportItem>>} */
const outputs = {};
/** @param {string} id */
const exported = (id) => {
  const cached = outputs[id];
  if (cached !== undefined) return cached;
  const row = rowOf(id);
  const item = itemAt(loadCatalogue({ ...settings, items: [row] }).items, 0);
  const output = exportItem(item, settings, { id, file: `assets/models/${id}.glb` }, { voxelGrain: grainOf(row) });
  outputs[id] = output;
  return output;
};
/** @param {Uint8Array} bytes */
const sceneOf = async (bytes) => (await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer, '')).scene;
/** @param {Uint8Array} bytes */
const gltf = (bytes) => glbJson(Buffer.from(bytes));
/**
 * @param {number} value
 * @param {Range} range
 * @param {string} message
 */
const inRange = (value, [lo, hi], message) =>
  assert.ok(value >= lo - 1e-5 && value <= hi + 1e-5, `${message}: ${value} outside ${lo}..${hi}`);

// Deliberate acceptance budgets, independent of the generators: width and full height including root/rock skirts. A
// grown model's budget is its habit's as the woodland thins it: thinning takes the overtaking laterals a spreading oak
// spreads by, and a shrub's clumps swell to the grain.
/** @type {Record<string, readonly [Range, Range]>} */
const sizes = {
  woodland_oak_spreading: [
    [5, 6.5],
    [7, 8],
  ],
  woodland_oak_upright: [
    [7, 8.5],
    [12, 13.5],
  ],
  woodland_birch: [
    [5, 6],
    [11, 12],
  ],
  woodland_scots_pine: [
    [3.8, 4.8],
    [9.3, 10.3],
  ],
  woodland_spruce: [
    [4.5, 5.6],
    [9.1, 10.1],
  ],
  woodland_hazel: [
    [2.6, 3.2],
    [1.9, 2.4],
  ],
  woodland_shrub_low: [
    [1.8, 2.5],
    [1.1, 1.5],
  ],
  woodland_pine: [
    [4, 4.6],
    [10.2, 10.7],
  ],
  woodland_oak_sapling: [
    [2, 2.7],
    [3, 3.4],
  ],
  woodland_pine_sapling: [
    [1.2, 1.5],
    [3.1, 3.4],
  ],
  woodland_snag: [
    [2.4, 3.3],
    [5.8, 6.1],
  ],
  woodland_stump_cut: [
    [2, 2.4],
    [0.65, 0.85],
  ],
  woodland_stump_hollow: [
    [2, 2.4],
    [0.8, 0.95],
  ],
  woodland_fallen_log: [
    [3.7, 4],
    [1, 1.2],
  ],
  woodland_fern: [
    [1.5, 1.8],
    [0.5, 0.6],
  ],
  woodland_grass: [
    [0.65, 0.85],
    [0.45, 0.55],
  ],
  woodland_boulder_broad: [
    [3.3, 3.6],
    [2.1, 2.3],
  ],
  woodland_boulder_upright: [
    [1.6, 1.8],
    [3, 3.3],
  ],
  woodland_boulder_low: [
    [2.6, 2.9],
    [1, 1.2],
  ],
};

test('every woodland asset is registered once in the existing nature recipe, without replacing small props', () => {
  assert.equal(ids.size, rows.length);
  assert.deepEqual([...ids].sort(), Object.keys(sizes).sort());
  loadCatalogue({ ...settings, items: rows });
  for (const row of rows) {
    const selected = recipe.filter((r) => r.id === row.id);
    assert.equal(selected.length, 1, row.id);
    const entry = itemAt(selected, 0);
    assert.equal(entry.source, row.id);
    assert.equal(entry.voxel?.grain, row.voxelGrain);
    assert.equal(entry.taxonomy.category, 'nature');
    assert.ok(!row.building, 'natural scenery does not acquire building-kit semantics');
    const solids = drawn(row.id);
    assert.equal(new Set(solids.map((p) => p.id)).size, solids.length);
    for (const p of solids) {
      if (p.kind !== 'turned') continue;
      assert.ok(typeof p.sides === 'number', `${p.id} names no facet count`);
      assert.equal(p.sides % 4, 0, 'supported revolve facet count');
    }
  }
  for (const id of ['log', 'large_rock', 'field_stone']) assert.equal(recipe.filter((r) => r.id === id).length, 1);
  const { problems, unlisted } = sourceReport(
    rows.map(({ id, title, taxonomy }) => ({ id, title, taxonomy, pack: 'skelly.nature' })),
    readVocabulary(),
  );
  assert.deepEqual(problems, []);
  assert.deepEqual(unlisted, [], 'every woodland keyword is curated');
});

// The words a player types for each kind of woodland model, and the models each must find: no title names a tree, so
// only the keywords the manifest carries make a tree findable by the word.
const searches = {
  tree: [
    'woodland_birch',
    'woodland_oak_sapling',
    'woodland_oak_spreading',
    'woodland_oak_upright',
    'woodland_pine',
    'woodland_pine_sapling',
    'woodland_scots_pine',
    'woodland_snag',
    'woodland_spruce',
  ],
  shrub: ['woodland_hazel', 'woodland_shrub_low'],
  deadwood: ['woodland_fallen_log', 'woodland_snag', 'woodland_stump_cut', 'woodland_stump_hollow'],
};

test('a showcase search finds every woodland tree, sapling, shrub and piece of deadwood by its everyday word', () => {
  // Each recipe row as the showcase's models.json carries it (site/build.mjs): its taxonomy as the manifest writes it.
  const entries = recipe.map((entry) => {
    const { category, ...facets } = manifestTaxonomy(entry.taxonomy);
    return {
      id: entry.id,
      title: entry.title,
      tags: {},
      keywords: [],
      form: formOf(entry),
      ...(typeof category === 'string' ? { category } : {}),
      ...facets,
    };
  });
  for (const [q, expected] of Object.entries(searches)) {
    const found = entries.filter((entry) => matches(entry, { ...emptyFilter(), q })).map(({ id }) => id);
    assert.deepEqual(found.filter((id) => ids.has(id)).sort(), expected, q);
  }
});

for (const row of rows)
  test(`${row.id}: voxel and smooth exports retain ground contact, scale and materials`, () => {
    const { id } = row;
    const voxelGrain = grainOf(row);
    const output = exported(id);
    const bounds = [];
    for (const bytes of [output.glb, output.smoothGlb]) {
      const box = glbBounds(bytes);
      bounds.push(box);
      const [min, max] = box;
      // The voxel copy may round out to whole cells: up to a cell past each side, above the top and under the skirt.
      const cell = bytes === output.glb ? voxelGrain : 0;
      const [[least, most], [lowest, highest]] = lookup(sizes, id, 'size budget');
      inRange(max[0] - min[0], [least, most + 2 * cell], `${id} width`);
      inRange(max[1] - min[1], [lowest, highest + 2 * cell], `${id} height`);
      inRange(min[1], [-0.18 - cell, 0.001], `${id} base must contact, not float above, authored ground`);
      if (['woodland_fern', 'woodland_grass', 'woodland_fallen_log'].includes(id))
        inRange(min[1], [-1e-5, 1e-5], `${id} exact ground`);
      if (id.includes('boulder')) inRange(min[1], [-0.16001, -0.15999], `${id} buried skirt`);
      const { materials = [], meshes } = gltf(bytes);
      assert.ok(materials.every((m) => m.alphaMode === undefined || m.alphaMode === 'OPAQUE'));
      assert.ok(materials.every((m) => m.pbrMetallicRoughness?.metallicFactor === 0));
      const used = new Set(
        meshes.flatMap((m) =>
          m.primitives.map(({ material }) => {
            assert.ok(material !== undefined, `${id} draws a primitive with no material`);
            const { materialId } = glbItem(materials, material, 'material').extras ?? {};
            assert.ok(materialId !== undefined, `${id} material ${material} names no material id`);
            return materialId;
          }),
        ),
      );
      if (drawn(id).some((p) => p.slot === 'leaf'))
        assert.ok(
          [...used].some((name) => /foliage-|grass-woodland/.test(name)),
          'foliage survives voxelization',
        );
      if (id === 'woodland_boulder_low') assert.ok(used.has('stone-grey') && used.has('moss-woodland'));
      // A shader tells a grown model's leaves from its wood by material alone, so every primitive is one or the other.
      const { family, finish } = itemAt(row.parts, 0);
      if (family === 'grown')
        assert.deepEqual(
          [...used].sort(),
          [lookup(finish, 'bark', 'finish'), lookup(finish, 'leaf', 'finish')].sort(),
          `${id} bark and leaf`,
        );
    }
    const [voxel, smooth] = bounds;
    assert.ok(voxel && smooth, `${id} exports both variants`);
    for (const side of [0, 1])
      for (const axis of AXES)
        assert.ok(
          Math.abs(itemAt(voxel, side)[axis] - itemAt(smooth, side)[axis]) <= voxelGrain + 1e-5,
          `${id} variant footprint drift`,
        );
  });

test('stone and moss occupy complementary regions with a lattice-aligned material boundary', () => {
  const [stone, moss] = authored('woodland_boulder_low').filter(isPrism);
  assert.ok(stone && moss, 'the boulder is a stone prism and a moss prism');
  const stoneClip = clipOf(stone);
  const mossClip = clipOf(moss);
  assert.deepEqual(stoneClip.slice(0, -1), mossClip.slice(0, -1));
  const a = stoneClip.at(-1),
    b = mossClip.at(-1);
  assert.ok(a && b, 'each prism ends in the material boundary');
  assert.deepEqual(a.normal, [0, 1, 0]);
  assert.deepEqual(b.normal, [0, -1, 0]);
  assert.equal(a.offset, -b.offset);
  const cell = a.offset / grainOf(rowOf('woodland_boulder_low'));
  assert.ok(Math.abs(cell - Math.round(cell)) < 1e-8, 'different materials must not share a half-cell');
});

test('fern leaflet roots meet the actual rising/falling stalk segments, not an approximate height curve', () => {
  const solids = authored('woodland_fern');
  const prisms = solids.filter(isPrism);
  const leaflets = prisms.filter((p) => p.id.startsWith('leaflet-'));
  assert.equal(leaflets.length, solids.filter((p) => p.id.startsWith('leaflet-')).length, 'every leaflet is a prism');
  for (const leaf of leaflets) {
    const i = Number(leaf.id.split('-')[1]);
    const a = (i * 2 * Math.PI) / 7;
    const rooted = leaf.profile.find(([z, x]) => Math.abs(x * Math.sin(a) - z * Math.cos(a)) < 1e-7);
    assert.ok(rooted, `${leaf.id} has a profile point on its stalk`);
    const [z, x] = rooted;
    /** @type {Vec3} */
    const root = [x, leaf.start, z];
    assert.ok(
      prisms
        .filter((p) => p.id === `stalk-a-${i}` || p.id === `stalk-b-${i}`)
        .some((p) => clipOf(p).every(({ normal, offset }) => dot(normal, root) <= offset + 1e-8)),
      `${leaf.id}: disconnected from its stalk`,
    );
  }
});

test('source compositions keep metre scale, ground-level origins, known ids and normalized yaw rotations', () => {
  assert.deepEqual([...new Set(lineup.sites.map((s) => s.model))].sort(), [...ids].sort(), 'lineup shows all');
  for (const example of [edge, lineup]) {
    assert.equal(new Set(example.sites.map((s) => s.site)).size, example.sites.length);
    for (const { model } of example.sites) assert.ok(ids.has(model), `${model} is a woodland model`);
    for (const site of example.sites) {
      assert.equal(site.at[1], 0);
      assert.ok(Math.abs(Math.hypot(...site.turn) - 1) < 1e-9);
      assert.equal(site.turn[0], 0);
      assert.equal(site.turn[2], 0);
      assert.ok(!site.scale, 'no per-instance scale hiding variation');
    }
  }
});

test('the hollow stump has an actual open cavity with a closed recessed bed in both exported variants', async () => {
  const output = exported('woodland_stump_hollow');
  for (const bytes of [output.glb, output.smoothGlb]) {
    const scene = await sceneOf(bytes);
    scene.updateMatrixWorld(true);
    /** @param {number} x */
    const down = (x) =>
      new Raycaster(new Vector3(x, 2, 0), new Vector3(0, -1, 0), 0, 3).intersectObject(scene, true)[0]?.point.y;
    /** @param {number} x */
    const bedAt = (x) => {
      const y = down(x);
      assert.ok(y !== undefined, `a ray down at x ${x} hits the stump`);
      return y;
    };
    inRange(bedAt(0), [0.1, 0.16], 'recessed cavity bed');
    inRange(bedAt(0.35), [0.76, 0.84], 'uncapped open centre, intact rim');
  }
});

test('the woodland-edge composition leaves its sampled central corridor free of scenery below two metres', async () => {
  /** @type {readonly ('glb' | 'smoothGlb')[]} */
  const variants = ['glb', 'smoothGlb'];
  for (const variant of variants) {
    /** @type {Map<string, Group>} */
    const templates = new Map();
    for (const { id } of rows) {
      const scene = await sceneOf(exported(id)[variant]);
      scene.traverse((n) => {
        if (n instanceof Mesh) for (const m of [n.material].flat()) m.side = DoubleSide;
      });
      templates.set(id, scene);
    }
    const assembly = new Group();
    for (const site of edge.sites) {
      const node = valueFor(templates, site.model, 'template').clone(true);
      node.position.fromArray(site.at);
      node.quaternion.fromArray(site.turn);
      assembly.add(node);
    }
    assembly.updateMatrixWorld(true);
    for (const x of [-1.3, 0, 1.3])
      for (let z = -8; z <= 8; z += 0.5) {
        const ray = new Raycaster(new Vector3(x, 2, z), new Vector3(0, -1, 0), 0, 2);
        assert.equal(ray.intersectObject(assembly, true).length, 0, `${variant}: scenery at ${x}, ${z}`);
      }
  }
});
