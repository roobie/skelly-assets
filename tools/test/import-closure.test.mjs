import assert from 'node:assert/strict';
import fs, { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { mock, test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { closureCode, importClosure, pinnedClosure, specifiersOf } from '../importClosure.mjs';
import { codeFingerprint } from '../packages/thing-export/src/cache.ts';
import { pinnedFingerprint } from '../pinnedFingerprint.mjs';
import { entryCode, recipeTools } from '../recipeTools.mjs';
import { installJsonnetSources } from '../sources.mjs';

const tools = resolve(import.meta.dirname, '..');

/**
 * What `use` gives of a folder holding `files`, which is removed after. The folder is named as the closure names its
 * files, by its real path, since a temporary folder may be reached through a link.
 * @template T
 * @param {Readonly<Record<string, string>>} files
 * @param {(folder: string) => T} use
 */
const inFolder = (files, use) => {
  const folder = realpathSync(mkdtempSync(join(tmpdir(), 'import-closure-')));
  try {
    for (const [path, text] of Object.entries(files)) {
      mkdirSync(dirname(join(folder, path)), { recursive: true });
      writeFileSync(join(folder, path), text);
    }
    return use(folder);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
};

/**
 * The closure of `entry` in a folder holding `files`, as paths from the folder.
 * @param {Readonly<Record<string, string>>} files
 * @param {string} [entry]
 */
const closureIn = (files, entry = 'entry.mjs') =>
  inFolder(files, (folder) => importClosure([join(folder, entry)]).map((file) => relative(folder, file)));

/**
 * The closure of a tools module, as paths from tools/.
 * @param {string} module
 */
const closureOf = (module) => importClosure([join(tools, module)]).map((file) => relative(tools, file));

test('a closure holds its entry and what it imports, through any number of imports and around a cycle', () => {
  assert.deepEqual(
    closureIn({
      'entry.mjs': "import { a } from './lib/a.mjs';\nexport { b } from './b.ts';\nimport './effect.js';\n",
      'lib/a.mjs': "import {\n  deep,\n  deeper,\n} from '../deep.mjs';\n",
      'deep.mjs': "import { a } from './lib/a.mjs';\n",
      'b.ts': 'export const b = 1;\n',
      'effect.js': '',
      'unused.mjs': '',
    }),
    ['b.ts', 'deep.mjs', 'effect.js', 'entry.mjs', 'lib/a.mjs'],
  );
});

test('a closure holds the data a module imports, which it does not read for imports', () => {
  assert.deepEqual(
    closureIn({
      'entry.mjs': "import table from './table.json' with { type: 'json' };\n",
      'table.json': '{ "note": "import \'./nothing.mjs\'" }',
    }),
    ['entry.mjs', 'table.json'],
  );
});

test('a closure follows an import made while running and a worker thread named by a URL beside its module', () => {
  assert.deepEqual(
    closureIn({
      'entry.mjs':
        "const { late } = await import('./late.mjs');\n" +
        "const pool = workerPool(new URL('./thread.mjs', import.meta.url), 'work');\n" +
        "const page = new URL('./page.html', import.meta.url);\n",
      'late.mjs': '',
      'thread.mjs': '',
      'page.html': '',
    }),
    ['entry.mjs', 'late.mjs', 'thread.mjs'],
  );
});

test('a closure leaves out what only types name, since types are erased before a module runs', () => {
  assert.deepEqual(
    closureIn({
      'entry.mjs':
        "/** @import { Shape } from './types.ts' */\n" +
        "import type { Other } from './other-types.ts';\n" +
        "import { type Kept, value } from './value.ts';\n",
      'types.ts': '',
      'other-types.ts': '',
      'value.ts': '',
    }),
    ['entry.mjs', 'value.ts'],
  );
});

test('a closure leaves out the runtime and the modules of node_modules, which the lockfile and Node version pin', () => {
  assert.deepEqual(
    closureIn({
      'entry.mjs': "import { join } from 'node:path';\nimport * as v from 'valibot';\nimport 'no-such-package';\n",
    }),
    ['entry.mjs'],
  );
  assert.ok(closureCode(tools, [join(tools, 'codeUnitOrder.mjs')]).includes('package-lock.json'));
});

test('a closure follows a workspace package by name, and refuses one whose module does not resolve', () => {
  const workspace = {
    'entry.mjs': "import { shared } from '@fixture/shared/module';\n",
    'packages/shared/package.json': JSON.stringify({
      name: '@fixture/shared',
      exports: { './module': './src/module.ts' },
    }),
    'packages/shared/src/module.ts': "import { inner } from './inner.ts';\n",
    'packages/shared/src/inner.ts': '',
  };
  /** @param {string} folder */
  const linked = (folder) => {
    mkdirSync(join(folder, 'node_modules/@fixture'), { recursive: true });
    symlinkSync(join(folder, 'packages/shared'), join(folder, 'node_modules/@fixture/shared'));
    return importClosure([join(folder, 'entry.mjs')]).map((file) => relative(folder, file));
  };
  assert.deepEqual(inFolder(workspace, linked), [
    'entry.mjs',
    'packages/shared/src/inner.ts',
    'packages/shared/src/module.ts',
  ]);
  assert.throws(
    () => inFolder({ ...workspace, 'entry.mjs': "import { shared } from '@fixture/shared/unexported';\n" }, linked),
    /entry\.mjs: imports @fixture\/shared\/unexported of a workspace package, which does not resolve/,
  );
});

test('a closure takes a module by path or by URL', () => {
  inFolder({ 'entry.mjs': '' }, (folder) =>
    assert.deepEqual(importClosure([pathToFileURL(join(folder, 'entry.mjs'))]), [join(folder, 'entry.mjs')]),
  );
});

test('an import that cannot be traced is refused, naming its module', () => {
  assert.throws(
    () => closureIn({ 'entry.mjs': 'const module = await import(name);\n' }),
    /entry\.mjs: an import of a computed specifier cannot be traced/,
  );
  assert.throws(
    // biome-ignore lint/suspicious/noTemplateCurlyInString: the module's text holds the template.
    () => closureIn({ 'entry.mjs': 'const module = await import(`./${name}.mjs`);\n' }),
    /entry\.mjs: an import of a computed specifier cannot be traced/,
  );
  assert.throws(
    () => closureIn({ 'entry.mjs': "import { gone } from './gone.mjs';\n" }),
    /entry\.mjs: imports \.\/gone\.mjs, which is no file/,
  );
});

// What each cache's hand-kept list of code once left out, which its entries were then not keyed by.
test('a recipe tool is keyed by the workspace packages its exports import by name', async () => {
  await installJsonnetSources();
  const { gun, thing } = await recipeTools();
  for (const tool of [gun, thing]) {
    const closure = importClosure((tool.code ?? []).map((module) => join(tools, module))).map((file) =>
      relative(tools, file),
    );
    assert.ok(closure.includes('packages/motion/src/motion.ts'));
    assert.ok(closure.includes('packages/surfaces/src/schema.ts'));
    assert.ok(!closure.some((file) => file.includes('/viewer/')), 'a viewer is no part of an export');
  }
  const gunCode = importClosure((gun.code ?? []).map((module) => join(tools, module)));
  assert.ok(gunCode.includes(join(tools, 'codeUnitOrder.mjs')));
});

test('the swing check is keyed by the motion math and the model frame its sweeps pose by', () => {
  const closure = closureOf('vehicleSweep.mjs');
  assert.ok(closure.includes('packages/motion/src/motion.ts'));
  assert.ok(closure.includes('../site/modelFrame.mjs'));
  assert.ok(closure.includes('vehicleSweep.mjs'));
});

test('the overlap check is keyed by the vector math its solids are built on', () => {
  assert.ok(closureOf('siteOverlap.mjs').includes('packages/construct/src/foundation/math.ts'));
});

// A probe or a bake reads a model as its built bytes, so the code that built the model must not key it: a change to
// that code which leaves the bytes alone costs no probe; see docs/decisions/0019-garment-rest-check.md.
test('a check that reads built models is keyed by no authoring tool', () => {
  for (const module of ['garmentProbe.mjs', 'wieldBake.mjs', 'wields.mjs', 'vehicleSweep.mjs', 'siteOverlap.mjs']) {
    const authoring = closureOf(module).filter((file) => /^packages\/[a-z-]+-authoring-tool\//.test(file));
    assert.deepEqual(authoring, [], module);
  }
});

// A fixture project whose entry imports a package that needs another, which npm nests under it at another version, and
// beside them a package nothing imports.
/**
 * @param {string} version
 * @param {Readonly<Record<string, string>>} [dependencies]
 */
const lockEntry = (version, dependencies) => ({ version, ...(dependencies ? { dependencies } : {}) });
/** @param {Readonly<Record<string, unknown>>} [overrides] lockfile entries to put over the fixture's, by key */
const project = (overrides = {}) => ({
  'entry.mjs': "import './inside.mjs';\nimport 'dep';\n",
  'inside.mjs': "import './deeper.mjs';\n",
  'deeper.mjs': 'export const deeper = 1;\n',
  'outside.mjs': 'export const outside = 1;\n',
  'node_modules/dep/package.json': JSON.stringify({ name: 'dep', main: 'index.js' }),
  'node_modules/dep/index.js': '',
  'node_modules/dep/node_modules/sub/package.json': JSON.stringify({ name: 'sub', main: 'index.js' }),
  'node_modules/dep/node_modules/sub/index.js': '',
  'node_modules/sub/package.json': JSON.stringify({ name: 'sub', main: 'index.js' }),
  'node_modules/sub/index.js': '',
  'node_modules/other/package.json': JSON.stringify({ name: 'other', main: 'index.js' }),
  'node_modules/other/index.js': '',
  'package-lock.json': JSON.stringify({
    lockfileVersion: 3,
    packages: {
      '': {},
      'node_modules/dep': lockEntry('1.0.0', { sub: '^2' }),
      'node_modules/dep/node_modules/sub': lockEntry('2.0.0'),
      'node_modules/sub': lockEntry('1.0.0'),
      'node_modules/other': lockEntry('1.0.0'),
      ...overrides,
    },
  }),
});

/**
 * What a check keyed by the fixture's entry is keyed by, after `edit` has changed the fixture's files.
 * @param {Readonly<Record<string, unknown>>} [overrides]
 * @param {Readonly<Record<string, string>>} [edits] files to write over the fixture's
 */
const keyOf = (overrides = {}, edits = {}) =>
  inFolder({ ...project(overrides), ...edits }, (folder) => {
    const { code, pins } = pinnedClosure(folder, [join(folder, 'entry.mjs')], join(folder, 'package-lock.json'));
    return codeFingerprint(folder, code, pins);
  });

test('a pinned closure is keyed by an edit anywhere inside it, and by nothing outside it', () => {
  const key = keyOf();
  assert.notEqual(keyOf({}, { 'deeper.mjs': 'export const deeper = 2;\n' }), key);
  assert.notEqual(keyOf({}, { 'entry.mjs': "import './inside.mjs';\nimport 'dep';\n// edited\n" }), key);
  assert.equal(keyOf({}, { 'outside.mjs': 'export const outside = 2;\n' }), key);
});

// What a module imports as JSON is data its code reads, so a key made of the closure must change with it.
test('a closure is keyed by the bytes of a JSON file its entry imports', () => {
  const keyOfData = (/** @type {string} */ data) =>
    inFolder(
      {
        'entry.mjs': "import data from './data.json' with { type: 'json' };\nexport default data;\n",
        'data.json': data,
      },
      (folder) =>
        codeFingerprint(
          folder,
          closureCode(folder, [join(folder, 'entry.mjs')]).filter((file) => basename(file) !== 'package-lock.json'),
        ),
    );
  assert.notEqual(keyOfData('{"a":1}'), keyOfData('{"a":2}'));
});

test('a pinned closure is keyed by the lockfile entries of the packages it imports and what they need', () => {
  const key = keyOf();
  assert.notEqual(keyOf({ 'node_modules/dep': lockEntry('1.0.1', { sub: '^2' }) }), key);
  // The sub that dep needs is the one nested under it, not the hoisted one.
  assert.notEqual(keyOf({ 'node_modules/dep/node_modules/sub': lockEntry('2.0.1') }), key);
  assert.equal(keyOf({ 'node_modules/sub': lockEntry('1.0.1') }), key);
  assert.equal(keyOf({ 'node_modules/other': lockEntry('9.9.9') }), key);
});

test('a pinned closure pins a package that exports only for import, which require cannot resolve', () => {
  const files = {
    'entry.mjs': "import 'esm-only';\n",
    'node_modules/esm-only/package.json': JSON.stringify({
      name: 'esm-only',
      type: 'module',
      exports: { '.': { import: './index.js' } },
    }),
    'node_modules/esm-only/index.js': '',
    'package-lock.json': JSON.stringify({ packages: { '': {}, 'node_modules/esm-only': lockEntry('3.0.0') } }),
  };
  const pins = inFolder(
    files,
    (folder) => pinnedClosure(folder, [join(folder, 'entry.mjs')], join(folder, 'package-lock.json')).pins,
  );
  assert.deepEqual(Object.keys(pins), ['node_modules/esm-only']);
});

test('a pinned closure pins only what names the installed bytes of a package', () => {
  const entry = {
    ...lockEntry('1.0.0'),
    resolved: 'https://x/dep.tgz',
    integrity: 'sha512-a',
    license: 'MIT',
    engines: {},
  };
  const pins = inFolder(
    project({ 'node_modules/dep': entry }),
    (folder) => pinnedClosure(folder, [join(folder, 'entry.mjs')], join(folder, 'package-lock.json')).pins,
  );
  assert.deepEqual(JSON.parse(JSON.stringify(pins['node_modules/dep'])), {
    version: '1.0.0',
    resolved: 'https://x/dep.tgz',
    integrity: 'sha512-a',
  });
});

test('a pinned closure refuses a dependency the lockfile lacks, unless it is optional', () => {
  const pinned = (/** @type {Record<string, unknown>} */ dep) =>
    inFolder(project({ 'node_modules/dep': dep }), (folder) =>
      pinnedClosure(folder, [join(folder, 'entry.mjs')], join(folder, 'package-lock.json')),
    );
  assert.throws(
    () => pinned({ version: '1.0.0', dependencies: { absent: '^1' } }),
    /no entry for absent, which node_modules\/dep needs/,
  );
  assert.throws(() => pinned({ version: '1.0.0', peerDependencies: { absent: '^1' } }), /no entry for absent/);
  assert.ok(pinned({ version: '1.0.0', optionalDependencies: { absent: '^1' } }));
  assert.ok(
    pinned({
      version: '1.0.0',
      peerDependencies: { absent: '^1' },
      peerDependenciesMeta: { absent: { optional: true } },
    }),
  );
});

test('a pinned closure refuses a package the lockfile has no entry for', () => {
  assert.throws(
    () =>
      inFolder({ ...project(), 'package-lock.json': JSON.stringify({ packages: { '': {} } }) }, (folder) =>
        pinnedClosure(folder, [join(folder, 'entry.mjs')], join(folder, 'package-lock.json')),
      ),
    /has no entry for node_modules\/dep/,
  );
});

test('a pinned closure lists the modules of the runtime it imports, however they are written', () => {
  const builtins = (/** @type {string} */ source) =>
    inFolder(
      { 'entry.mjs': source, 'package-lock.json': JSON.stringify({ packages: { '': {} } }) },
      (folder) => pinnedClosure(folder, [join(folder, 'entry.mjs')], join(folder, 'package-lock.json')).builtins,
    );
  assert.deepEqual(builtins("import { join } from 'node:path';\nimport 'fs';\n"), ['fs', 'node:path']);
  assert.deepEqual(builtins('const fs = await import(`node:fs/promises`);\n'), ['node:fs/promises']);
  assert.deepEqual(builtins("const fs = await import(  'node:fs' );\n"), ['node:fs']);
  assert.deepEqual(builtins('export const none = 1;\n'), []);
});

// What an identifier is, not what prose says: comments and the text of strings are no code.
const codeOf = (/** @type {string} */ text) =>
  text.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*|'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`(?:[^`\\]|\\.)*`/g, '');

// The compute of a cached check is a function of its task alone, so what keys it is its code: it imports no module of
// the runtime and no npm package, and names no process, global or module location that could make it read the machine
// it runs on.
for (const compute of ['garmentProbe.mjs', 'vehicleSweep.mjs', 'wieldBake.mjs']) {
  test(`${compute}, keyed by what it imports, is a function of its task alone`, () => {
    const { code, pins, builtins } = pinnedClosure(tools, [join(tools, compute)]);
    assert.deepEqual(pins, {});
    assert.deepEqual(builtins, []);
    for (const file of code) {
      assert.doesNotMatch(
        codeOf(readFileSync(join(tools, file), 'utf8')),
        /(?<![.\w$])(?:process|globalThis|getBuiltinModule)\b|\bimport\.meta\b|\brequire\s*\(/,
        file,
      );
    }
  });
}

test('the probe of a garment is keyed by the kinematics and the dressing geometry it runs', () => {
  const { code } = pinnedClosure(tools, [join(tools, 'garmentProbe.mjs')]);
  assert.ok(code.includes('../site/kinematics.mjs'));
  assert.ok(code.includes('dress.mjs'));
});

// The wield bake is keyed by its compute alone: the gait it walks by and the kinematics it poses by key it, and the
// driver that reads the models, the cache and the pool do not.
test('the wield bake is keyed by the gait, the key frames and the pose compiler it runs, and by no driver', () => {
  const { code } = pinnedClosure(tools, [join(tools, 'wieldBake.mjs')]);
  for (const file of [
    'gait.mjs',
    'keyFrames.mjs',
    '../site/kinematics.mjs',
    'packages/mobgen/src/core/joints.ts',
    '../site/poseFile.mjs',
  ])
    assert.ok(code.includes(file), file);
  for (const file of ['wields.mjs', 'locomotion.mjs', 'workerPool.mjs', 'plainData.mjs'])
    assert.ok(!code.includes(file), file);
});

// Data a module imports as JSON is in its closure, so a cache names no data folder: what its code reads by a path it
// builds when it runs is handed to it by its loader and keyed there (recipe.ts, keyedKind).
test('the mob, gun and thing exports are keyed by their data, and a gun reads only what its loader does', async () => {
  const repo = resolve(tools, '..');
  const closure = (/** @type {string[]} */ entries) => new Set(importClosure(entries));
  const mobs = closure([join(tools, 'mobs.mjs')]);
  for (const file of ['models/mobs/acidTemplate.json', 'models/mobs/walker/walker.json'])
    assert.ok(mobs.has(join(repo, file)), file);
  const tool = async (/** @type {'gun' | 'thing'} */ name) =>
    new Set(entryCode((await recipeTools())[name].code ?? []).map((file) => resolve(tools, file)));
  const guns = await tool('gun');
  for (const file of ['models/guns/tables/physical.json', 'models/finishes.json'])
    assert.ok(guns.has(join(repo, file)), file);
  assert.ok((await tool('thing')).has(join(repo, 'models/finishes.json')), 'the materials a thing draws');
  // A gun export reads no file of its own, since what a row reads is handed to it and keyed (exportRecipe.ts,
  // keyedKind); a module that reads one is a read the key does not see unless it is among the loader's. readCartridge
  // takes the root it reads under, and only the loader imports it, so no other module reads cartridges unkeyed.
  const loader = closure([join(tools, 'packages/gun-authoring-tool/src/cli/exportRecipe.ts')]);
  const readers = [...loader].filter((file) =>
    /\b(?:readFileSync|readdirSync|existsSync|statSync)\b/.test(readFileSync(file, 'utf8')),
  );
  assert.deepEqual(readers.map((file) => relative(tools, file)).sort(), [
    'packages/gun-authoring-tool/src/cli/exportRecipe.ts',
    'packages/gun-authoring-tool/src/cli/readCartridge.ts',
  ]);
  const importers = [...loader].filter((file) =>
    specifiersOf(file, readFileSync(file, 'utf8')).some((specifier) => /(?:^|\/)readCartridge\.ts$/.test(specifier)),
  );
  assert.deepEqual(
    importers.map((file) => relative(tools, file)),
    ['packages/gun-authoring-tool/src/cli/exportRecipe.ts'],
  );
});

// What recipeTools.mjs imports and the key of an entry leaves out, each for a reason; a module it comes to import is
// in the key unless it is named here, so a new import forces a decision.
const NOT_KEYED_BY_ENTRY = {
  'importClosure.mjs': 'it computes the key, and makes none of what the key is of',
  'layout.mjs': 'it names where a tool writes, which no entry holds',
  'packages/thing-export/src/cache.ts': 'codeFingerprint hashes it into every key itself, see the test below',
  'packages/gun-authoring-tool/src/cli/exportRecipe.ts': "a tool's loader, keyed as its own code",
  'packages/thing-authoring-tool/src/exports.ts': "a tool's loader, keyed as its own code",
  'packages/thing-authoring-tool/src/cli/content.ts': 'read in the parent only, to hand a row its catalogue',
};
test('an entry is keyed by every module recipeTools imports, but the few named as not', async () => {
  const file = join(tools, 'recipeTools.mjs');
  const imported = specifiersOf(file, readFileSync(file, 'utf8'))
    .filter((specifier) => specifier.startsWith('.'))
    .map((specifier) => relative(tools, resolve(tools, specifier)));
  const keyed = new Set(entryCode([]));
  assert.deepEqual(
    imported.filter((path) => !(path in NOT_KEYED_BY_ENTRY)).filter((path) => !keyed.has(path)),
    [],
  );
  for (const path of Object.keys(NOT_KEYED_BY_ENTRY))
    assert.ok(imported.includes(path), `${path} is no longer imported`);
});

// A store's format is written by the cache and the entry folder, and every key hashes them in, so no caller of
// codeFingerprint can forget them: the exports', the mobs', and the wield, rest and swing checks'.
test('every key holds the code that writes the stores', () => {
  const writers = ['packages/thing-export/src/cache.ts', 'entryFolder.mjs'].map((path) => join(tools, path));
  const keys = () => [
    codeFingerprint(tools, []),
    pinnedFingerprint(join(tools, 'wieldBake.mjs')),
    pinnedFingerprint(join(tools, 'garmentProbe.mjs')),
    pinnedFingerprint(join(tools, 'swingSweep.mjs')),
  ];
  const before = keys();
  for (const writer of writers) {
    const read = fs.readFileSync;
    const edited = mock.method(fs, 'readFileSync', (/** @type {any} */ path, /** @type {any} */ ...rest) => {
      const text = read(path, ...rest);
      return path === writer ? `${text}\n// edited` : text;
    });
    syncBuiltinESMExports();
    try {
      keys().forEach((key, index) => assert.notEqual(key, before[index], `${relative(tools, writer)} #${index}`));
    } finally {
      edited.mock.restore();
      syncBuiltinESMExports();
    }
  }
});
