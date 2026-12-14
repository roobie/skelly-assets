// Copies the three.js runtime closure the showcase pages import from tools/node_modules into three/<version>/ inside
// the built site, validates every shipped module's import specifiers against the built site and its import map, and
// detects which root HTML pages require the import map.
import { cpSync, existsSync, mkdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { findPackageJSON } from 'node:module';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { importClosure, specifiersOf } from '../tools/importClosure.mjs';

const THREE_ADDONS_PREFIX = 'three/addons/';
const INLINE_IMPORT_MAP = /<script\b[^>]*\stype\s*=\s*(?:"importmap"|'importmap'|importmap(?=\s|\/|>))/i;
const MODULE_SCRIPT =
  /<script\b([^>]*\stype\s*=\s*(?:"module"|'module'|module(?=\s|\/|>))[^>]*)>([\s\S]*?)<\/script>/gi;
const SRC_ATTR = /(?:^|\s)src\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s"'=<>`]+))/i;
const EXTERNAL_URL = /^(?:[a-z][a-z\d+.-]*:|\/\/)/i;

/** @param {string} path */
const isFile = (path) => existsSync(path) && statSync(path).isFile();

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
 * Resolves a specifier through an import map (exact match, then longest prefix ending in `/`) against `outRoot`.
 * @param {string} outRoot
 * @param {Readonly<Record<string, string>>} imports
 * @param {string} specifier
 * @returns {string | undefined}
 */
export function resolveMappedSpecifier(outRoot, imports, specifier) {
  const exact = Object.hasOwn(imports, specifier) ? imports[specifier] : undefined;
  if (exact !== undefined) return resolve(outRoot, exact);
  let bestPrefix = '';
  for (const key of Object.keys(imports)) {
    if (key.endsWith('/') && specifier.startsWith(key) && key.length > bestPrefix.length) bestPrefix = key;
  }
  if (bestPrefix.length === 0) return undefined;
  const base = imports[bestPrefix];
  return base === undefined ? undefined : resolve(outRoot, `${base}${specifier.slice(bestPrefix.length)}`);
}

/**
 * Copies the three.js entry module, every `three/addons/*` module imported by `modules`, their transitive imports, and
 * `LICENSE` into `<out>/three/<version>/`. Returns the version, import-map entries, and copied module paths in `out`.
 * @param {string} root
 * @param {string} out
 * @param {readonly string[]} modules
 */
export function vendorThree(root, out, modules) {
  const pkg = findThreePackage(root);
  const jsmRoot = join(pkg.dir, 'examples/jsm');

  /** @type {Set<string>} */
  const entries = new Set([join(pkg.dir, 'build/three.module.js')]);
  /** @param {string} file */
  const addAddonEntries = (file) => {
    let added = false;
    for (const specifier of specifiersOf(file, readFileSync(file, 'utf8'))) {
      if (!specifier.startsWith(THREE_ADDONS_PREFIX)) continue;
      const subpath = specifier.slice(THREE_ADDONS_PREFIX.length);
      const addonPath = resolve(jsmRoot, subpath);
      if (!addonPath.startsWith(jsmRoot + sep) || !isFile(addonPath))
        throw new Error(`${file}: imports ${specifier}, which is not in ${jsmRoot}`);
      const real = realpathSync(addonPath);
      if (!entries.has(real)) {
        entries.add(real);
        added = true;
      }
    }
    return added;
  };

  for (const file of modules) addAddonEntries(file);

  // importClosure follows relative imports but skips bare `three/addons/*` subpaths; expand until fixed point.
  /** @type {string[]} */
  let closure = [];
  for (;;) {
    closure = importClosure([...entries]);
    let expanded = false;
    for (const file of closure) if (addAddonEntries(file)) expanded = true;
    if (!expanded) break;
  }

  const destRoot = join(out, 'three', pkg.version);
  /** @type {string[]} */
  const copiedFiles = [];
  for (const file of closure) {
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
    version: pkg.version,
    imports: {
      three: `./three/${pkg.version}/build/three.module.js`,
      [THREE_ADDONS_PREFIX]: `./three/${pkg.version}/examples/jsm/`,
    },
    files: copiedFiles,
  };
}

/**
 * Validates every runtime import specifier across `files` against the import map and the files present in `out`.
 * Rejects unmapped bare specifiers (such as `three/tsl` or `three/webgpu`), external URLs, and missing targets.
 * @param {string} out
 * @param {Readonly<Record<string, string>>} imports
 * @param {readonly string[]} files
 */
export function validateShippedImports(out, imports, files) {
  const outRoot = resolve(out);
  for (const file of files) {
    const relFile = relative(outRoot, file);
    for (const specifier of specifiersOf(file, readFileSync(file, 'utf8'))) {
      const mapped = resolveMappedSpecifier(outRoot, imports, specifier);
      if (mapped !== undefined) {
        if (!mapped.startsWith(outRoot + sep) || !isFile(mapped))
          throw new Error(
            `${relFile}: mapped specifier "${specifier}" resolves to missing file "${relative(outRoot, mapped)}"`,
          );
        continue;
      }
      if (specifier.startsWith('./') || specifier.startsWith('../')) {
        const target = resolve(dirname(file), specifier);
        if (!target.startsWith(outRoot + sep) || !isFile(target))
          throw new Error(`${relFile}: relative import "${specifier}" does not exist in built site`);
        continue;
      }
      throw new Error(`${relFile}: unmapped or disallowed import specifier "${specifier}"`);
    }
  }
}

/**
 * Returns true if any `<script type="module">` in `html` (or any local module in its relative import closure) imports
 * a specifier resolved by `imports`.
 * @param {string} out
 * @param {string} html
 * @param {Readonly<Record<string, string>>} imports
 */
export function pageUsesMappedImport(out, html, imports) {
  const outRoot = resolve(out);
  /** @type {Set<string>} */
  const visited = new Set();
  /** @type {string[]} */
  const queue = [];

  for (const [, attrs = '', body = ''] of html.matchAll(MODULE_SCRIPT)) {
    const srcMatch = SRC_ATTR.exec(attrs);
    const src = srcMatch?.[1] ?? srcMatch?.[2] ?? srcMatch?.[3];
    if (src !== undefined) {
      if (resolveMappedSpecifier(outRoot, imports, src) !== undefined) return true;
      if (EXTERNAL_URL.test(src)) continue;
      const entry = resolve(outRoot, src);
      if (!entry.startsWith(outRoot + sep) || !isFile(entry))
        throw new Error(`module script src "${src}" does not exist in ${outRoot}`);
      queue.push(entry);
    } else {
      for (const specifier of specifiersOf('<inline>', body)) {
        if (resolveMappedSpecifier(outRoot, imports, specifier) !== undefined) return true;
        if (specifier.startsWith('./') || specifier.startsWith('../')) {
          const target = resolve(outRoot, specifier);
          if (target.startsWith(outRoot + sep) && isFile(target)) queue.push(target);
        }
      }
    }
  }

  while (queue.length > 0) {
    const file = queue.pop();
    if (file === undefined || visited.has(file)) continue;
    visited.add(file);
    for (const specifier of specifiersOf(file, readFileSync(file, 'utf8'))) {
      if (resolveMappedSpecifier(outRoot, imports, specifier) !== undefined) return true;
      if (specifier.startsWith('./') || specifier.startsWith('../')) {
        const target = resolve(dirname(file), specifier);
        if (target.startsWith(outRoot + sep) && isFile(target) && !visited.has(target)) queue.push(target);
      }
    }
  }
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
  if (INLINE_IMPORT_MAP.test(html)) throw new Error(`${label} already holds an import map; use ${mark} instead`);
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
