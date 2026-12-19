/** @import { Gltf, GltfMaterial, GltfPrimitive } from '../glb.mjs' */
/** @import { MobPaint } from '../layout.mjs' */
/** @import { Body } from '../packages/mobgen/src/core/body.ts' */
/** @import { Voxels } from '../packages/mobgen/src/core/voxelize.ts' */
/** @import { Group } from 'three' */
/** @import { PaintFinish } from '../../site/render.mjs' */
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { lookup } from '../../site/lookup.mjs';
import { glbItem } from '../glb.mjs';
import { itemAt } from './itemAt.mjs';

registerHooks({
  resolve: (specifier, context, next) => {
    const lent = specifier === 'three' || specifier.startsWith('three/');
    return next(specifier, lent ? { ...context, parentURL: import.meta.url } : context);
  },
});
const THREE = await import('three');
const { repaint } = await import('../../site/render.mjs');

/** @param {Gltf} gltf */
const primitivesOf = (gltf) => glbItem(gltf.meshes, 0, 'mesh').primitives;
/**
 * The material a primitive is drawn with.
 * @param {Gltf} gltf
 * @param {GltfPrimitive} primitive
 */
const materialOf = (gltf, primitive) => {
  assert.ok(gltf.materials !== undefined && primitive.material !== undefined, 'the primitive names a material');
  return glbItem(gltf.materials, primitive.material, 'material');
};
/** @param {GltfMaterial} material */
const colourOf = (material) => {
  const factor = material.pbrMetallicRoughness?.baseColorFactor;
  assert.ok(factor !== undefined, `${material.name} has no base colour`);
  return factor.slice(0, 3);
};
/** @param {GltfPrimitive} primitive */
const indicesOf = ({ indices }) => {
  assert.ok(indices !== undefined, 'the primitive is indexed');
  return indices;
};

/**
 * The mesh `index` of a group, with its standard material.
 * @param {Group} group
 * @param {number} index
 */
const drawnAt = (group, index) => {
  const mesh = itemAt(group.children, index);
  assert.ok(mesh instanceof THREE.Mesh, `child ${index} is a mesh`);
  assert.ok(mesh.material instanceof THREE.MeshStandardMaterial, `child ${index} has a standard material`);
  return { geometry: mesh.geometry, material: mesh.material };
};

test('painted part primitives carry source colour in the material, a clamped shade in COLOR_0 and the unclamped shade in _SHADE', async () => {
  const { installJsonnetSources } = await import('../sources.mjs');
  await installJsonnetSources();
  const { partGlb } = await import('../severedPartBake.mjs');
  const { SHADE_FACTORS } = await import('../actorMesh.mjs');
  const { meshBones } = await import('../packages/mobgen/src/core/mesh.ts');
  const { glbJson, glbAccessor } = await import('../glb.mjs');
  const sources = ['outer', 'bruise', 'clothes', 'gore'];
  const cells = sources.length * SHADE_FACTORS.length;
  /** @type {Voxels} */
  const voxels = {
    size: 0.1,
    origin: [0, 0, 0],
    dims: [cells + 1, 1, 1],
    materials: sources,
    owner: Uint8Array.from({ length: cells + 1 }, (_, i) => (i === cells ? 2 : 1)),
    color: Uint8Array.from({ length: cells + 1 }, (_, i) => (i === cells ? 0 : i)),
  };
  /** @type {Body} */
  const body = {
    bones: [
      { id: 'root', parent: null, head: [0, 0, 0], tail: [0, 0.1, 0] },
      { id: 'other', parent: 'root', head: [0, 0.1, 0], tail: [0, 0.2, 0] },
    ],
    features: [],
    materials: Object.fromEntries(
      sources.map((source, i) => {
        const channel = (/** @type {number} */ shade) => Math.min(1, itemAt(SHADE_FACTORS, shade) / (i + 1));
        return [source, { color: [channel(0), channel(1), channel(2)], emissive: 0 }];
      }),
    ),
  };
  /** @type {Readonly<Record<string, string>>} */
  const materials = {
    outer: 'skin-finish',
    bruise: 'skin-finish',
    clothes: 'cloth-finish',
    gore: 'gore-finish',
    cut: 'gore-finish',
  };
  const realized = { voxels, body, meshes: meshBones(voxels, body.bones.length) };
  const paint = { areas: { outer: 'skin', bruise: 'skin' } };
  const bake = (/** @type {MobPaint | undefined} */ map) =>
    partGlb('synthetic', realized, new Set([0]), new Set([1]), [0, 0, 0], materials, map).glb;
  const plain = bake(undefined),
    painted = bake(paint);
  assert.deepEqual(bake({ areas: { neverDrawn: 'skin' } }), plain, 'unpainted groups keep the legacy byte layout');
  const before = glbJson(plain),
    after = glbJson(painted);
  /** @type {Set<string>} */
  const paintedSources = new Set();
  /** @type {Set<number>} */
  const shades = new Set();
  let brighter = 0,
    unpainted = 0;
  for (const primitive of primitivesOf(after)) {
    const material = materialOf(after, primitive);
    const colour = colourOf(material);
    const values = glbAccessor(painted, after, lookup(primitive.attributes, 'COLOR_0', 'attribute'));
    assert(values.length > 0);
    if (material.extras?.paintable) {
      const source = Object.keys(paint.areas).find((key) =>
        lookup(body.materials, key, 'body material').color.every((v, a) => v === colour[a]),
      );
      assert(source, 'one source colour per painted primitive, not a white multiplier over baked RGB');
      paintedSources.add(source);
      assert.equal(material.name, lookup(materials, source, 'finish'));
      assert.equal(material.extras.paintable, lookup(paint.areas, source, 'paint area'));
      assert(colour.some((v) => v !== 1));
      const exact = glbAccessor(painted, after, lookup(primitive.attributes, '_SHADE', 'attribute'));
      assert.equal(exact.length * 3, values.length);
      for (let i = 0; i < values.length; i += 3) {
        const shade = itemAt(exact, i / 3);
        const clamped = Math.min(1, shade);
        assert.deepEqual([values[i], values[i + 1], values[i + 2]], [clamped, clamped, clamped]);
        assert(SHADE_FACTORS.some((s) => Math.fround(s) === shade));
        shades.add(shade);
        if (colour.some((v) => v * shade > 1)) brighter++;
      }
    } else {
      unpainted++;
      const original = primitivesOf(before).find((p) => materialOf(before, p).name === material.name);
      assert(original);
      assert.deepEqual(material, materialOf(before, original));
      for (const name of Object.keys(original.attributes))
        assert.deepEqual(
          glbAccessor(painted, after, lookup(primitive.attributes, name, 'attribute')),
          glbAccessor(plain, before, lookup(original.attributes, name, 'attribute')),
        );
      assert.deepEqual(
        glbAccessor(painted, after, indicesOf(primitive)),
        glbAccessor(plain, before, indicesOf(original)),
      );
    }
  }
  assert.deepEqual([...paintedSources].sort(), Object.keys(paint.areas).sort());
  assert.deepEqual([...shades].sort(), SHADE_FACTORS.map(Math.fround).sort());
  assert(brighter > 0, 'a shade above 1 must be exercised');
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
        new THREE.Float32BufferAttribute(new Float32Array(geometry.getAttribute('position').count * 3).fill(0.8), 3),
      );
    original.add(new THREE.Mesh(geometry, material));
  }
  const copy = original.clone(true);
  /** @type {PaintFinish} */
  const red = { linear: [1, 0, 0], metallic: 0.2, roughness: 0.7, opacity: 1 };
  /** @type {PaintFinish} */
  const blue = { linear: [0, 0, 1], metallic: 0.3, roughness: 0.4, opacity: 0.5 };
  repaint(copy, { paint: red, roof_paint: blue });
  assert.deepEqual(drawnAt(copy, 0).material.color.toArray(), red.linear);
  assert.deepEqual(drawnAt(copy, 1).material.color.toArray(), blue.linear);
  assert.equal(drawnAt(copy, 1).material.opacity, 0.5);
  assert.equal(drawnAt(copy, 1).material.userData.paintable, 'roof_paint');
  for (const i of [0, 1]) {
    assert.notEqual(drawnAt(copy, i).material, drawnAt(original, i).material);
    assert.equal(drawnAt(copy, i).material.vertexColors, drawnAt(original, i).geometry.hasAttribute('color'));
    assert.equal(drawnAt(copy, i).material.vertexColors, drawnAt(original, i).material.vertexColors);
  }
  for (const i of [2, 3]) {
    assert.equal(drawnAt(copy, i).material, drawnAt(original, i).material);
    assert.equal(drawnAt(copy, i).material.vertexColors, true);
  }
  assert.notDeepEqual(drawnAt(original, 0).material.color.toArray(), red.linear);
});

test('showcase refuses to paint an area whose material is not a standard one', () => {
  const unlit = new THREE.MeshBasicMaterial();
  unlit.userData.paintable = 'paint';
  const part = new THREE.Group().add(new THREE.Mesh(new THREE.BoxGeometry(), unlit));
  /** @type {PaintFinish} */
  const red = { linear: [1, 0, 0], metallic: 0.2, roughness: 0.7, opacity: 1 };
  assert.throws(() => repaint(part, { paint: red }), /the paint material is not a standard one/);
});
