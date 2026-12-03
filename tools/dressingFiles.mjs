// @ts-check
// The files dressing reads: the dressing rule from its Jsonnet, and the doll from a built tree. They live apart from
// the dressing itself (tools/dress.mjs), which a cached check keys its work by (tools/importClosure.mjs) and which
// therefore imports no file reader or Jsonnet runner.
/** @import { DollDressing, Dressing } from './dress.mjs' */
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { dollFrom } from './dress.mjs';
import { evaluateJsonnet } from './jsonnet/index.mjs';
import { thingEntryFile } from './layout.mjs';

const repo = resolve(import.meta.dirname, '..');

/** @returns {Dressing} */
export const readDressing = (root = repo) => JSON.parse(evaluateJsonnet("import 'models/dressing.libsonnet'", root));

/**
 * The doll as the built tree holds it.
 * @param {string} built
 * @param {{ models: readonly { id: string; pack: string; path: string }[] }} manifest
 * @param {DollDressing} dressing
 */
export function readDoll(built, manifest, dressing) {
  return dollFrom(dressing, (id) => {
    const model = manifest.models.find((entry) => entry.id === id && entry.path.endsWith('.glb'));
    if (!model) throw new Error(`doll: the built tree holds no ${id}`);
    return {
      glb: readFileSync(join(built, model.pack, model.path)),
      entry: JSON.parse(readFileSync(join(built, thingEntryFile(model.pack, id)), 'utf8')),
    };
  });
}
