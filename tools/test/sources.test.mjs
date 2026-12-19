import assert from 'node:assert/strict';
import { execFile, execFileSync, spawnSync } from 'node:child_process';
import fs, {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  utimesSync,
  writeFileSync,
} from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import { basename, dirname, join, relative, resolve } from 'node:path';
import process from 'node:process';
import { mock, test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';

import { isList } from '../../site/isList.mjs';
import { lookup } from '../../site/lookup.mjs';
import { readManifest } from '../catalogue-rows.mjs';
import { SHARED_ENTRY_LIFE_MS } from '../entryFolder.mjs';
import { isObject } from '../facetTerms.mjs';
import { pinnedClosure } from '../importClosure.mjs';
import { compilerCode, jsonnetFiles, refreshJsonnetTwins } from '../sources.mjs';
import { sha256 } from '../ual-skeleton.mjs';

/** @import { Stamp, StoreFolders } from '../sources.mjs' */

const execFileAsync = promisify(execFile);

const root = resolve(import.meta.dirname, '../..');
const tracked = execFileSync('git', ['-C', root, 'ls-files', '-z', '*.json'], { encoding: 'utf8' })
  .split('\0')
  .filter(Boolean);

const sources = jsonnetFiles();

test('package discovery finds Jsonnet sources', () => {
  assert.ok(sources.length > 0, `No Jsonnet sources discovered under ${join(root, 'tools/packages')}`);
});

for (const source of sources) {
  const twin = relative(root, source.replace(/\.jsonnet$/, '.json'));
  test(`${twin} is ignored and untracked`, () => {
    const ignored = spawnSync('git', ['-C', root, 'check-ignore', '--no-index', '--quiet', '--', twin]);
    assert.equal(ignored.status, 0, `${twin} must be ignored: ${ignored.stderr}`);
    assert.ok(!tracked.includes(twin), `${twin} must not be tracked`);
  });
}

test('no tracked JSON has a Jsonnet twin', () => {
  assert.deepEqual(
    tracked.filter((path) => existsSync(join(root, path.replace(/\.json$/, '.jsonnet')))),
    [],
  );
});

/** @param {string} path */
const moduleUrl = (path) => JSON.stringify(pathToFileURL(resolve(import.meta.dirname, path)).href);

// Another process's refresh, as a checkout sharing the store runs it.
const REFRESH_ELSEWHERE = `
import { refreshJsonnetTwins } from ${moduleUrl('../sources.mjs')};
const { sources, ...options } = JSON.parse(process.argv[1]);
await refreshJsonnetTwins(sources, options);
`;

// A refresh whose compiler finds `file` saved as `text` just before it evaluates the first expression that starts with
// `prefix`, as an edit landing after the refresh keyed the files would. The edit is saved once: the compiles run
// concurrently, and saving again under a running one would hand it a truncated file.
const REFRESH_EDITED_MIDWAY = `
import { writeFileSync } from 'node:fs';
import { mock } from 'node:test';
const { prefix, file, text, sources, ...options } = JSON.parse(process.argv[1]);
const real = await import(${moduleUrl('../jsonnet/index.mjs')});
let saved = false;
const editFirst = (expression, ...args) => {
  if (!saved && expression.startsWith(prefix)) {
    writeFileSync(file, text);
    saved = true;
  }
  return real.evaluateJsonnetAsync(expression, ...args);
};
mock.module(${moduleUrl('../jsonnet/index.mjs')}, { exports: { ...real, evaluateJsonnetAsync: editFirst } });
const { refreshJsonnetTwins } = await import(${moduleUrl('../sources.mjs')});
await refreshJsonnetTwins(sources, options);
`;

// A miniature repository: two twins over libraries, one over a row index, and the empty compile root the compiler runs
// in. The store sits under the root, as the default store does, and never enters a closure, unless the test names one.
/**
 * @param {string} root
 * @param {string} store
 */
const twinFixture = (root, store) => {
  /**
   * @param {string} path
   * @param {string} text
   */
  const write = (path, text) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  };
  mkdirSync(join(root, 'tools'));
  write('lib/value.libsonnet', '{ value: 1 }');
  write('lib/other.libsonnet', '{ other: 1 }');
  write('rows/a.libsonnet', "[{ id: 'a', value: 1 }]");
  write('rows/b.libsonnet', "[{ id: 'b' }]");
  write('rows/index.libsonnet', "{ a: import 'rows/a.libsonnet', b: import 'rows/b.libsonnet' }");
  write('source.jsonnet', "import 'lib/value.libsonnet'");
  write('other.jsonnet', "import 'lib/other.libsonnet'");
  write('pkg/nested.jsonnet', "import 'lib/value.libsonnet'");
  write('catalogue.jsonnet', "std.flattenArrays(std.objectValues(import 'rows/index.libsonnet'))");
  // The heads list each row file's rows by their id, as models/catalogue/heads.libsonnet lists the six fields; a
  // reader of them needs no row.
  write(
    'rows/heads.libsonnet',
    "local heads(rows) = [{ id: row.id } for row in rows]; { 'rows/a.libsonnet': heads(import 'rows/a.libsonnet'), 'rows/b.libsonnet': heads(import 'rows/b.libsonnet') }",
  );
  write('pkg/reader.jsonnet', "std.flattenArrays(std.objectValues(import 'rows/heads.libsonnet'))");
  const sources = ['source', 'other', 'pkg/nested', 'catalogue', 'pkg/reader'].map((name) =>
    join(root, `${name}.jsonnet`),
  );
  const stamp = join(root, '.build', 'stamp');
  /** @param {readonly string[]} code */
  const options = (code) => ({
    root,
    stamp,
    store,
    code,
    rowIndexes: [join(root, 'rows/index.libsonnet')],
    heads: join(root, 'rows/heads.libsonnet'),
  });
  /** @param {readonly string[]} [code] */
  const refresh = (code = []) => refreshJsonnetTwins(sources, options(code));
  const catalogue = { folder: join(root, 'catalogue'), manifest: join(root, 'catalogue.ids.json') };
  const rowOptions = { ...options([]), catalogue };
  const refreshRows = () => refreshJsonnetTwins(sources, rowOptions);
  /** @param {string} id */
  const rowFile = (id) => join(catalogue.folder, `${id}.json`);
  const refreshElsewhere = () =>
    execFileAsync(process.execPath, [
      '--input-type=module',
      '-e',
      REFRESH_ELSEWHERE,
      JSON.stringify({ sources, ...options([]) }),
    ]);
  /**
   * @param {string} prefix
   * @param {string} path
   * @param {string} text
   */
  const refreshEditedMidway = (prefix, path, text) =>
    execFileAsync(process.execPath, [
      '--experimental-test-module-mocks',
      '--input-type=module',
      '-e',
      REFRESH_EDITED_MIDWAY,
      JSON.stringify({ prefix, file: join(root, path), text, sources, ...options([]) }),
    ]);
  /** @param {string} name */
  const twin = (name) => readFileSync(join(root, `${name}.json`), 'utf8');
  /**
   * @param {string} name
   * @returns {unknown}
   */
  const value = (name) => JSON.parse(twin(name));
  // Remove the stored copies. A refresh that misses an installed twin must now compile and store it again.
  /** @param {...string} names */
  const refreshReusing = async (...names) => {
    const entries = () => {
      /** @type {Stamp} */
      const { twins } = JSON.parse(readFileSync(stamp, 'utf8'));
      return names.map((name) => {
        const [key] = lookup(twins, `${name}.jsonnet`, 'stamped twin');
        return join(store, 'twins', `${key}.json`);
      });
    };
    for (const path of entries()) rmSync(path);
    await refresh();
    for (const path of entries()) assert.ok(!existsSync(path), `${path} was recompiled`);
  };
  // The stored entry, of `kind` rows or twins, whose JSON value `matches`, if there is one.
  /**
   * @param {keyof StoreFolders} kind
   * @param {(json: unknown) => boolean} matches
   * @returns {string | undefined}
   */
  const entry = (kind, matches) =>
    readdirSync(join(store, kind))
      .filter((name) => name.endsWith('.json'))
      .map((name) => join(store, kind, name))
      .find((path) => matches(JSON.parse(readFileSync(path, 'utf8'))));
  /**
   * The stored entry that `entry` finds, which must be there.
   * @param {keyof StoreFolders} kind
   * @param {(json: unknown) => boolean} matches
   * @returns {string}
   */
  const storedEntry = (kind, matches) => {
    const found = entry(kind, matches);
    assert.ok(found !== undefined, `no ${kind} entry in the store matches`);
    return found;
  };
  return {
    root,
    write,
    sources,
    store,
    stamp,
    refresh,
    catalogue,
    rowOptions,
    refreshRows,
    rowFile,
    refreshElsewhere,
    refreshEditedMidway,
    twin,
    value,
    refreshReusing,
    entry,
    storedEntry,
  };
};

/** @typedef {ReturnType<typeof twinFixture>} Fixture */

/**
 * @param {(fixture: Fixture) => Promise<void>} check
 * @param {{ store?: string }} [options] A store shared with other fixtures, where the fixture's own is not wanted.
 */
const withTwinFixture = async (check, { store } = {}) => {
  const root = mkdtempSync(join(tmpdir(), 'sources-'));
  try {
    await check(twinFixture(root, store ?? join(root, '.build', 'store')));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
};

/**
 * @param {string} name
 * @param {(fixture: Fixture) => Promise<void>} check
 */
const fixtureTest = (name, check) =>
  test(name, () =>
    withTwinFixture(async (fixture) => {
      await fixture.refresh();
      await check(fixture);
    }),
  );

// What a stored entry holds: a row file's fragment, which lists its rows, and a twin's value.
/**
 * @param {string} id
 * @returns {(json: unknown) => boolean}
 */
const fragmentOf = (id) => (json) => isList(json) && isObject(json[0]) && json[0].id === id;
/**
 * @param {number} value
 * @returns {(json: unknown) => boolean}
 */
const twinOf = (value) => (json) => isObject(json) && json.value === value;
/**
 * The last of a catalogue's rows, which must list some.
 * @param {unknown} rows
 */
const lastOf = (rows) => {
  assert.ok(isList(rows) && rows.length > 0, 'the catalogue lists no rows');
  return rows.at(-1);
};

fixtureTest('unchanged inputs reuse the existing twins without recompiling', ({ refreshReusing }) =>
  refreshReusing('source'),
);

fixtureTest(
  'an edited library recompiles the twins that import it and no other',
  async ({ write, refreshReusing, value }) => {
    write('lib/value.libsonnet', '{ value: 2 }');
    await refreshReusing('other');
    assert.deepEqual(value('source'), { value: 2 });
    assert.deepEqual(value('pkg/nested'), { value: 2 });
  },
);

fixtureTest(
  'an edited row file recompiles its own fragment, which the twin reads',
  async ({ write, refresh, value, storedEntry }) => {
    writeFileSync(storedEntry('rows', fragmentOf('b')), JSON.stringify([{ id: 'b', kept: true }]));
    write('rows/a.libsonnet', "[{ id: 'a', value: 2 }]");
    await refresh();
    assert.deepEqual(value('catalogue'), [
      { id: 'a', value: 2 },
      { id: 'b', kept: true },
    ]);
  },
);

fixtureTest(
  "a row file over another row file compiles over that file's fragment, which an edit of either recompiles",
  async ({ write, refresh, value, storedEntry }) => {
    write('rows/c.libsonnet', "[{ id: 'c', from: (import 'rows/a.libsonnet')[0].value }]");
    write(
      'rows/index.libsonnet',
      "{ a: import 'rows/a.libsonnet', b: import 'rows/b.libsonnet', c: import 'rows/c.libsonnet' }",
    );
    await refresh();
    assert.deepEqual(lastOf(value('catalogue')), { id: 'c', from: 1 });
    writeFileSync(storedEntry('rows', fragmentOf('a')), JSON.stringify([{ id: 'a', value: 5 }]));
    write('rows/c.libsonnet', "[{ id: 'c', from: (import 'rows/a.libsonnet')[0].value, edited: true }]");
    await refresh();
    assert.deepEqual(lastOf(value('catalogue')), { id: 'c', from: 5, edited: true });
    write('rows/a.libsonnet', "[{ id: 'a', value: 7 }]");
    await refresh();
    assert.deepEqual(lastOf(value('catalogue')), { id: 'c', from: 7, edited: true });
  },
);

fixtureTest('row files that import each other fail naming their order', async ({ write, refresh }) => {
  write('rows/a.libsonnet', "[{ id: 'a', from: (import 'rows/c.libsonnet')[0].id }]");
  write('rows/c.libsonnet', "[{ id: 'c', from: (import 'rows/a.libsonnet')[0].id }]");
  write(
    'rows/index.libsonnet',
    "{ a: import 'rows/a.libsonnet', b: import 'rows/b.libsonnet', c: import 'rows/c.libsonnet' }",
  );
  await assert.rejects(refresh(), /row files that import each other have no order to compile in/);
});

// A fragment is its row file's manifested JSON, so a row file that is not plain data would build differently from its
// source; the compile refuses it, naming the file and the field.
/** @type {[problem: string, row: string, message: RegExp][]} */
const IMPURE_ROWS = [
  ['a function', "{ id: 'b', shape: function(x) x }", /\[0\]\.shape: is a function/],
  ['a hidden field', "{ id: 'b', parts:: [] }", /\[0\]\.parts: is hidden/],
  ['a late-bound self', "{ id: 'b', size: 1, box: { edge: $.size } }", /\[0\]\.box: reads late-bound self\.size/],
  ['a super', "{ id: 'b', tags+: ['round'] }", /\[0\]\.tags: reads super\.tags/],
];
for (const [problem, row, message] of IMPURE_ROWS) {
  fixtureTest(`a row file with ${problem} fails naming its file and field`, async ({ write, refresh }) => {
    write('rows/b.libsonnet', `[${row}]`);
    await assert.rejects(
      refresh(),
      (error) => error instanceof Error && error.message.includes('rows/b.libsonnet') && message.test(error.message),
    );
  });
}

fixtureTest('a new file that shadows an import recompiles its importer', async ({ write, refresh, value }) => {
  write('pkg/lib/value.libsonnet', '{ value: 3 }');
  await refresh();
  assert.deepEqual(value('pkg/nested'), { value: 3 });
});

// The refresh keyed the file before the edit, so the edited output must not land under that key, nor the twin be
// stamped with it, or undoing the edit would leave the edited twin in place. A twin over an edited fragment is keyed by
// that fragment's digest, which it was built from, so it may be stored; the fragment may not.
/** @param {unknown} json */
const edited = (json) => JSON.stringify(json).includes('"value":2');
// A twin compiles by importing its source, and a row file by the expression that reads its rows.
/** @type {[compiled: string, prefix: string, path: string, text: string, name: string, kinds: (keyof StoreFolders)[]][]} */
const EDITS_MIDWAY = [
  ['a twin', 'import ', 'lib/value.libsonnet', '{ value: 2 }', 'source', ['rows', 'twins']],
  ['a row file', 'local ', 'rows/a.libsonnet', "[{ id: 'a', value: 2 }]", 'catalogue', ['rows']],
];
for (const [compiled, prefix, path, text, name, kinds] of EDITS_MIDWAY) {
  test(`a file edited before ${compiled} reads it serves the checkout but lands nowhere under its old key`, () =>
    withTwinFixture(async ({ root, write, refresh, refreshEditedMidway, value, entry }) => {
      const original = readFileSync(join(root, path), 'utf8');
      await refreshEditedMidway(prefix, path, text);
      assert.ok(edited(value(name)), 'the checkout gets the output of the files the compile read');
      for (const kind of kinds) assert.equal(entry(kind, edited), undefined, `an edited ${kind} entry`);
      write(path, original);
      await refresh();
      assert.ok(!edited(value(name)), 'undoing the edit recompiles the twin');
    }));
}

fixtureTest(
  'a fresh checkout takes the stored twins of the same inputs',
  async ({ root, stamp, refresh, twin, storedEntry }) => {
    writeFileSync(storedEntry('twins', twinOf(1)), '"stored"');
    rmSync(join(root, 'source.json'));
    rmSync(stamp);
    await refresh();
    assert.equal(twin('source'), '"stored"');
  },
);

fixtureTest(
  'a private store left by other inputs yields their twins never and keeps none of them',
  async ({ root, write, stamp, refresh, value, storedEntry }) => {
    const old = storedEntry('twins', twinOf(1));
    write('lib/value.libsonnet', '{ value: 2 }');
    rmSync(join(root, 'source.json'));
    rmSync(stamp);
    await refresh();
    assert.deepEqual(value('source'), { value: 2 });
    assert.ok(!existsSync(old), 'the stale entry is pruned');
  },
);

// A store shared by worktrees and users is setgid and group-writable, as the host's would be.
/** @param {(store: string) => Promise<void>} check */
const withSharedStore = async (check) => {
  const store = mkdtempSync(join(tmpdir(), 'twin-store-'));
  chmodSync(store, 0o2775);
  try {
    await check(store);
  } finally {
    rmSync(store, { recursive: true, force: true });
  }
};

test('a shared store keeps what other checkouts used lately and drops what none used for an entry life', () =>
  withSharedStore((store) =>
    withTwinFixture(
      async ({ write, refresh, value, storedEntry }) => {
        /** @param {string} text */
        const recompile = async (text) => {
          write('lib/value.libsonnet', text);
          await refresh();
        };
        await refresh();
        const first = storedEntry('twins', twinOf(1));
        await recompile('{ value: 2 }');
        assert.ok(existsSync(first), 'an entry another checkout may still use is kept');
        const second = storedEntry('twins', twinOf(2));
        const aged = (Date.now() - SHARED_ENTRY_LIFE_MS - 60_000) / 1000;
        utimesSync(first, aged, aged);
        await recompile('{ value: 3 }');
        assert.deepEqual(value('source'), { value: 3 });
        assert.ok(!existsSync(first), 'an entry unused for its life is dropped');
        assert.ok(existsSync(second), 'a recently used entry is kept');
      },
      { store },
    ),
  ));

test('a shared store counts the fragments a refresh still names as used, though its stored twins served it all', () =>
  withSharedStore((store) =>
    withTwinFixture(
      async ({ root, stamp, refresh }) => {
        await refresh();
        const fragments = readdirSync(join(store, 'rows')).map((name) => join(store, 'rows', name));
        const aged = (Date.now() - SHARED_ENTRY_LIFE_MS - 60_000) / 1000;
        for (const fragment of fragments) utimesSync(fragment, aged, aged);
        rmSync(join(root, 'catalogue.json'));
        rmSync(stamp);
        await refresh();
        for (const fragment of fragments)
          assert.ok(statSync(fragment).mtimeMs > Date.now() - SHARED_ENTRY_LIFE_MS, `${fragment} is in use`);
      },
      { store },
    ),
  ));

// A store root no refresh may write, with kind folders it may: anything of a refresh's own landing in the root, which
// another user could not prune, would fail the refresh.
test('a refresh lands nothing in the store root, only in its kind folders', () =>
  withSharedStore((store) =>
    withTwinFixture(
      async ({ refresh, value }) => {
        for (const kind of ['rows', 'twins']) mkdirSync(join(store, kind));
        chmodSync(store, 0o2555);
        try {
          await refresh();
        } finally {
          chmodSync(store, 0o2775);
        }
        assert.deepEqual(value('catalogue'), [{ id: 'a', value: 1 }, { id: 'b' }]);
      },
      { store },
    ),
  ));

test('checkouts refreshing into one shared store at once each get whole twins from one whole entry per unit', () =>
  withSharedStore((store) =>
    withTwinFixture(
      (one) =>
        withTwinFixture(
          async (other) => {
            await Promise.all([one, other, one, other].map(({ refreshElsewhere }) => refreshElsewhere()));
            for (const { value } of [one, other]) {
              assert.deepEqual(value('source'), { value: 1 });
              assert.deepEqual(value('catalogue'), [{ id: 'a', value: 1 }, { id: 'b' }]);
            }
            assert.deepEqual(readdirSync(store).sort(), ['rows', 'twins']);
            const partial = ['rows', 'twins']
              .flatMap((kind) => readdirSync(join(store, kind)))
              .filter((name) => !/^[0-9a-f]{64}\.(json|heads)$/.test(name));
            assert.deepEqual(partial, []);
            // One entry per unit, whichever checkout compiled it: a key that named the checkout would give two.
            assert.equal(readdirSync(join(store, 'rows')).length, 4, 'a fragment and its heads per row file');
            assert.equal(readdirSync(join(store, 'twins')).length, 5, 'a twin per source');
          },
          { store },
        ),
      { store },
    ),
  ));

fixtureTest('a changed compiler file recompiles the twins', async ({ root, refresh, storedEntry }) => {
  const compiler = join(root, 'compile.mjs');
  writeFileSync(compiler, '// one compiler');
  await refresh([compiler]);
  const before = storedEntry('twins', twinOf(1));
  writeFileSync(compiler, '// another compiler');
  await refresh([compiler]);
  assert.ok(!existsSync(before));
  assert.notEqual(storedEntry('twins', twinOf(1)), before);
});

fixtureTest('an import of a text block fails rather than going untraced', async ({ write, refresh }) => {
  write('source.jsonnet', 'import |||\n  lib/value.libsonnet\n|||');
  await assert.rejects(refresh(), /text block/);
});

test('the twin digest covers this module and every module it imports, the plain-data check and the compiler pin', () => {
  const code = compilerCode().map((path) => relative(root, path));
  for (const driver of [
    'tools/sources.mjs',
    'tools/jsonnet/index.mjs',
    'tools/catalogue-rows.mjs',
    'tools/entryFolder.mjs',
    'tools/row-index.mjs',
    'tools/buildDir.mjs',
    'tools/generated-json.mjs',
    'tools/jsonnet/heads.libsonnet',
    'tools/jsonnet/plain-data.libsonnet',
    'tools/jsonnet/runtime.json',
  ])
    assert.ok(code.includes(driver), driver);
});

// Twins are keyed by this code and by nothing else of the tools, so a module taken into it re-keys every twin: what it
// imports must stay as small as the compile needs, with no package and none of the packages' code but the id pattern.
test('the twin digest holds no package and none of the packages code but the id pattern', () => {
  const code = compilerCode().map((path) => relative(root, path));
  assert.deepEqual(
    code.filter((path) => path.startsWith('tools/packages/')),
    ['tools/packages/thing-core/src/idPattern.ts'],
  );
  assert.deepEqual(pinnedClosure(root, [join(root, 'tools/sources.mjs')]).pins, {});
});

/** @param {string} path */
const mtimeOf = (path) => statSync(path).mtimeMs;

fixtureTest(
  'a twin whose bytes come out as they were keeps its mtime',
  async ({ root, write, refresh, value, refreshReusing }) => {
    /** @param {string} name */
    const mtime = (name) => mtimeOf(join(root, `${name}.json`));
    const past = new Date(mtime('source') - 60_000);
    for (const name of ['source', 'other']) utimesSync(join(root, `${name}.json`), past, past);
    // Both twins go stale: one comes out different, the other the same, as a comment edit does.
    write('lib/value.libsonnet', '{ value: 2 }');
    write('lib/other.libsonnet', '{ other: 1 } // reworded');
    await refresh();
    assert.deepEqual(value('source'), { value: 2 });
    assert.ok(mtime('source') > past.getTime(), 'a changed twin is written');
    assert.equal(mtime('other'), past.getTime(), 'an identical twin is not');
    // The identical twin counts as fresh, so the next refresh leaves it alone.
    await refreshReusing('other');
  },
);

// A twin keys by the digest of what stands in for a row file, not by the file: an edit that leaves the fragment as it
// was reaches no twin, and one that leaves the heads as they were reaches no twin that reads only them.
fixtureTest(
  'an edit that changes a row but no head recompiles the twins over the row and not those over the heads',
  async ({ write, refreshReusing, value }) => {
    write('rows/a.libsonnet', "[{ id: 'a', value: 2 }]");
    await refreshReusing('pkg/reader');
    assert.deepEqual(value('catalogue'), [{ id: 'a', value: 2 }, { id: 'b' }]);
  },
);

fixtureTest(
  'an edit that changes a head recompiles the twins over the heads',
  async ({ write, refresh, value, refreshReusing }) => {
    write('rows/a.libsonnet', "[{ id: 'a2', value: 1 }]");
    await refresh();
    assert.deepEqual(value('pkg/reader'), [{ id: 'a2' }, { id: 'b' }]);
    assert.deepEqual(value('catalogue'), [{ id: 'a2', value: 1 }, { id: 'b' }]);
    await refreshReusing('pkg/reader');
  },
);

fixtureTest(
  'an edit that leaves every fragment as it was recompiles the row file and no twin',
  async ({ write, refreshReusing }) => {
    write('rows/a.libsonnet', "[{ id: 'a', value: 1 }] // reworded");
    await refreshReusing('catalogue', 'pkg/reader');
  },
);

// Named ESM imports see the built-in's mock only after syncBuiltinESMExports, and need the same on restore.
/**
 * @param {() => Promise<void>} refresh
 * @param {{ mock: { restore: () => void } }} method
 */
const withFsMock = async (refresh, method) => {
  syncBuiltinESMExports();
  try {
    await refresh();
  } finally {
    method.mock.restore();
    syncBuiltinESMExports();
  }
};

fixtureTest('an unchanged tree reads no store entry and keeps every mtime', async (fixture) => {
  await fixture.refreshRows();
  const paths = generatedFiles(fixture);
  const past = new Date(Date.now() - 60_000);
  for (const path of paths) utimesSync(path, past, past);
  const before = paths.map(mtimeOf);
  const read = mock.method(fs, 'readFileSync');
  await withFsMock(fixture.refreshRows, read);
  for (const call of read.mock.calls) assert.ok(!String(call.arguments[0]).startsWith(fixture.store));
  assert.deepEqual(paths.map(mtimeOf), before);
});

fixtureTest(
  'the stamp names each row file by its key and the digests of its fragment and its heads',
  async ({ stamp, storedEntry }) => {
    /** @type {Stamp} */
    const { rows } = JSON.parse(readFileSync(stamp, 'utf8'));
    const [key, fragmentDigest, headsDigest] = lookup(rows, 'rows/a.libsonnet', 'stamped row file');
    const fragment = storedEntry('rows', fragmentOf('a'));
    assert.equal(basename(fragment), `${key}.json`);
    assert.equal(sha256(readFileSync(fragment)), fragmentDigest);
    assert.equal(sha256(readFileSync(fragment.replace(/\.json$/, '.heads'))), headsDigest);
  },
);

// The stamp spares the refresh from reading the heads, so a row file added or deleted must still reach the twins over
// them, though no file of theirs changed.
fixtureTest('a row file deleted reaches the twins over the heads', async ({ root, write, refresh, value }) => {
  write('rows/index.libsonnet', "{ a: import 'rows/a.libsonnet' }");
  rmSync(join(root, 'rows/b.libsonnet'));
  await refresh();
  assert.deepEqual(value('pkg/reader'), [{ id: 'a' }]);
});

fixtureTest('a row file added reaches the twins over the heads', async ({ write, refresh, value }) => {
  write('rows/c.libsonnet', "[{ id: 'c' }]");
  write(
    'rows/index.libsonnet',
    "{ a: import 'rows/a.libsonnet', b: import 'rows/b.libsonnet', c: import 'rows/c.libsonnet' }",
  );
  await refresh();
  assert.deepEqual(value('pkg/reader'), [{ id: 'a' }, { id: 'b' }, { id: 'c' }]);
});

// A compile stands in for a row file through the overlay, which mirrors only the plain paths below the root and is only
// a library path: any other way to the file would read it under a key that holds the stand-in's digest.
// The files a fixture is given, as text or as text of its root.
/** @type {[name: string, files: Record<string, string | ((root: string) => string)>][]} */
const STAND_IN_IMPORTS = [
  ['from the root beside it', { 'source.jsonnet': "import 'rows/a.libsonnet'" }],
  [
    'from the folder beside it',
    {
      'rows/c.libsonnet': "[{ id: 'c', from: (import 'a.libsonnet')[0].id }]",
      'rows/index.libsonnet':
        "{ a: import 'rows/a.libsonnet', b: import 'rows/b.libsonnet', c: import 'rows/c.libsonnet' }",
    },
  ],
  ['by its absolute path', { 'source.jsonnet': (root) => `import '${join(root, 'rows/a.libsonnet')}'` }],
  ['by a path up from beside the heads', { 'pkg/reader.jsonnet': "import '../rows/heads.libsonnet'" }],
  [
    'through a library path and a path up',
    {
      'pkg/nested.jsonnet': "import 'pkg/deep/x.libsonnet'",
      'pkg/deep/x.libsonnet': "import '../rows/a.libsonnet'",
    },
  ],
];
for (const [name, files] of STAND_IN_IMPORTS) {
  fixtureTest(`a file that imports a stand-in ${name} is refused`, async ({ root, write, refresh }) => {
    for (const [path, text] of Object.entries(files)) write(path, typeof text === 'function' ? text(root) : text);
    await assert.rejects(refresh(), /a file a compile stands in for/);
  });
}

fixtureTest('a file that imports a stand-in by its root-relative path is served', async ({ write, refresh, value }) => {
  write('pkg/nested.jsonnet', "(import 'rows/a.libsonnet')[0]");
  await refresh();
  assert.deepEqual(value('pkg/nested'), { id: 'a', value: 1 });
});

// The catalogue's rows come out one to a file, listed by a manifest, and only a row that changed is written again.
/** @param {Fixture} fixture */
const manifestIn = ({ catalogue }) => {
  const manifest = readManifest(catalogue.manifest);
  assert.ok(manifest !== undefined, `${catalogue.manifest} holds no sound manifest`);
  return manifest;
};
/** @param {Fixture} fixture */
const manifestOf = (fixture) => Object.values(manifestIn(fixture).shards).flatMap(({ ids }) => ids);

fixtureTest('the catalogue is a file for each row and a manifest of their ids in order', async (fixture) => {
  await fixture.refreshRows();
  assert.deepEqual(manifestOf(fixture), ['a', 'b']);
  assert.deepEqual(
    Object.entries(manifestIn(fixture).shards).map(([path, { ids }]) => [path, ids]),
    [
      ['rows/a.libsonnet', ['a']],
      ['rows/b.libsonnet', ['b']],
    ],
  );
  assert.deepEqual(readdirSync(fixture.catalogue.folder).sort(), ['a.json', 'b.json']);
  assert.deepEqual(JSON.parse(readFileSync(fixture.rowFile('a'), 'utf8')), { id: 'a', value: 1 });
});

fixtureTest('an edit that changes one row writes that row and the manifest, and no other file', async (fixture) => {
  await fixture.refreshRows();
  const past = new Date(mtimeOf(fixture.rowFile('a')) - 60_000);
  const files = [fixture.rowFile('a'), fixture.rowFile('b'), fixture.catalogue.manifest];
  for (const file of files) utimesSync(file, past, past);
  fixture.write('rows/a.libsonnet', "[{ id: 'a', value: 2 }]");
  await fixture.refreshRows();
  assert.deepEqual(
    files.filter((file) => mtimeOf(file) > past.getTime()),
    [fixture.rowFile('a'), fixture.catalogue.manifest],
  );
  assert.deepEqual(JSON.parse(readFileSync(fixture.rowFile('a'), 'utf8')), { id: 'a', value: 2 });
});

fixtureTest('a row that leaves its row file is swept, and one that joins is listed', async (fixture) => {
  await fixture.refreshRows();
  fixture.write('rows/b.libsonnet', "[{ id: 'c' }]");
  await fixture.refreshRows();
  assert.deepEqual(manifestOf(fixture), ['a', 'c']);
  assert.deepEqual(readdirSync(fixture.catalogue.folder).sort(), ['a.json', 'c.json']);
});

fixtureTest('a row file deleted takes its rows from the catalogue', async (fixture) => {
  await fixture.refreshRows();
  fixture.write('rows/index.libsonnet', "{ a: import 'rows/a.libsonnet' }");
  rmSync(join(fixture.root, 'rows/b.libsonnet'));
  await fixture.refreshRows();
  assert.deepEqual(manifestOf(fixture), ['a']);
  assert.deepEqual(readdirSync(fixture.catalogue.folder), ['a.json']);
});

fixtureTest('a catalogue missing from disk is written again in full', async (fixture) => {
  await fixture.refreshRows();
  rmSync(fixture.catalogue.folder, { recursive: true });
  rmSync(fixture.catalogue.manifest);
  await fixture.refreshRows();
  assert.deepEqual(manifestOf(fixture), ['a', 'b']);
  assert.ok(existsSync(fixture.rowFile('b')));
});

fixtureTest('a row file deleted from the catalogue is written again', async (fixture) => {
  await fixture.refreshRows();
  rmSync(fixture.rowFile('b'));
  await fixture.refreshRows();
  assert.deepEqual(JSON.parse(readFileSync(fixture.rowFile('b'), 'utf8')), { id: 'b' });
});

fixtureTest('rows written from another fragment than the current one are written again', async (fixture) => {
  await fixture.refreshRows();
  // What a checkout of another branch leaves: the twins' stamp is current, the rows are another fragment's.
  const manifest = manifestIn(fixture);
  lookup(manifest.shards, 'rows/a.libsonnet', 'shard').digest = 'another fragment';
  writeFileSync(fixture.catalogue.manifest, JSON.stringify(manifest));
  writeFileSync(fixture.rowFile('a'), '{"id":"a","value":9}');
  await fixture.refreshRows();
  assert.deepEqual(JSON.parse(readFileSync(fixture.rowFile('a'), 'utf8')), { id: 'a', value: 1 });
  assert.notEqual(lookup(manifestIn(fixture).shards, 'rows/a.libsonnet', 'shard').digest, 'another fragment');
});

fixtureTest('a partial file of a refresh that died is swept, and that of one that lives is not', async (fixture) => {
  await fixture.refreshRows();
  const dead = join(fixture.catalogue.folder, 'a.json.99999999.partial');
  // Named for rows this refresh does not write, since it would take the name of its own partial file.
  const live = join(fixture.catalogue.folder, `c.json.${process.pid}.partial`);
  const stale = join(fixture.catalogue.folder, `d.json.${process.pid}.partial`);
  for (const file of [dead, live, stale]) writeFileSync(file, '{');
  const longAgo = new Date(Date.now() - 2 * 60 * 60 * 1000);
  utimesSync(stale, longAgo, longAgo);
  // A refresh that died left the catalogue short of its fragments, so the next one writes it.
  fixture.write('rows/a.libsonnet', "[{ id: 'a', value: 2 }]");
  await fixture.refreshRows();
  assert.deepEqual(
    [dead, live, stale].map((file) => existsSync(file)),
    [false, true, false],
  );
});

fixtureTest(
  'an id that is no plain id fails naming its row file and leaves the catalogue as it was',
  async (fixture) => {
    await fixture.refreshRows();
    fixture.write('rows/b.libsonnet', "[{ id: '../outside' }]");
    await assert.rejects(fixture.refreshRows(), /rows\/b\.libsonnet: row \.\.\/outside has no id/);
    assert.deepEqual(manifestOf(fixture), ['a', 'b']);
    assert.ok(!existsSync(join(fixture.root, 'outside.json')));
  },
);

/** @param {Fixture} fixture */
const twinFiles = ({ sources }) => sources.map((path) => path.replace(/\.jsonnet$/, '.json'));

/** @param {Fixture} fixture */
const generatedFiles = (fixture) => [
  ...twinFiles(fixture),
  fixture.stamp,
  fixture.catalogue.manifest,
  ...readdirSync(fixture.catalogue.folder).map((name) => join(fixture.catalogue.folder, name)),
];

/** @param {Fixture} fixture */
const generated = (fixture) =>
  Object.fromEntries(generatedFiles(fixture).map((path) => [relative(fixture.root, path), readFileSync(path, 'utf8')]));

/**
 * @param {Fixture} fixture
 * @param {ReturnType<typeof generated>} clean
 */
const checkRetries = async (fixture, clean) => {
  for (const attempt of [1, 2]) {
    await fixture.refreshRows();
    assert.deepEqual(generated(fixture), clean, `retry ${attempt}`);
  }
};

fixtureTest('a duplicate id names both row files and reverting it restores every output', async (fixture) => {
  await fixture.refreshRows();
  const clean = generated(fixture);
  fixture.write('rows/b.libsonnet', "[{ id: 'a', other: true }]");
  await assert.rejects(fixture.refreshRows(), /rows\/b\.libsonnet: row a is also a row of rows\/a\.libsonnet/);
  assert.deepEqual(JSON.parse(readFileSync(fixture.rowFile('a'), 'utf8')), { id: 'a', value: 1 });
  assert.deepEqual(manifestOf(fixture), ['a', 'b']);
  fixture.write('rows/b.libsonnet', "[{ id: 'b' }]");
  await checkRetries(fixture, clean);
});

fixtureTest('a retry finishes the sweep even with a current manifest', async (fixture) => {
  await fixture.refreshRows();
  const clean = generated(fixture);
  writeFileSync(fixture.rowFile('c'), '{"id":"c"}');
  await checkRetries(fixture, clean);
});

// Two generations replace the same files, including two rows with stable ids. Intervene at the first actual
// rename in each group, whichever twin the parallel compiler finished first.
/**
 * @param {Fixture} fixture
 * @param {number} a
 * @param {number} b
 */
const editGeneration = ({ write }, a, b) => {
  write('lib/value.libsonnet', `{ value: ${a} }`);
  write('rows/a.libsonnet', `[{ id: 'a', value: ${a} }]`);
  write('rows/b.libsonnet', `[{ id: 'b', value: ${b} }]`);
};

/**
 * @param {Fixture} fixture
 * @param {'twin' | 'row'} group
 * @param {() => void} intervene
 */
const afterFirstRename = async (fixture, group, intervene) => {
  const targets = group === 'twin' ? twinFiles(fixture) : ['a', 'b'].map(fixture.rowFile);
  let reached = false;
  const rename = fs.renameSync;
  /** @type {typeof fs.renameSync} */
  const publish = (from, to) => {
    rename(from, to);
    if (!reached && targets.includes(String(to))) {
      reached = true;
      intervene();
    }
  };
  await withFsMock(fixture.refreshRows, mock.method(fs, 'renameSync', publish));
  assert.ok(reached, `no ${group} replaced`);
};

/**
 * @param {Fixture} fixture
 * @param {number} a
 * @param {number} b
 */
const compareWithFresh = (fixture, a, b) =>
  withTwinFixture(async (fresh) => {
    editGeneration(fresh, a, b);
    await fresh.refreshRows();
    editGeneration(fixture, a, b);
    await checkRetries(fixture, generated(fresh));
  });

for (const group of /** @type {const} */ (['twin', 'row'])) {
  test(`reverting after the first ${group} replacement restores the clean generation`, () =>
    withTwinFixture(async (fixture) => {
      editGeneration(fixture, 1, 1);
      await fixture.refreshRows();
      editGeneration(fixture, 2, 2);
      await assert.rejects(
        afterFirstRename(fixture, group, () => {
          throw new Error('interrupted');
        }),
        /interrupted/,
      );
      await compareWithFresh(fixture, 1, 1);
    }));

  test(`a competing refresh after the first ${group} replacement cannot fool the next refresh`, () =>
    withTwinFixture(async (fixture) => {
      editGeneration(fixture, 1, 1);
      await fixture.refreshRows();
      editGeneration(fixture, 2, 2);
      await afterFirstRename(fixture, group, () => {
        editGeneration(fixture, 3, 3);
        const options = JSON.stringify({ sources: fixture.sources, ...fixture.rowOptions });
        const child = spawnSync(process.execPath, ['--input-type=module', '-e', REFRESH_ELSEWHERE, options]);
        assert.equal(child.status, 0, String(child.stderr));
        editGeneration(fixture, 2, 2);
      });
      await compareWithFresh(fixture, 2, 2);
    }));
}

test('a partial revert repairs one shard while updating another', () =>
  withTwinFixture(async (fixture) => {
    editGeneration(fixture, 1, 1);
    await fixture.refreshRows();
    // The first row landed but neither the second row nor the manifest did.
    writeFileSync(fixture.rowFile('a'), '{"id":"a","value":2}');
    await compareWithFresh(fixture, 1, 2);
  }));

fixtureTest('a row keeps the sign of its zeros', async (fixture) => {
  fixture.write('rows/b.libsonnet', "[{ id: 'b', at: [-0, 0] }]");
  await fixture.refreshRows();
  assert.equal(readFileSync(fixture.rowFile('b'), 'utf8'), '{"at":[-0,0],"id":"b"}');
});
