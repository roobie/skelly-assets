// The showcase serves three.js from its own built tree rather than a third-party CDN, and every page that imports
// mapped modules carries the same build-generated import map.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { after, before, test } from 'node:test';
import { IMPORT_MAP_MARK, SITE_FILES, TOOLS_FILES } from '../../site/tools.mjs';
import { findThreePackage, resolveMappedSpecifier, validateShippedImports } from '../../site/vendorThree.mjs';
import { makeBuildDir } from '../buildDir.mjs';
import { specifiersOf } from '../importClosure.mjs';
import { buildManifest, MANIFEST, manifestJson, readCredits } from '../manifest.mjs';
import { buildSite } from '../reviewSite.mjs';

const repo = resolve(import.meta.dirname, '../..');
const MAPPED_PAGES = ['index.html', 'look.html', 'pose.html'];
const CDN_PATTERN = /\b(?:cdn\.jsdelivr\.net|unpkg\.com|esm\.sh|cdn\.skypack\.dev|ga\.jspm\.io)\b|three@/;
const IMPORT_MAP_TAG = /<script\b[^>]*\btype\s*=\s*["']?importmap["']?[^>]*>([\s\S]*?)<\/script>/i;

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
  const match = IMPORT_MAP_TAG.exec(html);
  if (!match?.[1]) return undefined;
  return /** @type {{ imports: Record<string, string> }} */ (JSON.parse(match[1]));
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
    assert.ok(!IMPORT_MAP_TAG.test(html), `site/${page} must not hardcode an import map`);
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

  const shippedModules = [
    ...SITE_FILES.filter((f) => /\.(?:mjs|js)$/.test(f)).map((f) => join(site, f)),
    ...TOOLS_FILES.map((f) => join(site, f)),
    join(site, 'motion.mjs'),
    ...vendoredFiles.filter((f) => /\.(?:mjs|js)$/.test(f)),
  ];
  validateShippedImports(site, map.imports, shippedModules);
  for (const file of shippedModules) {
    for (const specifier of specifiersOf(file, readFileSync(file, 'utf8'))) {
      /** @type {string | undefined} */
      const target =
        resolveMappedSpecifier(site, map.imports, specifier) ??
        (specifier.startsWith('./') || specifier.startsWith('../') ? resolve(dirname(file), specifier) : undefined);
      assert.ok(target && existsSync(target) && statSync(target).isFile(), `${relative(site, file)}: ${specifier}`);
    }
  }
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
    for (const bad of [
      "import * as tsl from 'three/tsl';\n",
      "import * as gpu from 'three/webgpu';\n",
      "import { Nope } from 'three/addons/nope/Nope.js';\n",
      "import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.186.1/build/three.module.js';\n",
    ]) {
      const probe = join(scratch, 'probe.mjs');
      writeFileSync(probe, bad);
      assert.throws(() => validateShippedImports(scratch, imports, [probe]));
    }
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
});
