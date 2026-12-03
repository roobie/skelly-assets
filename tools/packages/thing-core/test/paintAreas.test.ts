import { parse } from 'valibot';
import { describe, expect, it } from 'vitest';
import { PAINT_AREAS, PaintAreasSchema } from '../src/materials.ts';

describe('shared paint area meanings', () => {
  it('gives every shared name a nonblank meaning', () => {
    expect(Object.keys(PAINT_AREAS).length).toBeGreaterThan(0);
    for (const [name, meaning] of Object.entries(PAINT_AREAS)) {
      expect(name.trim()).not.toBe('');
      expect(meaning.trim()).not.toBe('');
    }
  });

  it('refuses a name without a meaning', () => {
    for (const meaning of ['', '   ', undefined]) {
      expect(() => parse(PaintAreasSchema, { example: meaning })).toThrow();
    }
  });

  it('allows unused names, like the material library', () => {
    expect(parse(PaintAreasSchema, { example: 'A surface no model uses yet.' })).toHaveProperty('example');
  });
});
