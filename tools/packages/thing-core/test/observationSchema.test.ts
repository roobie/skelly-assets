import { safeParse } from 'valibot';
import { describe, expect, it } from 'vitest';
import { ObservationsSchema } from '../src/observationSchema.ts';

const eyepiece = { at: [0, 0, -0.1], normal: [0, 0, -1], up: [0, 1, 0], size: [0.2, 0.06] };
const aperture = { at: [0, 0.1, 0.1], normal: [0, 0, 1], up: [0, 1, 0], size: [0.2, 0.06] };
const path = {
  id: 'glass',
  eyepiece,
  aperture,
  eyeReliefMetres: 0.1,
  direction: [0, 0, 1],
  up: [0, 1, 0],
  field: { horizontalDegrees: 70, verticalDegrees: 30 },
};
const accepted = (value: unknown) => safeParse(ObservationsSchema, value).success;

describe('observation paths', () => {
  it('accepts a whole path', () => {
    expect(accepted([path])).toBe(true);
  });

  it.each([
    ['an empty list', []],
    ['two paths of one id', [path, path]],
    ['an id outside the id pattern', [{ ...path, id: 'Left glass' }]],
    ['a missing eyepiece', [{ ...path, eyepiece: undefined }]],
    ['a missing aperture', [{ ...path, aperture: undefined }]],
    ['a value that is not finite', [{ ...path, eyepiece: { ...eyepiece, at: [0, Number.NaN, 0] } }]],
    ['a pane without width', [{ ...path, eyepiece: { ...eyepiece, size: [0, 0.06] } }]],
    ['no eye relief', [{ ...path, eyeReliefMetres: 0 }]],
    ['a direction that is not a unit', [{ ...path, direction: [0, 0, 2] }]],
    ['a pane whose top leans off its face', [{ ...path, aperture: { ...aperture, up: [0, 0.6, 0.8] } }]],
    ['a picture whose top leans off its direction', [{ ...path, up: [0, 0.6, 0.8] }]],
    ['a picture looking back into the housing', [{ ...path, direction: [0, 0, -1] }]],
    ['a field of nothing', [{ ...path, field: { horizontalDegrees: 0, verticalDegrees: 30 } }]],
    ['a field of a half turn', [{ ...path, field: { horizontalDegrees: 70, verticalDegrees: 180 } }]],
  ])('refuses %s', (_, value) => {
    expect(accepted(value)).toBe(false);
  });
});
