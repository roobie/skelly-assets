// Copies the three.js runtime closure the showcase pages import from tools/node_modules into three/<version>/ inside
// the built site, validates every shipped module's import specifiers against the built site and its import map, and
// detects which root HTML pages require the import map.
import { cpSync, mkdirSync, readFileSync, realpathSync } from 'node:fs';
import { findPackageJSON } from 'node:module';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { importClosure, specifiersOf } from '../tools/importClosure.mjs';
import { isFile } from '../tools/isFile.mjs';

const THREE_ADDONS_PREFIX = 'three/addons/';
export const IMPORT_MAP_SCRIPT =
  /<script\b[^>]*\stype\s*=\s*(?:"importmap"|'importmap'|importmap(?=\s|\/|>))[^>]*>([\s\S]*?)<\/script>/i;
const MODULE_SCRIPT =
  /<script\b([^>]*\stype\s*=\s*(?:"module"|'module'|module(?=\s|\/|>))[^>]*)>([\s\S]*?)<\/script>/gi;
const SRC_ATTR = /(?:^|\s)src\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s"'=<>`]+))/i;
const EXTERNAL_URL = /^(?:[a-z][a-z\d+.-]*:|\/\/)/i;

/**
 * Locates the installed `three` package under `tools/node_modules` and reads its version.
 * @param {string} root
 */
export function findThreePackage(root) {
  /** @type {string | undefined} */
  let manifest;
  try {
    manifest = findPackageJSON('three', pathToFileURL(join(root, 'tools/package.json')));
  } catch (error) {
    if (/** @type {NodeJS.ErrnoException} */ (error).code !== 'ERR_MODULE_NOT_FOUND') throw error;
  }
  if (manifest === undefined) throw new Error('tools/node_modules holds no three package (npm ci --prefix tools)');
  const { version } = /** @type {{ version?: unknown }} */ (JSON.parse(readFileSync(manifest, 'utf8')));
  if (typeof version !== 'string' || version.length === 0) throw new Error(`${manifest}: missing three version`);
  return { dir: dirname(realpathSync(manifest)), version };
}

/**
 * What an import map matches a specifier or a key by, as a browser does: one that is a path, by the file it names,
 * resolved against `base` (a specifier against its module's folder, a key against its page's, the site's root); a bare
 * one as written.
 * @param {string} base
 * @param {string} name
 */
const mapName = (base, name) => {
  if (!/^\.{0,2}\//.test(name)) return name;
  const path = resolve(base, name);
  return name.endsWith('/') ? `${path}${sep}` : path;
};

/**
 * Resolves the specifier a module in `base` imports through an import map (exact match, then longest prefix ending in
 * `/`) against `outRoot`.
 * @param {string} outRoot
 * @param {Readonly<Record<string, string>>} imports
 * @param {string} base
 * @param {string} specifier
 * @returns {string | undefined}
 */
function resolveMappedSpecifier(outRoot, imports, base, specifier) {
  const wanted = mapName(base, specifier);
  let bestPrefix = '';
  /** @type {string | undefined} */
  let bestTarget;
  for (const [key, target] of Object.entries(imports)) {
    const name = mapName(outRoot, key);
    if (name === wanted) return resolve(outRoot, target);
    if ((name.endsWith('/') || name.endsWith(sep)) && wanted.startsWith(name) && name.length > bestPrefix.length) {
      bestPrefix = name;
      bestTarget = target;
    }
  }
  return bestTarget === undefined ? undefined : resolve(outRoot, `${bestTarget}${wanted.slice(bestPrefix.length)}`);
}

/**
 * Copies the three.js entry module, every `three/addons/*` module imported by `modules`, their transitive imports, and
 * `LICENSE` into `<out>/three/<version>/`. Returns the import-map entries and the copied module paths in `out`.
 * @param {string} root
 * @param {string} out
 * @param {readonly string[]} modules
 */
export function vendorThree(root, out, modules) {
  const pkg = findThreePackage(root);
  const jsmRoot = join(pkg.dir, 'examples/jsm');

  /** @type {Set<string>} */
  const entries = new Set([join(pkg.dir, 'build/three.module.js')]);
  for (const file of modules) {
    for (const specifier of specifiersOf(file, readFileSync(file, 'utf8'))) {
      if (!specifier.startsWith(THREE_ADDONS_PREFIX)) continue;
      const addonPath = resolve(jsmRoot, specifier.slice(THREE_ADDONS_PREFIX.length));
      if (!addonPath.startsWith(jsmRoot + sep) || !isFile(addonPath))
        throw new Error(`${file}: imports ${specifier}, which is not in ${jsmRoot}`);
      entries.add(realpathSync(addonPath));
    }
  }

  // three's addons import each other by relative path, which the closure follows. One that named another by
  // `three/addons/` would leave it out, and validateShippedImports would then refuse the import of a file not copied.
  const destRoot = join(out, 'three', pkg.version);
  /** @type {string[]} */
  const copiedFiles = [];
  for (const file of importClosure([...entries])) {
    if (!file.startsWith(pkg.dir + sep)) throw new Error(`${file}: outside three package ${pkg.dir}`);
    const rel = relative(pkg.dir, file);
    const dest = join(destRoot, rel);
    mkdirSync(dirname(dest), { recursive: true });
    cpSync(file, dest);
    copiedFiles.push(dest);
  }
  const license = join(pkg.dir, 'LICENSE');
  if (!isFile(license)) throw new Error(`${pkg.dir}: missing LICENSE`);
  mkdirSync(destRoot, { recursive: true });
  cpSync(license, join(destRoot, 'LICENSE'));

  return {
    imports: {
      three: `./three/${pkg.version}/build/three.module.js`,
      [THREE_ADDONS_PREFIX]: `./three/${pkg.version}/examples/jsm/`,
    },
    files: copiedFiles,
  };
}

/**
 * `target`, when it is a file of the built site at `outRoot`; otherwise throws, with `reaching` naming what led there.
 * @param {string} outRoot
 * @param {string} reaching
 * @param {string} target
 */
function siteFile(outRoot, reaching, target) {
  if (!target.startsWith(outRoot + sep) || !isFile(target))
    throw new Error(`${reaching}, which resolves to missing file "${relative(outRoot, target)}"`);
  return target;
}

/**
 * The imports of the module `from`, whose source is `text`, each with the file of the built site at `outRoot` it
 * reaches and whether `imports` resolved it; a relative import resolves against `base`. Throws on a specifier neither
 * the map nor a relative path resolves, such as `three/tsl` or an external URL, and on one that reaches no file.
 * @param {string} outRoot
 * @param {Readonly<Record<string, string>>} imports
 * @param {string} from
 * @param {string} base
 * @param {string} text
 */
function moduleImports(outRoot, imports, from, base, text) {
  return specifiersOf(from, text).map((specifier) => {
    const mapped = resolveMappedSpecifier(outRoot, imports, base, specifier);
    if (mapped === undefined && !specifier.startsWith('./') && !specifier.startsWith('../'))
      throw new Error(`${from} has unmapped or disallowed import specifier "${specifier}"`);
    const target = siteFile(outRoot, `${from} imports "${specifier}"`, mapped ?? resolve(base, specifier));
    return { target, mapped: mapped !== undefined };
  });
}

/**
 * Refuses any import across `files` that the built site at `out` and its import map cannot serve (moduleImports).
 * @param {string} out
 * @param {Readonly<Record<string, string>>} imports
 * @param {readonly string[]} files
 */
export function validateShippedImports(out, imports, files) {
  const outRoot = resolve(out);
  for (const file of files)
    moduleImports(outRoot, imports, relative(outRoot, file), dirname(file), readFileSync(file, 'utf8'));
}

/**
 * The imports of the modules a root page of `out` loads, followed as a browser follows them: each
 * `<script type="module">`'s `src` as a URL beside the page, or its inline imports, then each import of every module
 * reached, through `imports` or by relative path. Each import comes with the file it reaches and whether the map
 * resolved it, one at a time, so a caller can stop at the first it needs. An import that reaches no file of `out`, an
 * off-site module script and a specifier neither the map nor a relative path resolves throw, naming `label`.
 * @param {string} out
 * @param {string} html
 * @param {Readonly<Record<string, string>>} imports
 * @param {string} label
 * @returns {Generator<{ target: string; mapped: boolean }>}
 */
export function* pageImports(out, html, imports, label) {
  const outRoot = resolve(out);
  /** @type {Set<string>} */
  const reached = new Set();
  /** @param {{ target: string; mapped: boolean }[]} found */
  function* reach(found) {
    for (const edge of found) {
      reached.add(edge.target);
      yield edge;
    }
  }

  for (const [, attrs = '', body = ''] of html.matchAll(MODULE_SCRIPT)) {
    const srcMatch = SRC_ATTR.exec(attrs);
    const src = srcMatch?.[1] ?? srcMatch?.[2] ?? srcMatch?.[3];
    if (src === undefined)
      yield* reach(moduleImports(outRoot, imports, `${label}: an inline module script`, outRoot, body));
    else if (EXTERNAL_URL.test(src)) throw new Error(`${label}: module script src "${src}" is off the built site`);
    else {
      const loaded = `${label}: a module script loads "${src}"`;
      yield* reach([{ target: siteFile(outRoot, loaded, resolve(outRoot, src)), mapped: false }]);
    }
  }
  // A set's iteration takes in what is added during it, so this reads every module reached, each once.
  for (const file of reached) {
    const from = `${label}: ${relative(outRoot, file)}`;
    yield* reach(moduleImports(outRoot, imports, from, dirname(file), readFileSync(file, 'utf8')));
  }
}

/**
 * Whether a root page of `out` reaches any module through `imports`, so it needs the import map.
 * @param {string} out
 * @param {string} html
 * @param {Readonly<Record<string, string>>} imports
 * @param {string} label
 */
export function pageUsesMappedImport(out, html, imports, label) {
  for (const { mapped } of pageImports(out, html, imports, label)) if (mapped) return true;
  return false;
}

/**
 * Validates and replaces the single import-map marker in an HTML page, rejecting hardcoded maps, duplicate markers,
 * markers on pages that need no map, missing markers on pages that do, and markers placed after a module script.
 * @param {string} html
 * @param {string} mark
 * @param {string} importMapTag
 * @param {boolean} needsMap
 * @param {string} label
 */
export function injectImportMap(html, mark, importMapTag, needsMap, label) {
  if (IMPORT_MAP_SCRIPT.test(html)) throw new Error(`${label} already holds an import map; use ${mark} instead`);
  const firstMark = html.indexOf(mark);
  const hasMark = firstMark !== -1;
  if (hasMark && html.indexOf(mark, firstMark + mark.length) !== -1)
    throw new Error(`${label} has more than one ${mark}`);
  if (needsMap && !hasMark) throw new Error(`${label} imports mapped modules but has no ${mark}`);
  if (!needsMap && hasMark) throw new Error(`${label} has ${mark} but imports no mapped modules`);
  if (!hasMark) return html;
  const firstModule = html.search(MODULE_SCRIPT);
  if (firstModule !== -1 && firstMark > firstModule) throw new Error(`${label} places ${mark} after a module script`);
  return html.replace(mark, () => importMapTag);
}
