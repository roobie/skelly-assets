// @ts-check
// What the Vehicles view asks of the dev server: each placement vehicle's swing verdicts, and a proposed fix for one site
// that fails. Jsonnet is evaluated here in Node, so the browser never does. The checker and the proposer are the build's
// own (tools/swingClearance.mjs, tools/swingPropose.mjs); this module only reads their results into the shape the view
// shows. It proposes and writes nothing: the author hand-merges a proposal, as with Save (see the README).
/** @import { SitePieces } from '../../../siteOverlap.mjs' */
/** @import { SwingReport } from '../../../swingClearance.mjs' */
/** @import { proposeTask } from '../../../swingPropose.mjs' */
/** @import { WorkerPool } from '../../../workerPool.mjs' */
import { lookup } from '../../../../site/lookup.mjs';
import { DEFAULT_CACHE } from '../../../generation.mjs';
import { readSitePieces } from '../../../siteOverlap.mjs';
import { refreshJsonnetSources } from '../../../sources.mjs';
import { swingReport, swingResults } from '../../../swingClearance.mjs';
import { workerPool } from '../../../workerPool.mjs';

/** @typedef {{ pieces: SitePieces; report: SwingReport }} Swept Every vehicle's pieces and what the swing checker finds in them. */

/**
 * Only what the search reads: the pieces of this vehicle and of the parent whose allowances it inherits. A vehicle or a
 * parent the pieces do not hold is refused by name.
 * @param {SitePieces} pieces
 * @param {string} vehicle
 * @returns {SitePieces}
 */
export function familySlice(pieces, vehicle) {
  const { parent } = lookup(pieces.vehicles, vehicle, 'vehicle');
  const family = parent === null ? [vehicle] : [vehicle, parent];
  return {
    ...pieces,
    vehicles: Object.fromEntries(family.map((name) => [name, lookup(pieces.vehicles, name, 'vehicle')])),
  };
}

/** @param {{ root: string; cache?: string }} options */
export function vehicleApi({ root, cache = DEFAULT_CACHE }) {
  // The first request pays for evaluating every vehicle and sweeping the ones the cache lacks; later ones reuse it until
  // `invalidate`, which the dev server calls when the models change, so a verdict is never about content since edited.
  /** @type {Promise<Swept> | undefined} */
  let loaded;
  /** @returns {Promise<Swept>} */
  const load = () => {
    loaded ??= (async () => {
      await refreshJsonnetSources();
      const pieces = readSitePieces(root);
      const { results } = await swingResults(pieces, { cache });
      return { pieces, report: swingReport(pieces, results) };
    })();
    return loaded;
  };
  return {
    invalidate() {
      loaded = undefined;
    },
    // Every placement vehicle as { sites: { site: verdict } }, vehicles with nothing that moves having no sites.
    async verdicts() {
      const { pieces, report } = await load();
      return {
        vehicles: Object.fromEntries(
          Object.keys(pieces.vehicles)
            .sort()
            .map((vehicle) => [vehicle, { sites: report.verdicts[vehicle] ?? {} }]),
        ),
        notes: report.notes,
      };
    },
    /**
     * @param {string} vehicle
     * @param {string} site
     */
    async solve(vehicle, site) {
      const { pieces, report } = await load();
      const verdict = report.verdicts[vehicle]?.[site];
      if (!verdict) throw new Error(`${vehicle} has no moving site ${site}`);
      const task = { pieces: familySlice(pieces, vehicle), vehicle, site };
      /** @type {WorkerPool<typeof proposeTask>} */
      const pool = workerPool(new URL('../../../swingPropose.mjs', import.meta.url), 'proposeTask', 1);
      try {
        return { vehicle, site, part: verdict.part, ...(await pool.run(task)) };
      } finally {
        await pool.close();
      }
    },
  };
}
