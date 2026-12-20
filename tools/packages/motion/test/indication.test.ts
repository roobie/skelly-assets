import { describe, expect, it } from 'vitest';
import {
  INDICATION_STOPS,
  type Indication,
  indicatedClock,
  indicatingMotionError,
  scaleError,
  unitError,
} from '../src/indication.ts';
import { type Motion, reflection, transformMotion } from '../src/motion.ts';

const axis = { from: [0, 1, 2], to: [1, 1, 2] } as const;

const needle = (
  stages: Motion['stages'] = [
    { kind: 'hinge', axis, angle: 135, share: 0.5 },
    { kind: 'hinge', axis, angle: 135, share: 0.5 },
  ],
): Motion => ({ stages, stops: INDICATION_STOPS });

const uneven: Indication = {
  quantity: 'speed',
  unit: 'km/h',
  scale: [
    { value: 0, clock: 0 },
    { value: 20, clock: 0.25 },
    { value: 120, clock: 1 },
  ],
};

describe('indicatedClock', () => {
  it('follows the value linearly between the scale points either side of it', () => {
    expect(indicatedClock(uneven, 10)).toBeCloseTo(0.125);
    expect(indicatedClock(uneven, 20)).toBeCloseTo(0.25);
    expect(indicatedClock(uneven, 70)).toBeCloseTo(0.625);
  });

  it('stands at rest or full scale for a value outside the dial', () => {
    expect(indicatedClock(uneven, -5)).toBe(0);
    expect(indicatedClock(uneven, 0)).toBe(0);
    expect(indicatedClock(uneven, 120)).toBe(1);
    expect(indicatedClock(uneven, 400)).toBe(1);
  });
});

describe('scaleError', () => {
  it('accepts a scale from clock 0 to 1 whose values and clocks rise', () => {
    expect(scaleError(uneven.scale)).toBeUndefined();
  });

  it.each([
    ['one point', [{ value: 0, clock: 0 }]],
    [
      'no rest',
      [
        { value: 0, clock: 0.1 },
        { value: 1, clock: 1 },
      ],
    ],
    [
      'no full scale',
      [
        { value: 0, clock: 0 },
        { value: 1, clock: 0.9 },
      ],
    ],
    [
      'falling values',
      [
        { value: 5, clock: 0 },
        { value: 1, clock: 1 },
      ],
    ],
    [
      'a repeated clock',
      [
        { value: 0, clock: 0 },
        { value: 1, clock: 0 },
        { value: 2, clock: 1 },
      ],
    ],
  ])('refuses %s', (_, scale) => {
    expect(scaleError(scale)).toBeDefined();
  });
});

describe('unitError', () => {
  it("holds a quantity to its dials' units", () => {
    expect(unitError('speed', 'km/h')).toBeUndefined();
    expect(unitError('speed', 'furlong/fortnight')).toBeDefined();
  });
});

describe('indicatingMotionError', () => {
  it('accepts hinges about one pivot opening one way, with its own stops', () => {
    expect(indicatingMotionError(needle())).toBeUndefined();
  });

  it('accepts a mirrored needle, whose stages reflect alike', () => {
    expect(indicatingMotionError(transformMotion(needle(), reflection(2)))).toBeUndefined();
  });

  it('refuses a second pivot, a way back, a slide or the stops of a part that opens', () => {
    const moved = { from: [0, 1.1, 2], to: [1, 1.1, 2] } as const;
    expect(
      indicatingMotionError(
        needle([
          { kind: 'hinge', axis, angle: 135, share: 0.5 },
          { kind: 'hinge', axis: moved, angle: 135, share: 0.5 },
        ]),
      ),
    ).toBeDefined();
    expect(
      indicatingMotionError(
        needle([
          { kind: 'hinge', axis, angle: 135, share: 0.5 },
          { kind: 'hinge', axis, angle: -135, share: 0.5 },
        ]),
      ),
    ).toBeDefined();
    expect(
      indicatingMotionError(needle([{ kind: 'slide', direction: [0, 1, 0], travel: 0.1, share: 1 }])),
    ).toBeDefined();
    expect(
      indicatingMotionError({
        ...needle(),
        stops: [
          { name: 'rest', clock: 0 },
          { name: 'open', clock: 1 },
        ],
      }),
    ).toBeDefined();
  });
});
