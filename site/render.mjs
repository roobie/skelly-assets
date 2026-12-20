// The showcase's renderer: loading models and assembled vehicles, posing creatures, lighting and framing. The page
// (app.js) and the review page (look.mjs) both draw through it, so a review image shows what the showcase shows.
/** @import { GLTF } from 'three/addons/loaders/GLTFLoader.js' */
/** @import { Mat3, Vec3 } from '../tools/packages/construct/src/foundation/math.ts' */
/** @import { Motion } from '../tools/packages/motion/src/motion.ts' */
/** @import { ShowcaseEntry } from './filter.mjs' */
/** @import { WornSite } from '../tools/dress.mjs' */
/** @import { Mover } from './heldMotion.mjs' */
/** @import { Quat, Rig } from './kinematics.mjs' */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { isMesh, wearFabrics } from '../tools/fabric.mjs';
import { boneTransforms } from '../tools/packages/mobgen/src/core/pose.ts';
import { clipEntries, decodeFrame, nodeAt, sampleClip } from './clipFrames.mjs';
import { explode } from './explode.mjs';
import { gunMovers, heldItem, partOfNode } from './heldMotion.mjs';
import { hideCovered } from './hiding.mjs';
import { transformOf } from './kinematics.mjs';
import { valueFor } from './lookup.mjs';
import { FRONT_QUARTER, MIRRORED_AXIS, perAxis } from './modelFrame.mjs';
import { evenClocks, movingSites, poseAt, stowClips, stowPlanesOf } from './motionPose.mjs';

/** @typedef {{ linear: Vec3; metallic: number; roughness: number; opacity: number }} PaintFinish One area's finish as the browser repaints with it. */
/** @typedef {{ text: string; at: Vec3; normal: Vec3; up: Vec3; size: readonly [width: number, height: number] }} PrintedLabel A model's label, the rectangle it fills in metres in the GLB frame. */
/** @typedef {Readonly<Record<string, unknown>>} ClipTree A node of a clips file: a clip, or a group of them under its keys. */
/** @typedef {ClipTree & { readonly standing?: ClipTree; readonly crawling?: ClipTree }} ClipSets A clips file: a set of clips, or one for each stance. */
/**
 * A model placed at a site of a vehicle or an assembly, which names itself, may ride another site and may be painted.
 * @typedef {object} VehicleSite
 * @property {string} site
 * @property {string} model
 * @property {Vec3} at
 * @property {Quat} [turn]
 * @property {boolean} [mirror]
 * @property {Readonly<Record<string, PaintFinish>>} [paint]
 * @property {string} [in] the site this one is stowed in
 * @property {string} [rides]
 * @property {undefined} [part]
 * @property {undefined} [covers]
 * @property {undefined} [bodySite]
 */
/** @typedef {{ site?: undefined; paint?: undefined; in?: undefined; rides?: undefined }} NotVehicle What a worn view's site lacks of a vehicle's. */
/** @typedef {(WornSite & NotVehicle) | VehicleSite} ShownSite A model placed at a site of a vehicle, an assembly or a worn view. */
/**
 * A models.json model, as far as the renderer reads it.
 * @typedef {ShowcaseEntry & {
 *   readonly sites?: undefined;
 *   readonly file: string;
 *   readonly bytes: number;
 *   readonly clips?: string | null;
 *   readonly body?: string | null;
 *   readonly label?: PrintedLabel | null;
 *   readonly paint?: Readonly<Record<string, PaintFinish>>;
 *   readonly smooth?: { readonly file: string; readonly bytes: number } | undefined;
 *   readonly motion?: Motion;
 *   readonly action?: { readonly parts?: Readonly<Record<string, Mover>> };
 *   readonly moving?: readonly Mover[];
 *   readonly components?: readonly string[];
 *   readonly worn?: readonly WornSite[];
 * }} ShowcaseModel
 */
/** @typedef {ShowcaseModel & { readonly worn: readonly ShownSite[] }} WearableModel A model with a worn view. */
/**
 * What is drawn as models placed at sites: a vehicle or an assembly of models.json, a wearable's worn view, the doll.
 * @typedef {object} SitedEntry
 * @property {string} id
 * @property {readonly ShownSite[]} sites
 * @property {boolean} [smoothSites] whether each site's model is drawn as its smooth copy
 * @property {undefined} [body]
 * @property {undefined} [smooth]
 * @property {undefined} [motion]
 * @property {undefined} [action]
 * @property {undefined} [moving]
 * @property {undefined} [components]
 * @property {undefined} [worn]
 */
/** @typedef {Omit<SitedEntry, 'sites'> & { readonly sites: readonly VehicleSite[] }} VehicleEntry A vehicle or an assembly of models.json, whose sites name themselves. */
/** @typedef {ShowcaseModel | SitedEntry} ShowableEntry */
/** @typedef {{ readonly sunFrom: Vec3; readonly sun: number; readonly room: number; readonly sky: number }} StageLight A stage's light, see SHOWCASE_LIGHT. */
/** @typedef {ReturnType<typeof movingSites>[number]} MovingSite A site that moves, by its index among the sites, with the motions that carry it. */
/**
 * A loaded model or vehicle.
 * @typedef {object} Loaded
 * @property {THREE.Group} scene
 * @property {ClipSets | null} clips
 * @property {Rig | null} body
 * @property {number} triangles
 * @property {THREE.Material[]} materials
 * @property {readonly MovingSite[]} [moving] a vehicle's sites that move
 */

const VIEW_DIR = new THREE.Vector3(...FRONT_QUARTER);

// By its flag, as fabric.mjs knows a mesh, so a material of another copy of three counts.
/**
 * @param {THREE.Material} material
 * @returns {material is THREE.MeshStandardMaterial}
 */
export const isStandard = (material) =>
  'isMeshStandardMaterial' in material && material.isMeshStandardMaterial === true;

// The name the sheet and the viewer print for a material: the id the build wrote into its extras, else its glTF name.
/** @param {THREE.Material} material */
export const materialName = (material) => {
  /** @type {unknown} */
  const id = material.userData?.materialId;
  return typeof id === 'string' ? id : material.name;
};

/**
 * The item at `index` of a list that holds one there.
 * @template Item
 * @param {ArrayLike<Item>} list
 * @param {number} index
 * @returns {Item}
 */
export const itemAt = (list, index) => {
  const item = list[index];
  if (item === undefined) throw new RangeError(`render: no item ${index} of ${list.length}`);
  return item;
};

/**
 * The attribute `name` of a geometry, which a model the exporter wrote holds.
 * @param {THREE.BufferGeometry} geometry
 * @param {string} name
 */
export const attributeOf = ({ attributes }, name) => {
  const attribute = attributes[name];
  if (!attribute) throw new Error(`render: a mesh has no ${name} attribute`);
  return attribute;
};

// ---- loading ----

// A painted severed part's colour is its shade clamped to 0..1, which glTF holds a vertex colour to, and `_SHADE` is
// the exact shade, which the light shades exceed. Vertex colours multiply the finish, so the exact shade replaces the
// colour and a repainted part keeps its highlights, as a game multiplying by `_SHADE` shows it.
/** @param {THREE.BufferGeometry} geometry */
export function carryShade(geometry) {
  const shade = geometry.attributes._shade;
  if (!shade) return;
  const rgb = new Float32Array(shade.count * 3);
  for (let v = 0; v < shade.count; v++) rgb.fill(shade.getX(v), v * 3, v * 3 + 3);
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(rgb, 3));
}

const loader = new GLTFLoader();
/** @type {Map<string, Promise<Loaded>>} */
const cache = new Map();
/** @type {Map<string, ShowcaseModel>} */
const modelsById = new Map();
let siteRoot = '';

// The models.json models a vehicle's sites can name, and the root of the site that serves their files, relative to
// the page: a page in a folder of the site, as a viewer is, reaches it as `../`.
/**
 * @param {readonly ShowcaseModel[]} models
 * @param {string} [root]
 */
export function registerModels(models, root = '') {
  siteRoot = root;
  for (const m of models) modelsById.set(m.id, m);
}

// A model, its clips (or null) and facts read from the glTF. Every caller gets its own clone of the scene.
/**
 * @param {ShowcaseModel} model
 * @returns {Promise<Loaded>}
 */
function load(model) {
  let loading = cache.get(model.id);
  if (!loading) {
    loading = (async () => {
      /** @type {[GLTF, ClipSets | null, Rig | null]} */
      const [gltf, clips, body] = await Promise.all([
        loader.loadAsync(`${siteRoot}built/${model.file}`),
        model.clips ? fetch(`${siteRoot}built/${model.clips}`).then((r) => r.json()) : null,
        model.body ? fetch(`${siteRoot}built/${model.body}`).then((r) => r.json()) : null,
      ]);
      // One example finish map is shared by loose models, worn copies and doll parts.
      if (model.paint) repaint(gltf.scene, model.paint);
      let triangles = 0;
      /** @type {Map<string, THREE.Material>} */
      const materials = new Map();
      gltf.scene.traverse((o) => {
        if (!isMesh(o)) return;
        const g = o.geometry;
        triangles += (g.index ? g.index.count : attributeOf(g, 'position').count) / 3;
        carryShade(g);
        // A primitive with no material gets glTF's default, fully metallic; vertex-coloured mobs want a matte one.
        if (
          g.attributes.color &&
          !Array.isArray(o.material) &&
          isStandard(o.material) &&
          o.material.metalness === 1 &&
          o.material.roughness === 1 &&
          !o.material.name
        ) {
          o.material = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0, roughness: 0.85 });
        }
        for (const m of [o.material].flat()) if (m.name) materials.set(m.name, m);
      });
      wearFabrics(gltf.scene);
      if (model.label) gltf.scene.add(printedLabel(model.label));
      return { scene: gltf.scene, clips, body, triangles, materials: [...materials.values()] };
    })();
    cache.set(model.id, loading);
  }
  return loading;
}

// Models composed at sites, as a vehicle places its parts or the doll wears a wearable: each site's model mirrored
// across its own plane through the origin (modelFrame.mjs, MIRRORED_AXIS) when the site says so, turned by its
// quaternion `turn`, then moved to `at`. Its parts stay in site order, so the viewer can move each one apart. A site that
// moves, or rides one that does, is posed by a group inside its top node (`siteNode`). What a worn piece's site covers
// of the doll is not drawn (hiding.mjs).
/**
 * @param {SitedEntry} entry
 * @returns {Promise<Loaded>}
 */
function loadSites(entry) {
  let loading = cache.get(entry.id);
  if (!loading) {
    loading = (async () => {
      /** @param {ShowcaseModel} model */
      const drawn = (model) => (entry.smoothSites ? smoothEntry(model) : model);
      const parts = await Promise.all(
        entry.sites.map((site) => load(drawn(valueFor(modelsById, site.model, 'model')))),
      );
      const scene = new THREE.Group();
      /** @type {Map<string, THREE.Material>} */
      const materials = new Map();
      let triangles = 0;
      const motions = new Map(
        entry.sites.flatMap(({ model }) => {
          const { motion } = valueFor(modelsById, model, 'model');
          return motion ? [[model, motion]] : [];
        }),
      );
      const moving = movingSites(entry.sites, motions);
      const carried = new Set(moving.map(({ index }) => index));
      entry.sites.forEach((site, i) => {
        const loadedPart = itemAt(parts, i);
        const part = loadedPart.scene.clone(true);
        part.name = site.site ?? site.model;
        part.position.fromArray(site.at);
        if (site.turn) part.quaternion.fromArray(site.turn);
        if (site.mirror) part.scale.setComponent(MIRRORED_AXIS, -1);
        if (site.paint) repaint(part, site.paint);
        scene.add(siteNode(part, carried.has(i)));
        triangles += loadedPart.triangles;
        for (const m of loadedPart.materials) materials.set(m.name, m);
      });
      hideCovered(scene.children, entry.sites);
      return { scene, clips: null, body: null, triangles, materials: [...materials.values()], moving };
    })();
    cache.set(entry.id, loading);
  }
  return loading;
}

// A site's top node, the one the exploded view moves apart (`spread`). A site that moves has its placed model inside a
// pose group that carries it from rest to its stop (`swing`), and that group sits inside the top node so each view moves
// a node of its own: the pose group's matrix is set whole, so a position given to it would be ignored.
/**
 * @param {THREE.Object3D} part
 * @param {boolean} moves
 */
export function siteNode(part, moves) {
  if (!moves) return part;
  const pose = new THREE.Group();
  pose.matrixAutoUpdate = false;
  pose.add(part);
  const node = new THREE.Group();
  node.name = part.name;
  node.add(pose);
  return node;
}
/** @param {THREE.Object3D} node */
const poseGroupOf = (node) => itemAt(node.children, 0);

// Whether a loaded entry has sites that open: a vehicle with a door, a lid or a shutter.
/**
 * @param {Loaded} loaded
 * @returns {loaded is Loaded & { moving: readonly MovingSite[] }}
 */
export const opens = (loaded) => Boolean(loaded.moving?.length);

// The parts of an instance of `loaded` that move: each one's pose group (`siteNode`), its layers, and the materials its
// stowed share is cut from. Those materials are the instance's own copies, since the clipping would show on every
// instance sharing them.
/**
 * @param {THREE.Object3D} obj
 * @param {{ moving: readonly MovingSite[] }} loaded
 */
export function movers(obj, loaded) {
  return loaded.moving.map(({ index, layers }) => {
    const carrier = poseGroupOf(itemAt(obj.children, index));
    /** @type {Set<THREE.Material>} */
    const materials = new Set();
    if (stowPlanesOf(layers).length > 0) {
      carrier.traverse((o) => {
        if (isMesh(o))
          o.material = Array.isArray(o.material)
            ? o.material.map((m) => ownCopy(m, materials))
            : ownCopy(o.material, materials);
      });
    }
    return { carrier, layers, materials: [...materials] };
  });
}
/**
 * @param {THREE.Material} material
 * @param {Set<THREE.Material>} copies
 */
const ownCopy = (material, copies) => {
  const copy = material.clone();
  copies.add(copy);
  return copy;
};

// Carries every part of `moving` to `clock` on its motion, a number for every layer or a list with one for each layer
// of every part, and hides what a slide has stowed into its carrier.
/**
 * @param {readonly ReturnType<typeof movers>[number][]} moving
 * @param {number | readonly number[]} clock
 */
export function swing(moving, clock) {
  for (const { carrier, layers, materials } of moving) {
    const clocks = typeof clock === 'number' ? evenClocks(layers, clock) : clock;
    const m = poseAt(layers, clocks);
    carrier.matrix.set(m[0], m[1], m[2], m[9], m[3], m[4], m[5], m[10], m[6], m[7], m[8], m[11], 0, 0, 0, 1);
    carrier.matrixWorldNeedsUpdate = true;
    const planes = stowClips(layers, clocks).map(
      ({ normal, constant }) => new THREE.Plane(new THREE.Vector3(...normal), constant),
    );
    for (const material of materials) material.clippingPlanes = planes;
  }
}

/**
 * @param {Motion} motion
 * @param {string} name
 */
const stopOf = (motion, name) => motion.stops.find((stop) => stop.name === name)?.clock;

// `obj`, an instance of `entry` (`loaded` is what it was loaded as), with every part that has a stop called `name` stood
// at it and the rest at rest: a vehicle's moving parts by their own motion, a gun's parts by the motions its sidecar
// gives them. A gun is drawn as the pose page draws a held one (heldMotion.mjs), so it comes back as a copy.
/**
 * @param {THREE.Object3D} obj
 * @param {Loaded} loaded
 * @param {ShowableEntry} entry
 * @param {string} name
 */
export function atStop(obj, loaded, entry, name) {
  const gunParts = gunMovers(entry);
  if (gunParts.length > 0) {
    const held = heldItem({ scene: obj, movers: gunParts }, entry.id);
    const clocks = gunParts.flatMap(({ node, motion }) => {
      const clock = stopOf(motion, name);
      return clock === undefined ? [] : [[partOfNode(node), clock]];
    });
    held.move(Object.fromEntries(clocks));
    return held.obj;
  }
  for (const mover of opens(loaded) ? movers(obj, loaded) : []) {
    const clocks = mover.layers.map((layer) => stopOf(layer, name));
    if (clocks.some((clock) => clock !== undefined))
      swing(
        [mover],
        clocks.map((clock) => clock ?? 0),
      );
  }
  return obj;
}

// A site's finish map paints that copy of its part, as a game spawning the vehicle would: each marked material takes
// its own area's entry, omitted areas stay unchanged, and the clone's other copies keep their own paint.
/**
 * @param {THREE.Object3D} part
 * @param {Readonly<Record<string, PaintFinish>>} finishes
 */
export function repaint(part, finishes) {
  /** @type {Map<THREE.Material, THREE.MeshStandardMaterial>} */
  const copies = new Map();
  /** @param {THREE.Material} material */
  const painted = (material) => {
    /** @type {unknown} */
    const area = material.userData?.paintable;
    const paint = typeof area === 'string' && Object.hasOwn(finishes, area) ? finishes[area] : undefined;
    if (!paint) return material;
    if (!isStandard(material)) throw new Error(`the ${area} material is not a standard one, whose finish a paint sets`);
    let copy = copies.get(material);
    if (!copy) {
      copy = material.clone();
      copy.color.setRGB(...paint.linear, THREE.LinearSRGBColorSpace);
      copy.metalness = paint.metallic;
      copy.roughness = paint.roughness;
      copy.opacity = paint.opacity;
      copy.transparent = paint.opacity < 1;
      copies.set(material, copy);
    }
    return copy;
  };
  part.traverse((o) => {
    if (isMesh(o)) o.material = Array.isArray(o.material) ? o.material.map(painted) : painted(o.material);
  });
}

/**
 * @param {ShowableEntry} entry
 * @returns {entry is SitedEntry}
 */
export const isVehicle = (entry) => Boolean(entry.sites);
// Whether an entry can be shown apart: a vehicle or an assembly by the model at each site, a model by its components
// (models.json's `components`, from tools/components.mjs).
/** @param {ShowableEntry} entry */
export const comesApart = (entry) => Boolean(entry.sites || entry.components);

// The objects an instance of `entry` comes apart into: each site's model, or each component's part node, which the
// GLB keeps beside the others under its root.
/**
 * @param {THREE.Object3D} obj
 * @param {ShowableEntry} entry
 */
function piecesOf(obj, entry) {
  if (!entry.components) return obj.children;
  /** @type {Map<string, THREE.Object3D>} */
  const byPart = new Map();
  obj.traverse((o) => {
    if (o.userData.part !== undefined) byPart.set(o.userData.part, o);
  });
  return entry.components.map((part) => valueFor(byPart, part, `${entry.id} part node`));
}

// Each piece of an instance of `entry`, where it sits assembled and how far it moves when exploded; see explode.mjs.
// A site stowed `in` another moves with it, so kit stays in its locker rather than coming apart as a part of its own.
/**
 * @param {THREE.Object3D} obj
 * @param {ShowableEntry} entry
 */
export function explodable(obj, entry) {
  const pieces = piecesOf(obj, entry);
  const sites = entry.components ? [] : (entry.sites ?? []);
  const index = new Map(sites.map(({ site }, i) => [site, i]));
  const mover = pieces.map((_, i) => index.get(sites[i]?.in) ?? i);
  const boxes = pieces.map(() => new THREE.Box3());
  pieces.forEach((piece, i) => itemAt(boxes, itemAt(mover, i)).expandByObject(piece));
  const moving = [...new Set(mover)];
  const offsets = explode(
    moving.map((i) => {
      const { min, max } = itemAt(boxes, i);
      return { min: perAxis((axis) => min.getComponent(axis)), max: perAxis((axis) => max.getComponent(axis)) };
    }),
  );
  const offsetOf = new Map(moving.map((i, k) => [i, itemAt(offsets, k)]));
  return pieces.map((piece, i) => ({
    part: piece,
    home: piece.position.clone(),
    offset: new THREE.Vector3(...valueFor(offsetOf, itemAt(mover, i), 'offset of piece')),
  }));
}

// Moves explodable parts the share `share` of the way from assembled (0) to exploded (1).
/**
 * @param {readonly ReturnType<typeof explodable>[number][]} parts
 * @param {number} share
 */
export function spread(parts, share) {
  for (const { part, home, offset } of parts) part.position.copy(home).addScaledVector(offset, share);
}
/** @param {ShowableEntry} entry */
export const loadEntry = (entry) => (isVehicle(entry) ? loadSites(entry) : load(entry));

// A wearable's worn view: the doll wearing it (models.json's `worn`, from tools/dress.mjs), drawn as sites.
/**
 * @param {ShowableEntry} entry
 * @returns {entry is WearableModel}
 */
export const isWearable = (entry) => Boolean(entry.worn);
/**
 * @param {WearableModel} entry
 * @returns {SitedEntry}
 */
export const wornEntry = (entry) => ({ id: `${entry.id} worn`, sites: entry.worn });
// An entry drawn smooth rather than in voxels (docs/decisions/0020-smooth-copy.md): a model as its own smooth copy
// (models.json's `smooth`), and a vehicle or a worn view as every site's model's copy, so one is never shown half
// smooth. Mobs and severed parts have no copy.
/** @param {ShowableEntry} entry */
export const hasSmooth = (entry) =>
  isVehicle(entry) ? entry.sites.every(({ model }) => Boolean(modelsById.get(model)?.smooth)) : Boolean(entry.smooth);
/**
 * @overload
 * @param {ShowcaseModel} entry
 * @returns {ShowcaseModel}
 */
/**
 * @overload
 * @param {SitedEntry} entry
 * @returns {SitedEntry}
 */
/**
 * @overload
 * @param {ShowableEntry} entry
 * @returns {ShowableEntry}
 */
/**
 * @param {ShowableEntry} entry
 * @returns {ShowableEntry}
 */
export function smoothEntry(entry) {
  return {
    ...entry,
    id: `${entry.id} smooth`,
    ...(isVehicle(entry) ? { smoothSites: true } : entry.smooth),
  };
}
// What the loose view of a wearable is called: folded when it lies folded.
/** @param {Pick<ShowcaseEntry, 'tags'>} entry */
export const looseName = (entry) => (entry.tags?.state?.includes('folded') ? 'Folded' : 'Loose');

// The manifest's label as a decal on its face: the GLB carries no lettering, so every consumer draws the text itself.
const LABEL_PX = 512; // the texture's long side
/** @param {PrintedLabel} label */
function printedLabel({ text, at, normal, up, size: [width, height] }) {
  const canvas = document.createElement('canvas');
  const scale = LABEL_PX / Math.max(width, height);
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const g = canvas.getContext('2d');
  if (!g) throw new Error(`the browser gave no 2D canvas to print the label "${text}" on`);
  const margin = Math.min(canvas.width, canvas.height) * 0.08;
  const words = text.split(/\s+/);
  // The largest font at which the words, wrapped to the width, fit the height.
  let px = canvas.height;
  /** @type {string[]} */
  let lines = [];
  for (; px > 4; px *= 0.9) {
    g.font = `bold ${px}px sans-serif`;
    lines = words.reduce(
      /** @param {string[]} rows */
      (rows, word) => {
        const last = rows.at(-1);
        if (last !== undefined && g.measureText(`${last} ${word}`).width <= canvas.width - 2 * margin)
          rows[rows.length - 1] = `${last} ${word}`;
        else rows.push(word);
        return rows;
      },
      [],
    );
    if (
      lines.every((line) => g.measureText(line).width <= canvas.width - 2 * margin) &&
      lines.length * px * 1.15 <= canvas.height - 2 * margin
    )
      break;
  }
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.lineWidth = px * 0.18;
  g.strokeStyle = '#fff';
  g.fillStyle = '#111';
  lines.forEach((line, i) => {
    const y = canvas.height / 2 + (i - (lines.length - 1) / 2) * px * 1.15;
    g.strokeText(line, canvas.width / 2, y);
    g.fillText(line, canvas.width / 2, y);
  });
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(width, height),
    new THREE.MeshStandardMaterial({
      map,
      transparent: true,
      roughness: 0.8,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    }),
  );
  const n = new THREE.Vector3(...normal),
    u = new THREE.Vector3(...up);
  mesh.matrixAutoUpdate = false;
  mesh.matrix.makeBasis(new THREE.Vector3().crossVectors(u, n), u, n).setPosition(...at);
  return mesh;
}

/** @param {ClipSets | null | undefined} clips */
export const clipSet = (clips) => clips?.standing ?? clips?.crawling ?? clips;
/**
 * @param {unknown} clip
 * @returns {clip is import('./clipFrames.mjs').Clip}
 */
export const playable = (clip) => typeof clip === 'object' && clip !== null && 'kind' in clip && clip.kind === 'pose';

// The viewer's buttons: a clip or group of a stance's set by its key, in the order they show.
const CLIP_BUTTONS = {
  walk: 'Walk',
  move: 'Move',
  perceive: 'Perceive',
  attack: 'Attack',
  pounce: 'Pounce',
  jump: 'Jump',
  flinch: 'Flinch',
  idle: 'Idle',
};

/**
 * One button for each playable clip the set holds under a key of CLIP_BUTTONS: that clip, or each of a group's, since
 * a group's clips are the choices a game plays apart, a trudge or a run. A grouped clip's button is labelled by its own
 * name, its hyphens read as spaces, so a new clip in a group needs no change here.
 * @param {ClipTree} set
 * @returns {{ path: string, label: string, group: string | undefined, clip: ClipTree }[]} `path` is the clip's keys joined by `/`
 */
export function viewerClips(set) {
  return Object.entries(CLIP_BUTTONS).flatMap(([key, name]) =>
    [...clipEntries(nodeAt(set, [key]) ?? {}, [key])]
      .filter(([, clip]) => playable(clip))
      .map(([path, clip]) => {
        const leaf = path.at(-1);
        if (leaf === undefined) throw new Error(`the ${key} clips hold a clip at no path`);
        return {
          path: path.join('/'),
          label: path.length === 1 ? name : (leaf.charAt(0).toUpperCase() + leaf.slice(1)).replaceAll('-', ' '),
          group: path.length === 1 ? undefined : name,
          clip,
        };
      }),
  );
}
/** @param {ClipTree} clips */
export const initialClip = (clips) => nodeAt(clips, ['idle']) ?? nodeAt(clips, ['walk']);
/**
 * @param {Pick<ShowableEntry, 'body'>} model
 * @param {ClipSets | null | undefined} clips
 * @param {Rig | null | undefined} body
 * @returns {Rig | null} the body a creature is posed by, or none when it has no body or no clip to pose it by
 */
export const posingBody = (model, clips, body) => {
  const set = clipSet(clips);
  return model.body && body && set && [...clipEntries(set)].some(([, clip]) => playable(clip)) ? body : null;
};

/**
 * @param {Loaded} loaded
 * @param {Pick<ShowableEntry, 'body'>} model
 */
export function instance(loaded, model) {
  const scene = loaded.scene.clone(true);
  // Posing writes into the geometry, so a creature needs its own copy.
  if (posingBody(model, loaded.clips, loaded.body)) {
    scene.traverse((o) => {
      if (!isMesh(o)) return;
      o.geometry = o.geometry.clone();
      const g = o.geometry;
      g.userData.rest = attributeOf(g, 'position').array.slice();
      g.userData.restNormal = attributeOf(g, 'normal').array.slice();
    });
  }
  return scene;
}

// A model's own copy, posed at the start of its first clip when it has one: how a still picture shows it.
/**
 * @param {Loaded} loaded
 * @param {Pick<ShowableEntry, 'body'>} model
 */
export function stillInstance(loaded, model) {
  const obj = instance(loaded, model);
  const set = clipSet(loaded.clips);
  const body = posingBody(model, loaded.clips, loaded.body);
  if (set && body) pose(obj, body, initialClip(set), 0);
  return obj;
}

// ---- rigid posing: each vertex follows its body bone (_BONE.x) ----

/**
 * Vertex `v` of a flat array of xyz triples, which must hold it.
 * @param {ArrayLike<number>} array
 * @param {number} v
 * @returns {Vec3}
 */
function vertexAt(array, v) {
  const [x, y, z] = [array[v * 3], array[v * 3 + 1], array[v * 3 + 2]];
  if (x === undefined || y === undefined || z === undefined) throw new Error(`the array has no vertex ${v}`);
  return [x, y, z];
}

// `from` turned by the matrix `r` and moved by `t`, summed in the order the rows read so a posed vertex is the same bit
// for bit however it is written.
/**
 * @param {Mat3} r
 * @param {Vec3} t
 * @param {Vec3} from
 * @returns {Vec3}
 */
const rotated = ([a, b, c, d, e, f, g, h, i], [tx, ty, tz], [x, y, z]) => [
  tx + a * x + b * y + c * z,
  ty + d * x + e * y + f * z,
  tz + g * x + h * y + i * z,
];

/**
 * @param {THREE.Object3D} scene
 * @param {Rig} body
 * @param {ClipTree | undefined} clip
 * @param {number} time
 */
export function pose(scene, body, clip, time) {
  if (!playable(clip)) return;
  const posed = boneTransforms(body.bones, decodeFrame(sampleClip(clip, time))),
    transforms = body.bones.map((bone) => transformOf(posed, bone.id));
  scene.traverse((o) => {
    if (!isMesh(o) || !o.geometry.userData.rest) return;
    const g = o.geometry,
      bone = attributeOf(g, '_bone').array,
      /** @type {ArrayLike<number>} */
      rest = g.userData.rest,
      /** @type {ArrayLike<number>} */
      restN = g.userData.restNormal,
      pos = attributeOf(g, 'position').array,
      nor = attributeOf(g, 'normal').array;
    for (let v = 0; v < pos.length / 3; v++) {
      const m = itemAt(transforms, itemAt(bone, v * 2)),
        restAt = vertexAt(rest, v),
        restNormalAt = vertexAt(restN, v);
      pos.set(rotated(m.r, m.t, restAt), v * 3);
      nor.set(rotated(m.r, [0, 0, 0], restNormalAt), v * 3);
    }
    attributeOf(g, 'position').needsUpdate = attributeOf(g, 'normal').needsUpdate = true;
    g.computeBoundingSphere();
    g.computeBoundingBox();
  });
}

// ---- staging ----

// The showcase's light: a sun shining from `sunFrom`, a direction toward it, over a room's reflections and a sky's
// fill, each at its intensity.
/** @type {StageLight} */
const SHOWCASE_LIGHT = { sunFrom: [2, 4, 3], sun: 1.6, room: 0.8, sky: 0.6 };

// A scene lit by a light shaped as SHOWCASE_LIGHT, the showcase's own unless another is given.
/**
 * @param {THREE.WebGLRenderer} renderer
 * @param {StageLight} [light]
 */
export function makeStage(renderer, { sunFrom, sun, room, sky } = SHOWCASE_LIGHT) {
  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = room;
  const sunLight = new THREE.DirectionalLight(0xffffff, sun);
  sunLight.position.set(...sunFrom);
  scene.add(sunLight, new THREE.HemisphereLight(0xffffff, 0x8a8070, sky));
  return scene;
}

/** @param {THREE.WebGLRenderer} renderer */
export function setupRenderer(renderer) {
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.localClippingEnabled = true; // what a slide has stowed is cut away by its material's planes (`swing`)
  renderer.setClearColor(0x000000, 0);
}

// Point the camera at the object from the front three-quarter, or from `direction`, far enough to see all of it.
/**
 * @param {THREE.PerspectiveCamera} camera
 * @param {THREE.Object3D} object
 * @param {THREE.Vector3} [target]
 * @param {THREE.Vector3} [direction]
 */
export function frame(camera, object, target = new THREE.Vector3(), direction = VIEW_DIR) {
  const box = new THREE.Box3().setFromObject(object);
  const sphere = box.getBoundingSphere(new THREE.Sphere());
  const r = Math.max(sphere.radius, 0.01);
  const dist = (r / Math.sin(THREE.MathUtils.degToRad(camera.fov) / 2)) * 1.02;
  target.copy(sphere.center);
  camera.position.copy(sphere.center).addScaledVector(direction, dist);
  // A view straight down needs an up that is not its own direction.
  camera.up.set(0, 1, 0);
  if (Math.abs(direction.y) > 0.999) camera.up.set(0, 0, -1);
  camera.near = dist / 100;
  camera.far = dist * 100;
  camera.updateProjectionMatrix();
  camera.lookAt(target);
  return { box, target };
}
