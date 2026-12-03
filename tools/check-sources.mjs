// @ts-check
// Holds every model's taxonomy to the vocabulary (tools/taxonomy.mjs, taxonomyReport) and its title to the title rule
// (tools/titles.mjs, titleReport), every vehicle's parts at different sites clear of each other
// (tools/siteOverlap.mjs, overlapReport), swing clear of them as they open (tools/swingClearance.mjs, swingReport) and
// every locker's stowage slots clear of each other and of its fit-out (tools/stowage.mjs, stowageReport), and lists the
// models without a category, for authors and tagging agents.
// tools/build.mjs runs the same reports before it builds anything.
// Usage: node tools/check-sources.mjs [--json] [--pack <packId> ...] [--cache dir | --no-cache]. It exits 1 when any
// problem remains in the selected packs; untagged models in packs the vocabulary lists as untagged, and keywords the
// vocabulary does not list yet, are reported, not failed. The vehicles' overlaps and sweeps are kept in the export cache
// the build uses (tools/generation.mjs, DEFAULT_CACHE), so a run reuses what a build or an earlier run measured.
/** @import { Vocabulary } from './taxonomy.mjs' */
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import process from 'node:process';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { CACHE_OPTIONS, cacheFolder } from './generation.mjs';
import { readMobRows, readRoster } from './layout.mjs';
import { readRecipes } from './recipes.mjs';
import { readSeveredParts } from './severedParts.mjs';
import { overlapReport, overlapResults, readSitePieces } from './siteOverlap.mjs';
import { installJsonnetSources } from './sources.mjs';
import { stowageReport } from './stowage.mjs';
import { swingReport, swingResults } from './swingClearance.mjs';
import { readVocabulary, taxonomyReport } from './taxonomy.mjs';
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

/** @param {readonly string[]} packs */
const inPacks = (packs) => (/** @type {{ pack: string }} */ entry) => packs.length === 0 || packs.includes(entry.pack);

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
// the placements output. The sites are read once for overlaps and swings. `cache` is the export cache folder, whose
// `overlap` and `swing` folders keep each vehicle's overlaps and sweep, and `prune` drops the entries no vehicle uses,
// as only a run over every vehicle may.
/**
 * @param {string} [root]
 * @param {{ cache?: string | undefined; prune?: boolean }} [options]
 */
export const vehicleReport = async (root = repo, { cache, prune = false } = {}) => {
  await installJsonnetSources();
  const pieces = readSitePieces(root);
  const overlaps = overlapReport(pieces, overlapResults(pieces, { cache, prune }).results);
  const swings = swingReport(pieces, (await swingResults(pieces, { cache, prune })).results);
  /** @param {readonly string[]} messages */
  const entries = (messages) => messages.map((message) => ({ message }));
  return {
    problems: entries([...overlaps.problems, ...swings.problems, ...stowageReport(root)]),
    unjudged: entries([...overlaps.notes, ...swings.notes]),
    swing: swings.exports,
  };
};

/**
 * @param {object} report
 * @param {readonly { pack: string; id: string }[]} report.untagged
 * @param {readonly Entry[]} report.unlisted
 * @param {readonly Entry[]} report.unjudged
 * @param {readonly Entry[]} report.problems
 */
function printReport({ untagged, unlisted, unjudged, problems }) {
  const byPack = Map.groupBy(untagged, ({ pack }) => pack);
  console.log(`untagged: ${untagged.length} model(s) in ${byPack.size} pack(s)`);
  for (const [pack, models] of byPack)
    console.log(`  ${pack} (${models.length}): ${models.map(({ id }) => id).join(' ')}`);
  console.log(`unlisted keywords: ${unlisted.length}`);
  for (const { message } of unlisted) console.log(`  ${message}`);
  console.log(`unjudged vehicle overlaps and swings: ${unjudged.length}`);
  for (const { message } of unjudged) console.log(`  ${message}`);
  console.log(`problems: ${problems.length}`);
  for (const { message } of problems) console.log(`  ${message}`);
}

async function main() {
  const { values } = parseArgs({
    options: {
      json: { type: 'boolean', default: false },
      pack: { type: 'string', multiple: true, default: [] },
      ...CACHE_OPTIONS,
    },
  });
  const report = sourceReport(await modelSources(repo), readVocabulary(repo));
  const inSelectedPacks = inPacks(values.pack);
  const vehicles = await vehicleReport(repo, { cache: cacheFolder(values) });
  const selected = {
    untagged: report.untagged.filter(inSelectedPacks),
    unlisted: report.unlisted.filter(inSelectedPacks),
    problems: [...report.problems.filter(inSelectedPacks), ...vehicles.problems],
    unjudged: vehicles.unjudged,
  };
  if (values.json) console.log(JSON.stringify(selected, null, 2));
  else printReport(selected);
  return selected.problems.length > 0 ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href)
  process.exitCode = await main();
