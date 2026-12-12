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

const repo = join(import.meta.dirname, '..', '..');
/** @type {{ kerb: { kg: number; range: [number, number]; frontShare: [number, number] }; vehicle: { forward: Forward; sites: PlacementSite[] } }} */
const { kerb, vehicle } = JSON.parse(
  evaluateJsonnet(`{
    kerb: (import 'models/vehicles/classic_4x4.spec.libsonnet').kerb,
    vehicle: (import 'models/vehicles/placements.libsonnet').classic_4x4,
  }`),
);
// The sites as the export writes them, in the model frame.
const sites = vehicle.sites.map((site) => ({ ...site, at: toModelFrame(vehicle.forward, site.at) }));

// Weighed as the build exports it, so the centres of mass are the drawn ones the car stands on.
test('the classic 4x4 weighs its ruled kerb weight, with its front axle’s share in its band', () => {
  const ids = [...new Set(sites.flatMap(({ part, stowed }) => [part, ...Object.values(stowed ?? {})]))];
  const built = mkdtempSync(join(tmpdir(), 'classic-4x4-mass-'));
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
    const { masses, totalKg, ballastKg, frontShare } = builtVehicleMass(built, sites, models, {
      front: 'front_axle',
      rear: 'rear_axle',
    });
    // The ballast stays visible in what the build writes: each axle carries half, beside what it weighs on its own.
    const ballasted = masses.filter(({ ballast }) => ballast.length > 0);
    assert.deepEqual(ballasted.map(({ site }) => site).sort(), ['front_axle', 'rear_axle']);
    for (const { site, massKg, ballast } of ballasted) {
      for (const { kg, weighedKg, decision } of ballast) {
        assert.ok(Math.abs(weighedKg + kg - massKg) < 1e-6, site);
        assert.equal(decision, 'D-3GWOZFJJJO4ZJNNQ');
      }
    }
    assert.ok(ballastKg > 0 && ballastKg < totalKg, `${ballastKg} kg of ballast`);
    assert.ok(totalKg >= kerb.range[0] && totalKg <= kerb.range[1], `the car weighs ${totalKg} kg`);
    assert.ok(
      frontShare >= kerb.frontShare[0] && frontShare <= kerb.frontShare[1],
      `${(100 * frontShare).toFixed(2)} % rests on the front axle`,
    );
  } finally {
    rmSync(built, { recursive: true, force: true });
  }
});
