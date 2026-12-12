// Weighs a built vehicle: every placed part and the kit stowed in it, each at its own centre of mass, so its total and
// how it stands on its axles are measured off what the build wrote rather than added up by hand. The axle loads follow
// from the mass moments about the two axle lines, the vehicle standing level on them.
// Usage: node tools/vehicle-mass.mjs [--built built] [--front front_axle] [--rear rear_axle] <vehicle>
// `--front` and `--rear` name the sites whose positions give the axle lines. Prints each site's mass and centre along the
// vehicle, with any declared ballast it includes, then the total, the axle loads and the front's share.
/** @import { Vec3 } from './packages/construct/src/foundation/math.ts' */
/** @import { Quat } from './packages/mobgen/src/core/math.ts' */
/** @import { Manifest } from './manifest.mjs' */
/** @import { PlacementSite } from './placements.mjs' */
/** @import { Stowable } from './stowage.mjs' */
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import process from 'node:process';
import { parseArgs } from 'node:util';
import { FORWARD, MIRRORED_AXIS, perAxis } from '../site/modelFrame.mjs';
import { stowedSites } from '../site/stowed.mjs';
import { outputPath, thingEntryFile } from './layout.mjs';
import { dot } from './packages/construct/src/foundation/math.ts';
import { mulMV, quatToMat3 } from './packages/mobgen/src/core/math.ts';
import { readStowage } from './stowage.mjs';

/** @typedef {{ kg: number; weighedKg: number; decision: string }} Ballast Declared ballast a part's mass includes. */
/**
 * A part as a model entry weighs it, in its model's frame.
 * @typedef {{ massKg: number; centreOfMass: Vec3; ballast?: Ballast }} WeighedPart
 */
/**
 * A site as it is weighed: the model at it and where that stands, a stowed item turned into its slot.
 * @typedef {{ site: string; model: string; at: Vec3; mirror?: true; turn?: Quat }} WeighedSite
 */
/**
 * A site's mass, the declared ballast it includes, and its centre of mass in the vehicle frame.
 * @typedef {{ site: string; model: string; massKg: number; ballast: Ballast[]; centre: Vec3 }} SiteMass
 */

/**
 * The mass of each site of `sites` and of each item stowed in one, and the vehicle's total, centre of mass and axle
 * loads. `partsOf` gives a model's weighed parts; `stowage` the stowage of every part and item the load-outs name
 * (tools/stowage.mjs, readStowage). The axle lines are where the sites `axles.front` and `axles.rear` stand along the
 * vehicle.
 * @param {readonly PlacementSite[]} sites
 * @param {(model: string) => readonly WeighedPart[]} partsOf
 * @param {ReadonlyMap<string, Stowable>} stowage
 * @param {{ front: string; rear: string }} axles
 */
export function vehicleMass(sites, partsOf, stowage, axles) {
  /** @type {WeighedSite[]} */
  const weighed = [
    ...sites.map(({ id, part, at, mirror }) => ({ site: id, model: part, at, ...(mirror ? { mirror } : {}) })),
    ...stowedSites(sites, stowage).map(({ site, model, at, turn }) => ({ site, model, at, turn })),
  ];
  /** @type {SiteMass[]} */
  const masses = weighed.map(({ site, model, at, mirror, turn }) => {
    const parts = partsOf(model);
    const massKg = parts.reduce((sum, part) => sum + part.massKg, 0);
    if (!(massKg > 0)) throw new Error(`${site}: ${model} weighs nothing`);
    const own = perAxis((axis) => parts.reduce((sum, part) => sum + part.massKg * part.centreOfMass[axis], 0) / massKg);
    const placed = turn ? mulMV(quatToMat3(turn), own) : own;
    return {
      site,
      model,
      massKg,
      ballast: parts.flatMap(({ ballast }) => (ballast ? [ballast] : [])),
      centre: perAxis((axis) => at[axis] + (mirror && axis === MIRRORED_AXIS ? -placed[axis] : placed[axis])),
    };
  });
  const totalKg = masses.reduce((sum, { massKg }) => sum + massKg, 0);
  const ballastKg = masses.reduce((sum, { ballast }) => sum + ballast.reduce((own, { kg }) => own + kg, 0), 0);
  const centre = perAxis(
    (axis) => masses.reduce((sum, { massKg, centre }) => sum + massKg * centre[axis], 0) / totalKg,
  );
  /** @param {string} id */
  const along = (id) => {
    const site = sites.find((own) => own.id === id);
    if (!site) throw new Error(`no axle site ${id}`);
    return dot(site.at, FORWARD);
  };
  const front = along(axles.front);
  const rear = along(axles.rear);
  const frontKg = (totalKg * (dot(centre, FORWARD) - rear)) / (front - rear);
  return { masses, totalKg, ballastKg, centre, frontKg, rearKg: totalKg - frontKg, frontShare: frontKg / totalKg };
}

/**
 * The weighed parts of a built model, from its model entry.
 * @param {string} built
 * @param {{ id: string; pack: string }} model
 * @returns {WeighedPart[]}
 */
const builtParts = (built, { id, pack }) => {
  /** @type {{ parts?: Record<string, WeighedPart> }} */
  const entry = JSON.parse(readFileSync(join(built, thingEntryFile(pack, id)), 'utf8'));
  if (!entry.parts) throw new Error(`${id} has no weighed parts`);
  return Object.values(entry.parts);
};

/**
 * The mass of a vehicle as `built` holds its models, by `vehicleMass`: `models` gives the built models' packs and paths.
 * @param {string} built
 * @param {readonly PlacementSite[]} sites
 * @param {readonly { id: string; pack: string; path: string }[]} models
 * @param {{ front: string; rear: string }} axles
 */
export function builtVehicleMass(built, sites, models, axles) {
  const byId = new Map(models.map((model) => [model.id, model]));
  /** @param {string} id */
  const partsOf = (id) => {
    const model = byId.get(id);
    if (!model) throw new Error(`the built tree holds no ${id}`);
    return builtParts(built, model);
  };
  const stowage = readStowage(
    built,
    models,
    sites.flatMap(({ part, stowed }) => (stowed ? [part, ...Object.values(stowed)] : [])),
  );
  return vehicleMass(sites, partsOf, stowage, axles);
}

if (import.meta.main) {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      built: { type: 'string', default: join(import.meta.dirname, '..', 'built') },
      front: { type: 'string', default: 'front_axle' },
      rear: { type: 'string', default: 'rear_axle' },
    },
  });
  const [vehicle] = positionals;
  if (!vehicle || positionals.length > 1) throw new Error('name one vehicle');
  const built = resolve(values.built);
  /** @type {Manifest} */
  const manifest = JSON.parse(readFileSync(join(built, 'manifest.json'), 'utf8'));
  const entry = manifest.vehicles.find(({ id }) => id === vehicle);
  if (!entry) throw new Error(`the built tree holds no vehicle ${vehicle}`);
  /** @type {{ sites: PlacementSite[] }} */
  const { sites } = JSON.parse(readFileSync(join(built, outputPath(entry.pack, entry.path)), 'utf8'));
  const weight = builtVehicleMass(built, sites, manifest.models, { front: values.front, rear: values.rear });
  const kg = (/** @type {number} */ massKg) => massKg.toFixed(1).padStart(8);
  for (const { site, model, massKg, ballast, centre } of weight.masses) {
    const declared = ballast.map(
      ({ kg: ballastKg, weighedKg, decision }) =>
        ` (weighed ${weighedKg.toFixed(1)} kg + ${ballastKg.toFixed(1)} kg ballast, ${decision})`,
    );
    process.stdout.write(
      `${site.padEnd(24)} ${model.padEnd(34)} ${kg(massKg)} kg at ${dot(centre, FORWARD).toFixed(3)} m${declared.join('')}\n`,
    );
  }
  const declared = weight.ballastKg > 0 ? `, of which ${weight.ballastKg.toFixed(1)} kg declared ballast` : '';
  process.stdout.write(
    `total ${weight.totalKg.toFixed(1)} kg${declared}, centre ${dot(weight.centre, FORWARD).toFixed(3)} m along\n` +
      `front axle ${weight.frontKg.toFixed(1)} kg, rear axle ${weight.rearKg.toFixed(1)} kg, front ${(100 * weight.frontShare).toFixed(1)} %\n`,
  );
}
