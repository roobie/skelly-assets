import { dot, sub, type Vec3 } from '@skelly/construct/foundation/math.ts';
import { posePoint, type Stop, TURN_STOPS } from '@skelly/motion/motion';
import { describe, expect, it } from 'vitest';
import { type AnalyticPiece, hingeSense, pinAxis, TOWARD } from '../src/motion.ts';

const grain = 0.03125;
const stops: readonly Stop[] = [
  { name: 'rest', clock: 0 },
  { name: 'open', clock: 1 },
];
const pin = (id: string, at: Vec3): AnalyticPiece => ({
  id,
  kind: 'turned',
  axis: 'y',
  origin: at,
  profile: [
    [-grain, 0],
    [-grain, grain],
    [grain, grain],
    [grain, 0],
  ],
});
const box = (id: string, half: Vec3): AnalyticPiece => ({
  id,
  kind: 'box',
  min: half.map((h) => -h) as unknown as Vec3,
  max: half,
});

describe('pin axis', () => {
  it('fails pins that do not lie on the line through the end pins', () => {
    const ends = [pin('a', [0, 0, 0]), pin('c', [0, 1, 0])];
    expect(() => pinAxis([ends[0]!, pin('b', [0, 0.5, grain / 2]), ends[1]!], grain)).not.toThrow();
    expect(() => pinAxis([ends[0]!, pin('b', [0, 0.5, 2 * grain]), ends[1]!], grain)).toThrow(/off the line/);
  });

  it('draws a raked axis through two pins on a raked column, which a turn spins about', () => {
    // A steering column raked 55 degrees from upright, toward +x, with a pin at its foot and one under the wheel.
    const rake = (55 * Math.PI) / 180;
    const up: Vec3 = [Math.sin(rake), Math.cos(rake), 0];
    const at = (distance: number): Vec3 => [up[0] * distance, 0.6 + up[1] * distance, 0.3];
    const axis = pinAxis([pin('column_a', at(0)), pin('column_mid', at(0.25)), pin('column_b', at(0.5))], grain);
    expect(axis.from).toEqual(at(0));
    expect(axis.to).toEqual(at(0.5));
    const wheel = { stages: [{ kind: 'turn', axis, lock: 540, share: 1 }] as const, stops: TURN_STOPS };
    for (const clock of [0.2, 1 / 3, 1]) {
      // A point on the column stays put however far the wheel turns.
      posePoint(wheel, at(0.6), clock).forEach((value, i) => expect(value).toBeCloseTo(at(0.6)[i]!, 12));
    }
  });

  it('fails a single box pin with no unique longest side', () => {
    expect(pinAxis([box('long', [0.01, 0.2, 0.01])], grain)).toEqual({ from: [0, -0.2, 0], to: [0, 0.2, 0] });
    expect(() => pinAxis([box('cube', [0.05, 0.05 + grain / 4, 0.05])], grain)).toThrow(/near-cubic/);
  });
});

describe('hinge sense', () => {
  // A door hinged on a vertical line at its front edge, its leaf running rearward.
  const axis = { from: [0, 0, 0], to: [0, 1, 0] } as const;
  const centre: Vec3 = [0, 0.5, -0.5];

  it('takes the sense that swings the centre toward the hint', () => {
    for (const toward of ['near', 'far'] as const) {
      const opened = posePoint(
        { stages: [{ kind: 'hinge', axis, angle: hingeSense(axis, centre, toward, grain) * 30, share: 1 }], stops },
        centre,
      );
      expect(dot(sub(opened, centre), TOWARD[toward]), toward).toBeGreaterThan(0);
    }
  });

  it('fails a hint across the swing, which neither sense moves toward', () => {
    expect(() => hingeSense(axis, centre, 'up', grain)).toThrow(/clearly up/);
  });
});
