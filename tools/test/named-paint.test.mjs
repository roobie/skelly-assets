import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { TOOLS_FILES } from '../../site/tools.mjs';

registerHooks({
  resolve: (specifier, context, next) => {
    if (specifier.startsWith('./') && TOOLS_FILES.includes(specifier.slice(2)))
      return next(new URL(`../${specifier.slice(2)}`, import.meta.url).href, context);
    const lent = specifier === 'three' || specifier.startsWith('three/');
    return next(specifier, lent ? { ...context, parentURL: import.meta.url } : context);
  },
});
const THREE = await import('three');
const { repaint } = await import('../../site/render.mjs');

test('showcase paints each named area independently and leaves other copies alone', () => {
  const original = new THREE.Group();
  for (const area of ['paint', 'roof_paint', 'label', undefined]) {
    const material = new THREE.MeshStandardMaterial({ color: 0x777777, vertexColors: true });
    if (area) material.userData.paintable = area;
    original.add(new THREE.Mesh(new THREE.BoxGeometry(), material));
  }
  const copy = original.clone(true);
  const red = { linear: [1, 0, 0], metallic: 0.2, roughness: 0.7, opacity: 1 };
  const blue = { linear: [0, 0, 1], metallic: 0.3, roughness: 0.4, opacity: 0.5 };
  repaint(copy, { paint: red, roof_paint: blue });
  assert.deepEqual(copy.children[0].material.color.toArray(), red.linear);
  assert.deepEqual(copy.children[1].material.color.toArray(), blue.linear);
  assert.equal(copy.children[1].material.opacity, 0.5);
  assert.equal(copy.children[1].material.userData.paintable, 'roof_paint');
  for (const i of [0, 1]) {
    assert.notEqual(copy.children[i].material, original.children[i].material);
    assert.equal(copy.children[i].material.vertexColors, false);
    assert.equal(original.children[i].material.vertexColors, true);
  }
  for (const i of [2, 3]) {
    assert.equal(copy.children[i].material, original.children[i].material);
    assert.equal(copy.children[i].material.vertexColors, true);
  }
  assert.notDeepEqual(original.children[0].material.color.toArray(), red.linear);
});
