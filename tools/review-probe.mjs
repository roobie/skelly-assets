// @ts-check
// Ranks the catalogue rows a reviewer has not looked at by what the review probes find in them, so a review starts
// with the rows most likely to need a fix. The shape probes read each row's built model (shapeProbe.mjs) and the run
// probes its pieces (runProbe.mjs); why this is a queue and not a check is in ../docs/decisions/0018-review-probes.md.
// Usage: node tools/review-probe.mjs --reviewed <verdicts.jsonl> --out <dir> [--renames <renames.json>] [--built built]
//   [--workers n] [id ...]
// The verdicts file holds one JSON object per line, and any line with an `id` marks that row reviewed. A row renamed
// since its review is found through the built manifest's renames and the `--renames` list of { id, newId }. With ids,
// only those rows are probed, reviewed or not. Writes <out>/queue.json: the rows with findings, most likely first, and
// the rows that could not be probed.
/** @import { Manifest } from './manifest.mjs' */
/** @import { SlottedPiece } from './pieceSolid.mjs' */
/** @import { StairRun, ThinRun } from './runProbe.mjs' */
/** @import { WorkerPool } from './workerPool.mjs' */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import process from 'node:process';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { compareCodeUnits } from './codeUnitOrder.mjs';
import { compileJsonnetFile } from './jsonnet/index.mjs';
import { MANIFEST } from './manifest.mjs';
import { INDEX } from './row-index.mjs';
import { stairRuns, thinRuns } from './runProbe.mjs';
import { SMOOTH_GRAIN } from './shapeProbe.mjs';
import { workerPool } from './workerPool.mjs';

const repo = resolve(import.meta.dirname, '..');
const CATALOGUE = join(repo, 'models/catalogue/sets', INDEX);

/** @typedef {{ id: string; voxelGrain?: number; parts: { family: string; params: Record<string, string> }[] }} ReviewRow What of a catalogue row the probes read; a compound part's `pieces` param is a JSON list. */
/** @typedef {{ probe: 'floating' | 'mirror' | 'quarter'; cells: number; of: number }} ShapeFinding What of a shape finding (shapeProbe.mjs) the queue reads. */
/** @typedef {({ probe: 'stair' } & StairRun) | ({ probe: 'thin' } & ThinRun)} RunFinding */
/** @typedef {ShapeFinding | RunFinding} Finding */

// The run findings of one catalogue row's compound pieces. A row drawn smooth has no lattice to break a thin wire, so
// only its staircases are looked for, at the finest grain any row is drawn at.
/**
 * @param {ReviewRow} row
 * @returns {RunFinding[]}
 */
export function rowRunFindings(row) {
  const pieces = row.parts
    .filter(({ family }) => family === 'compound')
    .flatMap(({ params }) => {
      if (params.pieces === undefined) throw new Error(`${row.id} has a compound part with no pieces`);
      /** @type {SlottedPiece[]} */
      const own = JSON.parse(params.pieces);
      return own;
    });
  return [
    ...stairRuns(pieces, row.voxelGrain ?? SMOOTH_GRAIN).map(
      /** @returns {RunFinding} */ (run) => ({ probe: 'stair', ...run }),
    ),
    ...(row.voxelGrain === undefined
      ? []
      : thinRuns(pieces, row.voxelGrain).map(/** @returns {RunFinding} */ (run) => ({ probe: 'thin', ...run }))),
  ];
}

// How sure a finding is that something is wrong, from 0 to 1: a shape finding by the share of cells it covers, and a
// run, which is a way of drawing that always breaks up, as sure as can be.
/** @param {Finding} finding */
const weight = (finding) => (finding.probe === 'stair' || finding.probe === 'thin' ? 1 : finding.cells / finding.of);

// The kind of defect each probe looks for: a slot that misses its mirror usually misses its quarter turn too, so the
// two count once.
/** @type {Readonly<Record<string, string>>} */
const DEFECT = { mirror: 'symmetry', quarter: 'symmetry' };

// The rows with findings, most likely to need a fix first: by how many kinds of defect the probes find, then by the
// surest finding.
/** @param {Readonly<Record<string, readonly Finding[]>>} found */
export function rankedQueue(found) {
  const ranked = Object.entries(found)
    .filter(([, findings]) => findings.length > 0)
    .map(([id, findings]) => ({
      id,
      defects: [...new Set(findings.map(({ probe }) => DEFECT[probe] ?? probe))].sort(),
      sure: Math.max(...findings.map(weight)),
      findings,
    }));
  return ranked.sort((a, b) => b.defects.length - a.defects.length || b.sure - a.sure || compareCodeUnits(a.id, b.id));
}

// The row ids a verdicts file marks reviewed, under their current ids: a review of a row since renamed counts for it.
/**
 * @param {string} text
 * @param {Readonly<Record<string, string>>} renames each retired id and the one that replaces it
 */
export function reviewedIds(text, renames) {
  const ids = text
    .split('\n')
    .filter((line) => line.trim())
    .flatMap((line) => {
      /** @type {{ id?: string }} */
      const verdict = JSON.parse(line);
      return verdict.id ? [verdict.id] : [];
    });
  return new Set(ids.map((id) => renames[id] ?? id));
}

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      reviewed: { type: 'string' },
      renames: { type: 'string' },
      out: { type: 'string' },
      built: { type: 'string', default: join(repo, 'built') },
      workers: { type: 'string' },
    },
  });
  if (!values.reviewed || !values.out)
    throw new Error('usage: review-probe.mjs --reviewed <verdicts.jsonl> --out <dir> [id ...]');
  const built = resolve(values.built);
  /** @type {Manifest} */
  const manifest = JSON.parse(readFileSync(join(built, MANIFEST), 'utf8'));
  /** @type {{ id: string; newId: string }[]} */
  const listed = values.renames ? JSON.parse(readFileSync(values.renames, 'utf8')) : [];
  const renames = {
    ...manifest.renames,
    ...Object.fromEntries(listed.map(/** @returns {[string, string]} */ ({ id, newId }) => [id, newId])),
  };
  const reviewed = reviewedIds(readFileSync(values.reviewed, 'utf8'), renames);
  /** @type {Record<string, ReviewRow[]>} */
  const catalogue = JSON.parse(compileJsonnetFile(CATALOGUE));
  const rows = Object.values(catalogue)
    .flat()
    .filter(({ id }) => (positionals.length > 0 ? positionals.includes(id) : !reviewed.has(id)));
  const models = new Map(manifest.models.map(({ id, pack, path }) => [id, join(built, pack, path)]));

  // shapeProbe.mjs is not type-checked, so its findings are typed here, where the queue reads them.
  /** @type {WorkerPool<(path: string) => ShapeFinding[]>} */
  const pool = workerPool(
    new URL('./shapeProbe.mjs', import.meta.url),
    'modelFindings',
    ...(values.workers ? [Number(values.workers)] : []),
  );
  /** @type {Record<string, Finding[]>} */
  const found = {};
  /** @type {Record<string, string>} */
  const failed = {};
  try {
    await Promise.all(
      rows.map(async (row) => {
        try {
          const model = models.get(row.id);
          /** @type {ShapeFinding[]} */
          const shapes = model === undefined ? [] : await pool.run(model);
          found[row.id] = [...shapes, ...rowRunFindings(row)];
        } catch (error) {
          failed[row.id] = error instanceof Error ? error.message : String(error);
        }
      }),
    );
  } finally {
    await pool.close();
  }

  const queue = rankedQueue(found);
  mkdirSync(values.out, { recursive: true });
  writeFileSync(join(values.out, 'queue.json'), `${JSON.stringify({ probed: rows.length, failed, queue }, null, 2)}\n`);
  const missing = rows.filter(({ id }) => !models.has(id)).length;
  console.log(`probed ${rows.length} rows (${missing} without a built model); ${queue.length} have findings`);
  for (const [id, message] of Object.entries(failed)) console.log(`FAILED ${id}: ${message}`);
  if (Object.keys(failed).length > 0) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) await main();
