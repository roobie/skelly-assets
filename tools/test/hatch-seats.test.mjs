import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import process from 'node:process';
import { test } from 'node:test';
import { evaluateJsonnet } from '../jsonnet/index.mjs';
import { thingEntryFile } from '../layout.mjs';
import { readEntries, underHatchProblems } from '../openings.mjs';
import { BLUEPRINTS_FOLDER, modelFrameSites, readPlacements } from '../placements.mjs';

/** @import { Served } from '../openings.mjs' */
/** @import { PlacementSite } from '../placements.mjs' */
/** @import { Forward } from '../packages/thing-core/src/frame.ts' */

// What a player looking down through each roof opening is to find there, kept here by hand so that a roof opening added,
// moved or dropped fails this list instead of shipping a hatch over an engine. An opening's key is its owner site and
// port. An opening that serves no seat says why.

/** @type {Record<string, Record<string, Served>>} */
const SERVED = {
  cv9040: {
    'roof.driver_hatch': { seats: ['driver_seat'] },
    // The hatch spans both rear seat pairs under it, and its middle is the aisle between them.
    'roof.troop_hatch': { seats: ['troop_seat_0_near', 'troop_seat_0_far', 'troop_seat_1_near', 'troop_seat_1_far'] },
    'turret.commander_hatch': { indirect: 'the turret crew has no seat sites' },
    'turret.gunner_hatch': { indirect: 'the turret crew has no seat sites' },
  },
  apc: {
    'roof.driver_hatch': { seats: ['driver_seat'] },
    'roof.squad_hatch_near': { seats: ['bench_near'] },
    'roof.squad_hatch_far': { seats: ['bench_far'] },
    'turret.turret_hatch': { indirect: 'the turret gunner has no seat site' },
  },
  apc_scifi_wheeled: {
    'roof.hatch_near': { indirect: 'it opens over the aisle, inboard of the benches; the squad enters by the ramp' },
    'roof.hatch_far': { indirect: 'it opens over the aisle, inboard of the benches; the squad enters by the ramp' },
  },
  light_tactical_vehicle: {
    'hull.roof_hatch': { indirect: 'the ring opens between the seats for a standing gunner, who has no seat' },
  },
};

const repo = join(import.meta.dirname, '..', '..');
const blueprintFiles = readdirSync(join(repo, BLUEPRINTS_FOLDER)).filter((file) => file.endsWith('.json'));
const blueprints = Object.fromEntries(
  blueprintFiles.map((file) => [
    `vehicle-blueprints/${file.slice(0, -'.json'.length)}`,
    /** @type {{ fittings: PlacementSite[] }} */ (JSON.parse(readFileSync(join(repo, BLUEPRINTS_FOLDER, file), 'utf8')))
      .fittings,
  ]),
);
/** @type {Forward} */
const authoredForward = JSON.parse(evaluateJsonnet("(import 'models/vehicles/frame.libsonnet').forward", repo));
const vehicles = [
  ...Object.entries(readPlacements(repo)).map(([name, placement]) => ({ name, placement })),
  ...Object.entries(blueprints).map(([name, sites]) => ({
    name,
    placement: { forward: authoredForward, sites },
  })),
];

/** The parts, each by its row, that declare an opening facing up, so only the vehicles holding one need building. */
const upward = new Set(
  /** @type {string[]} */ (
    JSON.parse(
      evaluateJsonnet(`[
  r.id
  for r in std.flattenArrays(std.objectValues(import 'models/vehicles/index.libsonnet'))
  if std.length([p for p in std.get(r.parts[0], 'ports', []) if p.mount == 'opening' && p.normal == [0, 1, 0]]) > 0
]`),
    )
  ),
);

test('under every roof opening of every vehicle stands what the list says, on each baked collision', () => {
  const holding = vehicles.filter(({ placement }) =>
    placement.sites.some(
      (/** @type {PlacementSite} */ site) => upward.has(site.part) && Object.keys(site.openings ?? {}).length > 0,
    ),
  );
  const ids = [...new Set(holding.flatMap(({ placement }) => placement.sites.map(({ part }) => part)))];
  const built = mkdtempSync(join(tmpdir(), 'hatch-seats-'));
  try {
    execFileSync(process.execPath, ['tools/build.mjs', '--out', built, ...ids], { cwd: repo, stdio: 'ignore' });
    const packs = readdirSync(built);
    const models = ids.map((id) => {
      const pack = packs.find((candidate) => existsSync(join(built, thingEntryFile(candidate, id))));
      if (pack === undefined) throw new Error(`the build wrote no ${id}`);
      return { id, pack };
    });
    const sites = Object.fromEntries(
      holding.map(({ name, placement }) => [name, modelFrameSites(name, placement, {})]),
    );
    const entries = readEntries(
      built,
      models,
      Object.fromEntries(Object.entries(sites).map(([k, v]) => [k, { sites: v }])),
    );
    assert.deepEqual(underHatchProblems({ vehicles: sites, entries, served: SERVED }), []);
  } finally {
    rmSync(built, { recursive: true, force: true });
  }
});
