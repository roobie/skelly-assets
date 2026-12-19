// Change notes in changes/ and the CHANGELOG.md sections assembled from them; why, and the note format, are in
// changes/README.md.
// Usage: node tools/changelog.mjs check                 validate every pending note
//        node tools/changelog.mjs require-note <base>   fail unless a note was added since <base>
//        node tools/changelog.mjs require-consumer-note <base>
//                                                       fail unless a note was added since <base>, if it changed
//                                                       tools/consumerPaths.mjs
//        node tools/changelog.mjs unreleased            print the pending notes as a release body
//        node tools/changelog.mjs release <version>     write the version's section and delete its notes
//        node tools/changelog.mjs notes <version>       print the version's section as a release body
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const NOTES_DIR = 'changes';
const CHANGELOG = 'CHANGELOG.md';
const GUIDE = 'README.md';
const CONSUMER_PATHS_FILE = 'tools/consumerPaths.mjs';

// Breaking comes first because it is the one group a consumer must act on before upgrading.
/** @typedef {'breaking' | 'added' | 'changed' | 'fixed' | 'removed'} NoteType */
/**
 * A pending change note: a breaking one carries what a consumer does, the others do not.
 * @typedef {{ file: string; type: Exclude<NoteType, 'breaking'>; change: string }
 *   | { file: string; type: 'breaking'; change: string; upgrade: string }} Note
 */

/** @type {readonly NoteType[]} */
export const TYPES = ['breaking', 'added', 'changed', 'fixed', 'removed'];
/** @type {Readonly<Record<NoteType, string>>} */
const HEADINGS = { breaking: 'Breaking', added: 'Added', changed: 'Changed', fixed: 'Fixed', removed: 'Removed' };

const FRONT_MATTER = /^---\n((?:.*\n)*?)---\n([\s\S]*)$/;
// A breaking note's what-to-do follows this line, so the release can gather every step a consumer takes in one list.
const UPGRADE = /^Upgrade:[ \t]*$/m;

/** @param {string} version */
const plainVersion = (version) => version.replace(/^v/, '');
/** @param {string} name */
const isNote = (name) => name.endsWith('.md') && name !== GUIDE;
/** @param {string} type @returns {type is NoteType} */
const isType = (type) => TYPES.some((known) => known === type);

/**
 * Parses one note; throws with every problem it has, named by the note's file.
 * @param {string} text
 * @param {string} file
 * @returns {Note}
 */
export function parseNote(text, file) {
  const [, front, body] = FRONT_MATTER.exec(text.replaceAll('\r\n', '\n')) ?? [];
  if (front === undefined || body === undefined)
    throw new Error(`${file}: must start with front matter between --- lines`);
  /** @type {string[]} */
  const problems = [];
  /** @type {string | undefined} */
  let asked;
  for (const line of front.split('\n').filter((l) => l.trim())) {
    const field = /^(\w+):\s*(.*?)\s*$/.exec(line);
    if (!field) problems.push(`unreadable front matter line "${line}"`);
    else if (field[1] !== 'type') problems.push(`unknown field "${field[1]}"`);
    else asked = field[2];
  }
  /** @type {NoteType | undefined} */
  let type;
  if (!asked) problems.push(`missing type, one of: ${TYPES.join(', ')}`);
  else if (!isType(asked)) problems.push(`unknown type "${asked}", one of: ${TYPES.join(', ')}`);
  else type = asked;
  const [change, upgrade] = splitUpgrade(body);
  if (!change) problems.push('empty body');
  if (type === 'breaking') {
    if (upgrade && !problems.length) return { file, type, change, upgrade };
    if (!upgrade) problems.push('a breaking note needs an "Upgrade:" line followed by what a consumer must do');
  } else if (upgrade !== undefined) problems.push('only a breaking note has an "Upgrade:" block');
  else if (type !== undefined && !problems.length) return { file, type, change };
  throw new Error(`${file}: ${problems.join('; ')}`);
}

/**
 * A note body's change and its upgrade block, which is undefined when it has none.
 * @param {string} body
 * @returns {[string, string | undefined]}
 */
function splitUpgrade(body) {
  const marker = UPGRADE.exec(body);
  if (!marker) return [body.trim(), undefined];
  return [body.slice(0, marker.index).trim(), body.slice(marker.index + marker[0].length).trim()];
}

// A block that is already a list keeps its items; prose becomes one item.
/** @param {string} block */
const listItems = (block) => (block.startsWith('- ') ? block : `- ${block.split('\n').join('\n  ')}`);

/**
 * Reads every pending note in `dir`, ordered by file name; throws listing every invalid note.
 * @param {string} dir
 */
export function readNotes(dir) {
  const files = readdirSync(dir).filter(isNote).sort();
  /** @type {Note[]} */
  const notes = [];
  /** @type {string[]} */
  const problems = [];
  for (const file of files) {
    try {
      notes.push(parseNote(readFileSync(join(dir, file), 'utf8'), file));
    } catch (error) {
      problems.push(error instanceof Error ? error.message : String(error));
    }
  }
  if (problems.length) throw new Error(problems.join('\n'));
  return notes;
}

/**
 * Renders notes grouped by type as `### <Group>` lists: breaking first, then every upgrade step since `previous`
 * (the version a consumer moves from, if any), then the other types.
 * @param {readonly Note[]} notes
 * @param {string} [previous]
 */
export function renderGroups(notes, previous) {
  /**
   * @param {string} heading
   * @param {string[]} items
   */
  const group = (heading, items) => `### ${heading}\n\n${items.join('\n')}\n`;
  /** @param {NoteType} type */
  const ofType = (type) => notes.filter((note) => note.type === type);
  /** @type {string[]} */
  const groups = [];
  for (const type of TYPES) {
    if (!ofType(type).length) continue;
    groups.push(
      group(
        HEADINGS[type],
        ofType(type).map((note) => listItems(note.change)),
      ),
    );
    if (type === 'breaking') {
      groups.push(
        group(
          previous ? `Upgrading from ${plainVersion(previous)}` : 'Upgrading',
          notes.flatMap((note) => (note.type === 'breaking' ? [listItems(note.upgrade)] : [])),
        ),
      );
    }
  }
  return groups.join('\n');
}

/**
 * The newest version in the changelog, the one a consumer upgrades from.
 * @param {string} changelog
 */
export function newestVersion(changelog) {
  return /^## (\S+)/m.exec(changelog)?.[1];
}

/** @param {string} version */
const sectionStart = (version) => new RegExp(`^## ${plainVersion(version).replaceAll('.', '\\.')}(?= |$)`, 'm');

/**
 * Inserts the version's section above the newest one, keeping the file's front matter and preamble.
 * @param {string} changelog
 * @param {string} version
 * @param {string} date
 * @param {readonly Note[]} notes
 */
export function addSection(changelog, version, date, notes) {
  if (sectionStart(version).test(changelog))
    throw new Error(`${CHANGELOG} already has a section for ${plainVersion(version)}`);
  const section = `## ${plainVersion(version)} - ${date}\n\n${renderGroups(notes, newestVersion(changelog))}\n`;
  const newest = changelog.search(/^## /m);
  return newest < 0
    ? `${changelog.trimEnd()}\n\n${section.trimEnd()}\n`
    : changelog.slice(0, newest) + section + changelog.slice(newest);
}

/**
 * The groups of the version's section, without its heading, for a release body.
 * @param {string} changelog
 * @param {string} version
 */
export function versionSection(changelog, version) {
  const start = changelog.search(sectionStart(version));
  if (start < 0)
    throw new Error(`${CHANGELOG} has no section for ${plainVersion(version)}; run the release step before tagging`);
  const body = changelog.slice(changelog.indexOf('\n', start) + 1);
  const next = body.search(/^## /m);
  return `${(next < 0 ? body : body.slice(0, next)).trim()}\n`;
}

/**
 * The steps of an upgrade block, one per list item, each without its bullet.
 * @param {string} block
 */
const upgradeSteps = (block) =>
  listItems(block.trim())
    .split(/^- /m)
    .map((step) => step.trim())
    .filter(Boolean);

/**
 * Every upgrade step told since `version` was released: the pending notes' and those of the changelog's newer
 * sections, which release preparation gathered before the tag is built.
 * @param {string} changelog
 * @param {readonly Note[]} notes
 * @param {string} version
 */
export function upgradesSince(changelog, notes, version) {
  const start = changelog.search(sectionStart(version));
  if (start < 0) throw new Error(`${CHANGELOG} has no section for ${plainVersion(version)}`);
  const gathered = changelog
    .slice(0, start)
    .split(/^### Upgrading.*\n/m)
    .slice(1)
    .map((block) => block.replace(/^##[\s\S]*/m, ''));
  return [...gathered, ...notes.flatMap((note) => (note.type === 'breaking' ? [note.upgrade] : []))].flatMap(
    upgradeSteps,
  );
}

/**
 * Every upgrade step told since `version` in the repository at `root`.
 * @param {string} root
 * @param {string} version
 */
export const repoUpgradesSince = (root, version) =>
  upgradesSince(readFileSync(join(root, CHANGELOG), 'utf8'), readNotes(join(root, NOTES_DIR)), version);

/**
 * Moves the pending notes into the version's CHANGELOG section and deletes them.
 * @param {string} root
 * @param {string} version
 * @param {string} date
 */
export function release(root, version, date) {
  const dir = join(root, NOTES_DIR);
  const notes = readNotes(dir);
  if (!notes.length) throw new Error(`no change notes in ${NOTES_DIR}/ to release`);
  const path = join(root, CHANGELOG);
  writeFileSync(path, addSection(readFileSync(path, 'utf8'), version, date, notes));
  for (const note of notes) rmSync(join(dir, note.file));
  return notes;
}

/**
 * The notes a commit range adds or edits, so a PR's own note is told apart from those already pending. A release
 * deletes the notes it gathers, so every note standing at the base is still pending and an edit to one is the PR's.
 * @param {string} root
 * @param {string} base
 * @param {NodeJS.ProcessEnv} [env]
 */
export function touchedNotes(root, base, env = process.env) {
  const prefix = `${NOTES_DIR}/`;
  const out = execFileSync('git', ['diff', '--name-only', '--diff-filter=AM', base, 'HEAD', '--', prefix], {
    cwd: root,
    env,
    encoding: 'utf8',
  });
  return out
    .split('\n')
    .filter((path) => path.startsWith(prefix))
    .map((path) => path.slice(prefix.length))
    .filter((name) => !name.includes('/') && isNote(name));
}

/**
 * Whether a commit range changes tools/consumerPaths.mjs without adding or editing a note, which no label excuses:
 * a listed path moves only with a change note.
 * @param {string} root
 * @param {string} base
 * @param {NodeJS.ProcessEnv} [env]
 */
export function consumerPathsUnannounced(root, base, env = process.env) {
  const changed = execFileSync('git', ['diff', '--name-only', base, 'HEAD', '--', CONSUMER_PATHS_FILE], {
    cwd: root,
    env,
    encoding: 'utf8',
  });
  return changed.trim() !== '' && touchedNotes(root, base, env).length === 0;
}

const today = () => new Date().toISOString().slice(0, 10);

/** @param {readonly string[]} argv the command and its argument */
function main([command, arg]) {
  const notesDir = join(ROOT, NOTES_DIR);
  switch (command) {
    case 'check':
      console.log(`${readNotes(notesDir).length} change notes are valid`);
      return;
    case 'require-note': {
      if (!arg) throw new Error('usage: require-note <base>');
      const touched = touchedNotes(ROOT, arg);
      if (!touched.length) {
        throw new Error(
          `add or edit a change note under ${NOTES_DIR}/ (see ${NOTES_DIR}/${GUIDE}), ` +
            'or label the PR no-changelog if consumers notice nothing',
        );
      }
      console.log(`changes ${touched.join(' ')}`);
      return;
    }
    case 'require-consumer-note':
      if (!arg) throw new Error('usage: require-consumer-note <base>');
      if (consumerPathsUnannounced(ROOT, arg)) {
        throw new Error(
          `${CONSUMER_PATHS_FILE} changed: add or edit a change note under ${NOTES_DIR}/, whatever the PR's labels`,
        );
      }
      return;
    case 'unreleased':
      process.stdout.write(
        renderGroups(readNotes(notesDir), newestVersion(readFileSync(join(ROOT, CHANGELOG), 'utf8'))),
      );
      return;
    case 'release': {
      if (!arg) throw new Error('usage: release <version>');
      const notes = release(ROOT, arg, today());
      console.log(`wrote ${plainVersion(arg)} to ${CHANGELOG} from ${notes.length} notes and deleted them`);
      return;
    }
    case 'notes':
      if (!arg) throw new Error('usage: notes <version>');
      process.stdout.write(versionSection(readFileSync(join(ROOT, CHANGELOG), 'utf8'), arg));
      return;
    default:
      throw new Error(
        'usage: node tools/changelog.mjs check | require-note <base> | require-consumer-note <base> | ' +
          'unreleased | release <version> | notes <version>',
      );
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
