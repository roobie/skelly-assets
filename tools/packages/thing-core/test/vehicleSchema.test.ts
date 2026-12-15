import { brand, type InferOutput, integer, minValue, number, parse, pipe, safeParse } from 'valibot';
import { describe, expect, expectTypeOf, it } from 'vitest';
import { Id, Name, vehicleBlueprintSchema } from '../src/schema.ts';

const cells = pipe(number(), integer(), minValue(1));
const plain = { id: Id, name: Name, cells };
const schema = vehicleBlueprintSchema(plain);
const fitting = { id: 'wheel', part: 'fixture_part', at: [0, 0, 0], supportedBy: [], cargo: [1, 2, 3] };
const row = { id: 'fixture', name: 'Fixture', fittings: [fitting] };

// These are shape constraints, not admission against a game's part catalogue.
describe('vehicle schema factories', () => {
  it('accepts the row, not the content envelope', () => {
    expect(parse(schema, row)).toEqual(row);
    expect(safeParse(schema, { vehicleBlueprints: [row] }).success).toBe(false);
  });

  it('rejects empty or duplicate fittings and unknown row keys', () => {
    for (const invalid of [
      { ...row, fittings: [] },
      { ...row, fittings: [fitting, fitting] },
      { ...row, unknown: true },
      { ...row, id: 'Not an id' },
      { ...row, name: '' },
    ])
      expect(safeParse(schema, invalid).success).toBe(false);
  });

  it('keeps fitting shape constraints without checking part references', () => {
    expect(safeParse(schema, { ...row, fittings: [{ ...fitting, supportedBy: ['not_registered'] }] }).success).toBe(
      true,
    );
    for (const invalid of [
      { ...fitting, unknown: true },
      { ...fitting, id: 'Bad id' },
      { ...fitting, part: '' },
      { ...fitting, at: [0, Infinity, 0] },
      { ...fitting, at: [0, 0] },
      { ...fitting, mirror: false },
      { ...fitting, supportedBy: ['BAD'] },
      ...[0, -1, 1.5].map((value) => ({ ...fitting, cargo: [1, value, 1] })),
    ])
      expect(safeParse(schema, { ...row, fittings: [invalid] }).success).toBe(false);
  });

  it('keeps a load-out as a slot -> item map, absent when empty, and refuses behind', () => {
    const stowed = { left: 'fixture_can', right: 'fixture_jack' };
    expect(parse(schema, { ...row, fittings: [{ ...fitting, stowed }] }).fittings[0]!.stowed).toEqual(stowed);
    for (const invalid of [
      { ...fitting, stowed: {} },
      { ...fitting, stowed: ['fixture_can'] },
      { ...fitting, stowed: { Left: 'fixture_can' } },
      { ...fitting, stowed: { left: 'Fixture Can' } },
      { ...fitting, stowed: { left: '' } },
      { ...fitting, stowed: { left: 7 } },
      { ...fitting, stowed: null },
      { ...fitting, stowed: { left: 'fixture_can', constructor: 'fixture_jack' } },
      { ...fitting, stowed: JSON.parse('{"left":"fixture_can","__proto__":"fixture_jack"}') },
      { ...fitting, stowed: { left: 'fixture_can' }, behind: 'hatch' },
    ])
      expect(safeParse(schema, { ...row, fittings: [invalid] }).success).toBe(false);
  });

  it("refuses service metadata, which stays the game's", () => {
    const service = { name: 'Wheel', mount: 'wheel', durationSimSeconds: 12, qualities: { wrenching: 1 } };
    expect(safeParse(schema, { ...row, fittings: [{ ...fitting, service }] }).success).toBe(false);
  });

  it('preserves consumer-branded primitive outputs', () => {
    const count = pipe(cells, brand('Cells'));
    const parsed = parse(vehicleBlueprintSchema({ ...plain, cells: count }), row);
    expectTypeOf(parsed.fittings[0]!.cargo![0]).toEqualTypeOf<InferOutput<typeof count>>();
    expect(parsed).toEqual(row);
  });
});
