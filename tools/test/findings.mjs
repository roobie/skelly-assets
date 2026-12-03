// @ts-check
// The clearance probe's findings (site/clearance.mjs, `clearanceProbe`) counted by kind, for tests to compare. A
// failing deep comparison of the findings themselves builds a diff of thousands of points, which exhausts memory.
/** @import { Findings } from '../../site/clearance.mjs' */
import { mapValues } from '../wieldBake.mjs';

/** @param {Findings} findings */
export const counted = (findings) => mapValues(findings, (list) => list.length);

// The counts of a probe that finds nothing.
export const CLEAN = { pokes: 0, flush: 0, sinks: 0, seams: 0 };
