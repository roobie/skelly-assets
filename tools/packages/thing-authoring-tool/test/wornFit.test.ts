import { Box3, Mesh, Ray, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { expect, it } from 'vitest';
import recipes from '../../../../models/recipes/skelly.wearables.json' with { type: 'json' };
import { readCatalogue } from '../src/cli/content.ts';
import { loadThingRecipe } from '../src/exports.ts';

type Triangle = readonly [Vector3, Vector3, Vector3];
const direction = new Vector3(1, 0.31, 0.17).normalize();
const inset = 0.001;

const shell = async (id: string) => {
  const wanted = recipes.filter((entry) => entry.id === id);
  const row = loadThingRecipe(wanted, readCatalogue(wanted.map(({ source }) => source)))[0];
  expect(row).toBeDefined();
  const { glb } = row!.generate();
  const { scene } = await new GLTFLoader().parseAsync(Uint8Array.from(glb).buffer, '');
  scene.updateMatrixWorld(true);
  const triangles: Triangle[] = [];
  scene.traverse((node) => {
    if (!(node instanceof Mesh)) return;
    const position = node.geometry.getAttribute('position');
    const index = node.geometry.getIndex()!;
    const vertex = (i: number) =>
      new Vector3().fromBufferAttribute(position, index.getX(i)).applyMatrix4(node.matrixWorld);
    for (let i = 0; i < index.count; i += 3) triangles.push([vertex(i), vertex(i + 1), vertex(i + 2)]);
  });
  expect(triangles.length).toBeGreaterThan(0);
  const bounds = new Box3().setFromPoints(triangles.flat());
  const ray = new Ray(new Vector3(), direction);
  const hit = new Vector3();
  return {
    points: triangles.flatMap(([a, b, c]) => {
      const inward = new Vector3().crossVectors(c.clone().sub(a), b.clone().sub(a)).normalize();
      const centre = a.clone().add(b).add(c).divideScalar(3);
      return [a, b, c, centre].map((corner) => {
        const toward = centre.clone().sub(corner);
        const step = Math.min(inset, toward.length() / 2);
        return corner.clone().addScaledVector(toward.normalize(), step).addScaledVector(inward, inset);
      });
    }),
    contains: (point: Vector3) => {
      if (!bounds.containsPoint(point)) return false;
      ray.origin.copy(point);
      let crossings = 0;
      for (const [a, b, c] of triangles) {
        if (ray.intersectTriangle(a, b, c, false, hit) && hit.distanceToSquared(point) > 1e-18) crossings++;
      }
      return crossings % 2 === 1;
    },
  };
};

// Both torso garments take the over-jacket gear, so every piece of it must clear each of them: a piece ending at the
// height of a garment's step out is drawn one row into the wider part unless its end lies on a voxel face there
// (models/kits/worn-carry.libsonnet, `stepAt`), and each piece ends where its own measures put it.
const GARMENTS = ['jacket_worn_body', 'hoodie_worn_body'];
const CARRIED = recipes.map(({ id }) => id).filter((id) => id.endsWith('_worn_jacket'));
// Each shell exports once, as the file loads: a garment's export fills its whole volume with voxels, which costs far
// more than the check, and the time limit of a case belongs to its check, not to the models it reads.
const shells = new Map(await Promise.all([...GARMENTS, ...CARRIED].map(async (id) => [id, await shell(id)] as const)));

it('has over-jacket gear to check', () => {
  expect(CARRIED).toEqual(expect.arrayContaining(['utility_vest_worn_jacket', 'stab_vest_worn_jacket']));
});

it.each(CARRIED.flatMap((carried) => GARMENTS.map((garment) => [carried, garment] as const)))(
  'exports %s clear of %s',
  (carriedId, garmentId) => {
    const carried = shells.get(carriedId)!;
    const garment = shells.get(garmentId)!;
    expect(garment.points.filter(carried.contains)).toHaveLength(0);
    expect(carried.points.filter(garment.contains)).toHaveLength(0);
  },
);
