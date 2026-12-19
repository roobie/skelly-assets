import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { evaluateJsonnet, evaluateJsonnetAsync } from '../jsonnet/index.mjs';

const OVERLAID = 'models/voxel-grains.libsonnet';
const EXPRESSION = `(import '${OVERLAID}').marker`;

test('an overlay is searched first for the root-relative imports an expression makes itself', async () => {
  const overlay = mkdtempSync(join(tmpdir(), 'jsonnet-overlay-'));
  try {
    mkdirSync(join(overlay, 'models'));
    writeFileSync(join(overlay, OVERLAID), '{ marker: "overlaid" }');
    assert.equal(JSON.parse(await evaluateJsonnetAsync(EXPRESSION, undefined, { overlay })), 'overlaid');
    assert.throws(() => evaluateJsonnet(EXPRESSION), /marker/);
  } finally {
    rmSync(overlay, { recursive: true, force: true });
  }
});
