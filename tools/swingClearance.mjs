// @ts-check
// Proves that the parts of a vehicle that open swing clear of the rest of it. Each site whose part has a motion sweeps
// from rest to its stop against every other site's pieces and the ground, and every such site opens at once for a final
// pose that catches doors meeting each other. Contact is judged relative to rest: a pair counts only when it sinks a
// quarter grain deeper than it already does closed, so the overlaps the seating fits and the allowances of
// tools/siteOverlap.mjs already judge are not found again, while a thin lid crossing a thin lip is. A part that rides
// another (`rides` on its site) moves with it, its own motion if it has one nested inside its carrier's. A rider that
// does not move is part of its carrier's body and is not tested against it; one that moves is a body of its own, swept
// against its carrier and against the other riders of that carrier, both moving on the one clock, because a panel that
// folds onto its carrier meets it only while it moves. What a stowing slide hides is not there to meet anything, so it
// is left out while it is hidden. A contact is allowed by the vehicle's own placements: `swingContact` for one that is
// intended and says why, `swingUnjudged` for one nobody has judged yet, which every run lists. Both are capped at the
// depth they were written for, a variant shares its parent's, and an entry that no longer applies fails. The reason for
// the rules and the cost strategy are in `docs/decisions/0016-swing-check.md`.
/** @import { ResultFolder } from './packages/thing-export/src/cache.ts' */
/** @import { Shard } from './generation.mjs' */
/** @import { SitePieces, SiteVehicle } from './siteOverlap.mjs' */
/** @import { OpenContact } from './swingSweep.mjs' */
/** @import { Extent, SiteContact, SweepResult, SweepTask, sweepVehicle } from './vehicleSweep.mjs' */
/** @import { WorkerPool } from './workerPool.mjs' */
import { createHash } from 'node:crypto';
import { availableParallelism } from 'node:os';
import { resolve } from 'node:path';
import { shardUnits } from './generation.mjs';
import { pinnedFingerprint } from './importClosure.mjs';
import { resultFolder } from './packages/thing-export/src/cache.ts';
import { key } from './pairKey.mjs';
import { GROUND, millimetres } from './vehicleSweep.mjs';
import { workerPool } from './workerPool.mjs';

/**
 * A pair of sites that touch in a vehicle's sweep, as its moving site opens (`sweep`) or with both open.
 * @typedef {(OpenContact & { sweep: false }) | (OpenContact & { at: number; extent: Extent; sweep: true })} FoundContact
 */
/**
 * What a moving site touches, judged against its pair's entry: `message` is the problem when no entry covers it.
 * @typedef {{ other: string; depth: number; at: number | undefined; allowed: boolean; message?: string }} Touch
 */
/** @typedef {{ clear: number; stop?: string }} SwingExport A moving site's swing for the placements output. */
/**
 * A moving site's swing with its status and all it touches.
 * @typedef {SwingExport & { part: string | undefined; status: 'clear' | 'judged' | 'fails'; contacts: Touch[] }} Verdict
 */
/** @typedef {{ vehicle: string; sites: readonly [string, string]; message: string }} EntryProblem */
/** @typedef {ReturnType<typeof swingReport>} SwingReport */

const EPSILON = 1e-9;
const LOOSE = 1; // grains a cap may exceed the depth it was measured at
/**
 * `value` as JSON would carry it, so the task a sweep is keyed by (as JSON) is the task the worker is posted: no key
 * holds undefined, and a negative zero is zero.
 * @template T
 * @param {T} value
 * @returns {T}
 */
const plain = (value) => {
  if (Array.isArray(value)) return /** @type {T} */ (value.map(plain));
  if (value !== null && typeof value === 'object') {
    return /** @type {T} */ (
      Object.fromEntries(
        Object.entries(value)
          .filter(([, inner]) => inner !== undefined)
          .map(([name, inner]) => [name, plain(inner)]),
      )
    );
  }
  return /** @type {T} */ (value === 0 ? 0 : value);
};

/**
 * What a swept vehicle's report is about: the moving sites of each vehicle with their parts' motions. Every site of a
 * vehicle goes in, because a moving part meets them all.
 * @param {Pick<SitePieces, 'grain' | 'motions' | 'vehicles'>} pieces
 * @returns {Record<string, SweepTask>}
 */
export function sweepTasks({ grain, motions, vehicles }) {
  return Object.fromEntries(
    Object.entries(vehicles)
      .filter(([, { sites }]) => sites.some(({ part }) => motions[part]))
      .map(([vehicle, { forward, sites }]) => {
        const parts = new Set(sites.map(({ part }) => part));
        const used = Object.fromEntries(Object.entries(motions).filter(([part]) => parts.has(part)));
        return [
          vehicle,
          plain({
            grain,
            forward,
            motions: used,
            sites: sites.map(({ id, part, at, mirror, rides, pieces }) => ({ id, part, at, mirror, rides, pieces })),
          }),
        ];
      }),
  );
}

// The module a worker thread runs a sweep in: the code a cached sweep is keyed by, and no more, so a change to this
// driver misses nothing. A cached sweep is only as good as the code and the runtime that made it.
const SWEEP = new URL('./vehicleSweep.mjs', import.meta.url);
const checkerHash = () => pinnedFingerprint(SWEEP);

/**
 * What a sweep's key is made of beside the checker: the task as JSON, which holds all of it only while a task is plain data.
 * @param {SweepTask} task
 */
export const keyedTask = (task) => JSON.stringify(task);
/**
 * @param {SweepTask} task
 * @param {string} checker
 */
const taskHash = (task, checker) =>
  createHash('sha256').update(checker).update(keyedTask(task)).digest('hex').slice(0, 32);
const CACHE_FOLDER = 'swing';

// The sweeps of every vehicle with a moving part: from the cache folder when a vehicle's inputs and the checker are as
// they were, else swept on worker threads, one vehicle each, and kept. Vehicles with the same inputs share one sweep.
// `checker` is the fingerprint of the code that sweeps, which a test may change. With `shard`, only that shard of the
// distinct sweeps is made, so CI can spread a clean build's sweeps over runners like its models (tools/build.mjs,
// fillCacheShard). With `prune`, entries no vehicle uses any more go, as a full build is the only run that knows them all.
/**
 * @param {Pick<SitePieces, 'grain' | 'motions' | 'vehicles'>} data
 * @param {{
 *   cache?: string | undefined;
 *   workers?: number;
 *   prune?: boolean;
 *   shard?: Shard | undefined;
 *   checker?: string;
 * }} [options]
 */
export async function swingResults(
  data,
  { cache, workers = availableParallelism(), prune = false, shard, checker = checkerHash() } = {},
) {
  const tasks = sweepTasks(data);
  /** @type {ResultFolder<SweepResult> | undefined} */
  const folder = cache === undefined ? undefined : resultFolder(resolve(cache), CACHE_FOLDER);
  /** @type {Map<string, { task: SweepTask; vehicles: string[] }>} */
  const byHash = new Map();
  for (const [vehicle, task] of Object.entries(tasks)) {
    const hash = taskHash(task, checker);
    byHash.set(hash, { task, vehicles: [...(byHash.get(hash)?.vehicles ?? []), vehicle] });
  }
  /** @type {Map<string, SweepResult>} */
  const swept = new Map();
  /** @type {[string, SweepTask][]} */
  const missing = [];
  const mine = shard === undefined ? [...byHash] : shardUnits([...byHash], shard);
  for (const [hash, { task }] of mine) {
    const stored = folder?.get(hash);
    if (stored === undefined) missing.push([hash, task]);
    else swept.set(hash, stored);
  }
  if (missing.length > 0) {
    /** @type {WorkerPool<typeof sweepVehicle>} */
    const pool = workerPool(SWEEP, 'sweepVehicle', Math.min(workers, missing.length));
    try {
      await Promise.all(
        missing.map(async ([hash, task]) => {
          const result = await pool.run(task);
          swept.set(hash, result);
          folder?.put(hash, result);
        }),
      );
    } finally {
      await pool.close();
    }
  }
  if (prune) folder?.prune(new Set(byHash.keys()));
  /** @type {Record<string, SweepResult>} */
  const results = {};
  for (const [hash, { vehicles }] of byHash) {
    const result = swept.get(hash);
    if (result !== undefined) for (const vehicle of vehicles) results[vehicle] = result;
  }
  return { results, reused: mine.length - missing.length, swept: missing.length };
}

/**
 * Every pair of sites that touch in a vehicle's sweep, by pair key: the deepest the pair reaches whether one opens
 * against the other or both are open, `at` the clock at which the first of its sites, the one whose sweep reaches
 * deepest, touches the other, and `sweep` whether that is the case.
 * @param {SweepResult} result
 * @returns {Map<string, FoundContact>}
 */
export function foundContacts(result) {
  /** @type {Map<string, FoundContact>} */
  const found = new Map();
  for (const [site, { contacts, extent }] of Object.entries(result.sites)) {
    for (const contact of contacts) {
      const pair = key(site, contact.other);
      const seen = found.get(pair);
      if (!seen || contact.depth > seen.depth) {
        found.set(pair, {
          sites: [site, contact.other],
          depth: contact.depth,
          pieces: contact.pieces,
          at: contact.at,
          extent,
          sweep: true,
        });
      }
    }
  }
  for (const touch of result.open) {
    const pair = key(...touch.sites);
    const seen = found.get(pair);
    if (!seen) found.set(pair, { ...touch, sweep: false });
    else if (touch.depth > seen.depth) found.set(pair, { ...seen, depth: touch.depth, pieces: touch.pieces });
  }
  return found;
}

/**
 * The first contact a sweep found, or null.
 * @param {{ contacts: readonly SiteContact[] }} sweep
 */
const firstContact = ({ contacts }) => {
  /** @type {SiteContact | null} */
  let first = null;
  for (const contact of contacts) if (first === null || contact.at < first.at) first = contact;
  return first;
};

/**
 * What a vehicle with no moving part is swept as: nothing moves and nothing touches, so the entries and riders it lists
 * are still held to that.
 * @type {SweepResult}
 */
const NO_SWEEP = { sites: {}, open: [] };

/**
 * The report on every vehicle's swings, from the sweeps `swingResults` returned. A problem is a contact that no
 * `swingContact` or `swingUnjudged` entry covers to its depth, and an entry that is stale: nothing touches there any
 * more, or it is listed twice or capped far above what it measures. A note is a contact marked `swingUnjudged`, said
 * again on every run. `exports` is each moving site's swing, the part of its stop it opens before the first contact
 * and what it touches there, for the placements output. `verdicts` is the same per moving site with its `status`
 * (`clear`, `judged` when every contact is allowed, `fails`) and all it touches, each with the problem message when no
 * entry covers it, for a tool that shows them (the vehicle authoring tool). `entryProblems` is the part of `problems`
 * that is an entry gone stale or capped far above its contact, with its vehicle and the entry's sites, for a tool that
 * moves a motion and so wears entries out.
 * @param {Pick<SitePieces, 'grain' | 'vehicles'>} pieces
 * @param {Readonly<Record<string, SweepResult>>} results
 */
export function swingReport({ grain, vehicles }, results) {
  /** @type {string[]} */
  const problems = [];
  /** @type {EntryProblem[]} */
  const entryProblems = [];
  /** @type {string[]} */
  const notes = [];
  /** @type {Record<string, Record<string, SwingExport>>} */
  const exports = {};
  /** @type {Record<string, Record<string, Verdict>>} */
  const verdicts = {};
  for (const [vehicle, { parent, sites, swingContacts, swingUnjudged }] of Object.entries(vehicles)) {
    const result = results[vehicle] ?? NO_SWEEP;
    const partOf = new Map(sites.map(({ id, part }) => [id, part]));
    partOf.set(GROUND, 'the ground');
    /** @type {Map<string, string>} */
    const carrierOf = new Map(sites.flatMap(({ id, rides }) => (rides ? [[id, rides]] : [])));
    for (const [rider, carrier] of carrierOf) {
      let moves = false;
      /** @type {string | undefined} */
      let at = rider;
      while (at !== undefined) {
        moves ||= Boolean(result.sites[at]);
        at = carrierOf.get(at);
      }
      if (!moves) problems.push(`${vehicle}: ${rider} rides ${carrier}, and neither is a part that moves`);
    }
    const found = foundContacts(result);
    /** @type {SiteVehicle | undefined} */
    const family = parent === null ? undefined : vehicles[parent];
    const inherited = [...(family?.swingContacts ?? []), ...(family?.swingUnjudged ?? [])];
    const entries = [...swingContacts, ...swingUnjudged];
    const allowed = new Map([...inherited, ...entries].map((entry) => [key(...entry.sites), entry]));
    const inheritedPairs = new Set(inherited.map((entry) => key(...entry.sites)));
    /**
     * A contact as the problem it is when no entry covers it to its depth, else undefined.
     * @param {FoundContact} contact
     * @param {number} cap
     */
    const problemOf = (contact, cap) => {
      if (contact.depth <= cap + EPSILON) return undefined;
      const [a, b] = contact.sites;
      const limit = cap > 0 ? `, more than the ${millimetres(cap)} mm allowed` : '';
      const depth = `${millimetres(contact.depth)} mm (${contact.pieces[0]} in ${contact.pieces[1]})`;
      if (!contact.sweep)
        return `${vehicle}: ${partOf.get(a)} at ${a} and ${partOf.get(b)} at ${b} meet with both open by ${depth}${limit}`;
      const opened = contact.extent
        ? `${Math.round(contact.at * contact.extent.total)}${contact.extent.unit} of ${contact.extent.total}${contact.extent.unit}`
        : `${Math.round(contact.at * 100)}% of its way`;
      return `${vehicle}: ${partOf.get(a)} at ${a} swings into ${partOf.get(b)} at ${b} from ${opened}, reaching ${depth} by its stop${limit}`;
    };
    /** @param {readonly [string, string]} sites */
    const capOf = (sites) => allowed.get(key(...sites))?.depth ?? 0;
    for (const contact of found.values()) {
      const message = problemOf(contact, capOf(contact.sites));
      if (message) problems.push(message);
    }
    // What each moving site touches, from its own sweep and from the all-open pose, each judged against its pair's entry.
    /** @type {Map<string, Touch[]>} */
    const touches = new Map();
    /** @param {FoundContact} contact */
    const touched = (contact) => {
      const [site, other] = contact.sites;
      const message = problemOf(contact, capOf(contact.sites));
      touches.set(site, [
        ...(touches.get(site) ?? []),
        {
          other,
          depth: Math.round(contact.depth * 1e4) / 1e4,
          at: contact.sweep ? contact.at : undefined,
          allowed: message === undefined,
          ...(message ? { message } : {}),
        },
      ]);
    };
    for (const [site, { contacts, extent }] of Object.entries(result.sites)) {
      for (const { other, ...contact } of contacts) touched({ ...contact, sites: [site, other], extent, sweep: true });
    }
    for (const touch of result.open) {
      const [a, b] = touch.sites;
      touched({ ...touch, sweep: false });
      touched({ ...touch, sites: [b, a], sweep: false });
    }
    /** @type {Set<string>} */
    const seen = new Set();
    for (const entry of entries) {
      const pair = key(...entry.sites);
      const [a, b] = entry.sites;
      const where = `${vehicle}: allowed swing contact of ${a} and ${b}`;
      const contact = found.get(pair);
      /** @param {string} message */
      const worn = (message) => {
        problems.push(message);
        entryProblems.push({ vehicle, sites: entry.sites, message });
      };
      if (seen.has(pair) || inheritedPairs.has(pair)) problems.push(`${where} is listed twice`);
      else if (!contact) worn(`${where} is stale: nothing touches there any more`);
      else if (entry.depth - contact.depth > LOOSE * grain) {
        const [capped, measures] = [entry.depth, contact.depth].map(millimetres);
        worn(`${where} is capped at ${capped} mm, far above the ${measures} mm it measures`);
      }
      seen.add(pair);
      if (contact && swingUnjudged.includes(entry)) {
        notes.push(
          `${vehicle}: ${partOf.get(a)} at ${a} and ${partOf.get(b)} at ${b} touch by ${millimetres(contact.depth)} mm as they open and are not judged: ${entry.note}`,
        );
      }
    }
    if (!results[vehicle]) continue;
    /** @type {[string, SwingExport][]} */
    const moving = Object.entries(result.sites).map(([site, { clear, contacts }]) => {
      const first = firstContact({ contacts });
      return [site, { clear: Math.round(clear * 1e4) / 1e4, ...(first ? { stop: first.other } : {}) }];
    });
    exports[vehicle] = Object.fromEntries(moving);
    verdicts[vehicle] = Object.fromEntries(
      moving.map(([site, swing]) => {
        const contacts = touches.get(site) ?? [];
        const status = contacts.some(({ allowed }) => !allowed) ? 'fails' : contacts.length > 0 ? 'judged' : 'clear';
        return [site, { part: partOf.get(site), ...swing, status, contacts }];
      }),
    );
  }
  return { problems, entryProblems, notes, exports, verdicts };
}
