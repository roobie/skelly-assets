// Check fresh builds of the complete tree (tools/build.mjs, which builds it with no ids). The first fresh tree's
// manifest must hold to its schema (tools/packages/thing-core/src/manifestSchema.ts, by valibot) and to the shipped
// manifest.schema.json (schemaViolations, by ajv, as a consumer's validator reads it), and the tree must satisfy that
// manifest and the declared packs (tools/manifest.mjs, treeDifferences), fit the head-gear straps to the head
// (tools/strap-fit.mjs), seat the rigid head shells clear of it and each piece drawn to hold it as
// models/head-meets.libsonnet says it meets it (tools/head-fit.mjs), and place each vehicle opening alike by its
// sidecar and its GLB (tools/openingFrames.mjs), and pass every .glb of it through the Khronos glTF validator
// (tools/glbValidate.mjs); every further fresh tree must equal the first byte for byte, which shows the build is
// deterministic across independent runs. A manifest that breaks its schema is not read further, so the checks that read
// it wait, while the openings and the comparison of trees go on.
// Usage: node tools/check-built.mjs [--fresh dir ...]. With no --fresh it builds one tree into a folder under
// tools/.build.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import process from 'node:process';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import Ajv from 'ajv';
import { getDotPath, safeParse } from 'valibot';
import { makeBuildDir } from './buildDir.mjs';
import { validateTreeGlbs } from './glbValidate.mjs';
import { treeMeetsFindings, treeSeatFindings } from './head-fit.mjs';
import { declaredPacks } from './layout.mjs';
import { MANIFEST, MANIFEST_SCHEMA, treeDifferences } from './manifest.mjs';
import { treeOpeningFrameFindings } from './openingFrames.mjs';
import { ManifestSchema } from './packages/thing-core/src/manifestSchema.ts';
import { treeStrapFindings } from './strap-fit.mjs';
import { treeFiles } from './treeFiles.mjs';

const repo = resolve(import.meta.dirname, '..');

// How tree `other` departs from tree `first`: a file only one of them has, or one whose bytes differ.
/**
 * @param {string} first
 * @param {string} other
 */
export function treeMismatches(first, other) {
  const firstFiles = treeFiles(first);
  const otherFiles = treeFiles(other);
  const inFirst = new Set(firstFiles);
  const inOther = new Set(otherFiles);
  /** @param {string} file */
  const differs = (file) => !readFileSync(join(first, file)).equals(readFileSync(join(other, file)));
  return [
    ...firstFiles.filter((file) => !inOther.has(file)).map((file) => `missing from ${other}: ${file}`),
    ...otherFiles.filter((file) => !inFirst.has(file)).map((file) => `only in ${other}: ${file}`),
    ...firstFiles.filter((file) => inOther.has(file) && differs(file)).map((file) => `differs in ${other}: ${file}`),
  ];
}

const MANIFEST_PROBLEMS_SHOWN = 20;

// How a manifest departs from its schema, the first few departures named, so a shape that is wrong everywhere does not
// print a line per model.
/** @param {import('valibot').BaseIssue<unknown>[]} issues */
function manifestProblems(issues) {
  const shown = issues
    .slice(0, MANIFEST_PROBLEMS_SHOWN)
    .map((issue) => `${MANIFEST} breaks its schema at ${getDotPath(issue) ?? 'its root'}: ${issue.message}`);
  const more = issues.length - shown.length;
  return more > 0 ? [...shown, `${MANIFEST} breaks its schema in ${more} more places`] : shown;
}

// How a manifest departs from the JSON Schema a release ships beside it, as a consumer's validator reads that file: the
// first few departures named, as `manifestProblems` does. Strict mode makes the validator refuse a schema it would
// otherwise misread.
/**
 * @param {object} schema
 * @param {unknown} manifest
 */
export function schemaViolations(schema, manifest) {
  const validator = new Ajv({ strict: true, allErrors: true });
  if (validator.validate(schema, manifest)) return [];
  const errors = validator.errors ?? [];
  const shown = errors
    .slice(0, MANIFEST_PROBLEMS_SHOWN)
    .map(
      ({ instancePath, message }) =>
        `${MANIFEST} breaks ${MANIFEST_SCHEMA} at ${instancePath || 'its root'}: ${message}`,
    );
  const more = errors.length - shown.length;
  return more > 0 ? [...shown, `${MANIFEST} breaks ${MANIFEST_SCHEMA} in ${more} more places`] : shown;
}

// What the first fresh tree's manifest says against the tree: its departures from its schema, in valibot's reading and
// in the shipped file's, or, when it holds to the schema, from the tree and the checks that read it.
/** @param {string} reference */
function manifestFindings(reference) {
  const written = JSON.parse(readFileSync(join(reference, MANIFEST), 'utf8'));
  const parsed = safeParse(ManifestSchema, written);
  if (!parsed.success) return manifestProblems(parsed.issues);
  const shipped = join(reference, MANIFEST_SCHEMA);
  const manifest = parsed.output;
  const files = treeFiles(reference).map((file) => `built/${file}`);
  return [
    ...(existsSync(shipped) ? schemaViolations(JSON.parse(readFileSync(shipped, 'utf8')), written) : []),
    ...treeDifferences({ files, manifest, declared: declaredPacks(repo) }),
    ...treeStrapFindings(reference, manifest, repo),
    ...treeSeatFindings(reference, manifest, repo),
    ...treeMeetsFindings(reference, manifest, repo),
  ];
}

// Every way the fresh trees fail the check, the first of them being the reference.
/**
 * @param {string} reference
 * @param {readonly string[]} others
 */
export function freshDifferences(reference, others) {
  return [
    ...manifestFindings(reference),
    ...treeOpeningFrameFindings(reference),
    ...others.flatMap((other) => treeMismatches(reference, other)),
  ];
}

async function main() {
  const { values } = parseArgs({ options: { fresh: { type: 'string', multiple: true, default: [] } } });
  const temporary = values.fresh.length === 0 ? makeBuildDir('check-built') : undefined;
  try {
    // Generated without the cache, since a check that read it could not show the cache was right.
    if (temporary)
      execFileSync(process.execPath, [join(import.meta.dirname, 'build.mjs'), '--out', temporary, '--no-cache'], {
        cwd: repo,
        stdio: 'inherit',
      });
    const trees = temporary ? [temporary] : values.fresh.map((tree) => resolve(tree));
    for (const tree of trees)
      if (!existsSync(join(tree, MANIFEST))) throw new Error(`not a built tree, no ${MANIFEST}: ${tree}`);
    const [reference, ...others] = trees;
    if (reference === undefined) throw new Error('no built tree to check');
    const glbs = await validateTreeGlbs(reference);
    console.log(
      `check-built: ${glbs.files} .glb file(s) validated, ${glbs.errors.length} with errors (${glbs.warnings} warnings, ` +
        `${glbs.infos} infos, ${glbs.hints} hints in all)`,
    );
    const differences = [...freshDifferences(reference, others), ...glbs.errors];
    if (differences.length) {
      console.error(differences.join('\n'));
      return 1;
    }
    console.log(
      `check-built: ${trees.length} fresh tree(s) agree byte for byte, the manifest holds to its schema, in valibot ` +
        `and in ${MANIFEST_SCHEMA}, and every .glb passes the glTF validator, and the tree holds exactly the files it ` +
        'names; every directory is a declared pack and every declared pack has a model or sound',
    );
    return 0;
  } finally {
    if (temporary) rmSync(temporary, { recursive: true, force: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href)
  process.exitCode = await main();
