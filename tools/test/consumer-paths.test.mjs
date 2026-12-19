import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import process from 'node:process';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { CONSUMER_PATHS } from '../consumerPaths.mjs';
import { compileJsonnetFile } from '../jsonnet/index.mjs';
import { installJsonnetSources } from '../sources.mjs';

// The finish library reads the generated JSON twins, so they are made current before it is imported.
await installJsonnetSources();
const { finishLibrary } = await import('../packages/thing-authoring-tool/src/exports.ts');
const { settings } = await import('../packages/thing-authoring-tool/src/settings.ts');

const ROOT = resolve(import.meta.dirname, '..', '..');
const FINISHES = 'models/finishes.jsonnet';

/** @param {string} path */
const isJsonnet = (path) => path.endsWith('.jsonnet') || path.endsWith('.libsonnet');

/** @param {string} path */
const evaluate = (path) => JSON.parse(compileJsonnetFile(path, ROOT));

for (const { path, fields = [], exports = [], specifier } of CONSUMER_PATHS) {
  test(`consumer path ${path} holds`, async () => {
    const file = resolve(ROOT, path);
    const gone = `${path} is gone: moving it needs a change note and the consumers' agreement`;
    assert.equal(statSync(file, { throwIfNoEntry: false })?.isDirectory(), path.endsWith('/'), gone);
    if (isJsonnet(path)) {
      const value = evaluate(path);
      for (const field of fields) assert.ok(field in value, `${path} no longer has the field ${field}`);
    }
    if (exports.length > 0) {
      const module = await import(pathToFileURL(file).href);
      for (const name of exports) assert.ok(name in module, `${path} no longer exports ${name}`);
    }
    if (specifier) {
      assert.equal(import.meta.resolve(specifier), pathToFileURL(file).href, `${specifier} no longer reaches ${path}`);
    }
  });
}

// A consumer's CI caches the compiler's folder keyed on runtime.json, so the compiler must sit in it under that
// version, not merely leave the folder behind.
test('the compiler is installed under tools/jsonnet/bin/ by the version runtime.json pins', () => {
  const { version } = JSON.parse(readFileSync(resolve(ROOT, 'tools/jsonnet/runtime.json'), 'utf8'));
  const name = process.platform === 'win32' ? 'jsonnet.exe' : 'jsonnet';
  assert.ok(existsSync(resolve(ROOT, 'tools/jsonnet/bin', version, name)));
});

// A consumer reads each finish's material by its id and takes the first three parts of its colour.
test('every finish of the library names a material in models/finishes.jsonnet with a colour', () => {
  const materials = evaluate(FINISHES);
  for (const [id, { extras }] of Object.entries(finishLibrary(settings))) {
    const { materialId } = /** @type {{ materialId: string }} */ (extras);
    assert.ok(materialId in materials, `finish ${id} names ${materialId}, not in ${FINISHES}`);
    const { colour } = materials[materialId];
    assert.ok(Array.isArray(colour) && colour.length >= 3, `${FINISHES} ${materialId} has no three-part colour`);
  }
});
