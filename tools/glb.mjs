/** @import { ExportPortMetadata } from './packages/thing-export/src/exportTypes.ts' */

/**
 * What these tools read of a GLB's JSON chunk.
 * @typedef {object} Gltf
 * @property {GltfAccessor[]} accessors
 * @property {GltfBufferView[]} bufferViews
 * @property {GltfNode[]} nodes
 * @property {GltfMesh[]} meshes
 * @property {{ nodes: number[] }[]} scenes
 * @property {number} [scene]
 * @property {GltfSkin[]} [skins]
 * @property {GltfAnimation[]} [animations]
 * @property {GltfMaterial[]} [materials]
 */

/**
 * A material, with the paint area the export marks it paintable as.
 * @typedef {object} GltfMaterial
 * @property {string} [name]
 * @property {string} [alphaMode]
 * @property {{ baseColorFactor?: number[]; metallicFactor?: number }} [pbrMetallicRoughness]
 * @property {{ paintable?: string; materialId?: string }} [extras]
 */

/**
 * A skin: the joint nodes, the accessor of their inverse bind matrices and the node their chain hangs from.
 * @typedef {object} GltfSkin
 * @property {number[]} joints
 * @property {number} [inverseBindMatrices]
 * @property {number} [skeleton]
 */

/**
 * A clip: each channel sets one transform of one node from a sampler's keys.
 * @typedef {object} GltfAnimation
 * @property {string} [name]
 * @property {{ sampler: number; target: { node: number; path: 'translation' | 'rotation' | 'scale' } }[]} channels
 * @property {{ input: number; output: number; interpolation?: string }[]} samplers `input` is the accessor of the key
 * times and `output` that of the values
 * @property {Record<string, unknown>} [extras]
 */

/**
 * @typedef {object} GltfAccessor
 * @property {number} bufferView
 * @property {number} [byteOffset]
 * @property {keyof typeof READ} componentType
 * @property {number} count
 * @property {boolean} [normalized]
 * @property {keyof typeof COMPONENTS} type
 * @property {[number, number, number]} [min]
 * @property {[number, number, number]} [max]
 */

/** @typedef {{ byteOffset?: number; byteLength: number; byteStride?: number }} GltfBufferView */

/**
 * A node, with the extras the export marks a part's node and a port's node by.
 * @typedef {object} GltfNode
 * @property {number[]} [matrix]
 * @property {[number, number, number]} [translation]
 * @property {[number, number, number, number]} [rotation]
 * @property {[number, number, number]} [scale]
 * @property {number} [mesh]
 * @property {string} [name]
 * @property {number[]} [children]
 * @property {{ part?: string; port?: ExportPortMetadata; mount?: unknown; paintAreas?: readonly string[]; wearRegions?: readonly string[] }} [extras]
 * `mount` is the joint a part hangs on another by (packages/thing-export/src/mounts.ts, partMounts), which these tools
 * only ask the presence of; `paintAreas` the areas a painted actor's mesh draws (tools/actorMesh.mjs, meshNode), and
 * `wearRegions` the regions of a dressable actor's body a garment may hide
 */

/**
 * A primitive, with the piece and material slot the export marks it as.
 * @typedef {object} GltfPrimitive
 * @property {{ POSITION: number } & Record<string, number>} attributes
 * @property {number} [indices]
 * @property {number} [material]
 * @property {number} [mode]
 * @property {{ piece?: string; slot?: string; voxelGrain?: number }} [extras]
 */

/** @typedef {{ primitives: GltfPrimitive[] }} GltfMesh */

/**
 * The JSON chunk of a GLB, which follows the 12-byte header and its own 8-byte chunk header.
 * @param {Buffer} buffer
 * @returns {Gltf}
 */
export const glbJson = (buffer) => JSON.parse(buffer.subarray(20, 20 + buffer.readUInt32LE(12)).toString('utf8'));

const COMPONENTS = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
/** @type {Record<5121 | 5123 | 5125 | 5126, { size: number; read: (view: DataView, at: number) => number }>} */
const READ = {
  5121: { size: 1, read: (view, at) => view.getUint8(at) },
  5123: { size: 2, read: (view, at) => view.getUint16(at, true) },
  5125: { size: 4, read: (view, at) => view.getUint32(at, true) },
  5126: { size: 4, read: (view, at) => view.getFloat32(at, true) },
};

/**
 * The item at `index` of `list`, which a GLB names by index, or a thrown error naming what is missing.
 * @template T
 * @param {readonly T[]} list
 * @param {number} index
 * @param {string} what
 * @returns {T}
 */
export function glbItem(list, index, what) {
  const item = list[index];
  if (item === undefined) throw new Error(`the GLB has no ${what} ${index}`);
  return item;
}

/**
 * An accessor of a GLB's binary chunk, which follows the JSON chunk, as a flat array of its components.
 * @param {Buffer} buffer
 * @param {Gltf} gltf
 * @param {number} index
 * @returns {number[]}
 */
export function glbAccessor(buffer, gltf, index) {
  const { bufferView, byteOffset = 0, componentType, count, type } = glbItem(gltf.accessors, index, 'accessor');
  const viewSpec = glbItem(gltf.bufferViews, bufferView, 'buffer view');
  const bin = 20 + buffer.readUInt32LE(12) + 8;
  const view = new DataView(buffer.buffer, buffer.byteOffset + bin + (viewSpec.byteOffset ?? 0) + byteOffset);
  const components = COMPONENTS[type];
  const { size, read } = READ[componentType];
  const stride = viewSpec.byteStride ?? components * size;
  /** @type {number[]} */
  const out = new Array(count * components);
  for (let i = 0; i < count; i++)
    for (let c = 0; c < components; c++) out[i * components + c] = read(view, i * stride + c * size);
  return out;
}

/** @typedef {Float32Array | Uint32Array | Uint16Array | Uint8Array} GlbArray */
/** @type {ReadonlyMap<Function, keyof typeof READ>} */
const COMPONENT_TYPES = new Map(
  /** @type {[Function, keyof typeof READ][]} */ ([
    [Float32Array, 5126],
    [Uint32Array, 5125],
    [Uint16Array, 5123],
    [Uint8Array, 5121],
  ]),
);

/**
 * A GLB assembled one accessor at a time, each over a typed array of its own, which `write` lays out with writeGlb.
 * An accessor's component type and count follow from its array.
 */
export function glbBuilder() {
  /** @type {GlbArray[]} */
  const parts = [];
  /** @type {object[]} */
  const accessors = [];
  return {
    /**
     * The index of a new accessor over `data`, read as items of `type`, with any further fields it states.
     * @param {GlbArray} data
     * @param {keyof typeof COMPONENTS} type
     * @param {object} [fields]
     */
    accessor(data, type, fields = {}) {
      const componentType = COMPONENT_TYPES.get(data.constructor);
      if (componentType === undefined) throw new Error(`a GLB accessor cannot hold a ${data.constructor.name}`);
      parts.push(data);
      accessors.push({
        bufferView: parts.length - 1,
        componentType,
        count: data.length / COMPONENTS[type],
        type,
        ...fields,
      });
      return accessors.length - 1;
    },
    /**
     * The GLB of `json` with the accessors added so far.
     * @param {object} json
     */
    write: (json) => writeGlb({ ...json, accessors }, parts),
  };
}
/** @typedef {ReturnType<typeof glbBuilder>} GlbBuilder */

const GLB_JSON = 0x4e4f534a;
const GLB_BIN = 0x004e4942;

/**
 * A GLB of `json` over the typed arrays `parts`, laid end to end in one buffer with a buffer view each, in order; the
 * json's accessors name those views by index.
 * @param {object} json
 * @param {readonly ArrayBufferView[]} parts
 */
export function writeGlb(json, parts) {
  /** @type {number[]} */
  const offsets = [];
  let length = 0;
  for (const part of parts) {
    offsets.push(length);
    length += part.byteLength + ((4 - (part.byteLength % 4)) % 4);
  }
  const bin = Buffer.alloc(length);
  parts.forEach((part, i) => Buffer.from(part.buffer, part.byteOffset, part.byteLength).copy(bin, offsets[i]));
  const full = {
    ...json,
    buffers: [{ byteLength: bin.length }],
    bufferViews: parts.map((part, i) => ({ buffer: 0, byteOffset: offsets[i], byteLength: part.byteLength })),
  };
  const raw = Buffer.from(JSON.stringify(full));
  const js = Buffer.concat([raw, Buffer.alloc((4 - (raw.length % 4)) % 4, 0x20)]);
  const header = Buffer.alloc(12);
  header.write('glTF');
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(12 + 8 + js.length + 8 + bin.length, 8);
  /**
   * @param {number} size
   * @param {number} type
   */
  const chunk = (size, type) => {
    const bytes = Buffer.alloc(8);
    bytes.writeUInt32LE(size);
    bytes.writeUInt32LE(type, 4);
    return bytes;
  };
  return Buffer.concat([header, chunk(js.length, GLB_JSON), js, chunk(bin.length, GLB_BIN), bin]);
}
