import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { freshDifferences, treeMismatches } from '../check-built.mjs';

/**
 * @param {string} root
 * @param {Readonly<Record<string, string>>} files file text by path under `root`
 */
const writeTree = (root, files) => {
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
};

test('a further fresh tree must equal the first: a missing, an extra and a changed file are each reported', () => {
  const root = mkdtempSync(join(tmpdir(), 'check-built-'));
  try {
    const first = join(root, 'first');
    const other = join(root, 'other');
    writeTree(first, {
      'manifest.json': '{}',
      'fixture.a/kept.glb': 'same',
      'fixture.a/lost.glb': 'x',
      'fixture.b/drift.glb': 'abc',
    });
    writeTree(other, {
      'manifest.json': '{}',
      'fixture.a/kept.glb': 'same',
      'fixture.b/drift.glb': 'abd',
      'fixture.b/extra.glb': 'y',
    });
    assert.deepEqual(treeMismatches(first, first), []);
    const mismatches = treeMismatches(first, other);
    assert.equal(mismatches.length, 3, mismatches.join('\n'));
    for (const file of ['fixture.a/lost.glb', 'fixture.b/extra.glb', 'fixture.b/drift.glb']) {
      assert.ok(
        mismatches.some((line) => line.endsWith(`: ${file}`)),
        `${file} is not reported:\n${mismatches.join('\n')}`,
      );
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('a fresh tree whose manifest breaks its schema is refused, and the trees are still compared', () => {
  const root = mkdtempSync(join(tmpdir(), 'check-built-'));
  try {
    const first = join(root, 'first');
    const other = join(root, 'other');
    writeTree(first, { 'manifest.json': JSON.stringify({ formatVersion: 2 }) });
    writeTree(other, { 'manifest.json': JSON.stringify({ formatVersion: 2 }), 'fixture.a/extra.glb': 'y' });
    const differences = freshDifferences(first, [other]);
    assert.ok(
      differences.some((line) => line.startsWith('manifest.json breaks its schema at formatVersion:')),
      differences.join('\n'),
    );
    assert.ok(
      differences.some((line) => line === `only in ${other}: fixture.a/extra.glb`),
      differences.join('\n'),
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
