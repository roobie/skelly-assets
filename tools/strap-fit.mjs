// Check that each band-fitted gear model's strap hugs the built player bust's head where the game wears it
// (models/head-band.libsonnet, `worn`). The strap is the bust's ring of hair grown by one of the strap's voxels, the
// least gap a strap on its own lattice can leave without touching the hair; where the ring steps, its inner face can
// stand off a corner of the hair by that voxel's diagonal and no further. So every sample of the strap's inner face
// must lie outside the head and within that diagonal of it, which fails the build where a head measure, the head's
// grain or a worn height moves the drawn hair out from under the strap. The game reads the strap by its anchors, not its
// faces, so they are held to the game's own test as well (`anchorFindings`): https://github.com/roobie/skelly,
// `packages/deadvox/test/playerFigure.test.ts`, `expectSnugStrap`.
/** @import { Vec3 } from './packages/construct/src/foundation/math.ts' */
/** @import { Mesh } from '../site/clearance.mjs' */
/** @import { FigureModel } from './dress.mjs' */
/** @import { ManifestModel } from './manifest.mjs' */
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { COINCIDENT, meshProbe, STEP, sampledSurface } from '../site/clearance.mjs';
import { modelMeshes, pointAt } from './dress.mjs';
import { glbJson } from './glb.mjs';
import { evaluateJsonnet } from './jsonnet/index.mjs';
import { thingEntryFile } from './layout.mjs';
import { perAxis } from './packages/construct/src/foundation/math.ts';

/**
 * Where the game wears a model in the head frame: how far above the frame it sits and its turn about y, in degrees.
 * @typedef {{ at: number; turn: number }} HeadSeat
 */
/** @typedef {{ height: number; turn: number }} HeadFrame The head frame's height up the bust and its turn about y. */
/**
 * The head frame and where each band-fitted model is worn in it (models/head-band.libsonnet).
 * @typedef {{ frame: HeadFrame; worn: Readonly<Record<string, HeadSeat>> }} BandFit
 */
/** @typedef {Pick<ManifestModel, 'id' | 'pack' | 'path' | 'smooth'>} BuiltModel A model as the built tree lists it. */
/** @typedef {FigureModel['anchors']} Anchors A model's anchors by name. */

const repo = resolve(import.meta.dirname, '..');

// The head-band fit is worked out on the player's bust, whose head the straps were authored for.
const BUST = 'player_bust';
const STRAP = 'strap';

/**
 * @param {string} root
 * @returns {BandFit}
 */
export const readBandFit = (root) => JSON.parse(evaluateJsonnet("import 'models/head-band.libsonnet'", root));

/** @param {number} metres */
export const millimetres = (metres) => `${(metres * 1000).toFixed(1)} mm`;
/** @param {Vec3} p */
export const at = (p) => `(${p.map((value) => value.toFixed(3)).join(', ')})`;

// A point in a gear model's frame, carried into the bust model frame: turned `turn` degrees about y, then lifted `lift`.
/**
 * @param {Vec3} point
 * @param {number} turn
 * @param {number} lift
 * @returns {Vec3}
 */
function placedPoint([x, y, z], turn, lift) {
  const angle = (turn * Math.PI) / 180;
  const cos = Math.round(Math.cos(angle) * 1e12) / 1e12,
    sin = Math.round(Math.sin(angle) * 1e12) / 1e12;
  return [cos * x + sin * z, y + lift, -sin * x + cos * z];
}

// `mesh`, in a gear model's frame, carried into the bust model frame point by point.
/**
 * @param {Mesh} mesh
 * @param {number} turn
 * @param {number} lift
 * @returns {Mesh}
 */
export function placed(mesh, turn, lift) {
  /** @type {number[]} */
  const positions = [];
  for (let i = 0; i < mesh.positions.length; i += 3)
    positions.push(...placedPoint(pointAt(mesh.positions, i), turn, lift));
  return { positions, indices: mesh.indices };
}

/**
 * The ways a gear model's strap fails to hug `head`, a closed mesh in the bust model frame. `strap` is the strap's
 * closed mesh in the gear model's frame, drawn on a lattice of `grain`; the game wears the model `worn.at` above the
 * head frame and turned `worn.turn` in it, the frame standing `frame.height` up the bust and turned `frame.turn`.
 * @param {object} fit
 * @param {Mesh} fit.head
 * @param {Mesh} fit.strap
 * @param {number} fit.grain
 * @param {HeadFrame} fit.frame
 * @param {HeadSeat} fit.worn
 * @param {string} fit.model
 */
export function strapFindings({ head, strap, grain, frame, worn, model }) {
  const seated = placed(strap, frame.turn + worn.turn, frame.height + worn.at);
  const onHead = meshProbe(head);
  const onStrap = meshProbe(seated);
  const bound = grain * Math.SQRT2;
  // Sampling at half the strap's grain puts a sample on every patch of its faces, which are whole lattice cells.
  const surface = sampledSurface(seated, grain / 2);
  // The inner face: a side face that shows, rather than lying inside another of the strap's boxes, and looks at the head.
  const inner = surface.filter(
    ({ point, normal }) =>
      Math.abs(normal[1]) < 0.5 &&
      onStrap.depth(perAxis((k) => point[k] + normal[k] * STEP)) > 0 &&
      Number.isFinite(onHead.reach(point, normal)),
  );
  if (inner.length === 0) return [`${model}: no face of the strap looks at the head`];
  const depths = inner.map(({ point }) => ({ point, depth: onHead.depth(point) }));
  /** @type {string[]} */
  const findings = [];
  const sunk = depths.filter(({ depth }) => depth < -COINCIDENT);
  if (sunk.length > 0) {
    const deepest = sunk.reduce((worst, sample) => (sample.depth < worst.depth ? sample : worst));
    findings.push(
      `${model}: ${sunk.length} of ${inner.length} samples of the strap's inner face lie inside the head, ` +
        `${millimetres(-deepest.depth)} deep at ${at(deepest.point)}`,
    );
  }
  const loose = depths.filter(({ depth }) => depth > bound + COINCIDENT);
  if (loose.length > 0) {
    const furthest = loose.reduce((worst, sample) => (sample.depth > worst.depth ? sample : worst));
    findings.push(
      `${model}: ${loose.length} of ${inner.length} samples of the strap's inner face stand further off ` +
        `the head than a strap voxel's ${millimetres(bound)} diagonal, ${millimetres(furthest.depth)} at ${at(furthest.point)}`,
    );
  }
  return findings;
}

/**
 * The ways a gear model's strap anchors fail the game's reading of a snug strap: looking from each `strap_<side>_inner`
 * anchor away from its `_outer` anchor, the head must lie no further off than the strap is thick. A strap whose faces
 * hug the head still fails the game when its anchors name the wrong piece or the wrong face of it. `anchors` and `head`
 * are as the built tree holds them; the placing is as for `strapFindings`.
 * @param {object} fit
 * @param {Mesh} fit.head
 * @param {Anchors} fit.anchors
 * @param {HeadFrame} fit.frame
 * @param {HeadSeat} fit.worn
 * @param {string} fit.model
 */
export function anchorFindings({ head, anchors, frame, worn, model }) {
  const onHead = meshProbe(head);
  const turn = frame.turn + worn.turn,
    lift = frame.height + worn.at;
  const inners = Object.entries(anchors).flatMap(([name, anchor]) => {
    const side = /^strap_(.+)_inner$/.exec(name)?.[1];
    return side === undefined ? [] : [{ side, anchor }];
  });
  if (inners.length === 0) return [`${model}: no strap anchors`];
  return inners.flatMap(({ side, anchor }) => {
    const outerAnchor = anchors[`strap_${side}_outer`];
    if (!outerAnchor) return [`${model}: strap_${side}_inner has no strap_${side}_outer`];
    const inner = placedPoint(anchor, turn, lift);
    const outer = placedPoint(outerAnchor, turn, lift);
    const inward = perAxis((k) => inner[k] - outer[k]);
    const thickness = Math.hypot(...inward);
    const reach = onHead.reach(
      inner,
      perAxis((k) => inward[k] / thickness),
    );
    if (reach <= thickness + COINCIDENT) return [];
    const off = Number.isFinite(reach) ? `lies ${millimetres(reach)} off` : 'is missed';
    return [
      `${model}: looking in from its ${side} strap's inner anchor ${at(inner)}, the head ${off}, ` +
        `beyond the strap's ${millimetres(thickness)} thickness`,
    ];
  });
}

// The built bust's anchor at the head frame, which the game reads rather than copying `frame.height`.
const HEAD_FRAME = 'head_frame';

/**
 * The ways the built bust's head frame anchor fails to stand where the band-fitted models are fitted: on the bust's
 * centre line, `frame.height` up it. The game hangs worn head gear on the anchor, so gear fitted in another frame
 * would float or sink on the head.
 * @param {object} fit
 * @param {Vec3 | undefined} fit.headFrame The bust's `head_frame` anchor, in the bust model frame.
 * @param {HeadFrame} fit.frame
 */
export function frameFindings({ headFrame, frame }) {
  if (!headFrame) return [`${BUST}: no ${HEAD_FRAME} anchor`];
  /** @type {Vec3} */
  const fitted = [0, frame.height, 0];
  if (perAxis((k) => Math.abs(headFrame[k] - fitted[k])).every((off) => off <= COINCIDENT)) return [];
  return [
    `${BUST}: its ${HEAD_FRAME} anchor ${at(headFrame)} is not where the head gear is fitted, ${at(fitted)} ` +
      '(models/head-band.libsonnet, frame)',
  ];
}

// A gear model's strap as one mesh in its model frame, as its file draws it.
/**
 * @param {Buffer} buffer
 * @param {string} model
 */
export function strapMesh(buffer, model) {
  const meshes = modelMeshes(buffer, (_part, _piece, slot) => slot === STRAP);
  const [strap] = meshes;
  if (meshes.length !== 1 || !strap) throw new Error(`${model} draws no single strap`);
  return strap;
}

// The voxel grain a gear model's voxel file draws its strap at.
/**
 * @param {Buffer} buffer
 * @param {string} model
 */
export function strapGrain(buffer, model) {
  const grains = new Set(
    glbJson(buffer)
      .meshes.flatMap(({ primitives }) => primitives)
      .flatMap(({ extras }) => (extras?.slot === STRAP ? [extras.voxelGrain] : [])),
  );
  const [grain] = grains;
  if (grains.size !== 1 || grain === undefined) throw new Error(`${model} draws its strap on no one voxel grain`);
  return grain;
}

// A built model's file of `form`: its GLB as drawn in voxels, or its smooth copy (tools/manifest.mjs, `smooth`).
/**
 * @param {BuiltModel} entry
 * @param {'voxel' | 'smooth'} form
 */
export function formFile(entry, form) {
  if (form === 'voxel') return join(entry.pack, entry.path);
  if (form !== 'smooth') throw new Error(`no model form ${form}`);
  if (!entry.smooth) throw new Error(`${entry.id} has no smooth copy`);
  return join(entry.smooth.pack, entry.smooth.path);
}

/**
 * A built tree's models, whose manifest is `manifest`, in `form` (`formFile`): `glbOf(id)` and `anchorsOf(id)` read a
 * model's file and its anchors, which are the voxel build's in either form, `head` is the player bust's head as one
 * mesh in the bust model frame, and `headBrow` and `headFrame` the bust's brow and head frame anchors, if it has them.
 * @param {string} built
 * @param {{ models: readonly BuiltModel[] }} manifest
 * @param {'voxel' | 'smooth'} [form]
 */
export function builtModels(built, manifest, form = 'voxel') {
  /** @param {string} id */
  const entryOf = (id) => {
    const entry = manifest.models.find((model) => model.id === id && model.path.endsWith('.glb'));
    if (!entry) throw new Error(`the built tree holds no ${id}`);
    return entry;
  };
  /** @param {string} id */
  const glbOf = (id) => readFileSync(join(built, formFile(entryOf(id), form)));
  /**
   * @param {string} id
   * @returns {Anchors}
   */
  const anchorsOf = (id) => {
    /** @type {{ anchors?: Anchors }} */
    const entry = JSON.parse(readFileSync(join(built, thingEntryFile(entryOf(id).pack, id)), 'utf8'));
    return entry.anchors ?? {};
  };
  const head = modelMeshes(glbOf(BUST)).find(({ part }) => part === 'head');
  if (!head) throw new Error(`${BUST} has no head part`);
  const bust = anchorsOf(BUST);
  return { glbOf, anchorsOf, head, headBrow: bust.brow, headFrame: bust[HEAD_FRAME] };
}

/**
 * The strap findings of every band-fitted gear model in a built tree, whose manifest is `manifest`, after those of the
 * bust's head frame anchor they all hang on; `worn` is where the game wears each. An empty table is a finding, so the check never passes having checked nothing.
 * @param {string} built
 * @param {{ models: readonly BuiltModel[] }} manifest
 * @param {string} [root]
 * @param {Readonly<Record<string, HeadSeat>>} [worn]
 */
export function treeStrapFindings(built, manifest, root = repo, worn = readBandFit(root).worn) {
  if (Object.keys(worn).length === 0) return ['models/head-band.libsonnet wears no band-fitted model'];
  const { frame } = readBandFit(root);
  const { glbOf, anchorsOf, head, headFrame } = builtModels(built, manifest);
  const fitted = Object.entries(worn).flatMap(([model, place]) => [
    ...strapFindings({
      head,
      strap: strapMesh(glbOf(model), model),
      grain: strapGrain(glbOf(model), model),
      frame,
      worn: place,
      model,
    }),
    ...anchorFindings({ head, anchors: anchorsOf(model), frame, worn: place, model }),
  ]);
  return [...frameFindings({ headFrame, frame }), ...fitted];
}
