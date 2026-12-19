import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { entryFolder } from '../entryFolder.mjs';
import { importClosure, specifiersOf } from '../importClosure.mjs';
import { assertList, execute, plan, STAGES, StopWalk } from '../stages.mjs';

/** @import { Stage } from '../stages.mjs' */

/**
 * A stage that does nothing, as its parts say otherwise.
 * @param {Partial<Stage>} parts
 * @returns {Stage}
 */
const toy = (parts) => ({
  name: 'toy',
  takes: [],
  gives: [],
  adds: [],
  whole: false,
  cached: false,
  run: async () => ({}),
  ...parts,
});

/**
 * @param {string} name
 * @param {string} product
 * @param {Partial<Stage>} [parts]
 */
const giving = (name, product, parts = {}) =>
  toy({ name, gives: [product], run: async () => ({ [product]: name }), ...parts });

/** @param {Stage[]} stages */
const names = (stages) => stages.map(({ name }) => name);
const quiet = () => {};

test('a list whose order could not be walked is refused', () => {
  assert.throws(() => assertList([toy({ name: 'a' }), toy({ name: 'a' })]), /listed twice/);
  assert.throws(() => assertList([giving('a', 'p'), giving('b', 'p')]), /given by two stages/);
  assert.throws(() => assertList([toy({ name: 'a', takes: ['p'] }), giving('b', 'p')]), /no stage before it gives/);
  assert.throws(() => assertList([giving('a', 'claims'), toy({ name: 'b', adds: ['claims'] })]), /is a Section/);
});

test('a Section is taken only after every stage that adds to it', () => {
  const adding = toy({ name: 'adding', adds: ['claims'] });
  assert.doesNotThrow(() => assertList([adding, toy({ name: 'taking', takes: ['claims'] })]));
  assert.throws(
    () => assertList([toy({ name: 'taking', takes: ['claims'] }), adding]),
    /takes claims, which adding adds to after it/,
  );
  assert.throws(() => assertList([toy({ name: 'both', takes: ['claims'], adds: ['claims'] })]), /adds to after it/);
});

// a and c need the whole catalogue; b and c are cached; c takes what a and b give.
const list = [
  giving('a', 'pa', { whole: true }),
  giving('b', 'pb', { cached: true, adds: ['claims'] }),
  giving('c', 'pc', { whole: true, cached: true, takes: ['pa', 'pb'] }),
  giving('d', 'pd', { takes: ['pb'] }),
];

test('each kind of run walks the stages it needs, in list order', () => {
  const planned = (/** @type {Parameters<typeof plan>[0]} */ mode, /** @type {string[]} */ targets = []) =>
    names(plan(mode, { stages: list, targets }));
  assert.deepEqual(planned('full'), ['a', 'b', 'c', 'd']);
  assert.deepEqual(planned('byId'), ['b', 'd']);
  assert.deepEqual(planned('fill'), ['a', 'b', 'c']);
  assert.deepEqual(planned('targets', ['d']), ['b', 'd']);
  assert.deepEqual(planned('targets', ['c']), ['a', 'b', 'c']);
  assert.throws(() => planned('targets', ['nothing']), /no stage nothing/);
});

test('a stage that needs the whole catalogue may not feed one a build by id keeps', () => {
  const stages = [giving('whole', 'p', { whole: true }), toy({ name: 'partial', takes: ['p'] })];
  assert.throws(() => plan('byId', { stages }), /partial takes p, which no stage in the byId plan gives/);
  assert.deepEqual(names(plan('full', { stages })), ['whole', 'partial']);
});

test('the build list is in an order that can be walked, and every kind of run over it is whole', () => {
  assert.doesNotThrow(() => assertList(STAGES));
  assert.deepEqual(plan('full'), STAGES);
  assert.ok(plan('byId').every(({ whole }) => !whole));
  const filled = plan('fill');
  for (const stage of STAGES.filter(({ cached }) => cached)) assert.ok(filled.includes(stage), stage.name);
  for (const stage of filled.filter(({ cached }) => !cached)) {
    assert.ok(
      filled.some(({ takes }) => stage.gives.some((product) => takes.includes(product))),
      `${stage.name} is in the fill plan and nothing there takes it`,
    );
  }
});

test('a stage that reads what it did not take fails, wherever its types were not checked', async () => {
  const stages = [
    giving('a', 'pa'),
    giving('b', 'pb'),
    toy({
      name: 'reader',
      takes: ['pa'],
      run: async (input) => {
        /** @type {Record<string, unknown>} */ (input).pb;
        return {};
      },
    }),
  ];
  await assert.rejects(execute(stages, { log: quiet }), /stage reader read pb, which it does not take/);
});

test('a stage must return what it gives and adds, and nothing else', async () => {
  const returning = (/** @type {object} */ result) =>
    execute([toy({ name: 'x', gives: ['p'], adds: ['claims'], run: async () => result })], { log: quiet });
  await assert.doesNotReject(returning({ p: 1, claims: [] }));
  await assert.rejects(returning({ p: 1 }), /stage x returned p, not claims, p/);
  await assert.rejects(returning({ p: 1, claims: [], extra: 2 }), /stage x returned claims, extra, p, not claims, p/);
});

test('a stage whose takes no stage before it gave fails, and reading a stage’s input as a value does not', async () => {
  const typo = toy({ name: 'typo', takes: ['nothing'] });
  await assert.rejects(execute([typo], { log: quiet }), /stage typo takes nothing, which no stage before it gave/);
  const stages = [
    giving('a', 'pa'),
    toy({
      name: 'b',
      takes: ['pa'],
      gives: ['seen'],
      run: async (input) => ({ seen: await Promise.resolve(input).then(JSON.stringify) }),
    }),
  ];
  assert.equal((await execute(stages, { log: quiet })).products.seen, '{"pa":"a"}');
});

test('a product given ahead of the walk skips the stage that gives it', async () => {
  let ran = 0;
  const stages = [
    giving('a', 'pa', { run: async () => ({ pa: ++ran }) }),
    toy({ name: 'b', takes: ['pa'], gives: ['pb'], run: async ({ pa }) => ({ pb: `b got ${pa}` }) }),
  ];
  const { products } = await execute(stages, { given: { pa: 'given' }, log: quiet });
  assert.deepEqual([ran, products.pb], [0, 'b got given']);
  await assert.rejects(execute(stages, { given: { nowhere: 1 }, log: quiet }), /no stage gives nowhere/);
  const both = [toy({ name: 'two', gives: ['p', 'q'], run: async () => ({ p: 1, q: 2 }) })];
  await assert.rejects(execute(both, { given: { p: 1 }, log: quiet }), /stage two gives more than the products given/);
});

test('a Section is every contribution before the stage that takes it, in list order', async () => {
  const adding = (/** @type {string} */ name, /** @type {string[]} */ ids) =>
    toy({ name, adds: ['claims'], run: async () => ({ claims: ids }) });
  const stages = [
    adding('first', ['x']),
    adding('second', ['y', 'z']),
    toy({
      name: 'taker',
      takes: ['claims'],
      gives: ['seen'],
      run: async (input) => ({ seen: /** @type {{ claims: string[] }} */ (input).claims }),
    }),
  ];
  const { products } = await execute(stages, { log: quiet });
  assert.deepEqual(products.seen, ['x', 'y', 'z']);
});

test('a build by id fails on an id no stage claims', async () => {
  const stages = [toy({ name: 'claims', adds: ['claims'], run: async () => ({ claims: ['known'] }) })];
  /** @type {string[]} */
  const lines = [];
  const log = (/** @type {string} */ line) => lines.push(line);
  assert.equal((await execute(stages, { ids: new Set(['known']), log })).failed, false);
  const result = await execute(stages, { ids: new Set(['known', 'other', 'more']), log });
  assert.deepEqual([result.failed, lines], [true, ['no source row has: other more']]);
});

test('a stage that stops the walk ends it where it stands, and a failure lets it go on', async () => {
  /** @type {string[]} */
  const ran = [];
  /** @param {string} name @param {Partial<Stage>} [parts] */
  const stage = (name, parts) =>
    toy({
      name,
      run: async () => {
        ran.push(name);
        return {};
      },
      ...parts,
    });
  const stopping = stage('stop', {
    run: async (_, { fail }) => {
      fail('SOURCE a problem');
      throw new StopWalk();
    },
  });
  const failing = stage('fail', {
    run: async (_, { fail }) => {
      fail('REST a problem');
      ran.push('fail');
      return {};
    },
  });
  /** @type {string[]} */
  const lines = [];
  const log = (/** @type {string} */ line) => lines.push(line);
  assert.equal((await execute([failing, stage('after')], { log })).failed, true);
  assert.deepEqual(ran, ['fail', 'after']);
  ran.length = 0;
  assert.equal((await execute([stage('before'), stopping, stage('after')], { log })).failed, true);
  assert.deepEqual([ran, lines], [['before'], ['REST a problem', 'SOURCE a problem']]);
});

test('a row error is reported a line to an issue, and any other error is the caller’s', async () => {
  const issues = [
    { path: [{ key: 'voxel' }, { key: 'grain' }], message: 'too fine', input: 0 },
    { message: 'no id', input: null },
  ];
  /** @type {string[]} */
  const lines = [];
  const stages = (/** @type {Error} */ error) => [toy({ name: 'x', run: async () => Promise.reject(error) })];
  const result = await execute(stages(Object.assign(new Error('dump'), { issues })), {
    log: (line) => lines.push(line),
  });
  assert.deepEqual([result.failed, lines], [true, ['ROW ERROR voxel.grain: too fine (0)', 'ROW ERROR : no id (null)']]);
  await assert.rejects(execute(stages(new Error('broken')), { log: quiet }), /broken/);
});

test('a walk with no cache runs over a scratch folder that is gone when it ends, and what it opened is closed, last first', async () => {
  /** @type {string[]} */
  const closed = [];
  /** @type {string} */
  let cache = '';
  /** @param {string} name */
  const opening = (name) =>
    toy({
      name,
      run: async (_, ctx) => {
        cache = ctx.cache;
        assert.ok(existsSync(ctx.cache), 'the scratch folder is there during the walk');
        ctx.onEnd(() => closed.push(name));
        return {};
      },
    });
  await execute([opening('first'), opening('second')], { log: quiet });
  assert.deepEqual(closed, ['second', 'first']);
  assert.equal(existsSync(cache), false);
  const failing = toy({
    name: 'broken',
    run: async (_, ctx) => {
      cache = ctx.cache;
      ctx.onEnd(() => closed.push('broken'));
      throw new Error('x');
    },
  });
  await assert.rejects(execute([failing], { log: quiet }), /x/);
  assert.equal(closed.at(-1), 'broken');
  assert.equal(existsSync(cache), false, 'a walk that throws leaves no scratch folder');
});

test('a cleanup that throws leaves the others to run, and the first error is the one thrown', async () => {
  /** @type {string[]} */
  const ran = [];
  const ending = toy({
    name: 'ending',
    run: async (_, ctx) => {
      ctx.onEnd(() => ran.push('first'));
      ctx.onEnd(() => {
        throw new Error('second broke');
      });
      ctx.onEnd(() => {
        throw new Error('third broke');
      });
      return {};
    },
  });
  await assert.rejects(execute([ending], { log: quiet }), /third broke/);
  assert.deepEqual(ran, ['first']);
});

test("a stage's error is the one thrown when a cleanup fails too, and the cleanup's is logged", async () => {
  /** @type {string[]} */
  const lines = [];
  const stage = toy({
    name: 'broken',
    run: async (_, ctx) => {
      ctx.onEnd(() => {
        throw new Error('echo');
      });
      throw new Error('the stage broke');
    },
  });
  await assert.rejects(execute([stage], { log: (line) => lines.push(line) }), /the stage broke/);
  assert.deepEqual(lines, ['cleanup failed: Error: echo']);
});

test('a failure while reporting a stage error still runs the cleanups and removes the scratch folder', async () => {
  /** @type {string[]} */
  const ran = [];
  /** @type {string} */
  let cache = '';
  /** @type {Record<string, unknown>} */
  const cyclic = {};
  cyclic.self = cyclic;
  const stage = toy({
    name: 'broken',
    run: async (_, ctx) => {
      cache = ctx.cache;
      ctx.onEnd(() => ran.push('closed'));
      throw Object.assign(new Error('rows'), { issues: [{ message: 'bad', path: [], input: cyclic }] });
    },
  });
  await assert.rejects(execute([stage], { log: quiet }), TypeError);
  assert.deepEqual(ran, ['closed']);
  assert.equal(existsSync(cache), false);
});

// A row that fails to export is left out of the models a later stage reads by the pool, which exportFiles tells: that
// is read by order, not by a takes edge, since a stage that took what exportFiles gives would drag it into a shard's
// plan, which writes no tree.
test('every stage that takes the generated models comes after the export files', () => {
  const at = (/** @type {string} */ name) => STAGES.findIndex((stage) => stage.name === name);
  const readers = STAGES.filter(({ takes }) => takes.includes('generated'));
  assert.ok(at('exportFiles') >= 0, 'there is an exportFiles stage');
  assert.ok(readers.length > 0, 'some stage takes the generated models');
  for (const stage of readers) assert.ok(at(stage.name) > at('exportFiles'), `${stage.name} comes before exportFiles`);
});

// Each cached stage's own report is held in stage-shards.test.mjs; this holds the walker's rule that two reports of one
// folder add up, so a stage that shares a folder never has its keys pruned by the next one's report.
test('reports of one cache folder add up, and the walk prunes it once, only after it stayed green', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'stage-prune-'));
  try {
    for (const [failing, pruned] of [
      [true, false],
      [false, true],
    ]) {
      const cache = join(folder, `failing-${failing}`);
      for (const key of ['abc123', 'def456', 'ffff00']) entryFolder(cache, 'toy').write(key, ['a'], { a: 'x' });
      const reports = ['abc123', 'def456'].map((key) =>
        toy({
          name: `reports-${key}`,
          run: async (_, ctx) => {
            ctx.keep('toy', new Set([key]));
            return {};
          },
        }),
      );
      const judge = toy({
        name: 'judge',
        run: async (_, ctx) => {
          if (failing) ctx.fail();
          return {};
        },
      });
      const result = await execute([...reports, judge], { cache, prune: true, log: quiet });
      assert.equal(result.failed, failing);
      const has = (/** @type {string} */ key) => entryFolder(cache, 'toy').read(key, ['a']) !== undefined;
      assert.deepEqual(['abc123', 'def456', 'ffff00'].map(has), [true, true, !pruned], `failing: ${failing}`);
    }
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});

test('a shard fills a cache, so it needs one', async () => {
  await assert.rejects(execute([], { shard: { index: 1, count: 2 }, log: quiet }), /a shard fills a cache/);
});

// The code a cached value is keyed by is the import closure of the module that computes it (tools/importClosure.mjs), so
// a compute module that imported the walker or the export helpers would key its entries by them, and every edit to
// either would regenerate every entry. Only a command line, which keys nothing, and the walker may import them.
test('only the command lines and the walker import the stage list and the export helpers', () => {
  const tools = join(import.meta.dirname, '..');
  /** @param {string} specifier */
  const importers = (specifier) =>
    readdirSync(tools)
      .filter((file) => file.endsWith('.mjs'))
      .filter((file) => specifiersOf(join(tools, file), readFileSync(join(tools, file), 'utf8')).includes(specifier))
      .sort();
  assert.deepEqual(importers('./stages.mjs'), ['build.mjs', 'check-sources.mjs']);
  assert.deepEqual(importers('./exports.mjs'), ['stages.mjs']);
});

// The modules whose closure keys a cached stage's entries: the mob bake, the overlap check, the swing sweep, the rest-poke
// probe, the wield bake and the exports' tools.
test('no module a cache key is made of reaches the stage list or the export helpers', () => {
  const tools = join(import.meta.dirname, '..');
  for (const entry of ['mobs', 'siteOverlap', 'garmentProbe', 'wieldBake', 'vehicleSweep', 'recipeTools']) {
    const reached = importClosure([join(tools, `${entry}.mjs`)]);
    // The closure holds real paths; a tools folder reached through a link would match nothing and prove nothing.
    assert.ok(reached.includes(join(tools, `${entry}.mjs`)), `${entry}.mjs is not in its own closure`);
    assert.deepEqual(
      reached.filter((file) => file === join(tools, 'stages.mjs') || file === join(tools, 'exports.mjs')),
      [],
      `${entry}.mjs reaches the walker or the export helpers`,
    );
  }
});
