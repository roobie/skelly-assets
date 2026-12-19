import { frameAngles } from '../../site/poseFile.mjs';

/** @import { Frame } from '../../site/clipFrames.mjs' */
/** @import { DollRig } from '../../site/poseFile.mjs' */

// A hand swung faster than this, two turns a second, reads as a snap rather than a swing.
export const ARM_DEGREES_PER_SECOND = 600;

/**
 * The largest difference of any joint's angles among `bones` (every joint if none), in degrees, between two frames,
 * and the joint.
 * @param {DollRig} rig
 * @param {Frame} a
 * @param {Frame} b
 * @param {readonly string[]} [bones]
 */
export const seam = (rig, a, b, bones) => {
  const [x, y] = [frameAngles(rig, a), frameAngles(rig, b)];
  let worst = { degrees: 0, bone: '' };
  for (const bone of bones ?? new Set([...Object.keys(x), ...Object.keys(y)])) {
    const [p, q] = [x[bone] ?? [0, 0, 0], y[bone] ?? [0, 0, 0]];
    const degrees = Math.max(...p.map((angle, i) => Math.abs(angle - (q[i] ?? 0))));
    if (degrees > worst.degrees) worst = { degrees, bone };
  }
  return worst;
};
