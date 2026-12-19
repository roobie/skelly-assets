/** @import { ManifestModel } from '../manifest.mjs' */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { smoothFindings } from '../smooth-fit.mjs';

// A slice of a built tree: both dolls, one band-fitted headlamp, one seated helmet and one covering item with its palm
// piece, each in voxels and smooth. The other band-fitted model, the night vision goggles, is left out on purpose, so
// the slice also holds the one finding a check that could not run leaves. Its manifest is what `buildManifest` writes
// for the released v0.19.0 entries of these models over the files held here, so it keeps the writer's shape. To
// regenerate it, filter the manifest.json asset of the v0.19.0 release to these ids and run `buildManifest` over the
// files of this folder (`taxonomy` from each entry's category, tags and keywords).
const built = join(import.meta.dirname, 'fixtures/smooth-fit');
/** @type {{ models: readonly ManifestModel[] }} */
const manifest = JSON.parse(readFileSync(join(built, 'manifest.json'), 'utf8'));

// A throw outside the per-model guard, in a check's walk over the models, fails this test, so a code bug blocks here
// and the smooth-fit job's red then means a problem in the tree.
test('every smooth check reports over the slice', () => {
  const findings = smoothFindings(built, manifest);

  assert.deepEqual(Object.keys(findings), ['files', 'straps', 'seats', 'covers']);
  assert.deepEqual(findings.files, [], 'every smooth file reads as its voxel twin');
  assert.deepEqual(findings.seats, [], 'the helmet seats on the smooth head');
  assert.deepEqual(findings.straps, [
    'night_vision_goggles: not checked, the built tree holds no night_vision_goggles',
  ]);
  assert.equal(findings.covers.length, 4);
  const [firstCover] = findings.covers;
  assert.ok(firstCover, 'no cover finding');
  assert.match(firstCover, /^leather_gloves_worn_palm \((left|right)\) covers hand, but \d+ samples show, one at \[/);
});

test('a built tree without a smooth copy has the one finding that says so', () => {
  const bare = { models: manifest.models.map(({ smooth, ...model }) => model) };
  assert.deepEqual(smoothFindings(built, bare), { files: ['the built tree holds no smooth copy'] });
});
