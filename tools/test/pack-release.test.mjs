import assert from 'node:assert/strict';
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  utimesSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { FINISHES_ASSET, packRelease, RENAMES_ASSET } from '../pack-release.mjs';

test("release archives depend only on the tree's names and bytes, not its file times or modes", () => {
  const root = mkdtempSync(join(tmpdir(), 'pack-release-'));
  try {
    const tree = join(root, 'tree');
    mkdirSync(join(tree, 'fixture.a/assets'), { recursive: true });
    writeFileSync(join(tree, 'fixture.a/assets/one.glb'), 'one');
    writeFileSync(join(tree, 'fixture.a/two.json'), '{}');
    writeFileSync(join(tree, 'manifest.json'), '{"renames":{},"finishes":{}}');
    writeFileSync(join(tree, 'manifest.schema.json'), '{}');
    const [first] = packRelease(tree, join(root, 'first'));
    utimesSync(join(tree, 'fixture.a/assets/one.glb'), 1, 1);
    chmodSync(join(tree, 'fixture.a/two.json'), 0o600);
    packRelease(tree, join(root, 'second'));
    /** @param {string} out */
    const archive = (out) => readFileSync(join(root, out, `${first}.tar.gz`));
    assert.ok(archive('first').equals(archive('second')));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('a flat file other than the manifest is refused, not left out of the release', () => {
  const root = mkdtempSync(join(tmpdir(), 'pack-release-'));
  try {
    writeFileSync(join(root, 'manifest.json'), '{}');
    writeFileSync(join(root, 'flat.glb'), 'x');
    assert.throws(() => packRelease(root, join(root, 'out')), /flat\.glb/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("the release carries the manifest's renames and finishes as their own assets", () => {
  const root = mkdtempSync(join(tmpdir(), 'pack-release-'));
  try {
    const tree = join(root, 'tree');
    mkdirSync(join(tree, 'fixture.a'), { recursive: true });
    writeFileSync(join(tree, 'fixture.a/one.glb'), 'one');
    const renames = { fixture_old: 'fixture_new' };
    const finishes = { 'fixture-paint': { name: '#000000' } };
    writeFileSync(join(tree, 'manifest.json'), JSON.stringify({ renames, finishes }));
    writeFileSync(join(tree, 'manifest.schema.json'), '{}');
    packRelease(tree, join(root, 'out'));
    assert.deepEqual(JSON.parse(readFileSync(join(root, 'out', RENAMES_ASSET), 'utf8')), renames);
    assert.deepEqual(JSON.parse(readFileSync(join(root, 'out', FINISHES_ASSET), 'utf8')), finishes);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('the release carries the manifest and its schema beside the archives', () => {
  const root = mkdtempSync(join(tmpdir(), 'pack-release-'));
  try {
    const tree = join(root, 'tree');
    mkdirSync(join(tree, 'fixture.a'), { recursive: true });
    writeFileSync(join(tree, 'fixture.a/one.glb'), 'one');
    writeFileSync(join(tree, 'manifest.json'), '{"renames":{},"finishes":{}}');
    writeFileSync(join(tree, 'manifest.schema.json'), '{"type":"object"}');
    packRelease(tree, join(root, 'out'));
    assert.deepEqual(readdirSync(join(root, 'out')).sort(), [
      'finishes.json',
      'fixture.a.tar.gz',
      'manifest.json',
      'manifest.schema.json',
      'renames.json',
    ]);
    assert.equal(readFileSync(join(root, 'out', 'manifest.schema.json'), 'utf8'), '{"type":"object"}');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
