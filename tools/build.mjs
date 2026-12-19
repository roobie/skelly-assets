// Builds the repo's models, mobs and sounds from their sources in models/ into a tree of GLB, data and audio files.
// Usage: node tools/build.mjs [--out dir] [--cache dir | --no-cache] [id ...], or node tools/build.mjs --shard i/n
// [--cache dir] to only fill the cache with one shard of every cached stage, which is the complete build's cacheable
// rows, mobs, vehicle overlaps and swings, rest checks and wield bakes. The cache is tools/generation.mjs,
// DEFAULT_CACHE, unless --cache names another; --no-cache generates every model. The build is the walk of the stage list
// in tools/stages.mjs, which says in what order and what each step reads and writes.
// With no ids it first holds every model's title and taxonomy to their rules and every vehicle's parts at different
// sites clear of each other (tools/sourceReport.mjs), then builds every id of the roster, models/export.json, every row
// of every recipe file in models/recipes/, every mob row and sound row, every vehicle's placements
// (tools/placements.mjs), each doll's rig (tools/dollRigExport.mjs), the player's baked wields and locomotion
// (tools/wields.mjs and tools/locomotion.mjs) and built/manifest.json over them, with each pack's dependencies
// (tools/packs.mjs) and the finish library (tools/manifest.mjs), and beside it the JSON Schema that checks it,
// built/manifest.schema.json. With ids it builds only those rows, a model's from the roster source or a recipe file, a
// mob's or a sound's, with no pack index, placements or manifest; referenced
// building-kit definitions still accompany their sidecars, so one model builds without the rest. Each model is written
// into --out (by default built/) at its pack's path (tools/layout.mjs, outputPath), with its sidecar; a roster-source id
// outside the roster is written flat, as its GLB alone, for comparison builds into a scratch folder. Needs the node in
// .node-version, which runs the TypeScript directly, and `npm ci` in tools.
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { CACHE_OPTIONS, cacheFolder, parseShard } from './generation.mjs';
import { walk } from './stages.mjs';

const repo = resolve(import.meta.dirname, '..');

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { out: { type: 'string', default: join(repo, 'built') }, ...CACHE_OPTIONS, shard: { type: 'string' } },
  });
  const cache = cacheFolder(values);
  if (values.shard !== undefined) {
    if (cache === undefined || positionals.length > 0) throw new Error('--shard fills a cache and takes no ids');
    const { failed } = await walk({ root: repo, cache, shard: parseShard(values.shard) });
    process.exitCode = failed ? 1 : 0;
    return;
  }
  const out = resolve(values.out);
  mkdirSync(out, { recursive: true });
  const ids = positionals.length > 0 ? new Set(positionals) : undefined;
  const { failed } = await walk({ root: repo, out, cache, ids });
  // Not process.exit: on a pipe stdout writes asynchronously, and exiting drops the report lines still queued.
  process.exitCode = failed ? 1 : 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main();
}
