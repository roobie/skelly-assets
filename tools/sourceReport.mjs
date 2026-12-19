// The model sources the build and tools/check-sources.mjs report on, and the reports: every model's taxonomy held to the
// vocabulary (tools/taxonomy.mjs, taxonomyReport) and its title to the title rule (tools/titles.mjs, titleReport), every
// vehicle's parts at different sites clear of each other (tools/siteOverlap.mjs, overlapReport), swing clear of them as
// they open (tools/swingClearance.mjs, swingReport) and every locker's stowage slots clear of each other and of its
// fit-out (tools/stowage.mjs, stowageReport). tools/stages.mjs walks them.
/** @import { Vocabulary } from './taxonomy.mjs' */
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { readMobRows, readRoster } from './layout.mjs';
import { readRecipes } from './recipes.mjs';
import { readSeveredParts } from './severedParts.mjs';
import { overlapReport } from './siteOverlap.mjs';
import { installJsonnetSources } from './sources.mjs';
import { stowageReport } from './stowage.mjs';
import { swingReport } from './swingClearance.mjs';
import { taxonomyReport } from './taxonomy.mjs';
import { titleReport } from './titles.mjs';

/**
 * A model's source row as modelSources reads it.
 * @typedef {SourceRow & { pack: string }} ModelSource
 */
/** @typedef {{ id: string; title?: unknown; taxonomy?: unknown }} SourceRow A catalogue row as its Jsonnet resolved it. */
/** @typedef {{ message: string }} Entry A report line. */

const repo = resolve(import.meta.dirname, '..');
// The roster's rows: TAT's catalogue rows the roster selects, compiled by installJsonnetSources.
export const ROSTER_ROWS = 'tools/packages/thing-authoring-tool/exports/deadvox.json';

// Every model the production build writes, from its source row: { pack, id, title, taxonomy }. A recipe or roster row
// carries its title and its taxonomy already resolved by Jsonnet; a mob row's taxonomy is resolved over the sheet's
// defaults (layout.mjs, readMobRows), and a severed part takes the sheet's severed taxonomy (severedParts.mjs).
/**
 * @param {string} [root]
 * @returns {Promise<ModelSource[]>}
 */
export async function modelSources(root = repo) {
  await installJsonnetSources();
  /** @type {SourceRow[]} */
  const rows = JSON.parse(readFileSync(join(root, ROSTER_ROWS), 'utf8'));
  const rosterRows = new Map(rows.map((row) => [row.id, row]));
  return [
    ...readRoster(root).map(({ packId, id }) => ({
      pack: packId,
      id,
      title: rosterRows.get(id)?.title,
      taxonomy: rosterRows.get(id)?.taxonomy,
    })),
    ...readRecipes(root).flatMap(({ packId, value }) =>
      /** @type {SourceRow[]} */ (value).map((row) => ({
        pack: packId,
        id: row.id,
        title: row.title,
        taxonomy: row.taxonomy,
      })),
    ),
    ...readMobRows(root).map(({ pack, id, title, taxonomy }) => ({ pack, id, title, taxonomy })),
    ...(await readSeveredParts(root)).flatMap(({ pack, parts }) =>
      parts.map(({ id, title, taxonomy }) => ({ pack, id, title, taxonomy })),
    ),
  ];
}

// The taxonomy report, with the title problems among its problems.
/**
 * @param {readonly ModelSource[]} models
 * @param {Vocabulary} vocabulary
 */
export const sourceReport = (models, vocabulary) => {
  const report = taxonomyReport(models, vocabulary);
  return { ...report, problems: [...report.problems, ...titleReport(models)] };
};

// The vehicles' site overlaps (tools/siteOverlap.mjs), swings (tools/swingClearance.mjs) and stowage slots
// (tools/stowage.mjs) as report entries: the problems, the contacts nobody has judged, and each moving site's swing for
// the placements output, from the overlaps and sweeps the build measured (tools/stages.mjs).
/**
 * @param {string} root
 * @param {Parameters<typeof overlapReport>[0] & Parameters<typeof swingReport>[0]} pieces
 * @param {{ overlaps: Parameters<typeof overlapReport>[1]; swings: Parameters<typeof swingReport>[1] }} results
 */
export const vehicleVerdicts = (root, pieces, { overlaps, swings }) => {
  const overlap = overlapReport(pieces, overlaps);
  const swing = swingReport(pieces, swings);
  /** @param {readonly string[]} messages */
  const entries = (messages) => messages.map((message) => ({ message }));
  return {
    problems: entries([...overlap.problems, ...swing.problems, ...stowageReport(root)]),
    unjudged: entries([...overlap.notes, ...swing.notes]),
    swing: swing.exports,
  };
};
