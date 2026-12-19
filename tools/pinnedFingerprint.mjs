// Kept apart from tools/importClosure.mjs so that closure walks do not take the cache's code into the closures they walk:
// tools/sources.mjs keys every Jsonnet twin by its own closure, and an edit to the cache must not recompile them.
import { realpathSync } from 'node:fs';
import { pinnedClosure } from './importClosure.mjs';
import { codeFingerprint } from './packages/thing-export/src/cache.ts';

const here = realpathSync(import.meta.dirname);

/**
 * The fingerprint of the code a cache of the work of `entry` is keyed by: its import closure and the lockfile entries
 * of the packages it runs, as codeFingerprint takes them.
 * @param {string | URL} entry
 */
export const pinnedFingerprint = (entry) => {
  const { code, pins } = pinnedClosure(here, [entry]);
  return codeFingerprint(here, code, [], pins);
};
