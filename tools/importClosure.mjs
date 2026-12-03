// @ts-check
// The files a module runs: itself and every local module and JSON file it imports, through any number of imports. A
// cache keys its entries by the code that made them (packages/thing-export/src/cache.ts, codeFingerprint), and a list of
// that code kept by hand misses the import nobody added to it, which then serves stale entries; the closure cannot.
//
// Imports are found by a lexical scan, as tools/sources.mjs finds Jsonnet's, since a specifier is a literal wherever a
// module names what it runs. A match the runtime would never import, such as one in a string, at most widens a
// closure. An import whose specifier is computed cannot be traced, so it is refused, as is a relative import of a file
// that is not there: a closure that left either out would key an entry by less than made it.
import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { createRequire, findPackageJSON, isBuiltin } from 'node:module';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { codeFingerprint } from './packages/thing-export/src/cache.ts';

// Files are named by their real paths, so one reached through a link is one file.
const here = realpathSync(import.meta.dirname);

// A module's types are erased before it runs, so `import type` and a JSDoc `@import` are not followed: what they name
// cannot change what the module makes.
const STATIC = /(?<![@\w.$])(?:import|export)\s+(type\s+)?(?:[^'"`;]*?\bfrom\s*)?(['"])([^'"\n]+)\2/g;
const DYNAMIC = /(?<![@\w.$])import\s*\(\s*(?:(['"`])([^'"`\n]*)\1\s*[,)])?/g;
// A worker thread's module is named by a URL beside the module that starts it (tools/workerPool.mjs).
const WORKER_URL = /\bnew\s+URL\(\s*(['"])(\.[^'"\n]*\.(?:mjs|js|ts))\1\s*,\s*import\.meta\.url\s*\)/g;
const SCANNED = /\.(?:mjs|js|ts|mts)$/;

// The one module that imports by a computed specifier: a pool's thread imports the module its pool was made with,
// which is traced where the pool is made, by the URL that names it or as the importer itself.
const NAMED_BY_THEIR_POOL = new Set([join(here, 'poolWorker.mjs')]);

/**
 * The specifiers `file` imports at runtime.
 * @param {string} file
 * @param {string} text
 */
const specifiersOf = (file, text) => {
  /** @type {string[]} */
  const found = [];
  for (const [, typeOnly, , specifier] of text.matchAll(STATIC)) {
    if (typeOnly === undefined && specifier !== undefined) found.push(specifier);
  }
  for (const [, , specifier] of text.matchAll(DYNAMIC)) {
    if (specifier !== undefined && !specifier.includes('${')) found.push(specifier);
    else if (!NAMED_BY_THEIR_POOL.has(file))
      throw new Error(`${file}: an import of a computed specifier cannot be traced; import a string literal`);
  }
  for (const [, , specifier] of text.matchAll(WORKER_URL)) if (specifier !== undefined) found.push(specifier);
  return found;
};

/**
 * The real folder of the package a bare specifier names from `importer`, or nothing when no node_modules holds it.
 * @param {string} importer
 * @param {string} specifier
 */
const packageFolder = (importer, specifier) => {
  try {
    const manifest = findPackageJSON(specifier, pathToFileURL(importer));
    return manifest === undefined ? undefined : dirname(realpathSync(manifest));
  } catch (error) {
    if (/** @type {NodeJS.ErrnoException} */ (error).code === 'ERR_MODULE_NOT_FOUND') return undefined;
    throw error;
  }
};

/**
 * The local file a specifier names, or the folder of the package of node_modules it names, whose version the lockfile
 * pins, or the module of the runtime it names, which the Node version pins, or nothing for a package a browser page's
 * import map names. A workspace package resolves through node_modules to its own folder, which is local.
 * @param {string} importer
 * @param {string} specifier
 * @returns {{ local: string } | { module: string } | { builtin: string } | undefined}
 */
const resolveImport = (importer, specifier) => {
  if (specifier.startsWith('.')) {
    const path = resolve(dirname(importer), specifier);
    if (!existsSync(path) || !statSync(path).isFile())
      throw new Error(`${importer}: imports ${specifier}, which is no file, so its closure cannot be keyed`);
    return { local: realpathSync(path) };
  }
  if (isBuiltin(specifier)) return { builtin: specifier };
  // The package's folder is found from its manifest, not by resolving a file, since a package that exports only for
  // `import` has no file `require` resolves.
  const folder = packageFolder(importer, specifier);
  if (folder?.split(sep).includes('node_modules')) return { module: folder };
  try {
    return { local: realpathSync(createRequire(importer).resolve(specifier)) };
  } catch (cause) {
    // A package node_modules does not hold is a browser page's, named by its import map. One it holds as a link to a
    // local folder is a workspace package, whose module is code to key by, so failing to find it is refused.
    if (folder === undefined) return undefined;
    throw new Error(`${importer}: imports ${specifier} of a workspace package, which does not resolve`, { cause });
  }
};

/**
 * @typedef {{ local: string[]; modules: string[]; builtins: string[] }} Imports A file's imports: local files, package
 * folders of node_modules, and modules of the runtime.
 */
/** @type {Map<string, Imports>} */
const direct = new Map();
/**
 * @param {string} file
 * @returns {Imports}
 */
const importsOf = (file) => {
  const known = direct.get(file);
  if (known) return known;
  const specifiers = SCANNED.test(file) ? specifiersOf(file, readFileSync(file, 'utf8')) : [];
  const resolved = specifiers.flatMap((specifier) => resolveImport(file, specifier) ?? []);
  /** @type {Imports} */
  const imports = {
    local: [...new Set(resolved.flatMap((found) => ('local' in found ? found.local : [])))],
    modules: [...new Set(resolved.flatMap((found) => ('module' in found ? found.module : [])))],
    builtins: [...new Set(resolved.flatMap((found) => ('builtin' in found ? found.builtin : [])))],
  };
  direct.set(file, imports);
  return imports;
};

/**
 * The files the entry modules run, the entries among them, the package folders of node_modules they import by name, and
 * the modules of the runtime they import. A module is read once a process, so this is of the files as they were when
 * first asked for.
 * @param {readonly (string | URL)[]} entries
 */
const walk = (entries) => {
  /** @type {Set<string>} */
  const seen = new Set();
  /** @type {Set<string>} */
  const modules = new Set();
  /** @type {Set<string>} */
  const builtins = new Set();
  /** @param {string} file */
  const visit = (file) => {
    if (seen.has(file)) return;
    seen.add(file);
    const imports = importsOf(file);
    for (const module of imports.modules) modules.add(module);
    for (const builtin of imports.builtins) builtins.add(builtin);
    for (const imported of imports.local) visit(imported);
  };
  for (const entry of entries) visit(realpathSync(entry instanceof URL ? fileURLToPath(entry) : resolve(entry)));
  return { files: [...seen].sort(), modules: [...modules].sort(), builtins: [...builtins].sort() };
};

/**
 * Every file the entry modules run, the entries among them, as sorted absolute paths.
 * @param {readonly (string | URL)[]} entries
 * @returns {string[]}
 */
export const importClosure = (entries) => walk(entries).files;

const LOCKFILE = join(here, 'package-lock.json');

/**
 * The code a cache keys the work of `entries` by, as paths from `root` for codeFingerprint: their import closure, and
 * the whole lockfile, which pins every package the closure takes from node_modules. The export path keeps it whole: the
 * width is the trade D-RWOSOEYLCPVPYW6M accepted, and B-SV5D5VT7NXJBQEER revisits it. A cache whose work runs few
 * packages keys by `pinnedClosure` instead, so a lockfile change misses it only when it touches one of them.
 * @param {string} root
 * @param {readonly (string | URL)[]} entries
 */
export const closureCode = (root, entries) => [LOCKFILE, ...importClosure(entries)].map((file) => relative(root, file));

/**
 * The lockfile key of a package from its folder: the folder's path from the lockfile's, which npm nests under the
 * package that needs a version other than the one hoisted.
 * @param {string} lockfolder
 * @param {string} folder
 */
const packageKey = (lockfolder, folder) => {
  const key = relative(lockfolder, folder).split(sep).join('/');
  if (key.startsWith('..')) throw new Error(`${folder}: a package of node_modules the lockfile does not pin`);
  return key;
};

/** @typedef {Readonly<Record<string, string>>} Needs A package's dependencies, by name. */
/**
 * @typedef {{
 *   version?: string; resolved?: string; integrity?: string; link?: boolean;
 *   dependencies?: Needs; optionalDependencies?: Needs; peerDependencies?: Needs;
 *   peerDependenciesMeta?: Readonly<Record<string, { optional?: boolean }>>;
 * }} LockEntry
 */

/**
 * The lockfile entry that npm's nested lookup gives a package's dependency: the one nested under the package, else
 * under the package that holds it, up to the hoisted one.
 * @param {Readonly<Record<string, LockEntry>>} entries
 * @param {string} from the lockfile key of the package that depends
 * @param {string} name
 */
const dependencyKey = (entries, from, name) => {
  for (let base = from; ; base = base.slice(0, base.lastIndexOf('/node_modules/'))) {
    const candidate = `${base}/node_modules/${name}`;
    if (entries[candidate] !== undefined) return candidate;
    if (!base.includes('/node_modules/')) break;
  }
  return entries[`node_modules/${name}`] === undefined ? undefined : `node_modules/${name}`;
};

/**
 * What a cache keys the work of `entries` by when it keys the packages they run by their own lockfile entries, not by
 * the whole lockfile: `code` is their import closure as paths from `root` for codeFingerprint, and `pins` the lockfile
 * entry of each package the closure imports and of each package that one needs, by lockfile key, as what names the
 * bytes installed: version, source, integrity and link. A dependency the lockfile lacks is refused, unless it is
 * optional: an optional dependency, or a peer marked optional, that is not installed is no part of what runs.
 * @param {string} root
 * @param {readonly (string | URL)[]} entries
 * @param {string} [lockfile]
 * `builtins` are the modules of the runtime the closure imports, which the Node version pins: a check whose work must
 * not read the machine asserts there are none.
 * @returns {{ code: string[]; pins: Record<string, unknown>; builtins: string[] }}
 */
export const pinnedClosure = (root, entries, lockfile = LOCKFILE) => {
  const { files, modules, builtins } = walk(entries);
  /** @type {Readonly<Record<string, LockEntry>>} */
  const locked = JSON.parse(readFileSync(lockfile, 'utf8')).packages;
  const lockfolder = dirname(lockfile);
  /** @type {Record<string, unknown>} */
  const pins = {};
  /** @param {string} key */
  const pin = (key) => {
    if (key in pins) return;
    const entry = locked[key];
    if (entry === undefined) throw new Error(`${lockfile} has no entry for ${key}, which the closure imports`);
    const { version, resolved, integrity, link } = entry;
    pins[key] = { version, resolved, integrity, link };
    const optional = new Set([
      ...Object.keys(entry.optionalDependencies ?? {}),
      ...Object.entries(entry.peerDependenciesMeta ?? {}).flatMap(([name, meta]) => (meta.optional ? name : [])),
    ]);
    const needs = { ...entry.dependencies, ...entry.optionalDependencies, ...entry.peerDependencies };
    for (const name of Object.keys(needs)) {
      const found = dependencyKey(locked, key, name);
      if (found !== undefined) pin(found);
      else if (!optional.has(name)) throw new Error(`${lockfile} has no entry for ${name}, which ${key} needs`);
    }
  };
  for (const module of modules) pin(packageKey(lockfolder, module));
  return { code: files.map((file) => relative(root, file)), pins, builtins };
};

/**
 * The fingerprint of the code a cache of the work of `entry` is keyed by: its import closure and the lockfile entries
 * of the packages it runs, as codeFingerprint takes them.
 * @param {string | URL} entry
 */
export const pinnedFingerprint = (entry) => {
  const { code, pins } = pinnedClosure(here, [entry]);
  return codeFingerprint(here, code, [], pins);
};
