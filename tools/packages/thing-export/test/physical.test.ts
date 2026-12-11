import { resolve } from '@skelly/construct/assembly/resolve.ts';
import type { Domain, PartDef } from '@skelly/construct/assembly/schema.ts';
import { applyPoint, scale } from '@skelly/construct/foundation/math.ts';
import type { Solid } from '@skelly/construct/shapes/solid.ts';
import { describe, expect, it } from 'vitest';
import { authoredMeasure } from '../src/drawn.ts';
import { assemblyProperties, modelParts, partProperties } from '../src/physical.ts';

const definition = (solids: readonly Solid[]): PartDef => ({
  family: 'shape',
  solids,
  ports: [],
  keepOuts: [],
  axes: [],
});
const box: Solid = { id: 'body', kind: 'box', box: { center: [2, 3, 4], half: [1, 1, 1] } };

const shapes: readonly { name: string; solid: Solid; volume: number; centre: readonly number[] }[] = [
  { name: 'box', solid: box, volume: 8, centre: [2, 3, 4] },
  {
    name: 'clipped extrusion',
    solid: {
      id: 'body',
      kind: 'extruded-polygon',
      profile: [
        [0, 0],
        [2, 0],
        [2, 2],
        [0, 2],
      ],
      z: [0, 2],
      clip: [{ normal: [1, 0, 0], offset: 1 }],
    },
    volume: 4,
    centre: [0.5, 1, 1],
  },
  {
    name: 'hollow revolution',
    solid: {
      id: 'body',
      kind: 'revolved',
      axis: 'x',
      origin: [3, 5, 7],
      profile: [
        [0, 2],
        [4, 2],
        [4, 1],
        [0, 1],
      ],
    },
    volume: 12 * Math.PI,
    centre: [5, 5, 7],
  },
  {
    name: 'tapered revolution',
    solid: {
      id: 'body',
      kind: 'revolved',
      axis: 'y',
      origin: [3, 5, 7],
      profile: [
        [0, 0],
        [4, 2],
        [4, 0],
      ],
    },
    volume: (16 * Math.PI) / 3,
    centre: [3, 8, 7],
  },
];

describe('physical export', () => {
  it.each(shapes)('integrates $name volume and centre before converting units', ({ solid, volume, centre }) => {
    const unit = 0.1;
    const massKg = volume + 1;
    const result = partProperties(unit, { part: definition([solid]), massKg });
    expect(result.massKg).toBe(massKg);
    for (const [axis, value] of result.centreOfMass.entries()) {
      expect(value).toBeCloseTo(centre[axis]! * unit, 10);
    }
  });

  it('weights the assembly centre by authored part masses', () => {
    const parts = {
      light: { massKg: 1, centreOfMass: [0, 0, 0] as const },
      heavy: { massKg: 3, centreOfMass: [6, 0, 0] as const },
    };
    const result = assemblyProperties(parts);
    expect(result.massKg).toBe(parts.light.massKg + parts.heavy.massKg);
    expect(result.centreOfMass).toEqual([4.5, 0, 0]);
  });

  it('uses the volume centroid within a part without deriving its mass', () => {
    const part = definition([
      { id: 'light', kind: 'box', box: { center: [0, 0, 0], half: [0.5, 0.5, 0.5] } },
      { id: 'heavy', kind: 'box', box: { center: [6, 0, 0], half: [1, 0.5, 0.5] } },
    ]);
    const result = partProperties(1, { part, massKg: 7 });
    expect(result.centreOfMass).toEqual([4, 0, 0]);
  });

  describe('a part weighed piece by piece', () => {
    // A dense small block beside a light large one: by volume the centre sits near the large block, by mass near the
    // small one.
    const part = definition([
      { id: 'lead', kind: 'box', box: { center: [0, 0, 0], half: [0.5, 0.5, 0.5] } },
      { id: 'foam', kind: 'box', box: { center: [6, 0, 0], half: [1, 0.5, 0.5] } },
    ]);

    it('centres its mass on its pieces weighted by their masses, keeping the part mass', () => {
      const result = partProperties(0.1, { part, massKg: 10, pieceMassKg: { lead: 9, foam: 1 } });
      expect(result.massKg).toBe(10);
      expect(result.centreOfMass[0]).toBeCloseTo(0.06, 12);
      expect(result.centreOfMass.slice(1)).toEqual([0, 0]);
    });

    it('keeps the volume centre exactly when no piece masses are given', () => {
      const unit = 0.1;
      const result = partProperties(unit, { part, massKg: 10 });
      let volume = 0;
      let moment = [0, 0, 0];
      for (const solid of part.solids) {
        if (solid.kind !== 'box') throw new Error('fixture holds boxes');
        const v = 8 * solid.box.half[0] * solid.box.half[1] * solid.box.half[2];
        volume += v;
        moment = moment.map((value, axis) => value + solid.box.center[axis]! * v);
      }
      expect(result.centreOfMass).toEqual(moment.map((value) => value * (unit / volume)));
    });

    it.each([
      ['a piece without a mass', { lead: 10 }, 'its piece foam has no mass'],
      ['a mass for no piece', { lead: 9, foam: 1, ghost: 1 }, 'has a mass for ghost, which is no piece of it'],
      ['pieces weighing other than the part', { lead: 9, foam: 2 }, "not the part's 10 kg"],
    ])('refuses %s', (_case, pieceMassKg, message) => {
      expect(() => partProperties(1, { part, massKg: 10, pieceMassKg })).toThrow(message);
    });

    it('refuses a mass for a piece that measures no volume', () => {
      const flat = (solid: Solid) =>
        solid.id === 'foam' ? { volume: 0, centre: [6, 0, 0] as const } : authoredMeasure(solid);
      expect(() => partProperties(1, { part, massKg: 10, pieceMassKg: { lead: 9, foam: 1 } }, flat)).toThrow(
        'its piece foam weighs 1 kg but draws nothing to centre it on',
      );
    });

    it('refuses piece masses on a part whose pieces share an id', () => {
      const shared = definition([part.solids[0]!, { ...part.solids[1]!, id: 'lead' }]);
      expect(() => partProperties(1, { part: shared, massKg: 10, pieceMassKg: { lead: 10 } })).toThrow(
        'its pieces share an id',
      );
    });

    it.each([0, -1, Number.NaN, Number.POSITIVE_INFINITY])('refuses a piece mass of %s', (foam) => {
      expect(() => partProperties(1, { part, massKg: 10, pieceMassKg: { lead: 9, foam } })).toThrow(
        `invalid mass ${foam} for its piece foam`,
      );
    });

    // Two scales six orders of magnitude apart, so no absolute tolerance passes both pieces just inside and refuses both
    // just outside, and exact equality refuses those inside.
    it.each([
      [0.01, 5e-10, true],
      [0.01, 2e-9, false],
      [10_000, 5e-10, true],
      [10_000, 2e-9, false],
    ])('holds a %s kg part to its piece masses off by a share of %s: accepted %s', (massKg, off, accepted) => {
      const pieceMassKg = { lead: 0.9 * massKg, foam: 0.1 * massKg + off * massKg };
      const weigh = () => partProperties(1, { part, massKg, pieceMassKg });
      if (accepted) {
        expect(weigh().massKg).toBe(massKg);
      } else {
        expect(weigh).toThrow(`not the part's ${massKg} kg`);
      }
    });

    // As the kit weighs a part: raw piece masses whose sum is rounded to a tenth for the part's mass.
    it('accepts raw piece masses scaled to a rounded total, keeping the centre they give', () => {
      const raw = { lead: 9.0437, foam: 1.0291 };
      const rawSum = raw.lead + raw.foam;
      const massKg = Math.round(rawSum * 10) / 10;
      expect(() => partProperties(1, { part, massKg, pieceMassKg: raw })).toThrow(`not the part's ${massKg} kg`);
      const scaled = { lead: raw.lead * (massKg / rawSum), foam: raw.foam * (massKg / rawSum) };
      const result = partProperties(1, { part, massKg, pieceMassKg: scaled });
      expect(result.massKg).toBe(massKg);
      expect(result.centreOfMass[0]).toBeCloseTo((6 * raw.foam) / rawSum, 12);
    });
  });

  it('places physical centres in file metres and identifies nodes by instance family', () => {
    const part = {
      ...definition([box]),
      ports: [
        {
          id: 'base',
          mount: 'fixture',
          gender: 'male' as const,
          pos: [0, 0, 0] as const,
          normal: [0, 0, -1] as const,
          up: [0, 1, 0] as const,
        },
      ],
    };
    const base = {
      ...definition([]),
      ports: [
        {
          id: 'child',
          mount: 'fixture',
          gender: 'female' as const,
          pos: [10, 20, 30] as const,
          normal: [0, 0, 1] as const,
          up: [0, 1, 0] as const,
        },
      ],
    };
    const domain: Domain = {
      name: 'fixture',
      units: { metresPerUnit: 0.1, grid: 1, bevel: 0 },
      axisRules: [],
      families: {
        base: { name: 'base', params: {}, build: () => base },
        instance: { name: 'instance', params: {}, build: () => part },
      },
    };
    const resolved = resolve(
      {
        name: 'fixture',
        root: 'base',
        parts: { base: { family: 'base' }, child: { family: 'instance' } },
        connections: [{ from: 'base.child', to: 'child.base', roll: 90 }],
      },
      domain,
    );
    expect(resolved.issues).toEqual([]);
    const parts = modelParts(resolved, (_id, shape) => ({
      part: shape,
      massKg: 1,
    }));
    const expected = scale(applyPoint(resolved.placed.get('child')!, box.box.center), domain.units.metresPerUnit);
    for (const [axis, value] of parts.child!.centreOfMass.entries()) {
      expect(value).toBeCloseTo(expected[axis]!, 10);
    }
    expect(parts.child!.node).toBe('child:instance');
  });
});
