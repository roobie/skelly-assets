// Holds every model's taxonomy to the vocabulary and its title to the title rule, every vehicle's parts at different
// sites clear of each other, swing clear of them as they open and every locker's stowage slots clear of each other and of
// its fit-out (tools/sourceReport.mjs), and lists the models without a category, for authors and tagging agents.
// tools/build.mjs runs the same reports before it builds anything, as the stage `sourceReport` of tools/stages.mjs.
// Usage: node tools/check-sources.mjs [--json] [--pack <packId> ...] [--cache dir | --no-cache]. It exits 1 when any
// problem remains in the selected packs; untagged models in packs the vocabulary lists as untagged, and keywords the
// vocabulary does not list yet, are reported, not failed. The vehicles' overlaps and sweeps are kept in the export cache
// the build uses (tools/generation.mjs, DEFAULT_CACHE), so a run reuses what a build or an earlier run measured.
/** @import { Entry } from './sourceReport.mjs' */
import { resolve } from 'node:path';
import process from 'node:process';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { CACHE_OPTIONS, cacheFolder } from './generation.mjs';
import { walk } from './stages.mjs';

const repo = resolve(import.meta.dirname, '..');

/** @param {readonly string[]} packs */
const inPacks = (packs) => (/** @type {{ pack: string }} */ entry) => packs.length === 0 || packs.includes(entry.pack);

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
  const { products, failed } = await walk({ root: repo, cache: cacheFolder(values), targets: ['sourceReport'] });
  if (failed || products.report === undefined) return 1;
  const { report } = products;
  const inSelectedPacks = inPacks(values.pack);
  const selected = {
    untagged: report.untagged.filter(inSelectedPacks),
    unlisted: report.unlisted.filter(inSelectedPacks),
    problems: [...report.problems.filter(inSelectedPacks), ...report.vehicle.problems],
    unjudged: report.vehicle.unjudged,
  };
  if (values.json) console.log(JSON.stringify(selected, null, 2));
  else printReport(selected);
  return selected.problems.length > 0 ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href)
  process.exitCode = await main();
