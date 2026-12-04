// @ts-check
import assert from 'node:assert/strict';
/** @import { Vec3 } from '../packages/construct/src/foundation/math.ts' */
/** @import { Box, Doll, ModelPart, wornSites } from '../dress.mjs' */
import { valueFor } from '../../site/lookup.mjs';
import { perAxis } from '../packages/construct/src/foundation/math.ts';

/** @typedef {Parameters<typeof wornSites>[1]} WornOptions */

/**
 * @param {Vec3} min
 * @param {Vec3} max
 * @returns {Box}
 */
export const box = (min, max) => ({ min, max });

/**
 * A toy part drawn as a box, whose vertices are its corners.
 * @param {string} part
 * @param {Vec3} at
 * @param {Vec3} min
 * @param {Vec3} max
 * @returns {ModelPart}
 */
export const boxPart = (part, at, min, max) => ({
  part,
  at,
  box: box(min, max),
  points: [0, 1, 2, 3, 4, 5, 6, 7].map((i) => perAxis((a) => ((i >> a) & 1 ? max[a] : min[a]))),
});

/**
 * The copies of the doll's part `part`, which it must have.
 * @param {Doll} of
 * @param {string} part
 */
export const copiesOf = (of, part) => valueFor(of.parts, part, 'doll part');

/**
 * What a worn view reads, with the boxes and anchors of the loose models it is given, which a piece is drawn without.
 * @param {Pick<WornOptions, 'dressing' | 'doll' | 'models'> & Partial<Pick<WornOptions, 'boxOf' | 'anchorsOf'>>} options
 * @returns {WornOptions}
 */
export const viewOf = (options) => ({
  boxOf: () => assert.fail('a piece is placed by its slot alone'),
  anchorsOf: () => assert.fail('a piece is placed by its slot alone'),
  ...options,
});
