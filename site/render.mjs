// The showcase's renderer: loading models and assembled vehicles, posing creatures, lighting and framing. The page
// (app.js) and the review page (look.mjs) both draw through it, so a review image shows what the showcase shows.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { wearFabrics } from '../tools/fabric.mjs';
import { clipEntries, decodeFrame, nodeAt, sampleClip } from './clipFrames.mjs';
import { explode } from './explode.mjs';
import { gunMovers, heldItem } from './heldMotion.mjs';
import { hideCovered } from './hiding.mjs';
import { boneTransforms } from './kinematics.mjs';
import { FRONT_QUARTER, MIRRORED_AXIS } from './modelFrame.mjs';
import { evenClocks, movingSites, poseAt, stowClips, stowPlanesOf } from './motionPose.mjs';

const VIEW_DIR = new THREE.Vector3(...FRONT_QUARTER);

// ---- loading ----

const loader = new GLTFLoader();
const cache = new Map();
const modelsById = new Map();
let siteRoot = '';

// The models.json models a vehicle's sites can name, and the root of the site that serves their files, relative to
// the page: a page in a folder of the site, as a viewer is, reaches it as `../`.
export function registerModels(models, root = '') {
  siteRoot = root;
  for (const m of models) modelsById.set(m.id, m);
}

// A model, its clips (or null) and facts read from the glTF. Every caller gets its own clone of the scene.
function load(model) {
  if (!cache.has(model.id)) {
    cache.set(
      model.id,
      (async () => {
        const [gltf, clips, body] = await Promise.all([
          loader.loadAsync(`${siteRoot}built/${model.file}`),
          model.clips ? fetch(`${siteRoot}built/${model.clips}`).then((r) => r.json()) : null,
          model.body ? fetch(`${siteRoot}built/${model.body}`).then((r) => r.json()) : null,
        ]);
        // One example finish map is shared by loose models, worn copies and doll parts.
        if (model.paint) repaint(gltf.scene, model.paint);
        let triangles = 0;
        const materials = new Map();
        gltf.scene.traverse((o) => {
          if (!o.isMesh) return;
          const g = o.geometry;
          triangles += (g.index ? g.index.count : g.attributes.position.count) / 3;
          // A primitive with no material gets glTF's default, fully metallic; vertex-coloured mobs want a matte one.
          if (g.attributes.color && o.material.metalness === 1 && o.material.roughness === 1 && !o.material.name) {
            o.material = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0, roughness: 0.85 });
          }
          for (const m of [o.material].flat()) if (m.name) materials.set(m.name, m);
        });
        wearFabrics(gltf.scene);
        if (model.label) gltf.scene.add(printedLabel(model.label));
        return { scene: gltf.scene, clips, body, triangles, materials: [...materials.values()] };
      })(),
    );
  }
  return cache.get(model.id);
}

// Models composed at sites, as a vehicle places its parts or the doll wears a wearable: each site's model mirrored
// across its own plane through the origin (modelFrame.mjs, MIRRORED_AXIS) when the site says so, turned by its
// quaternion `turn`, then moved to `at`. Its parts stay in site order, so the viewer can move each one apart. A site that
// moves, or rides one that does, is posed by a group inside its top node (`siteNode`). What a worn piece's site covers
// of the doll is not drawn (hiding.mjs).
function loadSites(entry) {
  if (!cache.has(entry.id)) {
    cache.set(
      entry.id,
      (async () => {
        const drawn = (model) => (entry.smoothSites ? smoothEntry(model) : model);
        const parts = await Promise.all(entry.sites.map((site) => load(drawn(modelsById.get(site.model)))));
        const scene = new THREE.Group();
        const materials = new Map();
        let triangles = 0;
        const motions = new Map(
          entry.sites.map(({ model }) => [model, modelsById.get(model).motion]).filter(([, motion]) => motion),
        );
        const moving = movingSites(entry.sites, motions);
        const carried = new Set(moving.map(({ index }) => index));
        entry.sites.forEach((site, i) => {
          const part = parts[i].scene.clone(true);
          part.name = site.site ?? site.model;
          part.position.fromArray(site.at);
          if (site.turn) part.quaternion.fromArray(site.turn);
          if (site.mirror) part.scale.setComponent(MIRRORED_AXIS, -1);
          if (site.paint) repaint(part, site.paint);
          scene.add(siteNode(part, carried.has(i)));
          triangles += parts[i].triangles;
          for (const m of parts[i].materials) materials.set(m.name, m);
        });
        hideCovered(scene.children, entry.sites);
        return { scene, clips: null, body: null, triangles, materials: [...materials.values()], moving };
      })(),
    );
  }
  return cache.get(entry.id);
}

// A site's top node, the one the exploded view moves apart (`spread`). A site that moves has its placed model inside a
// pose group that carries it from rest to its stop (`swing`), and that group sits inside the top node so each view moves
// a node of its own: the pose group's matrix is set whole, so a position given to it would be ignored.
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
const poseGroupOf = (node) => node.children[0];

// Whether a loaded entry has sites that open: a vehicle with a door, a lid or a shutter.
export const opens = (loaded) => Boolean(loaded.moving?.length);

// The parts of an instance of `loaded` that move: each one's pose group (`siteNode`), its layers, and the materials its
// stowed share is cut from. Those materials are the instance's own copies, since the clipping would show on every
// instance sharing them.
export function movers(obj, loaded) {
  return loaded.moving.map(({ index, layers }) => {
    const carrier = poseGroupOf(obj.children[index]);
    const materials = new Set();
    if (stowPlanesOf(layers).length > 0) {
      carrier.traverse((o) => {
        if (o.isMesh)
          o.material = Array.isArray(o.material)
            ? o.material.map((m) => ownCopy(m, materials))
            : ownCopy(o.material, materials);
      });
    }
    return { carrier, layers, materials: [...materials] };
  });
}
const ownCopy = (material, copies) => {
  const copy = material.clone();
  copies.add(copy);
  return copy;
};

// Carries every part of `moving` to `clock` on its motion, a number for every layer or a list with one for each layer
// of every part, and hides what a slide has stowed into its carrier.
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

const stopOf = (motion, name) => motion.stops.find((stop) => stop.name === name)?.clock;

// `obj`, an instance of `entry` (`loaded` is what it was loaded as), with every part that has a stop called `name` stood
// at it and the rest at rest: a vehicle's moving parts by their own motion, a gun's parts by the motions its sidecar
// gives them. A gun is drawn as the pose page draws a held one (heldMotion.mjs), so it comes back as a copy.
export function atStop(obj, loaded, entry, name) {
  const gunParts = gunMovers(entry);
  if (gunParts.length > 0) {
    const held = heldItem({ scene: obj, movers: gunParts }, entry.id);
    const clocks = gunParts.flatMap(({ node, motion }) => {
      const clock = stopOf(motion, name);
      return clock === undefined ? [] : [[node.split(':')[0], clock]];
    });
    held.move(Object.fromEntries(clocks));
    return held.obj;
  }
  for (const mover of loaded.moving ? movers(obj, loaded) : []) {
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
export function repaint(part, finishes) {
  const copies = new Map();
  const painted = (material) => {
    const area = material.userData?.paintable;
    const paint = typeof area === 'string' && Object.hasOwn(finishes, area) ? finishes[area] : undefined;
    if (!paint) return material;
    if (!material.isMeshStandardMaterial)
      throw new Error(`the ${area} material is not a standard one, whose finish a paint sets`);
    if (!copies.has(material)) {
      const copy = material.clone();
      copy.color.setRGB(...paint.linear, THREE.LinearSRGBColorSpace);
      copy.metalness = paint.metallic;
      copy.roughness = paint.roughness;
      copy.opacity = paint.opacity;
      copy.transparent = paint.opacity < 1;
      copies.set(material, copy);
    }
    return copies.get(material);
  };
  part.traverse((o) => {
    if (o.isMesh) o.material = Array.isArray(o.material) ? o.material.map(painted) : painted(o.material);
  });
}

export const isVehicle = (entry) => Boolean(entry.sites);
// Whether an entry can be shown apart: a vehicle or an assembly by the model at each site, a model by its components
// (models.json's `components`, from tools/components.mjs).
export const comesApart = (entry) => Boolean(entry.sites || entry.components);

// The objects an instance of `entry` comes apart into: each site's model, or each component's part node, which the
// GLB keeps beside the others under its root.
function piecesOf(obj, entry) {
  if (!entry.components) return obj.children;
  const byPart = new Map();
  obj.traverse((o) => {
    if (o.userData.part !== undefined) byPart.set(o.userData.part, o);
  });
  return entry.components.map((part) => byPart.get(part));
}

// Each piece of an instance of `entry`, where it sits assembled and how far it moves when exploded; see explode.mjs.
// A site stowed `in` another moves with it, so kit stays in its locker rather than coming apart as a part of its own.
export function explodable(obj, entry) {
  const pieces = piecesOf(obj, entry);
  const sites = entry.components ? [] : (entry.sites ?? []);
  const index = new Map(sites.map(({ site }, i) => [site, i]));
  const mover = pieces.map((_, i) => index.get(sites[i]?.in) ?? i);
  const boxes = pieces.map(() => new THREE.Box3());
  pieces.forEach((piece, i) => boxes[mover[i]].expandByObject(piece));
  const moving = [...new Set(mover)];
  const offsets = explode(moving.map((i) => ({ min: boxes[i].min.toArray(), max: boxes[i].max.toArray() })));
  const offsetOf = new Map(moving.map((i, k) => [i, offsets[k]]));
  return pieces.map((piece, i) => ({
    part: piece,
    home: piece.position.clone(),
    offset: new THREE.Vector3(...offsetOf.get(mover[i])),
  }));
}

// Moves explodable parts the share `share` of the way from assembled (0) to exploded (1).
export function spread(parts, share) {
  for (const { part, home, offset } of parts) part.position.copy(home).addScaledVector(offset, share);
}
export const loadEntry = (entry) => (isVehicle(entry) ? loadSites(entry) : load(entry));

// A wearable's worn view: the doll wearing it (models.json's `worn`, from tools/dress.mjs), drawn as sites.
export const isWearable = (entry) => Boolean(entry.worn);
export const wornEntry = (entry) => ({ id: `${entry.id} worn`, sites: entry.worn });
// An entry drawn smooth rather than in voxels (docs/decisions/0020-smooth-copy.md): a model as its own smooth copy
// (models.json's `smooth`), and a vehicle or a worn view as every site's model's copy, so one is never shown half
// smooth. Mobs and severed parts have no copy.
export const hasSmooth = (entry) =>
  isVehicle(entry) ? entry.sites.every(({ model }) => Boolean(modelsById.get(model)?.smooth)) : Boolean(entry.smooth);
export const smoothEntry = (entry) => ({
  ...entry,
  id: `${entry.id} smooth`,
  ...(isVehicle(entry) ? { smoothSites: true } : entry.smooth),
});
// What the loose view of a wearable is called: folded when it lies folded.
export const looseName = (entry) => (entry.tags?.state?.includes('folded') ? 'Folded' : 'Loose');

// The manifest's label as a decal on its face: the GLB carries no lettering, so every consumer draws the text itself.
const LABEL_PX = 512; // the texture's long side
function printedLabel({ text, at, normal, up, size: [width, height] }) {
  const canvas = document.createElement('canvas');
  const scale = LABEL_PX / Math.max(width, height);
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const g = canvas.getContext('2d');
  const margin = Math.min(canvas.width, canvas.height) * 0.08;
  const words = text.split(/\s+/);
  // The largest font at which the words, wrapped to the width, fit the height.
  let px = canvas.height;
  let lines = [];
  for (; px > 4; px *= 0.9) {
    g.font = `bold ${px}px sans-serif`;
    lines = words.reduce((rows, word) => {
      const last = rows.at(-1);
      if (last !== undefined && g.measureText(`${last} ${word}`).width <= canvas.width - 2 * margin)
        rows[rows.length - 1] = `${last} ${word}`;
      else rows.push(word);
      return rows;
    }, []);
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

export const clipSet = (clips) => clips?.standing ?? clips?.crawling ?? clips;
export const playable = (clip) => clip?.kind === 'pose';

// The viewer's buttons: a clip or group of a stance's set by its key, in the order they show.
const CLIP_BUTTONS = { walk: 'Walk', move: 'Move', attack: 'Attack', pounce: 'Pounce', idle: 'Idle' };

/**
 * One button for each playable clip the set holds under a key of CLIP_BUTTONS: that clip, or each of a group's, since
 * a group's clips are the choices a game plays apart, a trudge or a run. A grouped clip's button is labelled by its own
 * name, so a new clip in a group needs no change here.
 * @param {Record<string, unknown>} set
 * @returns {{ path: string, label: string, clip: Record<string, unknown> }[]} `path` is the clip's keys joined by `/`
 */
export function viewerClips(set) {
  return Object.entries(CLIP_BUTTONS).flatMap(([key, name]) =>
    [...clipEntries(nodeAt(set, [key]) ?? {}, [key])]
      .filter(([, clip]) => playable(clip))
      .map(([path, clip]) => {
        const leaf = /** @type {string} */ (path.at(-1));
        return { path: path.join('/'), label: path.length === 1 ? name : leaf[0].toUpperCase() + leaf.slice(1), clip };
      }),
  );
}
export const initialClip = (clips) => clips.idle ?? clips.walk;
export const canPose = (model, clips, body) =>
  Boolean(model.body && body && clipSet(clips) && [...clipEntries(clipSet(clips))].some(([, clip]) => playable(clip)));

export function instance(loaded, model) {
  const scene = loaded.scene.clone(true);
  // Posing writes into the geometry, so a creature needs its own copy.
  if (canPose(model, loaded.clips, loaded.body)) {
    scene.traverse((o) => {
      if (!o.isMesh) return;
      o.geometry = o.geometry.clone();
      const g = o.geometry;
      g.userData.rest = g.attributes.position.array.slice();
      g.userData.restNormal = g.attributes.normal.array.slice();
    });
  }
  return scene;
}

// A model's own copy, posed at the start of its first clip when it has one: how a still picture shows it.
export function stillInstance(loaded, model) {
  const obj = instance(loaded, model);
  if (canPose(model, loaded.clips, loaded.body)) pose(obj, loaded.body, initialClip(clipSet(loaded.clips)), 0);
  return obj;
}

// ---- rigid posing: each vertex follows its body bone (TEXCOORD_1.x) ----

export function pose(scene, body, clip, time) {
  if (!playable(clip)) return;
  const posed = boneTransforms(body.bones, decodeFrame(sampleClip(clip, time))),
    transforms = body.bones.map((bone) => posed.get(bone.id));
  scene.traverse((o) => {
    if (!o.isMesh || !o.geometry.userData.rest) return;
    const g = o.geometry,
      bone = g.attributes.uv1.array,
      rest = g.userData.rest,
      restN = g.userData.restNormal,
      pos = g.attributes.position.array,
      nor = g.attributes.normal.array;
    for (let v = 0; v < pos.length / 3; v++) {
      const m = transforms[bone[v * 2]],
        i = v * 3;
      for (let axis = 0; axis < 3; axis++) {
        pos[i + axis] = m.r
          .slice(axis * 3, axis * 3 + 3)
          .reduce((sum, value, c) => sum + value * rest[i + c], m.t[axis]);
        nor[i + axis] = m.r.slice(axis * 3, axis * 3 + 3).reduce((sum, value, c) => sum + value * restN[i + c], 0);
      }
    }
    g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true;
    g.computeBoundingSphere();
    g.computeBoundingBox();
  });
}

// ---- staging ----

// The showcase's light: a sun shining from `sunFrom`, a direction toward it, over a room's reflections and a sky's
// fill, each at its intensity.
const SHOWCASE_LIGHT = { sunFrom: [2, 4, 3], sun: 1.6, room: 0.8, sky: 0.6 };

// A scene lit by a light shaped as SHOWCASE_LIGHT, the showcase's own unless another is given.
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

export function setupRenderer(renderer) {
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.localClippingEnabled = true; // what a slide has stowed is cut away by its material's planes (`swing`)
  renderer.setClearColor(0x000000, 0);
}

// Point the camera at the object from the front three-quarter, or from `direction`, far enough to see all of it.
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
