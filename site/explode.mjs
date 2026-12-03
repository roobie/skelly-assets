// @ts-check
// How an assembly comes apart in an exploded view, shared by the showcase's viewer and the review tiles so both show
// the same picture. Plain arrays, so the rule holds without three.js.
//
// Parts come apart from the middle outward. Each part moves away from the assembly's centre, along the line from the
// centre through its own, by at least a share of its distance, and further until it clears every part closer to the
// centre. Moving along that line keeps each part in its own direction, so the view still reads as the assembly, and
// clearing the parts within lets nothing hide inside another's bounds, such as an engine's accessories in its core or
// a seat in a body shell. A part at the centre, which has no line of its own, is lifted.
/** @import { AxisIndex, Vec3 } from '../tools/packages/construct/src/foundation/math.ts' */
/** @import { Box } from './kinematics.mjs' */
/** @import { View } from './modelFrame.mjs' */
import { perAxis, UP } from './modelFrame.mjs';

/** @type {readonly AxisIndex[]} */
const AXES = [0, 1, 2];
const SPREAD = 0.3; // the least a part moves, as a share of its distance from the assembly's centre
const GAP = 0.02; // the clearance left between exploded parts, as a share of the assembly's longest side
const CENTRED = 1e-6; // a part this close to the centre, as a share of the longest side, has no line of its own

/** @param {Box} box */
const centreOf = ({ min, max }) => perAxis((axis) => (min[axis] + max[axis]) / 2);
/**
 * @param {Box} box
 * @param {Vec3} offset
 * @returns {Box}
 */
const moved = ({ min, max }, offset) => ({
  min: perAxis((axis) => min[axis] + offset[axis]),
  max: perAxis((axis) => max[axis] + offset[axis]),
});
/**
 * @param {Box} a
 * @param {Box} b
 * @param {number} gap
 */
const overlaps = (a, b, gap) =>
  AXES.every((axis) => a.min[axis] < b.max[axis] + gap && b.min[axis] < a.max[axis] + gap);

// How much further a box moving along `direction` must go to clear `other` by `gap`: the least over the axes it moves
// along, since clearing one axis is enough.
/**
 * @param {Box} box
 * @param {Vec3} direction
 * @param {Box} other
 * @param {number} gap
 */
function clearance(box, direction, other, gap) {
  let least = Infinity;
  for (const axis of AXES) {
    const d = direction[axis];
    if (Math.abs(d) < CENTRED) continue;
    const to = d > 0 ? (other.max[axis] + gap - box.min[axis]) / d : (other.min[axis] - gap - box.max[axis]) / d;
    least = Math.min(least, to);
  }
  return least;
}

// Each part's offset in the exploded view, from the parts' boxes ({ min, max } in one frame), in the boxes' order. A
// lone part stays where it is.
/**
 * @param {readonly Box[]} boxes
 * @returns {Vec3[]}
 */
export function explode(boxes) {
  if (boxes.length < 2) return boxes.map(() => [0, 0, 0]);
  const whole = {
    min: perAxis((axis) => Math.min(...boxes.map((b) => b.min[axis]))),
    max: perAxis((axis) => Math.max(...boxes.map((b) => b.max[axis]))),
  };
  const centre = centreOf(whole);
  const longest = Math.max(...perAxis((axis) => whole.max[axis] - whole.min[axis]));
  const gap = GAP * longest;
  const parts = boxes.map((box, index) => {
    const middle = centreOf(box);
    const away = perAxis((axis) => middle[axis] - centre[axis]);
    const distance = Math.hypot(...away);
    const direction = distance > CENTRED * longest ? perAxis((axis) => away[axis] / distance) : UP;
    return { box, index, distance, direction };
  });
  /** @type {Box[]} */
  const placed = [];
  /** @type {Vec3[]} */
  const offsets = [];
  for (const part of [...parts].sort((a, b) => a.distance - b.distance || a.index - b.index)) {
    let travel = SPREAD * part.distance;
    // Each clearing moves the part out past one placed part for good, since it only ever moves further along its line.
    for (;;) {
      const at = moved(
        part.box,
        perAxis((axis) => part.direction[axis] * travel),
      );
      // Half the gap counts as clear, so rounding never catches a part just moved to the gap's edge.
      const blocking = placed.find((other) => overlaps(at, other, gap / 2));
      if (!blocking) break;
      travel += clearance(at, part.direction, blocking, gap);
    }
    const offset = perAxis((axis) => part.direction[axis] * travel);
    offsets[part.index] = offset;
    placed.push(moved(part.box, offset));
  }
  return offsets;
}

// The view of `views`, [name, direction] pairs, that the most parts move toward, the first on a tie: a part pushed out
// of the far side of the whole, such as a brake out of the back of its wheel, would hide behind it from the other side.
/**
 * @param {readonly Vec3[]} offsets
 * @param {readonly View[]} views
 * @returns {View}
 */
export function facingView(offsets, views) {
  /**
   * @param {Vec3} offset
   * @param {Vec3} direction
   */
  const toward = (offset, direction) =>
    offset[0] * direction[0] + offset[1] * direction[1] + offset[2] * direction[2] > 0;
  /** @param {View} view */
  const facing = ([, direction]) => offsets.filter((offset) => toward(offset, direction)).length;
  return views.reduce((best, view) => (facing(view) > facing(best) ? view : best));
}
