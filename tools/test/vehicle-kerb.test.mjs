import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import process from 'node:process';
import { test } from 'node:test';
import { evaluateJsonnet } from '../jsonnet/index.mjs';
import { thingEntryFile } from '../layout.mjs';
import { toModelFrame } from '../packages/thing-core/src/frame.ts';
import { builtVehicleMass } from '../vehicle-mass.mjs';

/** @import { Forward } from '../packages/thing-core/src/frame.ts' */
/** @import { PlacementSite } from '../placements.mjs' */

/** @typedef {{ kg: number; range: [number, number]; frontShare: [number, number] }} Kerb */

const repo = join(import.meta.dirname, '..', '..');

/**
 * The sites as the export writes them, in the model frame.
 * @param {Forward} forward
 * @param {readonly PlacementSite[]} sites
 */
const inModelFrame = (forward, sites) => sites.map((site) => ({ ...site, at: toModelFrame(forward, site.at) }));

/** @type {{ classic: { kerb: Kerb; vehicle: { forward: Forward; sites: PlacementSite[] } }; hatchback: { kerb: Kerb; weighed: { kg: number; frontKg: number } } }} */
const specs = JSON.parse(
  evaluateJsonnet(`{
    classic: {
      kerb: (import 'models/vehicles/classic_4x4.spec.libsonnet').kerb,
      vehicle: (import 'models/vehicles/placements.libsonnet').classic_4x4,
    },
    hatchback: import 'models/vehicles/hatchback.spec.libsonnet',
  }`),
);
/** @type {{ fittings: PlacementSite[] }} */
const hatchbackBlueprint = JSON.parse(readFileSync(join(repo, 'models/vehicle-blueprints/hatchback.json'), 'utf8'));

// Each vehicle held to a kerb weight the owner ruled, with the sites whose declared ballast its ruling places and the
// sites whose positions give its axle lines. A blueprint is authored in the vehicle frame, forward along +x.
const vehicles = [
  {
    name: 'the classic 4x4',
    kerb: specs.classic.kerb,
    sites: inModelFrame(specs.classic.vehicle.forward, specs.classic.vehicle.sites),
    axles: { front: 'front_axle', rear: 'rear_axle' },
    ballasted: ['front_axle', 'rear_axle'],
    decision: 'D-3GWOZFJJJO4ZJNNQ',
  },
  {
    name: 'the hatchback',
    kerb: specs.hatchback.kerb,
    weighed: specs.hatchback.weighed,
    sites: inModelFrame('+x', hatchbackBlueprint.fittings),
    axles: { front: 'front_wheel_near', rear: 'rear_wheel_near' },
    ballasted: ['front_strut_far', 'front_strut_near', 'rear_axle'],
    decision: 'D-SUJLSJ5KRKNZAG55',
  },
];

// Weighed as the build exports it, so the centres of mass are the drawn ones the car stands on.
for (const { name, kerb, weighed, sites, axles, ballasted: ballastedSites, decision } of vehicles) {
  test(`${name} weighs its ruled kerb weight, with its front axle’s share in its band`, () => {
    const ids = [...new Set(sites.flatMap(({ part, stowed }) => [part, ...Object.values(stowed ?? {})]))];
    const built = mkdtempSync(join(tmpdir(), 'vehicle-kerb-'));
    try {
      execFileSync(process.execPath, ['tools/build.mjs', '--no-cache', '--out', built, ...ids], {
        cwd: repo,
        stdio: 'ignore',
      });
      const packs = readdirSync(built);
      const models = ids.map((id) => {
        const pack = packs.find((candidate) => existsSync(join(built, thingEntryFile(candidate, id))));
        if (pack === undefined) throw new Error(`the build wrote no ${id}`);
        /** @type {{ file: string }} */
        const entry = JSON.parse(readFileSync(join(built, thingEntryFile(pack, id)), 'utf8'));
        return { id, pack, path: entry.file };
      });
      const { masses, totalKg, ballastKg, frontShare } = builtVehicleMass(built, sites, models, axles);
      // The ballast stays visible in what the build writes, on the sites its ruling places it, beside what each
      // weighs on its own.
      const ballasted = masses.filter(({ ballast }) => ballast.length > 0);
      assert.deepEqual(ballasted.map(({ site }) => site).sort(), ballastedSites);
      for (const { site, massKg, ballast } of ballasted) {
        for (const { kg, weighedKg, decision: ruling } of ballast) {
          assert.ok(Math.abs(weighedKg + kg - massKg) < 1e-6, site);
          assert.equal(ruling, decision);
        }
      }
      assert.ok(ballastKg > 0 && ballastKg < totalKg, `${ballastKg} kg of ballast`);
      if (weighed) {
        // Ballast rides at each carrier's own centre. Recompute the bare loads there, even when a stale
        // snapshot still leaves the car inside both bands. Model +z points forward.
        const front = sites.find((site) => site.id === axles.front);
        const rear = sites.find((site) => site.id === axles.rear);
        assert.ok(front && rear);
        const wheelbase = front.at[2] - rear.at[2];
        let frontKg = 0;
        for (const { massKg, centre, ballast } of masses) {
          const bareKg = massKg - ballast.reduce((sum, entry) => sum + entry.kg, 0);
          frontKg += (bareKg * (centre[2] - rear.at[2])) / wheelbase;
        }
        assert.deepEqual(
          weighed,
          { kg: Number((totalKg - ballastKg).toFixed(1)), frontKg: Number(frontKg.toFixed(1)) },
          'refresh the unballasted snapshot in hatchback.spec.libsonnet',
        );
        assert.ok(Math.abs(totalKg - kerb.kg) < 1e-6, `${totalKg} kg after ballast`);
      }
      assert.ok(totalKg >= kerb.range[0] && totalKg <= kerb.range[1], `the car weighs ${totalKg} kg`);
      assert.ok(
        frontShare >= kerb.frontShare[0] && frontShare <= kerb.frontShare[1],
        `${(100 * frontShare).toFixed(2)} % rests on the front axle`,
      );
    } finally {
      rmSync(built, { recursive: true, force: true });
    }
  });
}
