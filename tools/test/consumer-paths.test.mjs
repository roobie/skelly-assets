import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { compileJsonnetFile } from '../jsonnet/index.mjs';

const ROOT = resolve(import.meta.dirname, '..', '..');
/** @type {{ paths: { path: string, fields?: string[], exports?: string[], specifier?: string }[] }} */
const { paths } = JSON.parse(readFileSync(resolve(ROOT, 'tools/consumer-paths.json'), 'utf8'));

/** @param {string} path */
const isJsonnet = (path) => path.endsWith('.jsonnet') || path.endsWith('.libsonnet');

for (const { path, fields = [], exports = [], specifier } of paths) {
  test(`consumer path ${path} holds`, async () => {
    const file = resolve(ROOT, path);
    assert.ok(existsSync(file), `${path} is gone: moving it needs a change note and the consumers' agreement`);
    if (isJsonnet(path)) {
      const value = JSON.parse(compileJsonnetFile(path, ROOT));
      for (const field of fields) assert.ok(field in value, `${path} no longer has the field ${field}`);
    }
    if (exports.length > 0) {
      const module = await import(pathToFileURL(file).href);
      for (const name of exports) assert.ok(name in module, `${path} no longer exports ${name}`);
    }
    if (specifier)
      assert.equal(import.meta.resolve(specifier), pathToFileURL(file).href, `${specifier} no longer reaches ${path}`);
  });
}
