import assert from 'node:assert/strict';
import { CLIP_PLACES } from '../keyFrames.mjs';

/** @import { Frame } from '../../site/clipFrames.mjs' */

// A game checks each rotation of a clip frame for unit length within this (skelly, packages/engine/src/core/schema/actors.ts,
// `UNIT_TOLERANCE`), and its matrix from a quaternion does not divide by the length.
const UNIT_TOLERANCE = 1e-6;

/**
 * Asserts every rotation in every frame of `clips`, and in an idle's base frame, is unit length within a game's tolerance.
 * @param {Readonly<Record<string, { frames?: readonly Frame[]; base?: Frame }>>} clips
 */
export function assertUnitRotations(clips) {
  // Rounding to CLIP_PLACES puts a quaternion's length off by at most 10^-CLIP_PLACES (`roundFrame`).
  assert.ok(10 ** -CLIP_PLACES < UNIT_TOLERANCE, `${CLIP_PLACES} places can put a rotation past a game's tolerance`);
  let seen = 0;
  for (const [name, { frames = [], base }] of Object.entries(clips))
    for (const [k, frame] of [...frames, ...(base ? [base] : [])].entries())
      for (const [id, q] of Object.entries(frame.rotations)) {
        seen++;
        assert.ok(
          Math.abs(Math.hypot(...q) - 1) < UNIT_TOLERANCE,
          `${name} frame ${k}: ${id} is ${Math.hypot(...q)} long`,
        );
      }
  assert.ok(seen > 0, 'no rotations written');
}
