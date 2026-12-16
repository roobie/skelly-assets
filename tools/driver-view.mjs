// Draws what the seated driver of a vehicle sees, from the eye of its driver pose (models/vehicles/<id>.driver.libsonnet),
// so the wheel, the dash and the view out over the bonnet are judged as the player will see them and not from outside
// the car. The camera stands at fixed points of the sources, the eye and the face of the speedometer drawn on the
// vehicle's `instruments` site (its piece `face_speedometer`), never at a picture's bounds, so the views of one seat
// drawn at two commits compare pixel for pixel. The drawing is the review page's own (site/look.mjs, `lookFrom`),
// driven in headless Chromium as tools/model-sheet.mjs drives it.
// Usage: node tools/driver-view.mjs [--built built] [--out look/driver] [--size 1024] [--fov 70] [--wide 90]
//   [--sites prefix,...] [--smooth] vehicle
// `--fov` is the views' vertical field of view in degrees and `--wide` the wider one a game may draw the view ahead at;
// `--sites` keeps only a vehicle's sites starting with a prefix (site/lookOptions.mjs), so what one part hides of the
// view can be drawn on its own, and `--smooth` draws the smooth copy (docs/decisions/0020-smooth-copy.md), so what the
// voxels add to a part's shape shows against the shape authored. Writes <out>/<vehicle>.<view>.png and <out>/<vehicle>.views.json, where each view's eye
// and direction stand in the model frame.
/** @import { EyeLook } from './look.mjs' */
/** @import { Vec3 } from './packages/construct/src/foundation/math.ts' */
/** @import { Forward } from './packages/thing-core/src/frame.ts' */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { EYE_FOV } from '../site/modelFrame.mjs';
import { evaluateJsonnet } from './jsonnet/index.mjs';
import { toModelFrame } from './packages/thing-core/src/frame.ts';
import { buildSite, launchBrowser, openPage, serveSite } from './reviewSite.mjs';

const repo = resolve(import.meta.dirname, '..');
const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    built: { type: 'string', default: join(repo, 'built') },
    // Beside the model sheet's folder, git-ignored, so a look never leaves tracked changes.
    out: { type: 'string', default: join(repo, 'look/driver') },
    size: { type: 'string', default: '1024' },
    fov: { type: 'string', default: String(EYE_FOV) },
    wide: { type: 'string', default: '90' },
    sites: { type: 'string', default: '' },
    smooth: { type: 'boolean', default: false },
  },
});
const [vehicle, ...extra] = positionals;
if (vehicle === undefined || extra.length > 0) throw new Error('name one vehicle to draw from its driver seat');
// The id is spliced into Jsonnet imports, which take only literal paths.
if (!/^[a-z0-9_]+$/.test(vehicle)) throw new Error(`${vehicle} is no vehicle id`);
const pose = `models/vehicles/${vehicle}.driver.libsonnet`;
if (!existsSync(join(repo, pose))) throw new Error(`${vehicle} has no driver pose, ${pose}`);
const built = resolve(values.built);
const out = resolve(values.out);
const size = Number(values.size);
const fov = Number(values.fov);
const wide = Number(values.wide);
const sites = values.sites.split(',').filter(Boolean);

// The seat in the vehicle frame (models/vehicles/frame.libsonnet), x forward, y up and z to the right: the eye where the
// driver sits across the car, and the middle of the speedometer's face as drawn, the turned piece `face_speedometer` of
// the part on the `instruments` site, placed as the site places it (models/vehicles/site-pieces.jsonnet).
/** @type {{ forward: Forward; eye: Vec3; speedometer: Vec3 }} */
const seat = JSON.parse(
  evaluateJsonnet(`
local driver = import '${pose}';
local k = import 'models/vehicles/kit.libsonnet';
local rows = { [row.id]: row for row in std.flattenArrays(std.objectValues(import 'models/vehicles/index.libsonnet')) };
local placements = (import 'models/vehicles/placements.libsonnet')['${vehicle}'];
local found = [site for site in placements.sites if site.id == 'instruments'];
assert std.length(found) == 1 : '${vehicle} has no instruments site to aim at the speedometer on';
local instruments = found[0];
local faces = [p for p in std.parseJson(rows[instruments.part].parts[0].params.pieces) if p.id == 'face_speedometer'];
assert std.length(faces) == 1 && faces[0].kind == 'turned' : instruments.part + ' draws no turned face_speedometer';
local face = k.moved(if std.objectHas(instruments, 'mirror') then k.far(faces[0]) else faces[0], instruments.at);
// A turned piece's profile is (along its axis, out from it) from its origin; its face's middle lies on the axis,
// midway through the face's thickness.
local along = [p[0] for p in face.profile];
local axis = { x: 0, y: 1, z: 2 }[face.axis];
local middle = (std.minArray(along) + std.maxArray(along)) / 2;
{
  forward: placements.forward,
  eye: [driver.pose.eye[0], driver.pose.eye[1], driver.z],
  speedometer: [face.origin[i] + (if i == axis then middle else 0) for i in [0, 1, 2]],
}`),
);

// How far a driver turns their head to either side to look into a junction, in degrees.
const SIDE_TURN = 65;
/**
 * The direction level along the car turned `degrees` to its right, in the vehicle frame.
 * @param {number} degrees
 * @returns {Vec3}
 */
const level = (degrees) => {
  const turn = (degrees * Math.PI) / 180;
  return [Math.cos(turn), 0, Math.sin(turn)];
};
/** @type {Vec3} */
const toDials = [
  seat.speedometer[0] - seat.eye[0],
  seat.speedometer[1] - seat.eye[1],
  seat.speedometer[2] - seat.eye[2],
];
/** @type {[name: string, toward: Vec3, fov: number][]} */
const views = [
  ['ahead', level(0), fov],
  ['dials', toDials, fov],
  ['left', level(-SIDE_TURN), fov],
  ['right', level(SIDE_TURN), fov],
  ['ahead-wide', level(0), wide],
];
/** @param {Vec3} v */
const modelFrame = (v) => toModelFrame(seat.forward, v);
/** @type {EyeLook[]} */
const looks = views.map(([name, toward, high]) => ({
  name,
  eye: modelFrame(seat.eye),
  toward: modelFrame(toward),
  fov: high,
  sites,
  smooth: values.smooth,
}));

mkdirSync(out, { recursive: true });
const site = join(out, 'site');
buildSite(built, site);
const server = await serveSite(site, built);
const browser = await launchBrowser();
const started = performance.now();
try {
  const { page } = await openPage(browser, server.origin, 'look.html', 'lookFrom');
  for (const look of looks) {
    /** @type {[string, number, EyeLook]} */
    const args = [vehicle, size, look];
    const png = await page.evaluate(
      /** @param {[string, number, EyeLook]} args */
      ([entry, pixels, asked]) => window.lookFrom(entry, pixels, asked),
      args,
    );
    writeFileSync(join(out, `${vehicle}.${look.name}.png`), Buffer.from(png.slice(png.indexOf(',') + 1), 'base64'));
  }
} finally {
  await browser.close();
  server.close();
}
writeFileSync(join(out, `${vehicle}.views.json`), `${JSON.stringify({ vehicle, size, seat, looks }, null, 1)}\n`);
console.log(`${looks.length} views drawn in ${((performance.now() - started) / 1000).toFixed(1)} s -> ${out}`);
