import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { glbBuilder } from '../glb.mjs';
import { validateTreeGlbs } from '../glbValidate.mjs';

// A triangle whose vertex colour alpha is `alpha`; COLOR_0 values are held to 0..1.
/** @param {number} alpha */
function triangle(alpha) {
  const glb = glbBuilder();
  const position = glb.accessor(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]), 'VEC3', {
    min: [0, 0, 0],
    max: [1, 1, 0],
  });
  const color = glb.accessor(new Float32Array([1, 0, 0, alpha, 0, 1, 0, alpha, 0, 0, 1, alpha]), 'VEC4');
  return glb.write({
    asset: { version: '2.0' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0 }],
    meshes: [{ primitives: [{ attributes: { POSITION: position, COLOR_0: color } }] }],
  });
}

test('a .glb the validator rejects fails the check with its code and file, and one it passes does not', async () => {
  const root = mkdtempSync(join(tmpdir(), 'glb-validate-'));
  try {
    for (const [path, bytes] of Object.entries({
      'fixture.a/good.glb': triangle(1),
      'fixture.a/bad.glb': triangle(1.2),
    })) {
      mkdirSync(dirname(join(root, path)), { recursive: true });
      writeFileSync(join(root, path), bytes);
    }
    writeFileSync(join(root, 'manifest.json'), 'not a glb, and not looked at');
    const report = await validateTreeGlbs(root);
    assert.equal(report.files, 2);
    assert.equal(report.errors.length, 1, report.errors.join('\n'));
    assert.match(report.errors[0] ?? '', /^fixture\.a\/bad\.glb: .*ACCESSOR_NON_CLAMPED x3/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
