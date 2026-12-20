import { describe, expect, it } from 'vitest';
import type { Bone } from '../src/core/body.ts';
import { frameAbout, jointAngles, jointRotation } from '../src/core/joints.ts';
import { applyPoint, length, mulMV, normalize, rotAxis, sub, type Vec3 } from '../src/core/math.ts';
import { boneTransforms, type EulerDeg, type Pose } from '../src/core/pose.ts';

// An arm hanging from a shoulder at the origin, its forearm a hinge that flexes about -x (+z is the front).
const bone = (id: string, parent: string | null, head: Vec3, tail: Vec3): Bone => {
  const placed = { id, parent, head, tail };
  return { ...placed, frame: frameAbout(placed, [-1, 0, 0]) };
};
const upper = bone('upper', null, [0, 0, 0], [0, -0.3, 0]);
const fore = bone('fore', 'upper', [0, -0.3, 0], [0, -0.55, 0]);
const pronating: Bone = { ...fore, pronates: true };

const posed = (forearm: Bone, angles: EulerDeg): Pose => ({
  root: [0, 0, 0],
  rotations: { fore: jointRotation(forearm, angles) },
});
const tailOf = (pose: Pose): Vec3 => applyPoint(boneTransforms([upper, fore], pose).get('fore')!, fore.tail);
const expectNear = (a: Vec3, b: Vec3): void => expect(length(sub(a, b))).toBeLessThan(1e-6);

describe('a pronating joint', () => {
  it('twisted after a right-angle flex rolls the bone about itself where a plain joint swings it round a cone', () => {
    const flexed = posed(pronating, [90, 0, 0]);
    const rolled = posed(pronating, [90, 40, 0]);
    const tail = tailOf(flexed);
    expectNear(tailOf(rolled), tail);
    // The frame has turned by the twist about the posed bone.
    const along = normalize(sub(tail, fore.head));
    const flexAxis = fore.frame!.x;
    expectNear(
      mulMV(rolled.rotations.fore!, flexAxis),
      mulMV(rotAxis(along, 40), mulMV(flexed.rotations.fore!, flexAxis)),
    );
    // A plain joint twists about its rest axis before it flexes, so the same twist carries the flexed bone round.
    expect(length(sub(tailOf(posed(fore, [90, 40, 0])), tail))).toBeGreaterThan(0.1);
  });

  it('reads its angles back from its rotation across the whole range an elbow closes through', () => {
    const turns: EulerDeg[] = [
      [30, 0, 0],
      [0, 45, 0],
      [0, 0, -20],
      [25, -40, 60],
      [120, 70, -15],
      [-60, 30, 10],
      [150, -80, 0],
    ];
    for (const angles of turns) {
      const read = jointAngles(pronating, jointRotation(pronating, angles));
      read.forEach((v, i) => expect(v).toBeCloseTo(angles[i]!, 9));
    }
  });
});
