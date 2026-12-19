// Holds every .glb of a built tree to the glTF contract, whichever tool wrote it, with the Khronos glTF-Validator. An
// error fails the check; warnings, infos and hints are counted and reported, not failed.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import validator from 'gltf-validator';
import { treeFiles } from './treeFiles.mjs';

// The most distinct issue lines named per file, so a fault that repeats on every node does not print a line per node.
const SHOWN_PER_FILE = 5;

const ERROR = 0;

/**
 * @typedef {object} GlbReport
 * @property {number} files How many .glb files were validated.
 * @property {number} warnings
 * @property {number} infos
 * @property {number} hints
 * @property {string[]} errors One line per file with errors: its path, its error counts by code and the first few messages.
 */

/**
 * @param {string} root
 * @returns {Promise<GlbReport>}
 */
export async function validateTreeGlbs(root) {
  const glbs = treeFiles(root).filter((file) => file.endsWith('.glb'));
  /** @type {GlbReport} */
  const report = { files: glbs.length, warnings: 0, infos: 0, hints: 0, errors: [] };
  for (const file of glbs) {
    const { issues } = await validator.validateBytes(new Uint8Array(readFileSync(join(root, file))), {
      uri: file,
      maxIssues: 0,
    });
    report.warnings += issues.numWarnings;
    report.infos += issues.numInfos;
    report.hints += issues.numHints;
    if (issues.numErrors === 0) continue;
    const errors = issues.messages.filter((message) => message.severity === ERROR);
    const codes = Map.groupBy(errors, (message) => message.code);
    const counts = [...codes].map(([code, group]) => `${code} x${group.length}`).join(', ');
    const shown = errors
      .slice(0, SHOWN_PER_FILE)
      .map((message) => `${message.pointer ?? ''} ${message.message}`.trim())
      .join('; ');
    report.errors.push(`${file}: ${issues.numErrors} glTF validator error(s): ${counts}: ${shown}`);
  }
  return report;
}
