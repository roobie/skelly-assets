// The showcase serves three.js from its own built tree rather than a third-party CDN, and every page that imports
// mapped modules carries the same build-generated import map.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, resolve, sep } from 'node:path';
import { after, before, test } from 'node:test';
import { IMPORT_MAP_MARK, shippedModules } from '../../site/tools.mjs';
import {
  findThreePackage,
  IMPORT_MAP_SCRIPT,
  injectImportMap,
  pageImports,
  pageUsesMappedImport,
  validateShippedImports,
} from '../../site/vendorThree.mjs';
import { makeBuildDir } from '../buildDir.mjs';
import { buildManifest, MANIFEST, manifestJson, readCredits } from '../manifest.mjs';
import { buildSite } from '../reviewSite.mjs';

const repo = resolve(import.meta.dirname, '../..');
const MAPPED_PAGES = ['index.html', 'look.html', 'pose.html'];
const CDN_PATTERN = /\b(?:cdn\.jsdelivr\.net|unpkg\.com|esm\.sh|cdn\.skypack\.dev|ga\.jspm\.io)\b|three@/;

/** @type {string | undefined} */
let dir;
/** @type {string} */
let site = '';

before(() => {
  dir = makeBuildDir('site-three');
  const built = join(dir, 'built');
  site = join(dir, 'site');
  mkdirSync(built);
  writeFileSync(
    join(built, MANIFEST),
    manifestJson(buildManifest({ models: [], files: [], credit: readCredits(repo) })),
  );
  buildSite(built, site);
});

after(() => {
  if (dir) rmSync(dir, { recursive: true, force: true });
});

/** @param {string} rootDir */
function walkFiles(rootDir) {
  /** @type {string[]} */
  const found = [];
  for (const entry of readdirSync(rootDir, { withFileTypes: true, recursive: true })) {
    if (entry.isFile()) found.push(join(entry.parentPath, entry.name));
  }
  return found.sort();
}

/** @param {string} html */
function parseImportMap(html) {
  const match = IMPORT_MAP_SCRIPT.exec(html);
  if (!match?.[1]) return undefined;
  return /** @type {{ imports: Record<string, string> }} */ (JSON.parse(match[1]));
}

/**
 * Every module the built root pages reach, through the map or by relative path.
 * @param {string} outRoot
 * @param {Readonly<Record<string, string>>} imports
 */
function reachableModulesFromPages(outRoot, imports) {
  /** @type {Set<string>} */
  const reached = new Set();
  for (const page of readdirSync(outRoot).filter((f) => f.endsWith('.html'))) {
    const html = readFileSync(join(outRoot, page), 'utf8');
    for (const { target } of pageImports(outRoot, html, imports, page)) reached.add(target);
  }
  return reached;
}

test('index, look and pose carry the same built import map, sounds carries none, and no marker remains', () => {
  const maps = MAPPED_PAGES.map((page) => {
    const html = readFileSync(join(site, page), 'utf8');
    const map = parseImportMap(html);
    assert.ok(map, `${page} carries an import map`);
    return { page, map };
  });
  const first = maps[0];
  assert.ok(first);
  for (const { page, map } of maps.slice(1)) {
    assert.deepEqual(map, first.map, `${page} carries the same import map as ${first.page}`);
  }
  const soundsHtml = readFileSync(join(site, 'sounds.html'), 'utf8');
  assert.equal(parseImportMap(soundsHtml), undefined, 'sounds.html carries no import map');

  for (const page of readdirSync(site).filter((f) => f.endsWith('.html'))) {
    const html = readFileSync(join(site, page), 'utf8');
    assert.ok(!html.includes(IMPORT_MAP_MARK), `${page} has no leftover ${IMPORT_MAP_MARK}`);
  }
});

test('no source page in site/ holds an import map of its own', () => {
  const siteSrc = join(repo, 'site');
  for (const page of readdirSync(siteSrc).filter((f) => f.endsWith('.html'))) {
    const html = readFileSync(join(siteSrc, page), 'utf8');
    assert.ok(!IMPORT_MAP_SCRIPT.test(html), `site/${page} must not hardcode an import map`);
  }
});

test('vendored three files and LICENSE match tools/node_modules/three and every shipped import resolves', () => {
  const pkg = findThreePackage(repo);
  const map = parseImportMap(readFileSync(join(site, 'index.html'), 'utf8'));
  assert.ok(map);
  assert.equal(map.imports.three, `./three/${pkg.version}/build/three.module.js`);
  assert.equal(map.imports['three/addons/'], `./three/${pkg.version}/examples/jsm/`);

  const threeRoot = join(site, 'three', pkg.version);
  assert.ok(existsSync(join(threeRoot, 'LICENSE')), 'vendored three ships LICENSE');
  const vendoredFiles = walkFiles(threeRoot);
  assert.ok(vendoredFiles.length > 1, 'vendored three contains runtime modules and LICENSE');
  for (const copied of vendoredFiles) {
    const rel = relative(threeRoot, copied);
    const original = join(pkg.dir, rel);
    assert.ok(existsSync(original), `${rel} exists in tools/node_modules/three`);
    assert.ok(readFileSync(copied).equals(readFileSync(original)), `${rel} is byte-equal to tools/node_modules/three`);
  }

  validateShippedImports(site, map.imports, [
    ...shippedModules(site),
    ...vendoredFiles.filter((f) => /\.(?:mjs|js)$/.test(f)),
  ]);
  const reachable = reachableModulesFromPages(site, map.imports);
  const expectedVendored = [...reachable]
    .filter((file) => file.startsWith(`${threeRoot}${sep}`))
    .concat(join(threeRoot, 'LICENSE'))
    .sort();
  assert.deepEqual(
    vendoredFiles.map((file) => relative(threeRoot, file)),
    expectedVendored.map((file) => relative(threeRoot, file)),
    'vendored three files equal the exact reachable closure plus LICENSE',
  );
});

test('no shipped showcase file outside built/ names a third-party three CDN', () => {
  for (const file of walkFiles(site)) {
    const rel = relative(site, file);
    if (rel.startsWith('built/')) continue;
    if (!/\.(?:html|js|mjs)$/.test(file)) continue;
    const text = readFileSync(file, 'utf8');
    assert.ok(!CDN_PATTERN.test(text), `${rel} must not reference a third-party three CDN`);
  }
});

test('validateShippedImports rejects unmapped bare subpaths and https imports', () => {
  const scratch = makeBuildDir('site-three-validate');
  try {
    const imports = {
      three: './three/0.186.1/build/three.module.js',
      'three/addons/': './three/0.186.1/examples/jsm/',
    };
    mkdirSync(join(scratch, 'three/0.186.1/build'), { recursive: true });
    writeFileSync(join(scratch, 'three/0.186.1/build/three.module.js'), 'export const REVISION = "186";\n');
    /** @type {[string, RegExp][]} */
    const probes = [
      ["import * as tsl from 'three/tsl';\n", /unmapped or disallowed/],
      ["import * as gpu from 'three/webgpu';\n", /unmapped or disallowed/],
      ["import { Nope } from 'three/addons/nope/Nope.js';\n", /missing file/],
      [
        "import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.186.1/build/three.module.js';\n",
        /unmapped or disallowed/,
      ],
    ];
    for (const [bad, refusal] of probes) {
      const probe = join(scratch, 'probe.mjs');
      writeFileSync(probe, bad);
      assert.throws(() => validateShippedImports(scratch, imports, [probe]), refusal, bad);
    }
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
});

// A shipped TypeScript copy still names its siblings by their `.ts` files, which a browser resolves beside the copy and
// then maps, so the check resolves a path import before it looks the import map up.
test("validateShippedImports maps a copy's import of a sibling by the path it resolves to, and refuses it unmapped", () => {
  const scratch = makeBuildDir('site-three-sibling');
  try {
    const folder = join(scratch, 'packages/core');
    mkdirSync(folder, { recursive: true });
    writeFileSync(join(folder, 'math.mjs'), 'export const one = 1;\n');
    const copy = join(folder, 'joints.mjs');
    writeFileSync(copy, "import { one } from './math.ts';\nexport const two = one + one;\n");
    validateShippedImports(scratch, { './packages/core/math.ts': './packages/core/math.mjs' }, [copy]);
    assert.throws(() => validateShippedImports(scratch, {}, [copy]), /missing file "packages\/core\/math\.ts"/);
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
});

test('pageUsesMappedImport finds inline, transitive and unquoted mapped imports and refuses missing modules', () => {
  const map = parseImportMap(readFileSync(join(site, 'index.html'), 'utf8'));
  assert.ok(map);
  for (const page of MAPPED_PAGES) {
    const html = readFileSync(join(site, page), 'utf8');
    assert.equal(pageUsesMappedImport(site, html, map.imports, page), true, `${page} uses mapped imports`);
  }
  assert.equal(
    pageUsesMappedImport(site, readFileSync(join(site, 'sounds.html'), 'utf8'), map.imports, 'sounds.html'),
    false,
    'sounds.html uses no mapped imports',
  );

  const scratch = makeBuildDir('site-three-page-uses');
  try {
    const imports = {
      three: './three/0.186.1/build/three.module.js',
      'three/addons/': './three/0.186.1/examples/jsm/',
    };
    mkdirSync(join(scratch, 'three/0.186.1/build'), { recursive: true });
    mkdirSync(join(scratch, 'three/0.186.1/examples/jsm/controls'), { recursive: true });
    writeFileSync(join(scratch, 'three/0.186.1/build/three.module.js'), 'export const REVISION = "186";\n');
    writeFileSync(
      join(scratch, 'three/0.186.1/examples/jsm/controls/OrbitControls.js'),
      'export class OrbitControls {}\n',
    );
    writeFileSync(
      join(scratch, 'leaf.mjs'),
      "import { OrbitControls } from 'three/addons/controls/OrbitControls.js';\nexport { OrbitControls };\n",
    );
    writeFileSync(
      join(scratch, 'entry.mjs'),
      "import { OrbitControls } from './leaf.mjs';\nconsole.log(OrbitControls);\n",
    );
    writeFileSync(join(scratch, 'plain.mjs'), 'export const x = 1;\n');

    /** @param {string} html */
    const usesMap = (html) => pageUsesMappedImport(scratch, html, imports, 'p.html');
    assert.equal(
      usesMap('<script type="module">import * as THREE from "three";</script>'),
      true,
      'inline module script importing three',
    );
    assert.equal(
      usesMap('<script type="module" src="entry.mjs"></script>'),
      true,
      'transitive mapped import through local modules',
    );
    assert.equal(
      usesMap('<script type=module src=entry.mjs></script>'),
      true,
      'unquoted type=module and src attributes',
    );
    assert.equal(usesMap('<script type=module src=plain.mjs></script>'), false, 'local module with no mapped imports');
    assert.throws(
      () => usesMap('<script type="module" src="missing.mjs"></script>'),
      /^Error: p\.html: .*missing file "missing\.mjs"/,
      'missing local src throws, naming the page',
    );
    assert.throws(
      () => usesMap('<script type="module">import "./missing.mjs";</script>'),
      /^Error: p\.html: .*missing file "missing\.mjs"/,
      'missing inline import target throws like a missing src',
    );
    assert.throws(
      () => usesMap('<script type="module" src="three"></script>'),
      /missing file "three"/,
      'a module script src is a URL, which the import map does not resolve',
    );
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
});

test('injectImportMap rejects duplicate, unused, missing, inline, and post-module markers', () => {
  const tag = '<script type="importmap">{}</script>';
  assert.equal(
    injectImportMap(
      `<head>${IMPORT_MAP_MARK}</head><script type="module" src="app.js"></script>`,
      IMPORT_MAP_MARK,
      tag,
      true,
      'p.html',
    ),
    `<head>${tag}</head><script type="module" src="app.js"></script>`,
  );
  assert.equal(
    injectImportMap(
      '<head></head><script type="module" src="sounds.mjs"></script>',
      IMPORT_MAP_MARK,
      tag,
      false,
      's.html',
    ),
    '<head></head><script type="module" src="sounds.mjs"></script>',
  );
  assert.throws(
    () => injectImportMap(`${IMPORT_MAP_MARK}\n${IMPORT_MAP_MARK}`, IMPORT_MAP_MARK, tag, true, 'dup.html'),
    /more than one/,
  );
  assert.throws(
    () => injectImportMap(`<head>${IMPORT_MAP_MARK}</head>`, IMPORT_MAP_MARK, tag, false, 'unused.html'),
    /imports no mapped modules/,
  );
  assert.throws(
    () =>
      injectImportMap(
        '<head></head><script type="module" src="app.js"></script>',
        IMPORT_MAP_MARK,
        tag,
        true,
        'missing.html',
      ),
    /has no/,
  );
  assert.throws(
    () =>
      injectImportMap(
        `<script type=module src=app.js></script>${IMPORT_MAP_MARK}`,
        IMPORT_MAP_MARK,
        tag,
        true,
        'after.html',
      ),
    /after a module script/,
  );
  assert.throws(
    () => injectImportMap('<script type="importmap">{}</script>', IMPORT_MAP_MARK, tag, true, 'inline.html'),
    /already holds an import map/,
  );
});

test('findThreePackage throws a clear error when tools/node_modules lacks three', () => {
  // Outside the checkout, since a package lookup under tools/.build walks up to tools/node_modules and finds three.
  const scratch = mkdtempSync(join(tmpdir(), 'site-three-missing-pkg-'));
  try {
    mkdirSync(join(scratch, 'tools'), { recursive: true });
    writeFileSync(join(scratch, 'tools/package.json'), '{"name":"empty"}\n');
    assert.throws(() => findThreePackage(scratch), /tools\/node_modules holds no three package/);
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
});
