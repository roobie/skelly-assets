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

test('painted part primitives carry source colour in the material and unclamped shade alone in vertices', async () => {
  const { installJsonnetSources } = await import('../sources.mjs');
  await installJsonnetSources();
  const { partGlb } = await import('../severedPartBake.mjs');
  const { SHADE_FACTORS } = await import('../actorMesh.mjs');
  const { meshBones } = await import('../packages/mobgen/src/core/mesh.ts');
  const { glbJson, glbAccessor } = await import('../glb.mjs');
  const sources = ['outer', 'bruise', 'clothes', 'gore'];
  const cells = sources.length * SHADE_FACTORS.length;
  const voxels = {
    size: 0.1,
    origin: [0, 0, 0],
    dims: [cells + 1, 1, 1],
    materials: sources,
    owner: Uint8Array.from({ length: cells + 1 }, (_, i) => (i === cells ? 2 : 1)),
    color: Uint8Array.from({ length: cells + 1 }, (_, i) => (i === cells ? 0 : i)),
  };
  const body = {
    bones: [{ id: 'root' }, { id: 'other' }],
    materials: Object.fromEntries(
      sources.map((source, i) => [
        source,
        {
          color: SHADE_FACTORS.slice(0, 3).map((shade) => Math.min(1, shade / (i + 1))),
          emissive: 0,
        },
      ]),
    ),
  };
  const materials = {
    outer: 'skin-finish',
    bruise: 'skin-finish',
    clothes: 'cloth-finish',
    gore: 'gore-finish',
    cut: 'gore-finish',
  };
  const realized = { voxels, body, meshes: meshBones(voxels, body.bones.length) };
  const paint = { areas: { outer: 'skin', bruise: 'skin' } };
  const bake = (map) => partGlb('synthetic', realized, new Set([0]), new Set([1]), [0, 0, 0], materials, map).glb;
  const plain = bake(undefined),
    painted = bake(paint);
  assert.deepEqual(bake({ areas: { neverDrawn: 'skin' } }), plain, 'unpainted groups keep the legacy byte layout');
  const before = glbJson(plain),
    after = glbJson(painted);
  const paintedSources = new Set();
  const shades = new Set();
  let brighter = 0,
    unpainted = 0;
  for (const primitive of after.meshes[0].primitives) {
    const material = after.materials[primitive.material];
    const colour = material.pbrMetallicRoughness.baseColorFactor.slice(0, 3);
    const values = glbAccessor(painted, after, primitive.attributes.COLOR_0);
    assert(values.length > 0);
    if (material.extras?.paintable) {
      const source = Object.keys(paint.areas).find((key) => body.materials[key].color.every((v, a) => v === colour[a]));
      assert(source, 'one source colour per painted primitive, not a white multiplier over baked RGB');
      paintedSources.add(source);
      assert.equal(material.name, materials[source]);
      assert.equal(material.extras.paintable, paint.areas[source]);
      assert(colour.some((v) => v !== 1));
      for (let i = 0; i < values.length; i += 3) {
        const shade = values[i];
        assert.equal(values[i + 1], shade);
        assert.equal(values[i + 2], shade);
        assert(SHADE_FACTORS.some((s) => Math.fround(s) === shade));
        shades.add(shade);
        if (colour.some((v) => v * shade > 1)) brighter++;
      }
    } else {
      unpainted++;
      const original = before.meshes[0].primitives.find((p) => before.materials[p.material].name === material.name);
      assert(original);
      assert.deepEqual(material, before.materials[original.material]);
      for (const name of Object.keys(original.attributes))
        assert.deepEqual(
          glbAccessor(painted, after, primitive.attributes[name]),
          glbAccessor(plain, before, original.attributes[name]),
        );
      assert.deepEqual(glbAccessor(painted, after, primitive.indices), glbAccessor(plain, before, original.indices));
    }
  }
  assert.deepEqual([...paintedSources].sort(), Object.keys(paint.areas).sort());
  assert.deepEqual([...shades].sort(), SHADE_FACTORS.map(Math.fround).sort());
  assert(brighter > 0, 'unclamped bright shade must be exercised');
  assert(unpainted > 0, 'unpainted and cut groups must be exercised');
});

test('showcase paints each named area independently and leaves other copies alone', () => {
  const original = new THREE.Group();
  for (const area of ['paint', 'roof_paint', 'label', undefined]) {
    const material = new THREE.MeshStandardMaterial({ color: 0x777777, vertexColors: area !== 'roof_paint' });
    if (area) material.userData.paintable = area;
    const geometry = new THREE.BoxGeometry();
    if (material.vertexColors)
      geometry.setAttribute(
        'color',
        new THREE.Float32BufferAttribute(new Float32Array(geometry.attributes.position.count * 3).fill(0.8), 3),
      );
    original.add(new THREE.Mesh(geometry, material));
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
    assert.equal(copy.children[i].material.vertexColors, original.children[i].geometry.hasAttribute('color'));
    assert.equal(copy.children[i].material.vertexColors, original.children[i].material.vertexColors);
  }
  for (const i of [2, 3]) {
    assert.equal(copy.children[i].material, original.children[i].material);
    assert.equal(copy.children[i].material.vertexColors, true);
  }
  assert.notDeepEqual(original.children[0].material.color.toArray(), red.linear);
});
