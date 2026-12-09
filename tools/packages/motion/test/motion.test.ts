import { describe, expect, it } from 'vitest';
import {
  applyRigid,
  composeRigid,
  IDENTITY_RIGID,
  isStowed,
  type Motion,
  type MotionStage,
  poseAt,
  posePoint,
  type Rigid,
  reflection,
  shareStages,
  stageDistance,
  stagePose,
  stopClock,
  TURN_STOPS,
  transformMotion,
  turnClock,
  turnDegrees,
  turnError,
  type Vec3,
} from '../src/motion.ts';

const STOPS = [
  { name: 'rest', clock: 0 },
  { name: 'open', clock: 1 },
] as const;

const door = (): Motion => ({
  stops: STOPS,
  stages: [
    { kind: 'hinge', axis: { from: [0.5, 0, 0.2], to: [0.5, 1, 0.2] }, angle: 70, share: 0.6 },
    { kind: 'slide', direction: [0, 1, 0], travel: 0.8, stow: 1.1, share: 0.4 },
  ],
});

const turnedAboutY: Rigid = {
  rotation: [
    [0, 0, 1],
    [0, 1, 0],
    [-1, 0, 0],
  ],
  shift: [0.3, -0.2, 0.9],
};
const place = ({ rotation, shift }: Rigid, [x, y, z]: Vec3, scale = 1): Vec3 =>
  rotation.map((row, i) => (row[0] * x + row[1] * y + row[2] * z) * scale + shift[i]!) as unknown as Vec3;

const expectClose = (actual: Vec3, expected: Vec3) =>
  expected.forEach((value, axis) => expect(actual[axis]).toBeCloseTo(value, 12));

const leaf: Vec3 = [0.1, 0.45, 0.7];

describe('shareStages', () => {
  it('gives each stage the share its distance is of the whole', () => {
    const hull: Vec3[] = [
      [0.5, 0, 1.2],
      [0.5, 1, 1.2],
    ];
    const [hinge, slide] = shareStages(
      [
        { kind: 'hinge', axis: { from: [0.5, 0, 0.2], to: [0.5, 1, 0.2] }, angle: 90 },
        { kind: 'slide', direction: [0, 1, 0], travel: Math.PI / 2 },
      ],
      hull,
    );
    expect(hinge!.share).toBeCloseTo(0.5, 12);
    expect(slide!.share).toBeCloseTo(0.5, 12);
  });

  it('refuses a motion that moves nothing', () => {
    expect(() =>
      shareStages([{ kind: 'hinge', axis: { from: [0, 0, 0], to: [0, 1, 0] }, angle: 30 }], [[0, 0.5, 0]]),
    ).toThrow(/no clock/);
  });
});

describe('a staged motion', () => {
  const [hinge, slide] = door().stages as [MotionStage, MotionStage];
  const alone = (stage: MotionStage): Motion => ({ stops: STOPS, stages: [{ ...stage, share: 1 }] });
  const [outer, inner] = [alone(hinge), alone(slide)];

  it('keeps a stage at rest until the stages before it have finished', () => {
    expectClose(posePoint(door(), leaf, hinge.share / 2), posePoint(outer, leaf, 0.5));
    expectClose(posePoint(door(), leaf, hinge.share), posePoint(outer, leaf));
    expectClose(posePoint(door(), leaf, hinge.share + slide.share / 2), posePoint(outer, posePoint(inner, leaf, 0.5)));
  });

  it('poses a stage as the turn or step it has made so far', () => {
    expectClose(applyRigid(stagePose(hinge, 0.5), leaf), posePoint(outer, leaf, 0.5));
    expectClose(applyRigid(stagePose(slide, 0.5), leaf), posePoint(inner, leaf, 0.5));
    expect(stagePose(slide, 0)).toEqual(IDENTITY_RIGID);
  });

  it('composes the poses so the later one is applied to the point first', () => {
    const [a, b] = [stagePose(hinge, 1), stagePose(slide, 1)];
    expectClose(applyRigid(composeRigid(a, b), leaf), applyRigid(a, applyRigid(b, leaf)));
  });

  it('poses the whole part at a clock, leaving out the stages before `first`', () => {
    for (const clock of [0, 0.3, 0.6, 0.8, 1]) {
      expectClose(applyRigid(poseAt(door(), clock), leaf), posePoint(door(), leaf, clock));
    }
    const innerOnly: Motion = { ...door(), stages: [slide] };
    expectClose(applyRigid(poseAt(door(), 0.8, 1), leaf), posePoint(innerOnly, leaf, 0.8 - hinge.share));
    expect(poseAt(door(), 0.4, 1).shift).toEqual(IDENTITY_RIGID.shift);
  });
});

describe('transformMotion', () => {
  it('keeps the stops and the shares', () => {
    const moved = transformMotion(door(), turnedAboutY, 2);
    expect(moved.stops).toEqual(STOPS);
    expect(moved.stages.map(({ share }) => share)).toEqual([0.6, 0.4]);
  });

  it.each([
    ['a rotation and a shift', turnedAboutY, 1],
    ['a reflection', reflection(0), 1],
    ['a reflection across z', reflection(2), 1],
    ['a change of unit', IDENTITY_RIGID, 0.0115],
    ['all three', { ...reflection(0), shift: [1, 2, 3] satisfies Vec3 }, 0.5],
  ] as const)('poses the moved part where the moved motion puts it: %s', (_name, rigid, scale) => {
    const moved = transformMotion(door(), rigid, scale);
    for (const clock of [0, 0.3, 0.6, 0.8, 1]) {
      expectClose(
        posePoint(moved, place(rigid, leaf, scale), clock),
        place(rigid, posePoint(door(), leaf, clock), scale),
      );
    }
  });

  it('hides the same points of the moved part', () => {
    const rigid: Rigid = { ...reflection(0), shift: [1, 2, 3] };
    const moved = transformMotion(door(), rigid, 0.5);
    for (const clock of [0, 0.7, 1]) {
      for (const point of [leaf, [0.2, 1.0, 0.4], [0.2, 1.3, 0.4]] as const) {
        expect(isStowed(moved, place(rigid, point, 0.5), clock)).toBe(isStowed(door(), point, clock));
      }
    }
  });

  it('turns a reflected hinge the other way and a rotated one the same way', () => {
    const [mirrored, turned] = [reflection(0), turnedAboutY].map((rigid) => transformMotion(door(), rigid).stages[0]!);
    expect(mirrored).toMatchObject({ angle: -70 });
    expect(turned).toMatchObject({ angle: 70 });
  });
});

describe('a turn', () => {
  // A wheel on a column raked 55 degrees from upright, turning a turn and a half each way.
  const rake = (55 * Math.PI) / 180;
  const along: Vec3 = [Math.sin(rake), Math.cos(rake), 0];
  const axis = { from: [0, 1, 0] as Vec3, to: [along[0], 1 + along[1], 0] as Vec3 };
  const wheel = (): Motion => ({ stops: TURN_STOPS, stages: [{ kind: 'turn', axis, lock: 540, share: 1 }] });
  // A point of the rim, half a metre up the column and off its line, and how a hinge on the column would carry it.
  const rim: Vec3 = [0.5 * along[0], 1 + 0.5 * along[1], 0.2];
  const hinged = (angle: number): Motion => ({ stops: STOPS, stages: [{ kind: 'hinge', axis, angle, share: 1 }] });
  const turnedBy = (angle: number) => posePoint(hinged(angle), rim);

  it('rests at its rest, and stands at each lock at the stop of that name', () => {
    expectClose(posePoint(wheel(), rim, stopClock(wheel(), 'rest')), rim);
    expectClose(posePoint(wheel(), rim, stopClock(wheel(), 'first_lock')), turnedBy(180));
    expectClose(posePoint(wheel(), rim, stopClock(wheel(), 'second_lock')), turnedBy(-180));
    // A turn and a half lands where a half turn does, so the share of the lock is checked on the way too.
    expectClose(posePoint(wheel(), rim, 1 / 9), turnedBy(180));
    expectClose(posePoint(wheel(), rim, 1 / 6), turnedBy(270));
    expectClose(posePoint(wheel(), rim, 2 / 3), rim);
    expectClose(posePoint(wheel(), rim, 5 / 6), turnedBy(-270));
  });

  it('turns about the raked column, keeping each point its distance along and from it', () => {
    for (const clock of [0.1, 0.4, 0.9]) {
      const posed = posePoint(wheel(), rim, clock);
      const offset = (point: Vec3) => point.map((value, i) => value - axis.from[i]!) as unknown as Vec3;
      const dotted = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
      expect(dotted(offset(posed), along)).toBeCloseTo(dotted(offset(rim), along), 12);
      expect(Math.hypot(...offset(posed))).toBeCloseTo(Math.hypot(...offset(rim)), 12);
    }
  });

  it('is shared the arc its furthest corner sweeps out to one lock and back to the other', () => {
    const [turn] = shareStages([{ kind: 'turn', axis: { from: [0, 0, 0], to: [0, 1, 0] }, lock: 90 }], [[2, 0, 0]]);
    expect(turn!.share).toBe(1);
    expect(
      stageDistance({ kind: 'turn', axis: { from: [0, 0, 0], to: [0, 1, 0] }, lock: 90 }, [[2, 0, 0]]),
    ).toBeCloseTo(3 * Math.PI, 12);
  });

  it('refuses another stage before or after it, and stops other than its own', () => {
    const turn = { kind: 'turn', axis, lock: 540 } as const;
    const slide = { kind: 'slide', direction: [0, 1, 0], travel: 0.1 } as const;
    expect(() => shareStages([slide, turn], [rim])).toThrow(/only stage/);
    expect(() => shareStages([turn, slide], [rim])).toThrow(/only stage/);
    expect(turnError(wheel().stages, TURN_STOPS)).toBeUndefined();
    expect(turnError(wheel().stages, STOPS)).toMatch(/first_lock/);
    expect(turnError(door().stages, STOPS)).toBeUndefined();
  });

  it('refuses to share a clock over a lock so large its arc has no finite length', () => {
    const endless = { kind: 'turn', axis: { from: [0, 0, 0], to: [0, 1, 0] }, lock: 1e308 } as const;
    expect(() => shareStages([endless], [[2, 0, 0]])).toThrow(/endless/);
  });

  it('gives the clock that steers it to an angle each side of rest, and the angle a clock steers it to', () => {
    // Out to the first lock over the first third of the clock, back past rest to the second over the last third.
    expect(turnClock(wheel(), 0)).toBe(0);
    expect(turnClock(wheel(), 270)).toBeCloseTo(1 / 6, 15);
    expect(turnClock(wheel(), 540)).toBeCloseTo(1 / 3, 15);
    expect(turnClock(wheel(), -270)).toBeCloseTo(5 / 6, 15);
    expect(turnClock(wheel(), -540)).toBeCloseTo(1, 15);
    for (const degrees of [-540, -400, -90, -1, 0, 1, 90, 400, 540]) {
      expect(turnDegrees(wheel(), turnClock(wheel(), degrees))).toBeCloseTo(degrees, 10);
      // The angle is signed by the right-hand rule about the axis, as a hinge's is.
      expectClose(posePoint(wheel(), rim, turnClock(wheel(), degrees)), turnedBy(degrees));
    }
    // The way back from the first lock passes angles the way out already reached; a clock there reads them all the same.
    expect(turnDegrees(wheel(), 0.5)).toBeCloseTo(270, 10);
    expect(turnClock(wheel(), turnDegrees(wheel(), 0.5))).toBeCloseTo(1 / 6, 15);
  });

  it('refuses an angle past either lock, and a motion that does not turn', () => {
    expect(() => turnClock(wheel(), 541)).toThrow(/does not reach 541/);
    expect(() => turnClock(wheel(), -541)).toThrow(/does not reach -541/);
    expect(() => turnClock(door(), 10)).toThrow(/not a turn/);
    expect(() => turnDegrees(door(), 0.5)).toThrow(/not a turn/);
  });

  it("steers a lock authored the other way, and a mirrored twin, by the angle about each one's own axis", () => {
    const negative: Motion = { stops: TURN_STOPS, stages: [{ kind: 'turn', axis, lock: -540, share: 1 }] };
    // Its first lock is the negative side, so a negative angle is on the way out.
    expect(turnClock(negative, -270)).toBeCloseTo(1 / 6, 15);
    expect(turnClock(negative, 270)).toBeCloseTo(5 / 6, 15);
    expectClose(posePoint(negative, rim, turnClock(negative, 100)), turnedBy(100));
    // A mirrored twin plays the reflected motion, so the same steer of the twin is the opposite angle about its axis,
    // and that stands it as the reflection of the wheel steered to the angle.
    const mirror = reflection(2);
    const twin = transformMotion(wheel(), mirror);
    for (const degrees of [-400, -90, 90, 400]) {
      expect(turnClock(twin, -degrees)).toBeCloseTo(turnClock(wheel(), degrees), 15);
      expectClose(
        posePoint(twin, place(mirror, rim), turnClock(twin, -degrees)),
        place(mirror, posePoint(wheel(), rim, turnClock(wheel(), degrees))),
      );
    }
  });

  it('spins endlessly as a full-turn lock whose angle wraps into [0°, 360°), on its own axis and on a mirrored twin', () => {
    // A spinner is authored `turns: 1`; the game steers it by its angle wrapped into [0°, 360°), so an angle just under
    // a full turn and one just past it, wrapped to just past nothing, must stand a degree or so apart, not a turn.
    const spinner: Motion = { stops: TURN_STOPS, stages: [{ kind: 'turn', axis, lock: 360, share: 1 }] };
    const wrap = (degrees: number) => ((degrees % 360) + 360) % 360;
    const mirror = reflection(2);
    const twin = transformMotion(spinner, mirror);
    for (const [motion, point, sign] of [
      [spinner, rim, 1],
      [twin, place(mirror, rim), -1],
    ] as const) {
      const steer = (degrees: number) => posePoint(motion, point, turnClock(motion, sign * wrap(degrees)));
      expectClose(steer(360), point);
      expectClose(steer(-360), point);
      for (const degrees of [359.5, 360.5, -0.5, 0.5, 719.5]) {
        const posed = steer(degrees);
        const expected = sign > 0 ? turnedBy(degrees) : place(mirror, turnedBy(degrees));
        expectClose(posed, expected);
      }
      // Across the wrap the point moves only as far as one degree carries it.
      const step = Math.hypot(...steer(359.5).map((value, i) => value - steer(360.5)[i]!));
      expect(step).toBeLessThan(0.01);
    }
  });

  it.each([
    ['a reflection', reflection(2)],
    ['a reflection, a rotation and a shift', composeRigid(turnedAboutY, reflection(0))],
    ['a rotation and a shift', turnedAboutY],
  ] as const)('poses the moved wheel where the moved motion puts it, at both locks: %s', (_name, rigid) => {
    const moved = transformMotion(wheel(), rigid, 0.5);
    expect(moved.stops).toEqual(TURN_STOPS);
    for (const clock of [0, 1 / 6, 1 / 3, 0.5, 1]) {
      expectClose(posePoint(moved, place(rigid, rim, 0.5), clock), place(rigid, posePoint(wheel(), rim, clock), 0.5));
    }
  });

  it("turns a reflected twin's first lock the other way and a rotated one's the same way", () => {
    const [mirrored, turned] = [reflection(2), turnedAboutY].map((rigid) => transformMotion(wheel(), rigid).stages[0]!);
    expect(mirrored).toMatchObject({ lock: -540 });
    expect(turned).toMatchObject({ lock: 540 });
  });
});

describe('stopClock', () => {
  it('gives the clock of a stop by its name and refuses a name the motion lacks', () => {
    expect(stopClock(door(), 'open')).toBe(1);
    expect(() => stopClock(door(), 'notched')).toThrow('"notched"');
  });
});
