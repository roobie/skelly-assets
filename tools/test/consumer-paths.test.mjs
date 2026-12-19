import assert from 'node:assert/strict';
import { statSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { CONSUMER_PATHS } from '../consumerPaths.mjs';
import { compileJsonnetFile, evaluateJsonnet } from '../jsonnet/index.mjs';
import { finishLibrary } from '../packages/thing-authoring-tool/src/exports.ts';
import { settings } from '../packages/thing-authoring-tool/src/settings.ts';

const ROOT = resolve(import.meta.dirname, '..', '..');
const FINISHES = 'models/finishes.jsonnet';

/** @param {string} path */
const isJsonnet = (path) => path.endsWith('.jsonnet') || path.endsWith('.libsonnet');

/** @param {string} path */
const evaluate = (path) => JSON.parse(compileJsonnetFile(path, ROOT));

// The compiler installs itself into tools/jsonnet/bin/ on first use, so a fresh checkout has the listed folder only
// after one evaluation, whatever the list's order.
evaluateJsonnet('null', ROOT);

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

test('every finish of the library names a material that models/finishes.jsonnet holds', () => {
  const materials = evaluate(FINISHES);
  for (const [id, { extras }] of Object.entries(finishLibrary(settings))) {
    const { materialId } = /** @type {{ materialId: string }} */ (extras);
    assert.ok(materialId in materials, `finish ${id} names ${materialId}, not in ${FINISHES}`);
  }
});
