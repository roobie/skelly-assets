// An actor's mesh at rest in the model frame (tools/actorFrame.mjs), as its GLBs carry it: the plain GLB a consumer
// poses itself from the body and clips (tools/actorBake.mjs), and the rigged one (tools/actorRig.mjs), which lays the
// same vertex data out under the same attribute names.
/** @import { GlbBuilder } from './glb.mjs' */
/** @import { Realized } from './packages/mobgen/src/core/generate.ts' */
/** @import { BoneMesh } from './packages/mobgen/src/core/mesh.ts' */
/** @import { MobRow } from './layout.mjs' */
import { turnCellIndex, turnPointArray } from './actorFrame.mjs';
import { materialOf, shadeOf } from './packages/mobgen/src/core/voxelize.ts';
import { crowdEmission } from './packages/mobgen/src/mob/crowd.ts';

export const SHADE_FACTORS = [0.72, 0.88, 1.04, 1.2];

/** @param {number} index of a flat xyz triple's number */
const axisAt = (index) => (index % 3 === 0 ? 0 : index % 3 === 1 ? 1 : 2);

/**
 * The box a flat xyz position array spans, as a glTF POSITION accessor states it.
 * @param {Float32Array} positions
 */
export function pointBounds(positions) {
  /** @type {[number, number, number]} */
  const min = [Infinity, Infinity, Infinity];
  /** @type {[number, number, number]} */
  const max = [-Infinity, -Infinity, -Infinity];
  positions.forEach((value, index) => {
    const a = axisAt(index);
    min[a] = Math.min(min[a], value);
    max[a] = Math.max(max[a], value);
  });
  return { min, max };
}

/**
 * @template Item
 * @param {ArrayLike<Item>} list
 * @param {number} index
 * @param {string} what
 */
const itemAt = (list, index, what) => {
  const item = list[index];
  if (item === undefined) throw new Error(`actor mesh: no ${what} at ${index}`);
  return item;
};

/**
 * Per vertex: its place and normal, its colour (rgb by shade) and its material's emissive, the bone that owns it with
 * the neighbour bone beside it, its crowd emission, in a fused mass its cell and, in a painted body, its paint area
 * with its shade (docs/decisions/0024-named-paint-areas.md), in a dressable body the wear region its face lies in
 * (docs/decisions/0027-infected-underwear-and-wear-regions.md); and the triangles' indices.
 * @typedef {object} ActorMesh
 * @property {Float32Array} positions xyz
 * @property {Float32Array} normals xyz
 * @property {Float32Array} colors rgb
 * @property {Float32Array} emissive
 * @property {Float32Array} bones owner and neighbour bone index
 * @property {Uint16Array} owners owner bone index
 * @property {Float32Array} crowdEmission
 * @property {Float32Array | undefined} cells
 * @property {Float32Array | undefined} paint one-based index into paintAreas, or 0, and the shade, or 1, unpainted
 * @property {readonly string[]} paintAreas the areas drawn, in the order their indices name them
 * @property {Float32Array | undefined} wearRegion one-based index into wearRegions, or 0 where no garment hides the face, and 0
 * @property {readonly string[]} wearRegions the regions a garment may hide, in the order their indices name them
 * @property {Uint32Array} indices
 */

/**
 * @param {{ fused: boolean; paint?: MobRow['paint'] }} row
 * @param {Pick<Realized, 'voxels' | 'body' | 'wearRegions'>} realized
 * @param {ReadonlyMap<number, BoneMesh>} meshes
 * @returns {ActorMesh}
 */
export function actorMesh(row, realized, meshes) {
  const nv = [...meshes.values()].reduce((n, mesh) => n + mesh.colors.length, 0);
  const ni = [...meshes.values()].reduce((n, mesh) => n + mesh.indices.length, 0);
  const positions = new Float32Array(nv * 3);
  const normals = new Float32Array(nv * 3);
  const colors = new Float32Array(nv * 3);
  const emissive = new Float32Array(nv);
  const bones = new Float32Array(nv * 2);
  const owners = new Uint16Array(nv);
  const emission = new Float32Array(nv * 2);
  const cells = row.fused ? new Float32Array(nv * 2) : undefined;
  const paint = row.paint ? new Float32Array(nv * 2) : undefined;
  /** @type {string[]} */
  const paintAreas = [];
  const wearRegions = realized.wearRegions?.names ?? [];
  const wearRegion = realized.wearRegions ? new Float32Array(nv * 2) : undefined;
  const cellIndex = turnCellIndex(realized.voxels.dims);
  const indices = new Uint32Array(ni);
  let vo = 0;
  let io = 0;
  for (const [owner, mesh] of meshes) {
    positions.set(turnPointArray(mesh.positions), vo * 3);
    normals.set(turnPointArray(mesh.normals), vo * 3);
    owners.fill(owner, vo, vo + mesh.colors.length);
    const { cellIndex: meshCells } = mesh;
    if (cells && !meshCells) throw new Error('a fused mass needs its mesh cut per cell');
    const base = vo;
    mesh.colors.forEach((byte, v) => {
      const name = materialOf(realized.voxels, byte);
      const material = realized.body.materials[name];
      if (!material) throw new Error(`actor mesh: the body has no material ${name}`);
      const shade = itemAt(SHADE_FACTORS, shadeOf(byte), 'shade');
      colors.set(
        material.color.map((x) => Math.min(1, x * shade)),
        (base + v) * 3,
      );
      emissive[base + v] = material.emissive;
      if (paint) {
        const area = row.paint?.areas[name];
        if (area !== undefined && !paintAreas.includes(area)) paintAreas.push(area);
        const index = area === undefined ? 0 : paintAreas.indexOf(area) + 1;
        paint.set([index, index === 0 ? 1 : shade], (base + v) * 2);
      }
      bones.set([owner, itemAt(mesh.neighbourBone, v, 'neighbour bone')], (base + v) * 2);
      emission.set(crowdEmission(material), (base + v) * 2);
      if (wearRegion) wearRegion[(base + v) * 2] = itemAt(mesh.region ?? [], v, 'wear region');
      if (cells && meshCells) cells[(base + v) * 2] = cellIndex(itemAt(meshCells, v, 'cell'));
    });
    for (const index of mesh.indices) indices[io++] = index + vo;
    vo += mesh.colors.length;
  }
  return {
    positions,
    normals,
    colors,
    emissive,
    bones,
    owners,
    crowdEmission: emission,
    cells,
    paint,
    paintAreas,
    wearRegion,
    wearRegions,
    indices,
  };
}

/** @typedef {[name: string, type: 'SCALAR' | 'VEC2' | 'VEC3' | 'VEC4', data: Float32Array | Uint16Array | Uint8Array]} MeshAttribute */

/**
 * What an attribute's accessor states beside its data: positions their bounds, and integer weights that they are
 * fractions of their type's range, as glTF reads them.
 * @param {string} name
 * @param {MeshAttribute[2]} data
 */
const attributeFields = (name, data) => {
  if (name === 'POSITION' && data instanceof Float32Array) return pointBounds(data);
  if (name.startsWith('WEIGHTS_') && !(data instanceof Float32Array)) return { normalized: true };
  return {};
};

/**
 * The attributes every GLB of an actor starts with: its shape and its colour, held to 0..1 as glTF holds a vertex colour.
 * @param {Pick<ActorMesh, 'positions' | 'normals' | 'colors'>} mesh
 * @returns {MeshAttribute[]}
 */
export const surfaceAttributes = ({ positions, normals, colors }) => [
  ['POSITION', 'VEC3', positions],
  ['NORMAL', 'VEC3', normals],
  ['COLOR_0', 'VEC3', colors],
];

/**
 * What the mesh carries beside its surface, each in an attribute of its own, as glTF names a custom one: the
 * material's emissive, the bone and neighbour bone, the crowd emission and, where the body has them, a fused mass's
 * cell, a painted body's paint and a dressable body's wear region.
 * @param {Pick<ActorMesh, 'emissive' | 'bones' | 'crowdEmission' | 'cells' | 'paint' | 'wearRegion'>} mesh
 * @returns {MeshAttribute[]}
 */
export const carriedAttributes = ({ emissive, bones, crowdEmission, cells, paint, wearRegion }) => [
  ['_EMISSIVE', 'SCALAR', emissive],
  ['_BONE', 'VEC2', bones],
  ['_CROWD_EMISSION', 'VEC2', crowdEmission],
  ...(cells ? [/** @type {MeshAttribute} */ (['_CELL', 'VEC2', cells])] : []),
  ...(paint ? [/** @type {MeshAttribute} */ (['_PAINT', 'VEC2', paint])] : []),
  ...(wearRegion ? [/** @type {MeshAttribute} */ (['_WEAR_REGION', 'VEC2', wearRegion])] : []),
];

/**
 * A triangle primitive of the attributes, in their order, and the mesh's indices, its accessors added to `glb`.
 * @param {GlbBuilder} glb
 * @param {readonly MeshAttribute[]} attributes
 * @param {Uint32Array} indices
 */
export function meshPrimitive(glb, attributes, indices) {
  return {
    attributes: Object.fromEntries(
      attributes.map(([name, type, data]) => [name, glb.accessor(data, type, attributeFields(name, data))]),
    ),
    indices: glb.accessor(indices, 'SCALAR'),
    mode: 4,
  };
}

/**
 * The node the mesh hangs from, named for the actor, with its bones in skeleton order and, on a painted body, the
 * areas its paint indices name and, on a dressable one, the wear regions its region indices name.
 * @param {string} id
 * @param {readonly { id: string }[]} bones
 * @param {Pick<ActorMesh, 'paint' | 'paintAreas' | 'wearRegion' | 'wearRegions'>} mesh
 */
export const meshNode = (id, bones, { paint, paintAreas, wearRegion, wearRegions }) => ({
  mesh: 0,
  name: id,
  extras: {
    bones: bones.map((bone) => bone.id),
    ...(paint ? { paintAreas } : {}),
    ...(wearRegion ? { wearRegions } : {}),
  },
});

export const GLB_ASSET = { version: '2.0', generator: 'skelly-assets tools/mobs.mjs' };
