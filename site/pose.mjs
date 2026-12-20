// The posing page: the doll, bare or dressed, bent at its rig's joints (rig.json, from tools/dollRig.mjs) by a pose
// file, by sliders, by two-bone IK or by a clip, its worn pieces riding the parts they are drawn in, so a wearable's fit
// can be reviewed in a pose and a pose or a clip authored by hand. A clearance probe marks where the body shows through
// a piece or a piece sinks into the body (clearance.mjs), and the skin check counts the covered body a camera sees
// (skin.mjs).
//
// The figure is a hierarchy of one three.js joint per bone, each at its bone's head, with the doll part node and the
// piece sites a bone binds attached under it; a clip frame's quaternions go straight onto the joints, which composes
// the same world transforms mobgen's core/pose.ts computes (`boneTransforms`), so the picture and the maths agree.
//
// tools/pose-sheet.mjs drives it headless through `window.posed`; opened with `?wear=a,b&pose=name` it shows that
// figure with its controls, and `window.showPose` loads a fixture by name or a pose file object into them.
/** @import { BuiltBone, BuiltRig } from '../tools/dollRig.mjs' */
/** @import { DollSite, WornSite } from '../tools/dress.mjs' */
/** @import { pressCheckClip } from '../tools/press-check.mjs' */
/** @import { wieldSequences } from '../tools/wields.mjs' */
/** @import { Vec3 } from '../tools/packages/construct/src/foundation/math.ts' */
/** @import { Findings, Mesh, Rest, RestPiece, Surface } from './clearance.mjs' */
/** @import { Clip, Frame } from './clipFrames.mjs' */
/** @import { Mover } from './heldMotion.mjs' */
/** @import { Angles, ClampReport, Quat } from './kinematics.mjs' */
/** @import { PoseFile } from './poseFile.mjs' */
/** @import { ClipSets, ShowcaseModel } from './render.mjs' */
/** @import { Drawer, LookedView } from './tile.mjs' */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { isMesh } from '../tools/fabric.mjs';
import { jointAngles, jointRotation } from '../tools/packages/mobgen/src/core/joints.ts';
import { boneTransforms } from '../tools/packages/mobgen/src/core/pose.ts';
import { clearanceProbe, coveredSurface } from './clearance.mjs';
import { clipKeys, clipPlaySeconds, decodeFrame, requirePlaySeconds, sampleClip, slerp } from './clipFrames.mjs';
import { control as controlIn } from './controls.mjs';
import { countBy } from './countBy.mjs';
import { gunMovers, heldItem } from './heldMotion.mjs';
import { add, boneOf, solveTwoBone, sub } from './kinematics.mjs';
import { viewSet } from './lookOptions.mjs';
import { valueFor } from './lookup.mjs';
import { AXES, FRONT_QUARTER, perAxis } from './modelFrame.mjs';
import {
  checkedClip,
  checkedPose,
  compilePose,
  encodeFrame,
  frameAngles,
  poseFileOf,
  rigFrame,
  soleLift,
} from './poseFile.mjs';
import {
  attributeOf,
  clipSet,
  frame as frameCamera,
  itemAt,
  loadEntry,
  makeStage,
  playable,
  registerModels,
  setupRenderer,
} from './render.mjs';
import { addCoveredSkin, skinCheck } from './skin.mjs';
import { drawEye, drawView, gridCell, groundGrid, makeDrawer, ruleAt, startTile } from './tile.mjs';

/** @typedef {ReturnType<typeof pressCheckClip> | ReturnType<typeof wieldSequences>[string]} Sequence The pose files of a clip, each key a fixture and the seconds it stands in. */
/** @typedef {Omit<BuiltRig, 'clips'> & { doll: readonly DollSite[] }} DollRigData A doll's rig as the build writes it into the page's data, with the sites of the bare doll. */
/** @typedef {DollRigData & { clips: { file: string; walkSpeed: number }; motions: readonly { id: string; file: string }[]; poses: readonly string[]; sequences: Readonly<Record<string, Sequence>> }} PlayerRig The player's rig, which carries the clips, poses and sequences the page plays. */
/** @typedef {{ worn?: readonly WornSite[] | undefined; skipped?: string | undefined }} DollWear A wearable's sites on the doll, or why the doll has none. */
/** @typedef {{ models: ReadonlyMap<string, ShowcaseModel>; rig: DollRigData; wornOf: (id: string) => DollWear }} PageData */
/** @typedef {PageData & { rig: PlayerRig }} PlayerData */
/** @typedef {DollRigData & { worn: Readonly<Record<string, readonly WornSite[]>>; skipped: Readonly<Record<string, string>> }} DollFile A doll other than the player's, as the build writes it. */
/** @typedef {{ model: string; hand: string; at: Vec3; turn: Quat; moved: Readonly<Record<string, number>> }} HeldCarry A held item in a hand: its place in the hand's axes and how far each moving part stands. */
/** @typedef {{ scene: THREE.Group; movers: readonly Mover[] }} HeldScene */
/** @typedef {ReturnType<typeof heldItem<THREE.Group>>} Held */
/**
 * What `posed` is asked.
 * @typedef {object} PoseRequest
 * @property {string | undefined} [doll] the doll of the dressing, the player's when none
 * @property {readonly string[] | undefined} [wear]
 * @property {unknown} [pose] a fixture's name, or a pose file; the doll at rest when none
 * @property {number | undefined} [size]
 * @property {string | undefined} [views]
 * @property {boolean | undefined} [probe]
 * @property {boolean | undefined} [skin]
 * @property {string | undefined} [focus] the bone to frame, and what hangs from it
 */
/** @typedef {(pose: unknown) => Promise<void>} PoseShow Loads a fixture by name or a pose file into the page's controls. */

/** @type {readonly (readonly [keyof Findings, number])[]} */
const ISSUE_COLOURS = [
  ['pokes', 0xd0301a],
  ['flush', 0xb03ab0],
  ['sinks', 0xe0901a],
];
/** @type {Quat} */
const IDENTITY_Q = [0, 0, 0, 1];
// The doll at rest, standing on the ground: the page's pose until a fixture is chosen.
/**
 * @param {Pick<DollRigData, 'id' | 'revision'>} rig
 * @returns {PoseFile}
 */
const standing = (rig) => ({ rig: { id: rig.id, revision: rig.revision }, ground: true });

/** @returns {Promise<PlayerData>} */
const ready = (async () => {
  /** @type {[{ models: ShowcaseModel[] }, PlayerRig]} */
  const [{ models }, rig] = await Promise.all([
    fetch('models.json').then((r) => r.json()),
    fetch('rig.json').then((r) => r.json()),
  ]);
  registerModels(models);
  const byId = new Map(models.map((model) => [model.id, model]));
  /** @param {string} id */
  const wornOf = (id) => ({ worn: byId.get(id)?.worn });
  return { models: byId, rig, wornOf };
})();

/**
 * @param {string} doll
 * @returns {Promise<DollFile>}
 */
const loadDollFile = (doll) =>
  fetch(`dolls/${doll}.json`).then((r) => {
    if (!r.ok) throw new Error(`no doll ${doll} in the built site`);
    return r.json();
  });

// The page's data for the doll `doll`, the player's when none is named: another doll's rig and worn sites are its own
// (site/build.mjs, dolls/), the models the tree's. A wearable the doll was not dressed in says why.
/** @type {Map<string, Promise<PageData>>} */
const dolls = new Map();
/** @param {string | undefined} doll */
function dataOf(doll) {
  if (doll === undefined) return ready;
  let data = dolls.get(doll);
  if (!data) {
    data = Promise.all([ready, loadDollFile(doll)]).then(([{ models }, { worn, skipped, ...rig }]) => ({
      models,
      rig,
      wornOf: (id) => ({ worn: worn[id], skipped: skipped[id] }),
    }));
    dolls.set(doll, data);
  }
  return data;
}

/**
 * @param {string} name
 * @returns {Promise<unknown>} a pose file, which `checkedPose` validates
 */
const loadPoseFile = (name) =>
  fetch(`poses/${name}.json`).then((r) => {
    if (!r.ok) throw new Error(`no pose fixture ${name}`);
    return r.json();
  });

// ---- the figure: sites bound to joints ----

/** @param {DollSite} site */
const siteKey = ({ model, at, mirror, turn }) =>
  `${model}@${at.map((x) => x.toFixed(4)).join(',')}${mirror ? '~' : ''}${turn ? `^${turn.map((q) => q.toFixed(4)).join(',')}` : ''}`;

// The doll's own sites, first and in the rig's site order, and the worn pieces of each wearable. A wearable's `worn`
// begins with the doll's sites (tools/dress.mjs, `wornSites`), which count once however many wearables are worn.
/**
 * @param {PageData} data
 * @param {readonly string[]} wear
 * @returns {WornSite[]}
 */
function dressedSites({ rig, wornOf }, wear) {
  /** @type {WornSite[]} */
  const sites = [...rig.doll];
  const seen = new Set(sites.map(siteKey));
  for (const id of wear) {
    const { worn, skipped } = wornOf(id);
    if (skipped) throw new Error(`${id} is not worn on ${rig.id}: ${skipped}`);
    if (!worn) throw new Error(`${id} is no wearable of the built tree`);
    for (const site of worn) {
      if (seen.has(siteKey(site))) continue;
      seen.add(siteKey(site));
      sites.push(site);
    }
  }
  return sites;
}

// The doll part node a bone moves: the node marked with the bind's part in the doll site the bind names.
/**
 * @param {BuiltBone} bone
 * @param {readonly THREE.Object3D[]} groups
 */
function boundPart(bone, groups) {
  /** @type {THREE.Object3D[]} */
  const found = [];
  itemAt(groups, bone.bind.site).traverse((node) => {
    /** @type {unknown} */
    const part = node.userData.part;
    if (part === bone.bind.part) found.push(node);
  });
  const [only] = found;
  if (only === undefined || found.length !== 1)
    throw new Error(
      `${bone.id}: ${found.length} ${bone.bind.part} nodes in doll site ${bone.bind.site}; the rig needs one`,
    );
  return only;
}

// The region a geometry's triangles are marked as, which the exporter writes into its extras.
/** @param {THREE.BufferGeometry} geometry */
const regionOf = ({ userData }) => {
  /** @type {unknown} */
  const piece = userData.piece;
  return typeof piece === 'string' ? piece : undefined;
};

// Every drawn mesh under `object` as one triangle mesh in world axes, each triangle with the region its primitive is
// marked as; what a worn piece hides (hiding.mjs) is not drawn, so it is neither probed nor counted as showing.
/**
 * @param {THREE.Object3D} object
 * @returns {Mesh}
 */
function worldMesh(object) {
  /** @type {number[]} */
  const positions = [];
  /** @type {number[]} */
  const indices = [];
  /** @type {(string | undefined)[]} */
  const pieces = [];
  const p = new THREE.Vector3();
  object.traverse((o) => {
    if (!isMesh(o) || !o.visible) return;
    const base = positions.length / 3;
    const { geometry } = o;
    const position = attributeOf(geometry, 'position');
    const { index } = geometry;
    for (let i = 0; i < position.count; i++)
      positions.push(...p.fromBufferAttribute(position, i).applyMatrix4(o.matrixWorld).toArray());
    if (index) for (let i = 0; i < index.count; i++) indices.push(base + index.getX(i));
    else for (let i = 0; i < position.count; i++) indices.push(base + i);
    const region = regionOf(geometry);
    for (let t = 0; t < (index ?? position).count / 3; t++) pieces.push(region);
  });
  return { positions, indices, pieces };
}

// The dressed doll as a jointed figure: `root` holds the joints, each named by its bone, `bones` maps a bone id to its
// joint, `pieces` lists the worn pieces with the bones they ride, `held` the items it has carried (`carry`),
// `clearance()` gives the figure's covered surface at rest and the clearance probe over it, made when first asked for,
// since a figure drawn only to be looked at needs neither, and `soles` how far what it wears stands it above the
// ground. A piece rides the bone of the part copy it is drawn in (its site's part and side); what no bone carries, such
// as a wearable placed whole, stays where the dressing put it on the figure at rest, moved with the root
// (`applyFrame`).
/** @typedef {Awaited<ReturnType<typeof buildFigure>>} PosedFigure */
/**
 * @param {PageData} data
 * @param {readonly string[]} wear
 */
export async function buildFigure(data, wear) {
  const { rig } = data;
  const sites = dressedSites(data, wear);
  const loaded = await loadEntry({ id: `posed ${rig.id} ${wear.join(',') || 'bare'}`, sites });
  const dressed = loaded.scene.clone(true);
  const groups = [...dressed.children];
  const root = new THREE.Group();
  const marks = new THREE.Group();
  root.add(dressed, marks);
  const bonesById = new Map(rig.bones.map((bone) => [bone.id, bone]));
  /** @type {Map<string, THREE.Object3D>} */
  const joints = new Map();
  for (const bone of rig.bones) {
    const joint = new THREE.Object3D();
    joint.name = bone.id;
    joint.position.fromArray(bone.parent === null ? bone.head : sub(bone.head, boneOf(bonesById, bone.parent).head));
    (bone.parent === null ? root : valueFor(joints, bone.parent, 'joint')).add(joint);
    joints.set(bone.id, joint);
  }
  root.updateMatrixWorld(true);
  /** @type {{ body: Rest['body'][number][]; pieces: RestPiece[] }} */
  const rest = { body: [], pieces: [] };
  const bound = rig.bones.map((bone) => {
    const joint = valueFor(joints, bone.id, 'joint');
    const part = boundPart(bone, groups);
    joint.attach(part);
    const pieces = sites.flatMap((site, i) =>
      site.part === bone.bind.part && site.side === bone.bind.side ? [{ site, group: itemAt(groups, i) }] : [],
    );
    for (const { group } of pieces) joint.attach(group);
    return { bone, joint, part, pieces };
  });
  root.updateMatrixWorld(true);
  for (const { bone, part, pieces } of bound) {
    const mesh = worldMesh(part);
    if (mesh.indices.length > 0) rest.body.push({ bone: bone.id, part: bone.bind.part, mesh });
    for (const { site, group } of pieces)
      rest.pieces.push({
        piece: site.model,
        bone: bone.id,
        covers: site.covers,
        ...(site.bare ? { bare: site.bare } : {}),
        mesh: worldMesh(group),
      });
  }
  const bones = new Map(bound.map((entry) => [entry.bone.id, entry]));
  /** @type {{ surface: Surface; probe: ReturnType<typeof clearanceProbe> } | undefined} */
  let clearance;
  const covered = () => {
    if (!clearance) {
      const surface = coveredSurface(rig, rest, { whole: true });
      clearance = { surface, probe: clearanceProbe(rig, rest, surface) };
    }
    return clearance;
  };
  return {
    rig,
    root,
    dressed,
    marks,
    bones,
    pieces: rest.pieces.map(({ piece, bone }) => ({ piece, bone })),
    clearance: covered,
    /** @type {Map<string, Held>} */
    held: new Map(),
    soles: soleLift(sites),
  };
}

// Poses the figure by a clip frame: a quaternion per bone about its head, the root moved by `frame.root`. What no bone
// carries follows the root's position only, not its rotation: the root bone turns its joints, and a wearable placed
// whole has no joint to turn it.
/**
 * @param {PosedFigure} figure
 * @param {Frame} frame
 */
export function applyFrame(figure, frame) {
  for (const { bone, joint } of figure.bones.values()) {
    joint.quaternion.fromArray(frame.rotations[bone.id] ?? IDENTITY_Q);
    if (bone.parent === null) joint.position.fromArray(add(bone.head, frame.root));
  }
  figure.dressed.position.fromArray(frame.root);
  figure.root.updateMatrixWorld(true);
}

// Runs the clearance probe on the figure in `frame`, marking its findings: pokes in red, flush points in purple, sinks
// in orange, drawn through whatever hides them. Seams are the garment overlapping itself, so they are not marked.
/**
 * @param {PosedFigure} figure
 * @param {Frame} frame
 */
function probe(figure, frame) {
  const found = figure.clearance().probe(boneTransforms(figure.rig.bones, decodeFrame(frame)));
  figure.marks.clear();
  for (const [kind, color] of ISSUE_COLOURS) {
    /** @type {readonly { point: Vec3 }[]} */
    const findings = found[kind];
    const points = findings.flatMap(({ point }) => point);
    if (points.length === 0) continue;
    const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    figure.marks.add(
      new THREE.Points(
        geometry,
        new THREE.PointsMaterial({ color, size: 0.012, sizeAttenuation: true, depthTest: false }),
      ),
    );
  }
  return found;
}

// ---- frames, angles and clips ----

/** @type {Angles} */
const AT_REST = [0, 0, 0];
/** @param {Pick<DollRigData, 'bones'>} rig */
const identityAngles = (rig) => Object.fromEntries(rig.bones.map((bone) => [bone.id, AT_REST]));
// The angles of bone `id`, which `angles` holds one for every bone of the rig.
/**
 * @param {Readonly<Record<string, Angles>>} angles
 * @param {string} id
 */
const angleOf = (angles, id) => {
  const held = angles[id];
  if (!held) throw new Error(`pose: no angles for bone ${id}`);
  return held;
};
/** @param {readonly number[]} angles */
const bent = (angles) => angles.some((a) => Math.abs(a) > 1e-9);
/**
 * @param {number} x
 * @param {number} places
 */
const round = (x, places) => Math.round(x * 10 ** places) / 10 ** places;

// A clip frame from a root and the angles of every bone, leaving out the bones at rest.
/**
 * @param {DollRigData} rig
 * @param {{ root: Vec3; angles: Readonly<Record<string, Angles>> }} state
 * @returns {Frame}
 */
const frameOf = (rig, { root, angles }) =>
  encodeFrame({
    root,
    rotations: Object.fromEntries(
      rig.bones
        .filter((bone) => bent(angleOf(angles, bone.id)))
        .map((bone) => [bone.id, jointRotation(bone, angleOf(angles, bone.id))]),
    ),
  });
/**
 * @param {DollRigData} rig
 * @param {Frame} frame
 */
const anglesOf = (rig, frame) => ({ ...identityAngles(rig), ...frameAngles(rig, frame) });

// A pose file of the frame, rounded for a person to read and edit.
/**
 * @param {DollRigData} rig
 * @param {Frame} frame
 */
const readablePose = (rig, frame) => {
  const { angles, root, ...file } = poseFileOf(rig, frame);
  return {
    ...file,
    angles: Object.fromEntries(
      Object.entries(angles)
        .filter(([, a]) => bent(a))
        .map(([id, a]) => [id, a.map((x) => round(x, 2))]),
    ),
    ...(bent(root) ? { root: root.map((x) => round(x, 4)) } : {}),
  };
};

/** @typedef {Pick<Clip, 'keyPhases' | 'easing'>} Timing A clip's own key timing. */
// A clip of the rig's frames, its span stated the way its loop needs, timed by `timing` (`keyPhases` and `easing`) if given.
/**
 * @param {readonly Frame[]} frames
 * @param {boolean} loop
 * @param {number} seconds
 * @param {Timing} timing
 * @returns {Clip & { kind: 'pose' }}
 */
const authoredClip = (frames, loop, seconds, timing) => ({
  kind: 'pose',
  loop,
  ...(loop ? { periodSimSeconds: seconds } : { durationSimSeconds: seconds }),
  ...timing,
  frames,
});
// A clip's own key timing, kept apart from its span, so the span can be changed and the timing scales with it.
/**
 * @param {Timing} clip
 * @returns {Timing}
 */
const timingOf = ({ keyPhases, easing }) => ({ ...(keyPhases ? { keyPhases } : {}), ...(easing ? { easing } : {}) });

// ---- headless: a tile of the posed figure ----

/** @type {Drawer | undefined} */
let drawer;
// The one drawer, made when the first tile asks for it.
const drawerOf = () => {
  drawer ??= makeDrawer();
  return drawer;
};

// Four views of the figure, `size` pixels each, as a PNG data URL. A close-up frames on `framed`, a part of the figure,
// and draws only `shown`, that part and what it holds, so the rest of the figure does not stand between it and the camera.
/**
 * @param {THREE.Object3D} obj
 * @param {number} size
 * @param {string} views
 * @param {{ framed?: THREE.Object3D; shown?: readonly THREE.Object3D[] }} [close]
 */
function drawTile(obj, size, views, { framed = obj, shown = [obj] } = {}) {
  const drawing = drawerOf();
  /** @type {LookedView[]} */
  const directions = viewSet(views).map(([name, direction]) => [name, new THREE.Vector3(...direction)]);
  const whole = framed === obj;
  // A figure off the ground, as a frame of a clip in the air is, is framed down to the ground and the grid drawn there,
  // so it reads as in the air rather than as stood on the grid.
  const figure = new THREE.Box3().setFromObject(obj);
  const box = whole ? figure.clone().expandByPoint(new THREE.Vector3(figure.min.x, 0, figure.min.z)) : figure;
  const grid = whole
    ? groundGrid(box, gridCell(Math.max(...box.getSize(new THREE.Vector3()).toArray())))
    : new THREE.Group();
  const aimed = box.min.y < figure.min.y ? spanning(box) : framed;
  const { tile, g } = startTile(size, 2, 2);
  /** @type {Set<THREE.Object3D>} */
  const kept = new Set();
  for (const part of shown) part.traverse((o) => kept.add(o));
  /** @type {THREE.Object3D[]} */
  const hidden = [];
  obj.traverse((o) => {
    if (isMesh(o) && !kept.has(o)) {
      o.visible = false;
      hidden.push(o);
    }
  });
  drawing.stage.add(obj);
  directions.forEach((view, i) => {
    drawView(drawing, g, aimed, grid, view, (i % 2) * size, Math.floor(i / 2) * size, size);
  });
  drawing.stage.remove(obj);
  for (const o of hidden) o.visible = true;
  ruleAt(g, { x: size }, tile.height);
  ruleAt(g, { y: size }, tile.width);
  return tile.toDataURL('image/png');
}

/**
 * An unseen box filling `box`, for a camera to frame.
 * @param {THREE.Box3} box
 */
function spanning(box) {
  const size = box.getSize(new THREE.Vector3());
  const span = new THREE.Mesh(new THREE.BoxGeometry(size.x, size.y, size.z));
  box.getCenter(span.position);
  span.updateMatrixWorld();
  return span;
}

// The figure's eyes, the rig's `eye` from the head's joint, where the poses aim the look from, looking the way the head
// faces; the head is not drawn from there, as the camera stands inside it.
/** @param {PosedFigure} figure */
function eyesOf(figure) {
  const { eye: seat } = figure.rig;
  if (seat?.bone !== 'head')
    throw new Error(
      `rig: an eye view reads an eye on a bone named head, and this figure's eye is ${seat ? `on ${seat.bone}` : 'missing'}`,
    );
  const { joint } = valueFor(figure.bones, 'head', 'bone');
  const eye = joint.localToWorld(new THREE.Vector3(...seat.at));
  const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(joint.getWorldQuaternion(new THREE.Quaternion()));
  return { eye, forward, head: joint };
}

// Two views of the figure, `size` pixels each: from its own eyes, as a player sees what the hands do, beside the front
// three-quarter that shows where it stands.
/**
 * @param {THREE.Object3D} obj
 * @param {number} size
 * @param {PosedFigure} figure
 */
function drawEyeTile(obj, size, figure) {
  const drawing = drawerOf();
  const { eye, forward, head } = eyesOf(figure);
  const box = new THREE.Box3().setFromObject(obj);
  const grid = groundGrid(box, gridCell(Math.max(...box.getSize(new THREE.Vector3()).toArray())));
  const { tile, g } = startTile(size, 2, 1);
  /** @type {THREE.Object3D[]} */
  const hidden = [];
  head.traverse((o) => {
    if (isMesh(o)) {
      o.visible = false;
      hidden.push(o);
    }
  });
  drawing.stage.add(obj, grid);
  drawEye(drawing, g, 'eyes', eye, forward, 0, 0, size);
  for (const o of hidden) o.visible = true;
  drawView(drawing, g, obj, grid, ['front ¾', new THREE.Vector3(...FRONT_QUARTER)], size, 0, size);
  drawing.stage.remove(obj, grid);
  ruleAt(g, { x: size }, tile.height);
  return tile.toDataURL('image/png');
}

// Each held model's scene, loaded once at the origin, with the parts its sidecar moves.
/** @type {Map<string, Promise<HeldScene>>} */
const heldScenes = new Map();
/** @param {string} model */
function heldScene(model) {
  let scene = heldScenes.get(model);
  if (!scene) {
    scene = Promise.all([ready, loadEntry({ id: `held ${model}`, sites: [{ model, at: [0, 0, 0] }] })]).then(
      ([{ models }, loaded]) => ({
        scene: loaded.scene,
        movers: gunMovers(valueFor(models, model, 'model')),
      }),
    );
    heldScenes.set(model, scene);
  }
  return scene;
}

// The mesh a grip closes on: the model with its parts moved as the pose file says, in the model's own axes.
/**
 * @param {string} model
 * @param {Readonly<Record<string, number>> | undefined} moved
 */
async function heldMesh(model, moved) {
  const { obj, move } = heldItem(await heldScene(model), model);
  move(moved);
  obj.updateMatrixWorld(true);
  return worldMesh(obj);
}

/**
 * Puts the carried items in the figure's hands, taking out what is not carried. A carry is `{ model, hand, at, turn,
 * moved }`: the item under the joint of `hand`, at `at` and turned by the quaternion `turn` in that joint's axes, its
 * parts moved by `moved`. Each model is carried once, so the figure keeps one copy of it.
 * @param {PosedFigure} figure
 * @param {readonly HeldCarry[]} carries
 */
async function carry(figure, carries) {
  for (const { model } of carries)
    if (!figure.held.has(model)) figure.held.set(model, heldItem(await heldScene(model), model));
  carryLoaded(figure, carries);
}
// `carry`, for items the figure has carried before, at once, so a playing clip moves them on the frame it draws.
/**
 * @param {PosedFigure} figure
 * @param {readonly HeldCarry[]} carries
 */
function carryLoaded(figure, carries) {
  const kept = new Set(carries.map(({ model }) => model));
  for (const [model, { obj }] of figure.held) if (!kept.has(model)) obj.removeFromParent();
  for (const { model, hand, at, turn, moved } of carries) {
    const { obj, move } = valueFor(figure.held, model, 'held model');
    valueFor(figure.bones, hand, 'bone').joint.add(obj);
    obj.position.fromArray(at);
    obj.quaternion.fromArray(turn);
    move(moved);
  }
}

// The carries between `a` and `b` at the weight `w` of `b`: the place in the hand and the parts' shares blended when both
// carry the same models in the same hands; otherwise the nearer one, as a change of grip has no way between.
/**
 * @param {readonly HeldCarry[]} a
 * @param {readonly HeldCarry[]} b
 * @param {number} w
 */
function blendCarries(a, b, w) {
  const same =
    a.length === b.length &&
    a.every((c, k) => {
      const d = itemAt(b, k);
      return c.model === d.model && c.hand === d.hand;
    });
  if (!same) return w < 0.5 ? a : b;
  /**
   * @param {number} x
   * @param {number} y
   */
  const lerp = (x, y) => x + (y - x) * w;
  return a.map((c, k) => {
    const d = itemAt(b, k);
    const parts = new Set([...Object.keys(c.moved), ...Object.keys(d.moved)]);
    return {
      model: c.model,
      hand: c.hand,
      at: perAxis((axis) => lerp(c.at[axis], d.at[axis])),
      turn: slerp(c.turn, d.turn, w),
      moved: Object.fromEntries([...parts].map((part) => [part, lerp(c.moved[part] ?? 0, d.moved[part] ?? 0)])),
    };
  });
}

/**
 * Poses the figure by a pose file and puts what it holds in its hands: the grips close on the held items' meshes, and
 * each item is carried by the first hand holding it, so a later frame (a slider, a clip, a ground lift) moves it with
 * that hand. Gives the compile result and the carries.
 * @param {PosedFigure} figure
 * @param {DollRigData} rig
 * @param {unknown} written a pose file, which `checkedPose` validates
 */
async function holdPose(figure, rig, written) {
  const file = checkedPose(rig, written);
  const models = [...new Set(Object.values(file.hold ?? {}).map(({ model }) => model))];
  /** @type {Map<string, Mesh>} */
  const meshes = new Map(
    await Promise.all(
      models.map(
        /** @returns {Promise<[string, Mesh]>} */
        async (model) => [model, await heldMesh(model, file.moved?.[model])],
      ),
    ),
  );
  const compiled = compilePose(rig, file, {
    meshOf: (model) => valueFor(meshes, model, 'held mesh'),
    soles: figure.soles,
  });
  applyFrame(figure, compiled.frame);
  figure.root.updateMatrixWorld(true);
  /** @type {Map<string, { hand: string; item: (typeof compiled.held)[string] }>} */
  const firstHands = new Map();
  for (const [hand, item] of Object.entries(compiled.held))
    if (!firstHands.has(item.model)) firstHands.set(item.model, { hand, item });
  /** @type {HeldCarry[]} */
  const carries = [...firstHands.values()].map(({ hand, item: { model, r, t } }) => {
    const inRoot = new THREE.Matrix4().set(
      r[0],
      r[1],
      r[2],
      t[0],
      r[3],
      r[4],
      r[5],
      t[1],
      r[6],
      r[7],
      r[8],
      t[2],
      0,
      0,
      0,
      1,
    );
    const { joint } = valueFor(figure.bones, hand, 'bone');
    const inHand = joint.matrixWorld.clone().invert().multiply(figure.root.matrixWorld).multiply(inRoot);
    const at = new THREE.Vector3(),
      turn = new THREE.Quaternion();
    inHand.decompose(at, turn, new THREE.Vector3());
    return { model, hand, at: at.toArray(), turn: turn.toArray(), moved: file.moved?.[model] ?? {} };
  });
  await carry(figure, carries);
  return { ...compiled, carries };
}

// The figure the last call drew, kept for the next while it asks for the same wear, so a sweep through poses builds
// the figure and its probe once.
/** @type {{ key: string; figure: PosedFigure } | undefined} */
let kept;
/**
 * @param {PageData} data
 * @param {readonly string[]} wear
 * @param {boolean} skin
 */
async function keptFigure(data, wear, skin) {
  const key = JSON.stringify({ doll: data.rig.id, wear, skin });
  if (kept?.key === key) return kept.figure;
  const figure = await buildFigure(data, wear);
  if (skin) addCoveredSkin(figure, figure.clearance().surface);
  kept = { key, figure };
  return figure;
}

// The doll wearing `wear`, posed by the fixture `pose` names or the pose file object it is, holding what the pose holds,
// drawn as a tile framed on the whole figure or on the bone `focus` and what hangs from it, or from its own eyes when
// `views` is `eye`, with the pieces that ride its bones, the compile report, the clearance probe's findings and the
// skin check when asked, and the frame the pose compiled to.
/** @param {PoseRequest} [request] */
export async function posed({
  doll,
  wear = [],
  pose,
  size = 384,
  views = 'review',
  probe: probing = false,
  skin = false,
  focus,
} = {}) {
  const data = await dataOf(doll);
  const figure = await keptFigure(data, wear, skin);
  const file = typeof pose === 'string' ? await loadPoseFile(pose) : (pose ?? standing(data.rig));
  const { frame, report, carries } = await holdPose(figure, data.rig, file);
  const found = probing ? probe(figure, frame) : null;
  const framed = focus === undefined ? figure.root : figure.bones.get(focus)?.joint;
  if (!framed) throw new Error(`focus: the rig has no bone ${focus}`);
  const closeUp =
    focus === undefined
      ? {}
      : {
          framed,
          shown: [framed, figure.marks, ...carries.map(({ model }) => valueFor(figure.held, model, 'held model').obj)],
        };
  const png = views === 'eye' ? drawEyeTile(figure.root, size, figure) : drawTile(figure.root, size, views, closeUp);
  // The marks would draw over the skin check's masks.
  figure.marks.clear();
  const skinFound = skin ? skinCheck(figure.root, size, views) : null;
  // The figure is kept for the next call, which holds what its own pose holds.
  carryLoaded(figure, []);
  return { png, pieces: figure.pieces, report, clearance: found, skin: skinFound, frame };
}

window.posed = posed;

// ---- the page ----

// The element of the page with `id`, which the page's own markup (pose.html) holds, as the kind its tag makes it.
/**
 * @template {HTMLElement} Kind
 * @param {string} id
 * @param {abstract new () => Kind} kind
 * @returns {Kind}
 */
const control = (id, kind) => controlIn(document, 'pose', id, kind);
/** @param {string} id */
const $ = (id) => control(id, HTMLElement);
/** @param {string} id */
const input = (id) => control(id, HTMLInputElement);
/** @param {string} id */
const select = (id) => control(id, HTMLSelectElement);
/** @param {string} id */
const button = (id) => control(id, HTMLButtonElement);
/** @typedef {readonly [string, string, string]} Fields The ids of three number inputs, one for each axis. */
/**
 * @param {Fields} ids
 * @returns {Vec3}
 */
const numbers = (ids) => perAxis((axis) => Number(input(ids[axis]).value));
/**
 * @param {Fields} ids
 * @param {Vec3} values
 */
const setNumbers = (ids, values) => {
  for (const axis of AXES) input(ids[axis]).value = String(round(values[axis], 4));
};
/** @param {number} x */
const format = (x) => (Math.abs(x) < 0.05 ? '0' : x.toFixed(1));
/** @param {{ clamped: ClampReport; residuals: Readonly<Record<string, number>> }} report */
const describe = ({ clamped, residuals }) =>
  [
    clamped.length === 0
      ? 'no limits held'
      : `held: ${clamped.map(({ bone, asked, held }) => `${bone} ${asked.map(format).join('/')} -> ${held.map(format).join('/')}`).join('; ')}`,
    ...Object.entries(residuals).map(([id, left]) => `${id} reach residual ${(left * 1000).toFixed(1)} mm`),
  ].join('\n');

/**
 * @param {string} name
 * @param {unknown} object
 */
function download(name, object) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(object, null, 1)], { type: 'application/json' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  a.click();
  URL.revokeObjectURL(url);
}

// The viewport: the figure on the stage over a ground grid, orbited by the mouse.
/** @param {HTMLElement} main */
function viewport(main) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  setupRenderer(renderer);
  renderer.setPixelRatio(devicePixelRatio);
  main.append(renderer.domElement);
  const stage = makeStage(renderer);
  const camera = new THREE.PerspectiveCamera(30, 1, 0.01, 100);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  const fit = () => {
    renderer.setSize(main.clientWidth, main.clientHeight, false);
    camera.aspect = main.clientWidth / main.clientHeight;
    camera.updateProjectionMatrix();
  };
  new ResizeObserver(fit).observe(main);
  fit();
  const shown = new THREE.Group();
  stage.add(shown);
  const render = () => renderer.render(stage, camera);
  const tick = () => {
    controls.update();
    render();
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  return {
    // Grids and frames the object where it stands now; called when a pose is loaded, not as sliders move, so an orbit
    // the reviewer has chosen survives their edits.
    /** @param {THREE.Object3D} obj */
    show(obj) {
      shown.clear();
      const box = new THREE.Box3().setFromObject(obj);
      shown.add(obj, groundGrid(box, gridCell(Math.max(...box.getSize(new THREE.Vector3()).toArray()))));
      frameCamera(camera, obj, controls.target, new THREE.Vector3(...FRONT_QUARTER));
      controls.update();
      render();
    },
    render,
  };
}

// A collapsible group of three sliders per bone, bounded by its limits; `onChange(id, angles)` fires as one moves.
/**
 * @param {HTMLElement} container
 * @param {DollRigData} rig
 * @param {(id: string, angles: Angles) => void} onChange
 */
function bonePanel(container, rig, onChange) {
  /** @type {Map<string, { fields: readonly [Field, Field, Field]; shown: HTMLElement }>} */
  const rows = new Map();
  for (const bone of rig.bones) {
    const details = document.createElement('details');
    details.className = 'bone';
    const summary = document.createElement('summary');
    const shown = document.createElement('span');
    shown.className = 'angles';
    summary.append(bone.id, shown);
    details.append(summary);
    /** @param {'flex' | 'twist' | 'abduct'} axis */
    const field = (axis) => {
      const [min, max] = bone.limits[axis];
      const label = document.createElement('label');
      const slider = Object.assign(document.createElement('input'), {
        type: 'range',
        min: String(min),
        max: String(max),
        step: '0.5',
        value: '0',
        disabled: min === max,
      });
      const output = document.createElement('output');
      label.append(axis, slider, output);
      details.append(label);
      slider.addEventListener('input', () => onChange(bone.id, angles()));
      return { slider, output };
    };
    const fields = /** @type {const} */ ([field('flex'), field('twist'), field('abduct')]);
    /** @returns {Angles} */
    const angles = () => [
      Number(fields[0].slider.value),
      Number(fields[1].slider.value),
      Number(fields[2].slider.value),
    ];
    container.append(details);
    rows.set(bone.id, { fields, shown });
  }
  return {
    /** @param {Readonly<Record<string, Angles>>} angles */
    set(angles) {
      for (const [id, { fields, shown }] of rows) {
        const own = angleOf(angles, id);
        for (const axis of AXES) {
          const { slider, output } = fields[axis];
          slider.value = String(own[axis]);
          output.value = format(own[axis]);
        }
        shown.textContent = own.map(format).join(' / ');
      }
    },
  };
}
/** @typedef {{ slider: HTMLInputElement; output: HTMLOutputElement }} Field One axis of a bone's sliders. */

// Reports what a control was refused, and rethrows so a headless caller sees it fail.
/**
 * @template {readonly unknown[]} Args
 * @template Result
 * @param {string} id
 * @param {(...args: Args) => Promise<Result>} run
 * @returns {(...args: Args) => Promise<Result>}
 */
function shownError(id, run) {
  return async (...args) => {
    try {
      $(id).className = '';
      return await run(...args);
    } catch (error) {
      $(id).className = 'error';
      $(id).textContent = error instanceof Error ? error.message : String(error);
      throw error;
    }
  };
}

/**
 * @param {PlayerData} data
 * @param {URLSearchParams} query
 */
async function startPage(data, query) {
  const { rig } = data;
  const byId = new Map(rig.bones.map((bone) => [bone.id, bone]));
  const wear = query.get('wear')?.split(',').filter(Boolean) ?? [];
  /** @type {{ root: Vec3; angles: Readonly<Record<string, Angles>>; carries: readonly HeldCarry[] }} */
  const state = { root: [0, 0, 0], angles: identityAngles(rig), carries: [] };
  const view = viewport($('view'));
  const target = new THREE.Mesh(
    new THREE.SphereGeometry(0.015),
    new THREE.MeshBasicMaterial({ color: 0xb5532c, depthTest: false }),
  );
  target.visible = false;
  input('wear').value = wear.join(',');
  $('report').textContent = 'loading the figure';
  const figure = await buildFigure(data, wear);
  figure.root.add(target);

  /** @type {Fields} */
  const ROOT = ['root-x', 'root-y', 'root-z'];
  /** @type {Fields} */
  const TARGET = ['ik-tx', 'ik-ty', 'ik-tz'];
  /** @type {Fields} */
  const POLE = ['ik-px', 'ik-py', 'ik-pz'];
  const bones = bonePanel($('bones'), rig, (id, angles) => {
    state.angles = { ...state.angles, [id]: angles };
    refresh();
  });
  // The pose on screen follows the root and angles; the probe reruns when it is on.
  const refresh = () => {
    const frame = frameOf(rig, state);
    applyFrame(figure, frame);
    bones.set(state.angles);
    setNumbers(ROOT, state.root);
    if (input('probe').checked) {
      const { pokes, flush, sinks, seams } = probe(figure, frame);
      $('probe-report').textContent = [
        `${pokes.length} poke, ${flush.length} flush, ${sinks.length} sink, ${seams.length} seam`,
        pokes.length ? `pokes: ${countBy(pokes, 'bone')}` : '',
        flush.length ? `flush: ${countBy(flush, 'bone')}` : '',
        sinks.length ? `sinks: ${countBy(sinks, 'piece')}` : '',
      ]
        .filter(Boolean)
        .join('\n');
    } else {
      figure.marks.clear();
      $('probe-report').textContent = '';
    }
    view.render();
  };
  /** @param {Frame} frame */
  const take = (frame) => {
    state.root = [...frame.root];
    state.angles = anglesOf(rig, frame);
    refresh();
  };
  // A fixture by name or a pose file object, compiled and taken on with what it holds in place of what the last one held,
  // its report shown and the view framed on it.
  /** @type {PoseShow} */
  const show = shownError('report', async (pose) => {
    const file = typeof pose === 'string' ? await loadPoseFile(pose) : pose;
    const { frame, report, carries } = await holdPose(figure, rig, file);
    state.carries = carries;
    take(frame);
    view.show(figure.root);
    $('report').textContent = describe(report);
  });

  // Figure
  $('load').addEventListener('click', () => {
    const next = new URLSearchParams({ wear: input('wear').value.replace(/\s/g, '') });
    if (select('fixture').value) next.set('pose', select('fixture').value);
    location.search = next.toString();
  });
  select('fixture').append(new Option('(rest)', ''), ...rig.poses.map((name) => new Option(name, name)));
  select('fixture').addEventListener('change', () => show(select('fixture').value || standing(rig)));
  for (const id of ROOT)
    input(id).addEventListener('change', () => {
      state.root = numbers(ROOT);
      refresh();
    });
  $('ground').addEventListener('click', () => {
    const { frame } = compilePose(
      rig,
      { ...poseFileOf(rig, frameOf(rig, state)), root: [state.root[0], 0, state.root[2]], ground: true },
      { soles: figure.soles },
    );
    state.root = frame.root;
    refresh();
  });
  input('pose-open').addEventListener(
    'change',
    shownError('report', async () => {
      const file = input('pose-open').files?.item(0);
      if (!file) return;
      /** @type {unknown} */
      const written = JSON.parse(await file.text());
      await show(written);
    }),
  );

  // Reach: two-bone IK places a reach bone's joint by turning the two bones above it.
  const ends = new Map(rig.bones.flatMap((bone) => (bone.reach ? [[bone.id, { bone, reach: bone.reach }]] : [])));
  select('ik-end').append(...[...ends.keys()].map((id) => new Option(id, id)));
  const aimAtEnd = () => {
    const { bone, reach } = valueFor(ends, select('ik-end').value, 'reach bone');
    setNumbers(TARGET, valueFor(figure.bones, bone.id, 'bone').joint.getWorldPosition(new THREE.Vector3()).toArray());
    setNumbers(POLE, reach.pole);
    target.position.fromArray(numbers(TARGET));
    target.visible = true;
    view.render();
  };
  select('ik-end').addEventListener('change', aimAtEnd);
  for (const id of TARGET)
    input(id).addEventListener('input', () => {
      target.position.fromArray(numbers(TARGET));
      target.visible = true;
    });
  $('ik-solve').addEventListener('click', () => {
    const { bone, reach } = valueFor(ends, select('ik-end').value, 'reach bone');
    /** @type {ClampReport} */
    const clamped = [];
    const { pose: solved, residual } = solveTwoBone(
      rig,
      decodeFrame(frameOf(rig, state)),
      reach.chain,
      numbers(TARGET),
      numbers(POLE),
      clamped,
    );
    for (const id of reach.chain) {
      const rotation = solved.rotations[id];
      if (!rotation) throw new Error(`the reach of ${bone.id} left no rotation for ${id}`);
      state.angles = { ...state.angles, [id]: jointAngles(boneOf(byId, id), rotation) };
    }
    refresh();
    $('ik-report').textContent = describe({ clamped, residuals: { [bone.id]: residual } });
  });

  // Clip: frames collected here, a sequence of fixtures, a clip file opened, one of the clip actor's clips or one baked
  // for the doll (the rig's `motions`), scrubbed and played. Collected frames and a sequence's keep what the hands carry
  // at each frame (`carries`, one per frame), so a held item's place in the hand and its moving parts follow the clip;
  // the others leave the hands as they are. A timed clip's Seconds scales its timing; an added frame leaves the frames
  // evenly spaced, as it has no time of its own. The page has no Sim clock, so Sim seconds play one to one on Real time.
  /** @type {{ frames: readonly Frame[]; carries: readonly (readonly HeldCarry[])[] | null; timing: Timing; phase: number; playing: boolean; actor: Clip | null }} */
  const clip = { frames: [], carries: [], timing: {}, phase: 0, playing: false, actor: null };
  /** @param {Clip} playing */
  const playSeconds = (playing) =>
    requirePlaySeconds(playing, rig.clips.walkSpeed, `clip ${select('clip-source').value}`);
  const span = () => (clip.actor ? playSeconds(clip.actor) : Number(input('clip-seconds').value));
  const current = () => clip.actor ?? authoredClip(clip.frames, input('clip-loop').checked, span(), clip.timing);
  /** @param {number} phase */
  const seek = (phase) => {
    clip.phase = phase;
    input('clip-scrub').value = String(phase);
    const playing = current();
    // A loop's cursor is its phase, a finite clip's its seconds.
    const cursor = playing.loop ? phase : phase * span();
    if (clip.carries) {
      const { i, j, w } = clipKeys(playing, cursor);
      state.carries = blendCarries(itemAt(clip.carries, i), itemAt(clip.carries, j), w);
      carryLoaded(figure, state.carries);
    }
    take(sampleClip(playing, cursor));
  };
  /**
   * @param {readonly Frame[]} frames
   * @param {{ actor?: Clip | null; carries?: readonly (readonly HeldCarry[])[] | null; timing?: Timing; loop?: boolean; seconds?: number }} [options]
   */
  const setClip = (
    frames,
    { actor = null, carries = null, timing = {}, loop = false, seconds = Number(input('clip-seconds').value) } = {},
  ) => {
    clip.frames = frames;
    clip.carries = carries;
    clip.timing = timing;
    clip.actor = actor;
    input('clip-loop').checked = loop;
    input('clip-seconds').value = String(round(seconds, 3));
    $('clip-count').textContent = `${frames.length} frame${frames.length === 1 ? '' : 's'}`;
    input('clip-scrub').disabled = button('clip-play').disabled = frames.length < 2;
  };
  const stop = () => {
    clip.playing = false;
    $('clip-play').textContent = 'Play';
  };
  const play = () => {
    let last = performance.now();
    /** @type {FrameRequestCallback} */
    const step = (now) => {
      if (!clip.playing) return;
      const next = clip.phase + (now - last) / 1000 / span();
      last = now;
      const loop = current().loop;
      seek(loop ? next % 1 : Math.min(next, 1));
      if (!loop && next >= 1) stop();
      else requestAnimationFrame(step);
    };
    clip.playing = true;
    $('clip-play').textContent = 'Pause';
    if (!current().loop && clip.phase >= 1) clip.phase = 0;
    requestAnimationFrame(step);
  };
  $('clip-play').addEventListener('click', () => (clip.playing ? stop() : play()));
  // A frame added to an opened clip file carries nothing, as the file's frames do not say what the hands held.
  $('clip-add').addEventListener('click', () => {
    const frames = clip.actor ? [] : clip.frames;
    const carries = clip.actor ? [] : clip.carries;
    setClip([...frames, frameOf(rig, state)], { carries: carries && [...carries, state.carries] });
    select('clip-source').value = '';
  });
  $('clip-clear').addEventListener('click', () => {
    stop();
    setClip([], { carries: [] });
    select('clip-source').value = '';
  });
  input('clip-scrub').addEventListener('input', () => seek(Number(input('clip-scrub').value)));
  // An actor clip retimed is collected frames; a sequence retimed keeps its carries and its timing, scaled.
  const retimed = () => {
    if (clip.actor) [clip.carries, clip.timing] = [null, {}];
    clip.actor = null;
    select('clip-source').value = '';
  };
  input('clip-seconds').addEventListener('change', retimed);
  input('clip-loop').addEventListener('change', retimed);
  // The clip actor's clips (the rig's `clips`), each frame folded onto the doll's bones.
  /** @type {ClipSets} */
  const actorFile = await fetch(`built/${rig.clips.file}`).then((r) => r.json());
  const actorClips = clipSet(actorFile);
  if (!actorClips) throw new Error(`pose page: built/${rig.clips.file} holds no clips`);
  /** @type {Map<string, Clip>} */
  const named = new Map(
    Object.entries(actorClips).flatMap(([name, c]) => (playable(c) && c.frames.length > 1 ? [[name, c]] : [])),
  );
  const sequences = new Map(
    Object.entries(rig.sequences).map(([name, sequence]) => [`sequence ${name}`, { name, ...sequence }]),
  );
  // The doll's baked clips stand it barefoot, so the page stands them on what it wears; an idle's live motion is left out.
  /** @type {Map<string, { id: string; name: string; clip: Clip }>} */
  const baked = new Map(
    (
      await Promise.all(
        rig.motions.map(
          /** @returns {Promise<[string, { id: string; name: string; clip: Clip }][]>} */
          async ({ id, file }) => {
            /** @type {{ clips: Readonly<Record<string, unknown>> }} */
            const { clips } = await fetch(`built/${file}`).then((r) => r.json());
            return Object.entries(clips).flatMap(([name, c]) =>
              playable(c) ? [[`motion ${id} ${name}`, { id, name, clip: c }]] : [],
            );
          },
        ),
      )
    ).flat(),
  );
  $('clip-source').append(
    new Option('(authored)', ''),
    ...[...sequences].map(([value, { name }]) => new Option(name, value)),
    ...[...named.keys()].map((name) => new Option(name, name)),
    ...[...baked].map(([value, { id, name }]) => new Option(`${name} (${id})`, value)),
  );
  // A sequence's frames and carries, each key's fixture posed with what it holds, at the key's own time.
  /** @param {Sequence} sequence */
  const playSequence = async ({ keys, easing }) => {
    /** @type {Map<string, Awaited<ReturnType<typeof holdPose>>>} */
    const posed = new Map();
    for (const { fixture } of keys)
      if (!posed.has(fixture)) posed.set(fixture, await holdPose(figure, rig, await loadPoseFile(fixture)));
    const first = itemAt(keys, 0);
    const last = itemAt(keys, keys.length - 1);
    const seconds = last.at;
    setClip(
      keys.map(({ fixture }) => valueFor(posed, fixture, 'posed fixture').frame),
      {
        carries: keys.map(({ fixture }) => valueFor(posed, fixture, 'posed fixture').carries),
        timing: timingOf({ keyPhases: keys.map(({ at }) => at / seconds), easing }),
        seconds,
      },
    );
    seek(0);
    $('clip-report').textContent = `${posed.size} key frames from ${first.fixture} to ${last.fixture}`;
  };
  select('clip-source').addEventListener(
    'change',
    shownError('clip-report', async () => {
      stop();
      $('clip-report').textContent = '';
      const value = select('clip-source').value;
      const sequence = sequences.get(value);
      if (sequence) return playSequence(sequence);
      /**
       * @param {Frame} frame
       * @returns {Frame}
       */
      const lifted = ({ root: [x, y, z], rotations }) => ({ root: [x, y + figure.soles, z], rotations });
      const bakedClip = baked.get(value);
      const chosen = bakedClip ? bakedClip.clip : named.get(value);
      if (!chosen) return setClip([], { carries: [] });
      const frames = chosen.frames.map((frame) => (bakedClip ? lifted(frame) : rigFrame(rig, frame, figure.soles)));
      const actor = { ...chosen, frames };
      setClip(actor.frames, { actor, loop: Boolean(actor.loop), seconds: playSeconds(actor) });
      seek(0);
    }),
  );
  input('clip-open').addEventListener(
    'change',
    shownError('clip-report', async () => {
      const file = input('clip-open').files?.item(0);
      if (!file) return;
      /** @type {unknown} */
      const written = JSON.parse(await file.text());
      const opened = checkedClip(rig, written);
      stop();
      select('clip-source').value = '';
      setClip(opened.frames, {
        timing: timingOf(opened),
        loop: Boolean(opened.loop),
        seconds: clipPlaySeconds(opened, rig.clips.walkSpeed) || Number(input('clip-seconds').value),
      });
      seek(0);
      $('clip-report').textContent = `opened ${file.name}`;
    }),
  );
  $('download-clip').addEventListener('click', () => download('clip.json', current()));
  $('download-frame').addEventListener('click', () => download('frame.json', frameOf(rig, state)));
  $('download-pose').addEventListener('click', () => download('pose.json', readablePose(rig, frameOf(rig, state))));
  input('probe').addEventListener('change', refresh);

  setClip([], { carries: [] });
  const fixture = query.get('pose');
  if (fixture) select('fixture').value = fixture;
  await show(fixture ?? standing(rig));
  aimAtEnd();
  window.showPose = show;
}

void startPage(await ready, new URLSearchParams(location.search));
