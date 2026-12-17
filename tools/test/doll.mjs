// The player doll's figures for tests that fit it into a vehicle, from its own measures (models/measures/leg.libsonnet,
// bust.libsonnet and models/girdle.libsonnet), so every such test stands and crouches the same body.
import { evaluateJsonnet } from '../jsonnet/index.mjs';

/** @import { Vec3 } from '../packages/construct/src/foundation/math.ts' */
/** @typedef {Extract<import('../pieceSolid.mjs').Piece, { kind: 'box' }>} Box */

// The measures as the models give them, typed by what is read of them.
/**
 * @type {{
 *   leg: { length: number; thighLength: number; shinDepth: number; thighWidth: number; heelReach: number; toeReach: number; hip: Vec3 };
 *   bust: {
 *     joints: Record<'head' | 'neck' | 'shoulder', Vec3>;
 *     eye: Vec3;
 *     chestDepth: number;
 *     neckHeight: number;
 *     headWidth: number;
 *     headDepth: number;
 *     headHeight: number;
 *     hairRise: number;
 *     hairThickness: number;
 *   };
 *   deltoid: { x: number; y: number; radius: number; halfHeight: number };
 * }}
 */
const { leg, bust, deltoid } = JSON.parse(
  evaluateJsonnet(
    `
local bust = (import 'models/measures/bust.libsonnet') { joints::: super.joints, eye::: super.eye };
{
  leg: (import 'models/measures/leg.libsonnet') { hip::: super.hip },
  bust: bust,
  deltoid: (import 'models/girdle.libsonnet')(bust).deltoid,
}`,
  ),
);

// The hip joints stand the leg's length over the soles and the bust's foot `hip[1]` below them; the neck, the head and
// the shoulders stand on the bust's frame, and the crown is the hair's top over the head, as the classic 4x4's driver
// measures it.
const bustFoot = leg.length - leg.hip[1];
const neckTopOverBustFoot = bust.joints.neck[1] + bust.neckHeight;
const crownOverBustFoot = neckTopOverBustFoot + bust.headHeight + bust.hairRise + bust.hairThickness;

// Heights over the soles of the doll standing upright, and its widths across.
export const standing = {
  bustFoot,
  neckTop: bustFoot + neckTopOverBustFoot,
  shoulderJoint: bustFoot + bust.joints.shoulder[1],
  shoulderTop: bustFoot + deltoid.y + deltoid.halfHeight,
  eye: bustFoot + bust.joints.head[1] + bust.eye[1],
  crown: bustFoot + crownOverBustFoot,
  // Across the deltoids, the arms held in at the sides.
  shoulders: 2 * (deltoid.x + deltoid.radius),
};

/**
 * The upright doll standing with its soles at `at`, facing +x, as three boxes: legs and feet up to the bust's foot, the
 * trunk up to the shoulders' tops as wide as the deltoids, and the head up to the crown. The forearms and a held rifle,
 * forward of the chest, are not modelled.
 * @param {Vec3} at
 * @returns {Box[]}
 */
export function standingBoxes([x, y, z]) {
  /**
   * @param {string} id
   * @param {number} low over the soles
   * @param {number} high over the soles
   * @param {number} back behind the doll's upright line
   * @param {number} front ahead of it
   * @param {number} width
   * @returns {Box}
   */
  const slab = (id, low, high, back, front, width) => ({
    id,
    kind: 'box',
    min: [x - back, y + low, z - width / 2],
    max: [x + front, y + high, z + width / 2],
  });
  return [
    slab('legs', 0, standing.bustFoot, leg.heelReach, leg.toeReach, 2 * leg.hip[0] + leg.thighWidth),
    slab(
      'trunk',
      standing.bustFoot,
      standing.shoulderTop,
      bust.chestDepth / 2,
      bust.chestDepth / 2,
      standing.shoulders,
    ),
    slab('head', standing.neckTop, standing.crown, bust.headDepth / 2, bust.headDepth / 2, bust.headWidth),
  ];
}

/**
 * The doll crouching: the thighs level, so the hip joints sit at the shin and foot's height, and the bust hinged
 * forward `hingeDegrees` at them, as a crouching body stoops to keep its head low. Its top is the back of the crown,
 * which the hinge lifts as it lowers the rest. It is as wide as its shoulders, and its depth is a level thigh and the
 * shin in front of it; `lean` is how far ahead of the hips the stooped bust reaches.
 * @param {number} hingeDegrees
 */
export function crouching(hingeDegrees) {
  const hinge = (hingeDegrees * Math.PI) / 180;
  const crownOverHip = crownOverBustFoot - leg.hip[1];
  return {
    height: leg.length - leg.thighLength + crownOverHip * Math.cos(hinge) + (bust.headDepth / 2) * Math.sin(hinge),
    width: standing.shoulders,
    depth: leg.thighLength + leg.shinDepth,
    lean: crownOverHip * Math.sin(hinge) + (bust.headDepth / 2) * Math.cos(hinge),
  };
}
