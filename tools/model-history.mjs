// @ts-check
// model-history.json: for each GLB model id and each vehicle id (its placements file), the release that introduced it,
// the release that last changed its file and the file's hash, so the showcase can say when a model appeared and
// moved. Builds are reproducible (the assets workflow holds two builds equal), so a hash differs between releases
// only when the model really changed. Each release carries the cumulative file, built from the previous release's;
// why the history is not read from git is that a model's id and source move, while its published bytes are what a
// consumer sees.
// A model absent from a release leaves the history, so one that returns is new again: a gap in the releases is a gap a
// consumer could have seen, and keeping the old entry would claim a continuity nobody can check.
// Usage: node tools/model-history.mjs release --tag <v*> --built <dir> --out <file>
//          merge the previous release's history
//        node tools/model-history.mjs fetch --out <file> [--optional]
//          the latest release's history, for the showcase
//        node tools/model-history.mjs backfill --out <file> --work <dir>
//          rebuild it by walking every release
//        node tools/model-history.mjs retired --history <file> --built <dir>
//          fail on a model the history's release held that the build drops unannounced
// The release commands read GitHub through `gh`.

/** @import { Manifest, ManifestModel, ManifestVehicle } from './manifest.mjs' */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import process from 'node:process';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { ROOT, repoUpgradesSince } from './changelog.mjs';
import { MANIFEST, RENAMES } from './manifest.mjs';

export const HISTORY_ASSET = 'model-history.json';

const VERSION = /^v(\d+)\.(\d+)\.(\d+)$/;

/**
 * @typedef {object} HistoryEntry A model's place in the releases: where it was introduced and last changed, and the hash
 * of its files then, which is null for models merged into one.
 * @property {string} introduced
 * @property {string} updated
 * @property {string | null} sha256
 */
/**
 * @typedef {object} ModelHistory What a release published: its version and each model's entry.
 * @property {string} version
 * @property {Readonly<Record<string, HistoryEntry>>} models
 */
/**
 * @typedef {object} Standing How a later build stands against a release's history for an id.
 * @property {string} introduced
 * @property {string} updated
 * @property {boolean} changed whether the build differs from the release's
 */
/** @typedef {Readonly<Record<string, string>>} Hashes id -> sha256 of the id's files */
/** @typedef {Readonly<Record<string, string>>} Renames retired id -> current id */

/**
 * @param {string} a
 * @param {string} b
 */
export function compareVersions(a, b) {
  /**
   * @param {string} v
   * @returns {[number, number, number]}
   */
  const parse = (v) => {
    const match = VERSION.exec(v);
    if (!match) throw new Error(`${v} is not a vMAJOR.MINOR.PATCH version`);
    return [Number(match[1]), Number(match[2]), Number(match[3])];
  };
  const [pa, pb] = [parse(a), parse(b)];
  return pa[0] - pb[0] || pa[1] - pb[1] || pa[2] - pb[2];
}

/**
 * @param {string} a
 * @param {string} b
 */
const earlierOf = (a, b) => (compareVersions(a, b) <= 0 ? a : b);
/**
 * @param {string} a
 * @param {string} b
 */
const laterOf = (a, b) => (compareVersions(a, b) >= 0 ? a : b);

/** @param {readonly string[]} tags */
const releaseVersions = (tags) => tags.filter((tag) => VERSION.test(tag)).sort(compareVersions);

/**
 * The release before `tag`, or the latest release when no tag is given; undefined when there is none.
 * @param {readonly string[]} tags
 * @param {string} [tag]
 */
export function previousTag(tags, tag) {
  const earlier = releaseVersions(tags).filter((v) => tag === undefined || compareVersions(v, tag) < 0);
  return earlier.at(-1);
}

// One file's hash is its bytes' alone, so a model that has only that file keeps the hash an earlier release gave it. A
// GLB states its own length, so files run end to end hash apart however their bytes are shared out.
/** @param {readonly string[]} files */
const sha256 = (files) =>
  files.reduce((hash, file) => hash.update(readFileSync(file)), createHash('sha256')).digest('hex');

/**
 * What of a manifest the hashes read: the models' files and each vehicle's placements file.
 * @typedef {object} Hashable
 * @property {readonly Pick<ManifestModel, 'id' | 'pack' | 'path' | 'smooth' | 'rigged'>[]} models
 * @property {readonly Pick<ManifestVehicle, 'id' | 'pack' | 'path'>[]} [vehicles]
 */

/**
 * id -> sha256 of the files a built tree's manifest names: a model's GLB, its smooth copy and its rigged GLB, so a
 * change to any is an update, or a vehicle's placements file, which is what a vehicle is made of beside the models at
 * its sites.
 * @param {string} built
 * @param {Hashable} manifest
 */
export function hashModels(built, manifest) {
  /** @type {Record<string, string>} */
  const hashes = {};
  /**
   * @param {string} id
   * @param {readonly { pack: string; path: string }[]} files
   */
  const add = (id, files) => {
    if (Object.hasOwn(hashes, id)) throw new Error(`${id} names more than one file to hash`);
    hashes[id] = sha256(files.map(({ pack, path }) => join(built, pack, path)));
  };
  for (const { id, pack, path, smooth, rigged } of manifest.models)
    if (path.endsWith('.glb')) add(id, [{ pack, path }, ...[smooth, rigged].flatMap((own) => (own ? [own] : []))]);
  for (const { id, pack, path } of manifest.vehicles ?? []) add(id, [{ pack, path }]);
  return hashes;
}

/**
 * The previous history's entries by the ids this release holds: renamed ids move, removed ones are dropped.
 * @param {ModelHistory | undefined} previous
 * @param {Hashes} hashes
 * @param {Renames} renames
 */
function carry(previous, hashes, renames) {
  /** @type {Record<string, HistoryEntry>} */
  const carried = {};
  for (const [id, entry] of Object.entries(previous?.models ?? {})) {
    const current = renames[id] ?? id;
    if (!Object.hasOwn(hashes, current)) continue;
    const kept = carried[current];
    carried[current] =
      kept === undefined
        ? entry
        : {
            introduced: earlierOf(kept.introduced, entry.introduced),
            updated: laterOf(kept.updated, entry.updated),
            sha256: null,
          };
  }
  return carried;
}

/**
 * The history after `version`. previous: the earlier release's history or undefined; hashes: the models of this
 * release; renames: retired id -> current id. A renamed model keeps its history, and merged models keep the earliest
 * introduction; merging counts as a change, since no one hash stands for both.
 * @param {object} release
 * @param {ModelHistory | undefined} [release.previous]
 * @param {string} release.version
 * @param {Hashes} release.hashes
 * @param {Renames} [release.renames]
 * @returns {ModelHistory}
 */
export function mergeHistory({ previous, version, hashes, renames = {} }) {
  const carried = carry(previous, hashes, renames);
  /** @type {Record<string, HistoryEntry>} */
  const models = {};
  for (const [id, sha256] of Object.entries(hashes).sort(([a], [b]) => (a < b ? -1 : 1))) {
    const was = carried[id];
    if (was === undefined) models[id] = { introduced: version, updated: version, sha256 };
    else models[id] = was.sha256 === sha256 ? was : { introduced: was.introduced, updated: version, sha256 };
  }
  return { version, models };
}

/**
 * How each id of a later build stands against a release's history, through the renames since: its two versions and
 * whether the build differs, or null when no release holds it.
 * @param {ModelHistory} history
 * @param {Hashes} hashes
 * @param {Renames} [renames]
 * @returns {Record<string, Standing | null>}
 */
export function standings(history, hashes, renames = {}) {
  const carried = carry(history, hashes, renames);
  return Object.fromEntries(
    Object.entries(hashes).map(
      /** @returns {[string, Standing | null]} */ ([id, hash]) => {
        const entry = carried[id];
        if (entry === undefined) return [id, null];
        return [id, { introduced: entry.introduced, updated: entry.updated, changed: entry.sha256 !== hash }];
      },
    ),
  );
}

/**
 * The ids a release's history holds that a later build drops unannounced: neither held, renamed, nor named in a drop
 * step of `upgrades`, the upgrade steps told since that release, a drop step being one that starts with "Drop" (see
 * changes/README.md). A consumer's saved id must keep resolving or be told it no longer will, and a model with no
 * successor is a step the consumer takes; a step that only mentions the id, such as one re-placing it, tells the
 * consumer nothing of its going.
 * @param {ModelHistory} history
 * @param {Hashes} hashes
 * @param {Renames} renames
 * @param {readonly string[]} upgrades
 */
export function silentRetirements(history, hashes, renames, upgrades) {
  /** @param {string} id */
  const told = (id) => upgrades.some((step) => /^Drop\b/.test(step) && step.includes(`\`${id}\``));
  return Object.keys(history.models)
    .filter((id) => !Object.hasOwn(hashes, renames[id] ?? id) && !told(id))
    .sort();
}

/**
 * A vehicle stands by its placements file and the models at its sites: it was introduced with its placements file, a
 * part's introduction says nothing of the vehicle, and it last changed when its placements or any part did. A part no
 * release holds is a change.
 * @param {Standing | null} own
 * @param {readonly (Standing | null)[]} parts
 * @returns {Standing | null}
 */
export function vehicleStanding(own, parts) {
  if (own === null) return null;
  const updates = [own.updated, ...parts.flatMap((part) => (part ? [part.updated] : []))];
  return {
    introduced: own.introduced,
    updated: updates.reduce(laterOf),
    changed: own.changed || parts.some((part) => part === null || part.changed),
  };
}

/** @param {string[]} args */
const gh = (...args) => execFileSync('gh', args, { encoding: 'utf8', maxBuffer: 2 ** 28 });
/**
 * @param {string} file
 * @returns {ModelHistory}
 */
export const readHistory = (file) => JSON.parse(readFileSync(file, 'utf8'));
/**
 * @param {string} file
 * @returns {Manifest}
 */
export const readManifest = (file) => JSON.parse(readFileSync(file, 'utf8'));

const releaseTags = () => {
  /** @type {{ tagName: string }[]} */
  const releases = JSON.parse(gh('release', 'list', '--json', 'tagName', '--limit', '1000'));
  return releases.map(({ tagName }) => tagName);
};

/**
 * @param {string} tag
 * @param {string} dir
 * @param {string[]} patterns
 */
function download(tag, dir, ...patterns) {
  mkdirSync(dir, { recursive: true });
  gh('release', 'download', tag, '--dir', dir, '--clobber', ...patterns.flatMap((p) => ['--pattern', p]));
}

/**
 * The history a release published, or undefined when it carries none.
 * @param {string} tag
 * @param {string} dir
 */
function publishedHistory(tag, dir) {
  /** @type {{ assets: { name: string }[] }} */
  const release = JSON.parse(gh('release', 'view', tag, '--json', 'assets'));
  if (!release.assets.some(({ name }) => name === HISTORY_ASSET)) return undefined;
  download(tag, dir, HISTORY_ASSET);
  return readHistory(join(dir, HISTORY_ASSET));
}

/**
 * @param {string} file
 * @param {ModelHistory} history
 */
const write = (file, history) => writeFileSync(file, `${JSON.stringify(history, null, 2)}\n`);

/** @typedef {'tag' | 'built' | 'out' | 'work' | 'history'} TextOption */
/** @typedef {Readonly<Partial<Record<TextOption, string>>> & { readonly optional: boolean }} Options */

/**
 * Refuses the command, naming every option it needs that is missing.
 * @template {TextOption} K
 * @param {string} command
 * @param {Options} values
 * @param {readonly K[]} needs
 * @returns {asserts values is Options & Readonly<Record<K, string>>}
 */
function assertOptions(command, values, needs) {
  const missing = needs.filter((option) => !values[option]).map((option) => `--${option}`);
  if (missing.length) throw new Error(`${command} needs ${missing.join(' and ')}`);
}

/** @param {Options} values */
function releaseCommand(values) {
  assertOptions('release', values, ['tag', 'built', 'out']);
  const { tag, built } = values;
  const out = resolve(values.out);
  const before = previousTag(releaseTags(), tag);
  /** @type {ModelHistory | undefined} */
  let previous;
  if (before !== undefined) {
    const dir = join(resolve(out, '..'), `.previous-${before}`);
    previous = publishedHistory(before, dir);
    rmSync(dir, { recursive: true, force: true });
    // A silent fresh start would stamp every model as introduced now, and that error could not be undone later.
    if (previous === undefined) {
      const backfill = `node tools/model-history.mjs backfill --out ${HISTORY_ASSET} --work <scratch dir>`;
      const advice = `build one with \`${backfill}\` and attach it to that release`;
      throw new Error(`${before} has no ${HISTORY_ASSET}; ${advice}`);
    }
  }
  const manifest = readManifest(join(built, MANIFEST));
  write(out, mergeHistory({ previous, version: tag, hashes: hashModels(built, manifest), renames: manifest.renames }));
}

/** @param {Options} values */
function fetchCommand(values) {
  assertOptions('fetch', values, ['out']);
  const out = resolve(values.out);
  const latest = previousTag(releaseTags());
  const history = latest === undefined ? undefined : publishedHistory(latest, join(resolve(out, '..'), '.latest'));
  rmSync(join(resolve(out, '..'), '.latest'), { recursive: true, force: true });
  if (history !== undefined) return write(out, history);
  const why = latest === undefined ? 'no release yet' : `${latest} has no ${HISTORY_ASSET}`;
  if (!values.optional) throw new Error(why);
  // What a missing history costs is the reader's to say, as the showcase and the retired gate lose different things.
  console.log(`no model history: ${why}`);
}

// Walks the releases oldest first, merging each one's models, so the result is what the release job would have written
// had it run at every tag. A release's archives are deleted once hashed.
/** @param {Options} values */
function backfillCommand(values) {
  assertOptions('backfill', values, ['out', 'work']);
  const out = resolve(values.out);
  /** @type {ModelHistory | undefined} */
  let history;
  for (const tag of releaseVersions(releaseTags())) {
    const dir = join(values.work, tag);
    download(tag, dir, MANIFEST, '*.tar.gz');
    for (const archive of readdirSync(dir).filter((f) => f.endsWith('.tar.gz'))) {
      execFileSync('tar', ['-C', dir, '-xzf', join(dir, archive)]);
    }
    const manifest = readManifest(join(dir, MANIFEST));
    const hashes = hashModels(dir, manifest);
    history = mergeHistory({ previous: history, version: tag, hashes, renames: manifest.renames });
    rmSync(dir, { recursive: true, force: true });
    const entries = Object.values(history.models);
    const added = entries.filter((m) => m.introduced === tag).length;
    const changed = entries.filter((m) => m.updated === tag && m.introduced !== tag).length;
    console.log(`${tag}: ${entries.length} models, ${changed} changed, ${added} new`);
  }
  // Without a release the loop wrote nothing, and a history of no release is no history to attach to one.
  if (history === undefined) throw new Error('there is no release to backfill the history from');
  write(out, history);
}

/** @param {Options} values */
function retiredCommand(values) {
  assertOptions('retired', values, ['history', 'built']);
  const { built } = values;
  const history = readHistory(values.history);
  const manifest = readManifest(join(built, MANIFEST));
  const upgrades = repoUpgradesSince(ROOT, history.version);
  const silent = silentRetirements(history, hashModels(built, manifest), manifest.renames, upgrades);
  if (silent.length) {
    const fix = `rename each in ${RENAMES}, or name it in a change note's upgrade step if it has no successor`;
    throw new Error(`${history.version} held ${silent.join(', ')}, which this build drops unannounced; ${fix}`);
  }
  console.log(`every model ${history.version} held is still held, renamed or told dropped`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [command = '', ...rest] = process.argv.slice(2);
  const { values } = parseArgs({
    args: rest,
    options: {
      tag: { type: 'string' },
      built: { type: 'string' },
      out: { type: 'string' },
      work: { type: 'string' },
      history: { type: 'string' },
      optional: { type: 'boolean', default: false },
    },
  });
  // Each command checks the options it needs.
  const commands = new Map([
    ['release', releaseCommand],
    ['fetch', fetchCommand],
    ['backfill', backfillCommand],
    ['retired', retiredCommand],
  ]);
  const run = commands.get(command);
  if (run === undefined) {
    throw new Error(`usage: node tools/model-history.mjs ${[...commands.keys()].join('|')} (see the file header)`);
  }
  run(values);
}
