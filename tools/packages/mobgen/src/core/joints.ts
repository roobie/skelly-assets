import type { Bone } from './body.ts';
import {
  clamp,
  cross,
  dot,
  type Mat3,
  mulMM,
  normalize,
  rotX,
  rotY,
  rotZ,
  scale,
  sub,
  transpose,
  type Vec3,
} from './math.ts';
import type { EulerDeg } from './pose.ts';

const jointFrame = (bone: Bone): Mat3 => {
  if (!bone.frame) {
    throw new Error(`missing joint frame ${bone.id}`);
  }
  const { x, y, z } = bone.frame;
  return [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]];
};

/** A joint frame whose x is exactly the flex axis and whose y follows the bone as closely as stays square
 * to it, so flex turns the bone about `flexAxis` (see jointRotation). */
export const frameAbout = (bone: Bone, flexAxis: Vec3): NonNullable<Bone['frame']> => {
  const x = normalize(flexAxis);
  const along = sub(bone.tail, bone.head);
  const y = normalize(sub(along, scale(x, dot(along, x))));
  return { x, y, z: cross(x, y) };
};

// A joint's turns compose in the joint's own order, each about the axis the earlier turns carried: a ball joint
// abducts, twists, then flexes, so the twist chooses which way its hinge lies. A bone that `pronates` twists last, so
// the twist rolls the posed bone about its own length, as a forearm turns the hand, instead of carrying the flexed bone
// round a cone; its flex is the outer turn because the middle one reads back only within a quarter turn either way, and
// an elbow closes further than that while such a bone barely abducts.
const localRotation = (bone: Bone, [flex, twist, abduct]: EulerDeg): Mat3 =>
  bone.pronates
    ? mulMM(rotX(flex), mulMM(rotZ(abduct), rotY(twist)))
    : mulMM(rotZ(abduct), mulMM(rotY(twist), rotX(flex)));

const localAngles = (bone: Bone, local: Mat3): EulerDeg => {
  const deg = 180 / Math.PI;
  const [flex, twist, abduct] = bone.pronates
    ? [Math.atan2(local[7], local[4]), Math.atan2(local[2], local[0]), Math.asin(clamp(-local[1], -1, 1))]
    : [Math.atan2(local[7], local[8]), Math.asin(clamp(-local[6], -1, 1)), Math.atan2(local[3], local[0])];
  return [flex * deg, twist * deg, abduct * deg];
};

export const jointRotation = (bone: Bone, angles: EulerDeg): Mat3 => {
  const frame = jointFrame(bone);
  return mulMM(frame, mulMM(localRotation(bone, angles), transpose(frame)));
};

export const jointAngles = (bone: Bone, rotation: Mat3): EulerDeg => {
  const frame = jointFrame(bone);
  return localAngles(bone, mulMM(transpose(frame), mulMM(rotation, frame)));
};

export const clampJointAngles = (bone: Bone, angles: EulerDeg): EulerDeg => {
  if (!bone.limits) {
    throw new Error(`missing joint limits ${bone.id}`);
  }
  const { flex, twist, abduct } = bone.limits;
  return [clamp(angles[0], ...flex), clamp(angles[1], ...twist), clamp(angles[2], ...abduct)];
};
