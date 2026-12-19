import { execFile, execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

/**
 * @typedef {object} OverlayOptions
 * @property {string} [overlay] A folder searched before the repository for root-relative imports.
 */

const JSONNET_DIR = fileURLToPath(new URL('./', import.meta.url));
/** @type {string} */
export const REPOSITORY_ROOT = resolve(JSONNET_DIR, '../..');
/** @type {{ version: string }} */
const RUNTIME_PIN = JSON.parse(readFileSync(resolve(JSONNET_DIR, 'runtime.json'), 'utf8'));
const JSONNET_NAME = process.platform === 'win32' ? 'jsonnet.exe' : 'jsonnet';
const JSONNET_EXECUTABLE = resolve(JSONNET_DIR, 'bin', RUNTIME_PIN.version, JSONNET_NAME);
const SETUP_SCRIPT = resolve(JSONNET_DIR, 'setup.mjs');

function jsonnetExecutable() {
  if (!existsSync(JSONNET_EXECUTABLE)) {
    try {
      execFileSync(process.execPath, [SETUP_SCRIPT], { cwd: REPOSITORY_ROOT, stdio: 'inherit' });
    } catch (error) {
      throw new Error('jsonnet binary missing: run npm run setup', { cause: error });
    }
  }
  if (!existsSync(JSONNET_EXECUTABLE)) {
    throw new Error('jsonnet binary missing: run npm run setup');
  }
  return JSONNET_EXECUTABLE;
}

/**
 * The library folders in the order go-jsonnet searches them: it takes `-J` paths right to left. The repository is for
 * imports named from its root (`models/...`), its tools folder for those named from there (`packages/...`).
 * @param {string} [repositoryRoot]
 * @returns {string[]}
 */
export const libraryPaths = (repositoryRoot = REPOSITORY_ROOT) => [repositoryRoot, join(repositoryRoot, 'tools')];

/**
 * The overlay comes last, so it is searched first.
 * @param {string} repositoryRoot
 * @param {string} [overlay]
 */
const libraryArgs = (repositoryRoot, overlay) =>
  [...libraryPaths(repositoryRoot).toReversed(), ...(overlay ? [overlay] : [])].flatMap((path) => ['-J', path]);

/**
 * Where jsonnet runs: go-jsonnet looks an expression's import up beside the working folder before any library path, so
 * an overlay has to be that folder for its files to be found first there too.
 * @param {string} repositoryRoot
 * @param {string} [overlay]
 */
const workingFolder = (repositoryRoot, overlay) => overlay ?? repositoryRoot;

/**
 * @param {string} cwd
 * @returns {import('node:child_process').ExecFileSyncOptionsWithStringEncoding}
 */
const runOptions = (cwd) => ({ cwd, encoding: 'utf8', maxBuffer: Number.POSITIVE_INFINITY });

/**
 * @param {unknown} error
 * @param {string} label
 */
const compileError = (error, label) => {
  const detail = error instanceof Error && 'stderr' in error ? String(error.stderr).trim() : String(error);
  return new Error(`Jsonnet compilation failed for ${label}: ${detail}`, { cause: error });
};

/**
 * @param {string[]} args
 * @param {string} cwd
 * @param {string} label
 * @returns {string}
 */
function runJsonnet(args, cwd, label) {
  const executable = jsonnetExecutable();
  try {
    return execFileSync(executable, args, runOptions(cwd));
  } catch (error) {
    throw compileError(error, label);
  }
}

/**
 * @param {string[]} args
 * @param {string} cwd
 * @param {string} label
 * @returns {Promise<string>}
 */
async function runJsonnetAsync(args, cwd, label) {
  const executable = jsonnetExecutable();
  try {
    return (await promisify(execFile)(executable, args, runOptions(cwd))).stdout;
  } catch (error) {
    throw compileError(error, label);
  }
}

/**
 * @param {string} sourcePath
 * @param {string} repositoryRoot
 * @param {string | undefined} overlay
 * @returns {[string[], string, string]}
 */
const fileArgs = (sourcePath, repositoryRoot, overlay) => {
  const absoluteSource = resolve(repositoryRoot, sourcePath);
  return [
    [...libraryArgs(repositoryRoot, overlay), absoluteSource],
    workingFolder(repositoryRoot, overlay),
    relative(repositoryRoot, absoluteSource),
  ];
};

/**
 * An `overlay` folder is searched before the repository for root-relative imports, so a caller can swap
 * one library file without touching the tracked one.
 * @param {string} sourcePath
 * @param {string} [repositoryRoot]
 * @param {OverlayOptions} [options]
 * @returns {string}
 */
export function compileJsonnetFile(sourcePath, repositoryRoot = REPOSITORY_ROOT, { overlay } = {}) {
  return runJsonnet(...fileArgs(sourcePath, repositoryRoot, overlay));
}

/**
 * Evaluates a Jsonnet expression with the repository's library paths. Jsonnet is lazy, so an expression that keeps
 * only a few fields of a large source evaluates just those fields.
 * @param {string} expression
 * @param {string} [repositoryRoot]
 * @returns {string}
 */
export function evaluateJsonnet(expression, repositoryRoot = REPOSITORY_ROOT) {
  return runJsonnet([...libraryArgs(repositoryRoot), '-e', expression], repositoryRoot, expression);
}

/**
 * evaluateJsonnet in a child process that leaves the caller free, so many expressions evaluate at once; `label` names
 * the expression in a failure, and an `overlay` is searched before the repository as compileJsonnetFile's is.
 * @param {string} expression
 * @param {string} [repositoryRoot]
 * @param {OverlayOptions & { label?: string }} [options]
 * @returns {Promise<string>}
 */
export function evaluateJsonnetAsync(
  expression,
  repositoryRoot = REPOSITORY_ROOT,
  { label = expression, overlay } = {},
) {
  return runJsonnetAsync(
    [...libraryArgs(repositoryRoot, overlay), '-e', expression],
    workingFolder(repositoryRoot, overlay),
    label,
  );
}

/**
 * Compiles many sources in one go-jsonnet run, each to the text compileJsonnetFile gives it. One run evaluates a file
 * the sources share, such as the item catalogue every recipe imports, once rather than once per source.
 * @param {readonly string[]} sourcePaths
 * @param {string} [repositoryRoot]
 * @param {OverlayOptions} [options]
 * @returns {string[]}
 */
export function compileJsonnetFiles(sourcePaths, repositoryRoot = REPOSITORY_ROOT, { overlay } = {}) {
  const out = mkdtempSync(join(tmpdir(), 'jsonnet-'));
  try {
    const fields = sourcePaths.map(
      (source, at) => `"${at}": import ${JSON.stringify(resolve(repositoryRoot, source))}`,
    );
    runJsonnet(
      [...libraryArgs(repositoryRoot, overlay), '-m', out, '-e', `{${fields.join(',')}}`],
      workingFolder(repositoryRoot, overlay),
      `${sourcePaths.length} sources`,
    );
    return sourcePaths.map((_, at) => readFileSync(join(out, String(at)), 'utf8'));
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
}
