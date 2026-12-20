import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { treeMismatches } from '../check-built.mjs';
import { entryFolder } from '../entryFolder.mjs';
import { exportPool, exportRecipes, PRODUCTION_RECIPE_TOOLS } from '../exports.mjs';
import { readMobRows } from '../layout.mjs';
import { CACHE_FOLDER as MOB_FOLDER, mobStore, mobTask, storedMob } from '../mobs.mjs';
import { CACHE_FOLDER as REST_FOLDER } from '../restPoke.mjs';
import { readSeveredParts } from '../severedParts.mjs';
import { CACHE_FOLDER as OVERLAP_FOLDER } from '../siteOverlap.mjs';
import { execute, plan, STAGES } from '../stages.mjs';
import { CACHE_FOLDER as SWING_FOLDER } from '../swingClearance.mjs';
import { treeFiles, CACHE_FOLDER as WIELD_FOLDER, WIELD_SETS } from '../wields.mjs';
import { partGlb } from './boxes.mjs';
import { dollTree } from './doll-tree.mjs';
import { gunRow, inventoryItems, itemRowOf, recipeRoot } from './recipeFixtures.mjs';

/** @import { Products, Stage, StageContext } from '../stages.mjs' */
/** @import { PointBounds } from './boxes.mjs' */
/** @import { PartMotion, SitePieces } from '../siteOverlap.mjs' */
/** @import { SlottedPiece } from '../pieceSolid.mjs' */

// CI generates a clean build in shards and then builds the tree from their merged caches: a unit no shard computed would
// be computed by that last build instead, and its result must be the one an uncached build gets. So for every cached
// stage, over a fixture that gives each of two shards a unit: each shard adds entries, a walk of the stage over their
// caches adds none, and what it gives is what a walk over no cache gives. A cached stage with no fixture fails, so a
// new one cannot ship unchecked.

/**
 * What a fixture holds a stage to: the root and products to walk it over, and what is compared, as plain data.
 * @typedef {object} Fixture
 * @property {string} folder The cache folder the stage keeps its entries in, which a walk over every row prunes.
 * @property {string} [root]
 * @property {string} [out] The tree a stage that writes one writes.
 * @property {Partial<Products>} [given]
 * @property {(products: Partial<Products>, ctx: StageContext) => Promise<unknown>} [observe] Reads what the stage made
 *   while the walk that made it is open, which a product such as `generated` needs, and its cache for what a stage
 *   keeps there; the products themselves by default.
 * @property {(cache: string) => Promise<void>} [afterShards] A check over the shards' caches, once both have filled.
 */

/** @param {string} directory */
const entries = (directory) =>
  existsSync(directory)
    ? readdirSync(directory, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile()).length
    : 0;

/** @param {Uint8Array} bytes */
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');

// A pack of vehicles whose lid swings into a lip, one lip further off than the other, so each has a measure and a sweep
// of its own.
const GRAIN = 0.03125;
/** @type {PartMotion['stops']} */
const stops = [
  { name: 'rest', clock: 0 },
  { name: 'open', clock: 1 },
];
/**
 * @param {string} id
 * @param {readonly [number, number, number]} min
 * @param {readonly [number, number, number]} max
 * @returns {SlottedPiece}
 */
const box = (id, min, max) => ({ id, kind: 'box', slot: 'paint', min: [...min], max: [...max] });
/**
 * @param {string} id
 * @param {number} z
 * @returns {SlottedPiece}
 */
const pin = (id, z) => ({
  id,
  kind: 'turned',
  slot: 'paint',
  axis: 'z',
  origin: [0, 0, z],
  profile: [
    [-GRAIN, 0],
    [-GRAIN, GRAIN],
    [GRAIN, GRAIN],
    [GRAIN, 0],
    [-GRAIN, 0],
  ],
});
/** @type {PartMotion} */
const lid = {
  pieces: [box('skin', [0, 0, -0.5], [1, GRAIN, 0.5]), pin('pin_a', 0.5), pin('pin_b', -0.5)],
  grain: GRAIN,
  stages: [{ kind: 'hinge', pins: ['pin_a', 'pin_b'], open: 90, toward: 'up' }],
  stops,
};
/**
 * @param {number} lipAt
 * @returns {SitePieces['vehicles'][string]}
 */
const vehicle = (lipAt) => ({
  parent: null,
  forward: '+x',
  sites: [
    { id: 'lid', part: 'lid', at: [0, 0, 0], pieces: lid.pieces },
    { id: 'lip', part: 'lip', at: [0, 0, 0], pieces: [box('edge', [lipAt, 0.05, -0.5], [lipAt + GRAIN, 0.8, 0.5])] },
  ],
  overlaps: [],
  unjudged: [],
  swingContacts: [],
  swingUnjudged: [],
});
/** @type {SitePieces} */
const pieces = {
  grain: GRAIN,
  fits: [],
  roles: [],
  motions: { lid },
  vehicles: { van: vehicle(0.5), van_b: vehicle(0.75) },
};

// Two garments on two dolls of one torso each, so each shard probes one.
const SIDE = 0.02;
/** @type {PointBounds} */
const TORSO = [
  [-0.1, 0, -0.1],
  [0.1, 0.5, 0.1],
];
/**
 * @param {string} model
 * @returns {Record<string, unknown>}
 */
const doll = (model) => ({
  bust: model,
  limbs: [],
  sides: ['right', 'left'],
  mirrored: 'left',
  slots: { body: { slot: 'torso', part: 'torso' } },
  regions: {},
  places: [],
  rig: {
    id: 'fixture',
    revision: 1,
    root: 'spine',
    reference: 'left',
    bones: {
      spine: {
        model,
        nodeRotation: [0, 0, 0, 1],
        part: 'torso',
        parent: null,
        pivot: 'origin',
        along: [0, 1, 0],
        limits: { flex: [0, 0], twist: [0, 0], abduct: [0, 0] },
      },
    },
  },
});
/**
 * A worn piece narrower than the torso by SIDE a side, `height` of it.
 * @param {number} height
 * @returns {PointBounds}
 */
const piece = (height) => [
  [-0.1 + SIDE, 0.1, -0.12],
  [0.1 - SIDE, height, 0.12],
];

/**
 * The generated models of a fixture whose files are not generated: only what the stages that take them read is given.
 * @param {readonly { id: string; tags?: unknown }[]} models
 * @param {(id: string) => Promise<unknown>} modelOf
 * @returns {Products['generated']}
 */
const generatedOf = (models, modelOf) =>
  /** @type {Products['generated']} */ (/** @type {unknown} */ ({ models, modelOf }));

const scratch = mkdtempSync(join(tmpdir(), 'stage-shards-'));
after(() => rmSync(scratch, { recursive: true, force: true }));

/** @returns {Fixture} */
const restPokeFixture = () => {
  const root = join(scratch, 'rest-poke');
  mkdirSync(join(root, 'models'), { recursive: true });
  writeFileSync(
    join(root, 'models/dressing.libsonnet'),
    JSON.stringify({ dolls: { player: doll('bust'), toy: doll('toybust') }, piece: 'body' }),
  );
  /** @type {Map<string, { glb: Buffer; entry: { anchors?: Record<string, never> } }>} */
  const files = new Map([
    ['bust', { glb: partGlb('torso', TORSO), entry: { anchors: {} } }],
    ['toybust', { glb: partGlb('torso', TORSO), entry: { anchors: {} } }],
    ['vest_worn', { glb: partGlb('torso', piece(0.4)), entry: {} }],
    ['cape_worn', { glb: partGlb('torso', piece(0.45)), entry: {} }],
  ]);
  return {
    folder: REST_FOLDER,
    root,
    // The report lists garments in the order of this object, which deepStrictEqual does not compare.
    observe: async ({ rest }) => ({
      rest,
      order: Object.entries(rest ?? {}).map(([doll, garments]) => [doll, Object.keys(garments)]),
    }),
    given: {
      generated: generatedOf(
        [
          { id: 'bust' },
          { id: 'toybust' },
          { id: 'vest_worn', tags: { fit: ['worn'] } },
          { id: 'cape_worn', tags: { fit: ['worn'] } },
        ],
        async (id) => {
          const found = files.get(id);
          if (found === undefined) throw new Error(`${id} is not a fixture model`);
          return found;
        },
      ),
    },
  };
};

/**
 * A walk of the repository's own wield sets over the doll and the weapons its build writes.
 * @returns {Fixture}
 */
const wieldBakesFixture = () => {
  const { built, manifest } = dollTree({ held: true });
  const filesOf = treeFiles(built, manifest);
  return {
    folder: WIELD_FOLDER,
    // Written as JSON, which has no -0 and keeps the order the clips are written in: a cache hit and a fresh bake agree
    // on that text, not on an in-memory -0.
    observe: async ({ wieldBakes }) => JSON.stringify(wieldBakes),
    given: {
      generated: generatedOf([], async (id) => filesOf(id)),
      wieldSets: { melee: WIELD_SETS.melee },
    },
  };
};

/** @type {Readonly<Record<string, () => Promise<Fixture> | Fixture>>} */
const FIXTURES = {
  exports: () => {
    const items = inventoryItems.slice(0, 3).map((item) => itemRowOf(`${item.id}_shard`, item));
    const root = recipeRoot('fixture.shards', [gunRow(), ...items], scratch);
    writeFileSync(join(root, 'models/export.json'), '{}');
    return {
      folder: 'thing',
      root,
      // Every file an export writes, smooth copies and pack indexes included, from the shards' caches and from none.
      afterShards: async (cache) => {
        const out = join(scratch, 'exports-trees');
        const pool = exportPool(cache);
        try {
          await exportRecipes({ root, out: join(out, 'cached'), tools: PRODUCTION_RECIPE_TOOLS, pool });
        } finally {
          await pool.close();
        }
        await exportRecipes({ root, out: join(out, 'uncached'), tools: PRODUCTION_RECIPE_TOOLS });
        assert.deepEqual(treeMismatches(join(out, 'uncached'), join(out, 'cached')), []);
      },
      // What a model is as written: its GLB and its sidecar's JSON, which a cache hit must give back as it was.
      observe: async ({ generated }) => {
        if (generated === undefined) throw new Error('the exports stage gave no models');
        const written = await Promise.all(
          generated.models.map(async ({ id }) => {
            const { glb, entry } = await generated.modelOf(id);
            return [id, digest(glb), JSON.stringify(entry)];
          }),
        );
        return { written };
      },
    };
  },
  overlap: () => ({ folder: OVERLAP_FOLDER, given: { pieces } }),
  swing: () => ({ folder: SWING_FOLDER, given: { pieces } }),
  mobs: () => {
    const root = join(scratch, 'mobs');
    mkdirSync(join(root, 'models'), { recursive: true });
    const sheet = JSON.parse(readFileSync(join(import.meta.dirname, '../../models/mobs.json'), 'utf8'));
    writeFileSync(
      join(root, 'models/mobs.json'),
      JSON.stringify({ ...sheet, severed: undefined, mobs: sheet.mobs.slice(0, 2) }),
    );
    writeFileSync(
      join(root, 'models/finishes.json'),
      readFileSync(join(import.meta.dirname, '../../models/finishes.json')),
    );
    return {
      folder: MOB_FOLDER,
      root,
      out: join(scratch, 'mobs-out'),
      // Each row's files as the cache holds them, which a stage that gives nothing leaves only there.
      observe: async (_, { root: at, cache }) => {
        const plans = new Map((await readSeveredParts(at)).map((one) => [one.source.id, one]));
        const store = mobStore(cache);
        return readMobRows(at).map((row) => ({
          id: row.id,
          files: Object.entries(storedMob(store, mobTask(row, plans.get(row.id))).files).map(([file, bytes]) => [
            file,
            digest(typeof bytes === 'string' ? Buffer.from(bytes) : bytes),
          ]),
        }));
      },
    };
  },
  restPoke: restPokeFixture,
  wieldBakes: wieldBakesFixture,
};

test('every cached stage has a fixture', () => {
  assert.deepEqual(
    Object.keys(FIXTURES).sort(),
    STAGES.filter(({ cached }) => cached)
      .map(({ name }) => name)
      .sort(),
  );
});

/**
 * The walk of one cached stage over its fixture: the stage and what it takes, and a stage after them that reads what
 * the stage made, which `generated` needs while the walk that made it is open.
 * @param {string} name
 * @param {Fixture} fixture
 */
const walkOf = (name, { observe = async (products) => ({ ...products }) }) => {
  const own = STAGES.find((stage) => stage.name === name);
  assert.ok(own);
  /** @type {Stage} */
  const observing = {
    name: 'observing',
    takes: [...own.gives, ...own.adds],
    gives: ['observed'],
    adds: [],
    whole: false,
    cached: false,
    run: async (input, ctx) => ({ observed: await observe(input, ctx) }),
  };
  return { stages: plan('targets', { targets: [name] }), observing };
};

for (const { name } of STAGES.filter(({ cached }) => cached)) {
  test(`${name}: the shards' caches serve a walk that adds nothing and gives what an uncached walk gives, and a green walk over every row drops what none used`, async () => {
    const fixture = await FIXTURES[name]?.();
    assert.ok(fixture, `the cached stage ${name} has no fixture`);
    const { folder, observe: _, afterShards, ...options } = fixture;
    const cache = join(scratch, `${name}-cache`);
    const { stages, observing } = walkOf(name, fixture);
    // A shard's walk is not observed: reading `generated` would generate the models its share left.
    /** @param {NonNullable<Parameters<typeof execute>[1]>} more @param {Stage[]} [after] */
    const over = (more, after = []) =>
      execute(more.shard === undefined ? [...stages, observing, ...after] : stages, {
        ...options,
        log: () => {},
        ...more,
      });
    /** @type {number[]} */
    const filled = [];
    for (const index of [1, 2]) {
      const { failed } = await over({ cache, shard: { index, count: 2 } });
      assert.equal(failed, false);
      filled.push(entries(cache));
    }
    const [first = 0, second = 0] = filled;
    assert.ok(first > 0 && second > first, `each shard computes a unit: ${filled}`);
    await afterShards?.(cache);
    const warm = await over({ cache });
    assert.equal(warm.failed, false);
    assert.equal(entries(cache), second, 'a walk over the shards’ caches adds an entry');
    const cold = await over({});
    assert.deepStrictEqual(warm.products.observed, cold.products.observed);

    // The cache now holds exactly what the stage used, so an entry beside it is one a prune must judge: a walk that
    // failed, or did not see every row, leaves it, and a green one over every row drops it and nothing else.
    /** @type {Stage} */
    const failing = {
      name: 'failing',
      takes: [],
      gives: [],
      adds: [],
      whole: false,
      cached: false,
      run: async (_input, ctx) => {
        ctx.fail();
        return {};
      },
    };
    const stale = entryFolder(cache, folder);
    const present = () => stale.read('abc123', ['stale']) !== undefined;
    stale.write('abc123', ['stale'], { stale: 'x' });
    assert.equal((await over({ cache, prune: true }, [failing])).failed, true);
    assert.equal(present(), true, 'a walk that failed pruned');
    assert.equal((await over({ cache })).failed, false);
    assert.equal(present(), true, 'a walk that did not see every row pruned');
    assert.equal((await over({ cache, prune: true })).failed, false);
    assert.equal(present(), false, 'a green walk over every row left an entry nothing used');
    assert.equal(entries(cache), second, 'a green walk over every row dropped an entry the stage used');
  });
}
