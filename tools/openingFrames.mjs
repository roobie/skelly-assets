// The frame of an opening as a consumer of the GLB finds it, against the frame its sidecar states: a game places a door
// by composing the node chain down to its port node, the sidecar's openings are what the proof was run on, and the two
// must be one frame once the vehicle's site places them (docs/decisions/0028-vehicle-openings.md).
/** @import { Gltf } from './glb.mjs' */
/** @import { Vec3 } from './packages/construct/src/foundation/math.ts' */
/** @import { Entry } from './openings.mjs' */
/** @import { ModelSite } from './placements.mjs' */
import { readdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { glbJson } from './glb.mjs';
import { placement } from './openings.mjs';
import { perAxis } from './packages/construct/src/foundation/math.ts';

// Float error of a quaternion and a metre written as JSON, far under a voxel.
const TOLERANCE = 1e-6;

/**
 * One rigid transform of a node chain: a row-major 3x3 turn and the shift.
 * @typedef {{ r: readonly number[]; t: Vec3 }} World
 */

/**
 * The turn of a unit quaternion, row-major.
 * @param {readonly number[]} q x, y, z, w
 */
const turnOf = ([x = 0, y = 0, z = 0, w = 1]) => [
  1 - 2 * (y * y + z * z),
  2 * (x * y - z * w),
  2 * (x * z + y * w),
  2 * (x * y + z * w),
  1 - 2 * (x * x + z * z),
  2 * (y * z - x * w),
  2 * (x * z - y * w),
  2 * (y * z + x * w),
  1 - 2 * (x * x + y * y),
];

/**
 * @param {readonly number[]} a
 * @param {readonly number[]} b
 */
const times = (a, b) =>
  [0, 1, 2].flatMap((row) =>
    [0, 1, 2].map((col) => [0, 1, 2].reduce((sum, k) => sum + (a[3 * row + k] ?? 0) * (b[3 * k + col] ?? 0), 0)),
  );

/**
 * Where each node of the glTF's active scene stands, walked down from the scene's declared roots and composing each
 * node's translation and rotation as a reader of the file composes them; a node no root reaches has no place, as it
 * has none in a game. A node with a `matrix` is not one these exports write.
 * @param {Gltf} gltf
 * @returns {(World | undefined)[]}
 */
export function nodeWorlds({ nodes, scenes, scene = 0 }) {
  /** @type {(World | undefined)[]} */
  const worlds = nodes.map(() => undefined);
  /** @param {number} index @param {World | undefined} above */
  const walk = (index, above) => {
    const node = nodes[index];
    if (!node || node.matrix) throw new Error(`node ${index} has no translation and rotation to compose`);
    const r = turnOf(node.rotation ?? [0, 0, 0, 1]);
    const [x = 0, y = 0, z = 0] = node.translation ?? [0, 0, 0];
    const world = above
      ? {
          r: times(above.r, r),
          t: perAxis(
            (row) =>
              (above.r[3 * row] ?? 0) * x +
              (above.r[3 * row + 1] ?? 0) * y +
              (above.r[3 * row + 2] ?? 0) * z +
              above.t[row],
          ),
        }
      : { r, t: /** @type {Vec3} */ ([x, y, z]) };
    worlds[index] = world;
    for (const child of node.children ?? []) walk(child, world);
  };
  for (const root of scenes[scene]?.nodes ?? []) walk(root, undefined);
  return worlds;
}

/**
 * The frame of each opening and filler port node of the GLB, by port id, in the model's own frame: its origin, its
 * normal and its up as the first and second axes of the composed turn.
 * @param {Gltf} gltf
 * @returns {Map<string, PlacedFrame>}
 */
export function openingNodeFrames(gltf) {
  const worlds = nodeWorlds(gltf);
  return new Map(
    gltf.nodes.flatMap((node, index) => {
      const port = node.extras?.port;
      const world = worlds[index];
      if (!port || !world || (port.mount !== 'opening' && port.mount !== 'filler')) return [];
      const { r, t } = world;
      return [
        [
          port.id.slice(port.id.indexOf('.') + 1),
          {
            position: t,
            normal: /** @type {Vec3} */ ([r[0] ?? 0, r[3] ?? 0, r[6] ?? 0]),
            up: /** @type {Vec3} */ ([r[1] ?? 0, r[4] ?? 0, r[7] ?? 0]),
          },
        ],
      ];
    }),
  );
}

/** @typedef {{ position: Vec3; normal: Vec3; up: Vec3 }} PlacedFrame */

/**
 * A frame as the site places it: reflected for a far twin, then moved to the site.
 * @param {ModelSite} site
 * @param {PlacedFrame} frame
 * @returns {PlacedFrame}
 */
export function placeFrame(site, { position, normal, up }) {
  const m = placement(site);
  /** @param {Vec3} v @param {boolean} point @returns {Vec3} */
  const at = (v, point) => perAxis((axis) => (m[4 * axis] ?? 0) * v[axis] + (point ? (m[9 + axis] ?? 0) : 0));
  return { position: at(position, true), normal: at(normal, false), up: at(up, false) };
}

/**
 * How the openings and fillers of a part's sidecar and the port nodes of its GLB place differently at `site`: each one's
 * origin, normal and up, and a hatch's exit against the exit its port metadata carries.
 * @param {{ gltf: Gltf; entry: Pick<Entry, 'openings' | 'fillers'>; site: ModelSite; where: string }} input
 * @returns {string[]}
 */
export function openingFrameDifferences({ gltf, entry, site, where }) {
  const nodes = openingNodeFrames(gltf);
  const ports = new Map(
    gltf.nodes.flatMap(({ extras }) =>
      extras?.port ? [[extras.port.id.slice(extras.port.id.indexOf('.') + 1), extras.port]] : [],
    ),
  );
  return [...(entry.openings ?? []), ...(entry.fillers ?? [])].flatMap((opening) => {
    const node = nodes.get(opening.id);
    if (!node) return [`${where}.${opening.id}: the GLB has no port node of that id`];
    const sidecar = placeFrame(site, opening.frame);
    const glb = placeFrame(site, node);
    /** @type {[string, Vec3, Vec3][]} */
    const pairs = [
      ['origin', sidecar.position, glb.position],
      ['normal', sidecar.normal, glb.normal],
      ['up', sidecar.up, glb.up],
    ];
    const exit = ports.get(opening.id)?.exit;
    // Only a hatch opening names an exit.
    const own = /** @type {{ exit?: Vec3 | undefined }} */ (opening).exit;
    if (own && exit) {
      const turned = (/** @type {Vec3} */ v) => placeFrame(site, { position: v, normal: v, up: v }).normal;
      pairs.push(['exit', turned(own), turned(exit)]);
    } else if (Boolean(own) !== Boolean(exit)) {
      pairs.push(['exit', own ?? [0, 0, 0], exit ?? [0, 0, 0]]);
    }
    return pairs
      .filter(([, byEntry, byGlb]) => byEntry.some((v, axis) => Math.abs(v - (byGlb[axis] ?? 0)) > TOLERANCE))
      .map(
        ([what, byEntry, byGlb]) =>
          `${where}.${opening.id}: ${what} places at [${byEntry}] by the sidecar and [${byGlb}] by the GLB`,
      );
  });
}

/**
 * How the openings of every placed part of a built tree place differently by their sidecar and by their GLB, at each
 * site of each vehicle's placements file.
 * @param {string} tree
 * @returns {string[]}
 */
export function treeOpeningFrameFindings(tree) {
  const files = readdirSync(tree, { recursive: true, encoding: 'utf8' });
  const sidecars = new Map(
    files
      .filter((file) => /(^|\/)things\/[^/]+\.model\.json$/.test(file))
      .map((file) => [basename(file, '.model.json'), file]),
  );
  return files
    .filter((file) => /(^|\/)vehicles\/[^/]+\.placements\.json$/.test(file))
    .flatMap((file) => {
      /** @type {{ sites: readonly ModelSite[] }} */
      const { sites } = JSON.parse(readFileSync(join(tree, file), 'utf8'));
      return sites.flatMap((site) => {
        const sidecar = sidecars.get(site.part);
        if (sidecar === undefined) return [];
        /** @type {Entry} */
        const entry = JSON.parse(readFileSync(join(tree, sidecar), 'utf8'));
        if (!entry.openings && !entry.fillers) return [];
        const glb = join(tree, sidecar.replace(/things\/([^/]+)\.model\.json$/, 'assets/models/$1.glb'));
        return openingFrameDifferences({
          gltf: glbJson(readFileSync(glb)),
          entry,
          site,
          where: `${basename(file, '.placements.json')}/${site.id}`,
        });
      });
    });
}
