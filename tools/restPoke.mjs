// Proves that every fitted garment, a wearable drawn as worn pieces, leaves none of any doll poking through it at
// rest, and encloses what its pieces declare they cover. The cover check (tools/dollRig.mjs, `coverGaps`)
// counts a point a piece passes beneath as covered, so only the rest probe (site/clearance.mjs, `restClearance`) can
// see the skin standing out of the piece meant to cover it. A poke is allowed by models/rest-pokes.libsonnet: `poke`
// for one that is intended and says why, `unjudged` for one nobody has judged yet, which every run lists. Both name the
// doll they were judged on and are capped at the depth they were written for, and an entry that no longer applies
// fails. Why the check is a cached build check is in `docs/decisions/0019-garment-rest-check.md`.
/** @import { Vec3 } from './packages/construct/src/foundation/math.ts' */
/** @import { DollDressing, DressModel } from './dress.mjs' */
/** @import { GarmentProbe, GarmentTask, probeGarment } from './garmentProbe.mjs' */
/** @import { Shard } from './generation.mjs' */
/** @import { ResultFolder } from './packages/thing-export/src/cache.ts' */
/** @import { WorkerPool } from './workerPool.mjs' */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { join, resolve } from 'node:path';
import { dollDressings, dollModels, fittedGarments, wornPieces } from './dress.mjs';
import { readDressing } from './dressingFiles.mjs';
import { tagsOf } from './facetTerms.mjs';
import { shardUnits } from './generation.mjs';
import { evaluateJsonnet } from './jsonnet/index.mjs';
import { thingEntryFile } from './layout.mjs';
import { resultFolder } from './packages/thing-export/src/cache.ts';
import { pinnedFingerprint } from './pinnedFingerprint.mjs';
import { workerPool } from './workerPool.mjs';

const repo = resolve(import.meta.dirname, '..');
const EPSILON = 1e-9;
// Caps are written to the millimetre, so one a millimetre above its poke is as tight as content can state it.
const LOOSE = 1e-3;
/** @param {number} metres */
const millimetres = (metres) => (metres * 1e3).toFixed(1);

/**
 * A model's GLB and its things sidecar entry, as a built tree holds them or a build generates them.
 * @typedef {object} ModelFiles
 * @property {Buffer} glb
 * @property {{ anchors?: Readonly<Record<string, Vec3>> | undefined } & Pick<DressModel, 'covers' | 'soleLift'>} entry
 */

/**
 * A rest poke models/rest-pokes.libsonnet allows, to the `depth` (m) it was judged at on `doll`: one intended says why,
 * and one nobody has judged yet says what is left to judge.
 * @typedef {object} Allowance
 * @property {string} doll
 * @property {string} garment
 * @property {string} bone
 * @property {string} piece
 * @property {number} depth
 */
/** @typedef {Allowance & { why: string }} JudgedPoke */
/** @typedef {Allowance & { note: string }} Unjudged */
/** @typedef {{ pokes: readonly JudgedPoke[]; unjudged: readonly Unjudged[] }} Allowances */

/** @returns {Allowances} */
export const readRestPokes = (root = repo) => JSON.parse(evaluateJsonnet("import 'models/rest-pokes.libsonnet'", root));

// A doll and one garment's pieces as the probe takes them, plain data so a worker thread can run it: the dressing as
// the doll wears it, which holds its rig, each doll model's GLB and anchors, and each piece's GLB with the tags and
// declarations `wornPieces` reads.
/**
 * @param {string} garment
 * @param {{ models: readonly DressModel[]; dressing: DollDressing; doll: GarmentTask['doll'] }} context
 * @param {(id: string) => ModelFiles} filesOf
 * @returns {GarmentTask}
 */
function garmentTask(garment, { models, dressing, doll }, filesOf) {
  const tags = new Map(models.map(({ id, tags: own }) => [id, own]));
  const pieces = wornPieces(garment, models, dressing).map(({ model: id }) => {
    const { glb, entry } = filesOf(id);
    return {
      id,
      tags: tags.get(id),
      glb,
      ...(entry.covers ? { covers: entry.covers } : {}),
      ...(entry.soleLift === undefined ? {} : { soleLift: entry.soleLift }),
    };
  });
  return { garment, dressing, doll, pieces };
}

// The module a worker thread runs a probe in: the code a cached probe is keyed by, and no more, so a change to this
// driver misses nothing. A cached probe is only as good as the code and the runtime that made it.
const PROBE = new URL('./garmentProbe.mjs', import.meta.url);
const checkerHash = () => pinnedFingerprint(PROBE);
const CACHE_FOLDER = 'rest-poke';

// A GLB stands in the key by its digest: the key is what made the result, and the bytes are only how it was carried.
/** @param {Uint8Array} bytes */
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');
/** @param {GarmentTask} task */
export const keyedTask = (task) =>
  JSON.stringify(
    task,
    /**
     * @this {Record<string, unknown>}
     * @param {string} name
     * @param {unknown} value
     */
    function bytesByDigest(name, value) {
      const own = this[name];
      return own instanceof Uint8Array ? digest(own) : value;
    },
  );
/**
 * @param {GarmentTask} task
 * @param {string} checker
 */
const taskHash = (task, checker) =>
  createHash('sha256').update(checker).update(keyedTask(task)).digest('hex').slice(0, 32);

// The pokes and cover gaps of every fitted garment among `models` ({ id, tags }) on every doll, by doll
// then garment (`probeGarment`): from the cache folder when a garment's inputs and the checker are as they were, else
// probed on worker threads, one garment each, and kept. `modelOf(id)` gives a model's { glb, entry }, its GLB and model
// entry, from a built tree or as generated. With `shard`, only that shard of the garments is probed, so CI can spread a
// clean build's probes over runners like its models (tools/stages.mjs). With `prune`, entries no garment uses any more
// go, as a full build is the only run that knows them all.
/** @typedef {{ models: readonly DressModel[]; modelOf: (id: string) => Promise<ModelFiles> }} GeneratedModels */
/** @typedef {Record<string, Record<string, GarmentProbe>>} RestResults each garment's probe, by doll then garment */
/**
 * @param {GeneratedModels} generated
 * @param {{
 *   root?: string;
 *   cache?: string | undefined;
 *   workers?: number;
 *   prune?: boolean;
 *   shard?: Shard | undefined;
 *   checker?: string;
 * }} [options]
 * @returns {Promise<{ results: RestResults; reused: number; probed: number }>}
 */
export async function restPokeResults(
  { models, modelOf },
  { root = repo, cache, workers = availableParallelism(), prune = false, shard, checker = checkerHash() } = {},
) {
  const garments = fittedGarments(models).sort();
  const mine = shard === undefined ? garments : shardUnits(garments, shard);
  if (mine.length === 0) return { results: {}, reused: 0, probed: 0 };
  const dressings = dollDressings(readDressing(root));
  const pieceIds = dressings.flatMap((dressing) =>
    mine.flatMap((garment) => wornPieces(garment, models, dressing).map(({ model }) => model)),
  );
  const dollIds = dressings.flatMap(dollModels);
  /**
   * @param {string} id
   * @returns {Promise<[string, ModelFiles]>}
   */
  const loaded = async (id) => [id, await modelOf(id)];
  const files = new Map(await Promise.all([...new Set([...dollIds, ...pieceIds])].map(loaded)));
  /** @param {string} id */
  const filesOf = (id) => {
    const found = files.get(id);
    if (found === undefined) throw new Error(`rest check: no files of ${id}`);
    return found;
  };
  /** @type {RestResults} */
  const results = {};
  const tasks = dressings.flatMap((dressing) => {
    const doll = Object.fromEntries(
      dollModels(dressing).map((id) => {
        const { glb, entry } = filesOf(id);
        if (entry.anchors === undefined) throw new Error(`rest check: doll model ${id} has no anchors`);
        return [id, { glb, anchors: entry.anchors }];
      }),
    );
    /** @type {Record<string, GarmentProbe>} */
    const own = {};
    results[dressing.id] = own;
    return mine.map((garment) => {
      const task = garmentTask(garment, { models, dressing, doll }, filesOf);
      return { into: own, garment, task, hash: taskHash(task, checker) };
    });
  });
  /** @type {ResultFolder<GarmentProbe> | undefined} */
  const folder = cache === undefined ? undefined : resultFolder(resolve(cache), CACHE_FOLDER);
  /** @type {Map<string, GarmentProbe>} */
  const probes = new Map();
  const missing = [];
  for (const entry of tasks) {
    const stored = folder?.get(entry.hash);
    if (stored === undefined) missing.push(entry);
    else probes.set(entry.hash, stored);
  }
  if (missing.length > 0) {
    /** @type {WorkerPool<typeof probeGarment>} */
    const pool = workerPool(PROBE, 'probeGarment', Math.min(workers, missing.length));
    try {
      await Promise.all(
        missing.map(async ({ task, hash }) => {
          const probe = await pool.run(task);
          probes.set(hash, probe);
          folder?.put(hash, probe);
        }),
      );
    } finally {
      await pool.close();
    }
  }
  // In task order, not the order the workers finished in, so a hit and a fresh run list the garments alike.
  for (const { into, garment, hash } of tasks) {
    const probe = probes.get(hash);
    if (probe === undefined) throw new Error(`no probe of ${garment}`);
    into[garment] = probe;
  }
  if (prune) folder?.prune(new Set(tasks.map(({ hash }) => hash)));
  return { results, reused: tasks.length - missing.length, probed: missing.length };
}

// A declaration a worn piece does not enclose, which a consumer hiding the body by it would open to view.
/**
 * @param {string} doll
 * @param {string} garment
 * @param {GarmentProbe['gaps'][number]} gap
 */
const gapProblem = (doll, garment, { piece, side, name, open, at }) =>
  `${garment} on ${doll}: ${piece} (${side}) covers ${name} but would hide body it does not enclose: ${
    open === 'nothing' ? 'it names nothing there' : `${open} samples show, one at [${at.map((x) => x.toFixed(3))}]`
  }`;

// The report on every garment at rest, as { problems, notes }, from what `restPokeResults` returned and the allowances
// of models/rest-pokes.libsonnet, each of which names the doll it was judged on. A problem is a cover gap, which no
// entry allows, a poke that no entry covers to its depth, and an entry that is stale: its doll or garment is not among
// the results or nothing pokes there any more, or it is listed twice or capped above what it measures by more than a
// millimetre. A note is a poke marked `unjudged`, said again on every run.
/**
 * @param {RestResults} resultsByDoll
 * @param {Allowances} allowances
 */
export function restPokeReport(resultsByDoll, { pokes: judged, unjudged }) {
  const results = Object.entries(resultsByDoll).flatMap(([doll, own]) =>
    Object.entries(own).map(([garment, result]) => ({ doll, garment, ...result })),
  );
  const problems = results.flatMap(({ doll, garment, gaps }) => gaps.map((gap) => gapProblem(doll, garment, gap)));
  /** @type {string[]} */
  const notes = [];
  /** @param {Pick<Allowance, 'doll' | 'garment' | 'bone' | 'piece'>} pair */
  const pairOf = ({ doll, garment, bone, piece }) => `${doll}\0${garment}\0${bone}\0${piece}`;
  const allowed = new Map([...judged, ...unjudged].map((entry) => [pairOf(entry), entry]));
  const found = new Map();
  for (const { doll, garment, pokes } of results) {
    for (const poke of pokes) {
      found.set(pairOf({ doll, garment, ...poke }), poke);
      const cap = allowed.get(pairOf({ doll, garment, ...poke }))?.depth ?? 0;
      if (poke.depth <= cap + EPSILON) continue;
      const limit = cap > 0 ? `, more than the ${millimetres(cap)} mm allowed` : '';
      problems.push(
        `${garment} on ${doll}: the doll's ${poke.bone} pokes out of ${poke.piece} at rest by ${millimetres(poke.depth)} mm${limit}`,
      );
    }
  }
  const seen = new Set();
  /**
   * Holds the entry to what pokes, once; the poke it allows, if any.
   * @param {Allowance} entry
   */
  const checked = (entry) => {
    const pair = pairOf(entry);
    const where = `${entry.garment} on ${entry.doll}: allowed rest poke of ${entry.bone} out of ${entry.piece}`;
    const poke = found.get(pair);
    if (seen.has(pair)) problems.push(`${where} is listed twice`);
    else if (!poke) problems.push(`${where} is stale: nothing pokes there any more`);
    else if (entry.depth - poke.depth > LOOSE + EPSILON)
      problems.push(
        `${where} is capped at ${millimetres(entry.depth)} mm, far above the ${millimetres(poke.depth)} mm it measures`,
      );
    seen.add(pair);
    return poke;
  };
  for (const entry of judged) checked(entry);
  for (const entry of unjudged) {
    const poke = checked(entry);
    if (poke)
      notes.push(
        `${entry.garment} on ${entry.doll}: the doll's ${entry.bone} pokes out of ${entry.piece} at rest by ${millimetres(poke.depth)} mm and is not judged: ${entry.note}`,
      );
  }
  return { problems, notes };
}

// A built tree's models as `restPokeResults` reads them: `models` is the build's model list, each with its pack, GLB
// path and taxonomy, and every model entry is the thing export's sidecar beside its GLB.
/**
 * @param {string} out
 * @param {readonly { id: string; pack: string; path: string; taxonomy?: unknown }[]} models
 * @returns {GeneratedModels}
 */
export const treeModels = (out, models) => {
  const byId = new Map(models.map((model) => [model.id, model]));
  return {
    models: models.map(({ id, taxonomy }) => ({ id, tags: tagsOf(taxonomy) })),
    modelOf: async (id) => {
      const model = byId.get(id);
      if (model === undefined) throw new Error(`rest check: ${id} is not among the built models`);
      const { pack, path } = model;
      /** @type {ModelFiles['entry']} */
      const entry = JSON.parse(readFileSync(join(out, thingEntryFile(pack, id)), 'utf8'));
      return { glb: readFileSync(join(out, pack, path)), entry };
    },
  };
};

// The check over a model set, as `restPokeReport` gives it, with every garment probed or reused from the cache.
/**
 * @param {GeneratedModels} generated
 * @param {Parameters<typeof restPokeResults>[1]} [options]
 */
export const restPokeCheck = async (generated, { root = repo, ...options } = {}) =>
  restPokeReport((await restPokeResults(generated, { root, ...options })).results, readRestPokes(root));
