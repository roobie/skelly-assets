// @ts-check
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { lookup } from '../../site/lookup.mjs';
import { buildManifest } from '../manifest.mjs';
import { dependencyProblems, readDependencies } from '../packs.mjs';

const declared = new Set(['fixture.a', 'fixture.b', 'fixture.c']);
const credit = () => ({ author: 'Fixture Author', licence: 'CC0-1.0' });

test('dependencies on declared packs, without a cycle, are honoured', () => {
  assert.deepEqual(dependencyProblems({ 'fixture.a': ['fixture.b'], 'fixture.b': ['fixture.c'] }, declared), []);
});

// A consumer could never load a pack whose dependency is missing or loops back to it.
test('a dependency on a missing pack or around a cycle is a problem', () => {
  assert.match(
    dependencyProblems({ 'fixture.a': ['fixture.gone'] }, declared).join(),
    /fixture.gone, which is not a declared pack/,
  );
  assert.match(dependencyProblems({ 'fixture.gone': [] }, declared).join(), /fixture.gone: not a declared pack/);
  assert.match(dependencyProblems({ 'fixture.a': ['fixture.a'] }, declared).join(), /cycle: fixture.a -> fixture.a/);
  assert.match(
    dependencyProblems(
      { 'fixture.a': ['fixture.b'], 'fixture.b': ['fixture.c'], 'fixture.c': ['fixture.a'] },
      declared,
    ).join(),
    /cycle/,
  );
});

test("the manifest carries each pack's dependencies and refuses one the tree does not hold", () => {
  const files = ['fixture.a/x.glb', 'fixture.b/y.glb'];
  const manifest = buildManifest({ models: [], dependsOn: { 'fixture.a': ['fixture.b'] }, files, credit });
  assert.deepEqual(lookup(manifest.packs, 'fixture.a', 'pack').dependsOn, ['fixture.b']);
  assert.throws(
    () => buildManifest({ models: [], dependsOn: { 'fixture.a': ['fixture.c'] }, files, credit }),
    /fixture.c/,
  );
});

/**
 * @template T
 * @param {Readonly<Record<string, object>>} packs what models/packs.json declares
 * @param {(root: string) => T} read
 * @returns {T}
 */
const withPacks = (packs, read) => {
  const root = mkdtempSync(join(tmpdir(), 'packs-'));
  try {
    mkdirSync(join(root, 'models'));
    writeFileSync(join(root, 'models/packs.json'), JSON.stringify({ packs }));
    return read(root);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
};

// A companion pack's models are read by the files of the pack it accompanies, and by nothing else: a smooth copy's
// by its sidecars, a rigged GLB's by its body and clips.
for (const companion of ['fixture.a.smooth', 'fixture.a.rigged'])
  test(`a companion pack, ${companion}, depends on the pack it accompanies, which models/packs.json may not restate`, () => {
    const packs = new Set([...declared, companion]);
    assert.deepEqual(
      withPacks({ 'fixture.a': { dependsOn: ['fixture.b'] } }, (root) => readDependencies(packs, root)),
      {
        'fixture.a': ['fixture.b'],
        [companion]: ['fixture.a'],
      },
    );
    assert.throws(
      () => withPacks({ [companion]: {} }, (root) => readDependencies(packs, root)),
      /is a companion pack, which depends only on fixture.a/,
    );
  });
