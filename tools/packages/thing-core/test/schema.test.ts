import { optional, safeParse, strictObject, string } from 'valibot';
import { describe, expect, it } from 'vitest';
import { MATERIALS, MaterialSchema } from '../src/materials.ts';
import { modelSchema, NeutralModelSchema } from '../src/schema.ts';

const model = {
  id: 'fixture',
  file: 'assets/models/fixture.glb',
  grip: { at: [0, 0, 0] },
  parts: { body: { massKg: 1, centreOfMass: [0, 0, 0] } },
};

describe('neutral model envelope', () => {
  it('validates pack-owned named blocks without accepting their fields at the top level', () => {
    const schema = modelSchema({ fixturePack: optional(strictObject({ choice: string() })) });
    expect(safeParse(schema, { ...model, fixturePack: { choice: 'fixture' } }).success).toBe(true);
    expect(safeParse(schema, { ...model, choice: 'fixture' }).success).toBe(false);
    expect(safeParse(schema, { ...model, fixturePack: { unknown: true } }).success).toBe(false);
  });

  it('accepts a part’s ballast only when it and what the part weighs without it make up its mass', () => {
    const ballasted = (massKg: number, weighedKg: number, kg: number) =>
      safeParse(NeutralModelSchema, {
        ...model,
        parts: {
          body: { massKg, centreOfMass: [0, 0, 0], ballast: { kg, weighedKg, decision: 'D-0000000000000000' } },
        },
      }).success;
    expect(ballasted(270.2, 101.1, 169.1)).toBe(true);
    // 0.2 + 0.1 is 0.3 only to rounding error in binary floating point.
    expect(ballasted(0.3, 0.2, 0.1)).toBe(true);
    expect(ballasted(270.2, 101.1, 160)).toBe(false);
    expect(ballasted(270.2, 110, 169.1)).toBe(false);
    expect(ballasted(0, 101.1, 169.1)).toBe(false);
  });

  it('accepts what a part shows only in a unit its dials print and over a scale from clock 0 to 1 that rises', () => {
    const shows = (indicates: unknown) => safeParse(NeutralModelSchema, { ...model, indicates }).success;
    const scale = [
      { value: 0, clock: 0 },
      { value: 20, clock: 0.25 },
      { value: 120, clock: 1 },
    ];
    expect(shows({ quantity: 'speed', unit: 'km/h', scale })).toBe(true);
    expect(shows({ quantity: 'speed', unit: 'm/s', scale })).toBe(false);
    expect(shows({ quantity: 'pressure', unit: 'km/h', scale })).toBe(false);
    expect(shows({ quantity: 'speed', unit: 'km/h', scale: scale.slice(0, 1) })).toBe(false);
    expect(shows({ quantity: 'speed', unit: 'km/h', scale: scale.slice(0, 2) })).toBe(false);
    expect(shows({ quantity: 'speed', unit: 'km/h', scale: [...scale].reverse() })).toBe(false);
    expect(
      shows({
        quantity: 'speed',
        unit: 'km/h',
        scale: [
          { value: 0, clock: 0 },
          { value: 120, clock: 1.5 },
        ],
      }),
    ).toBe(false);
  });

  it('rejects pack blocks that would replace a neutral field', () => {
    expect(() => modelSchema({ grip: optional(string()) })).toThrow();
  });

  it('allows atoms without parts but requires finite assembly parts and rejects scalar mass', () => {
    const { parts: _parts, ...withoutParts } = model;
    expect(safeParse(NeutralModelSchema, withoutParts).success).toBe(true);
    expect(safeParse(NeutralModelSchema, { ...model, parts: {} }).success).toBe(false);
    expect(safeParse(NeutralModelSchema, { ...model, massKg: 1 }).success).toBe(false);
    for (const massKg of [-1, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(
        safeParse(NeutralModelSchema, { ...model, parts: { body: { ...model.parts.body, massKg } } }).success,
      ).toBe(false);
    }
    expect(
      safeParse(NeutralModelSchema, { ...model, parts: { body: { massKg: 1, centreOfMass: [0, Number.NaN, 0] } } })
        .success,
    ).toBe(false);
  });

  it('accepts a convex collision piece only when each face names distinct vertices the piece has', () => {
    const tetrahedron = {
      vertices: [
        [0, 0, 0],
        [1, 0, 0],
        [0, 1, 0],
        [0, 0, 1],
      ],
      faces: [
        [0, 2, 1],
        [0, 1, 3],
        [0, 3, 2],
        [1, 2, 3],
      ],
    };
    const withPiece = (piece: object) =>
      safeParse(NeutralModelSchema, {
        ...model,
        parts: { body: { ...model.parts.body, collisionPieces: [piece] } },
      }).success;
    expect(withPiece(tetrahedron)).toBe(true);
    expect(withPiece({ ...tetrahedron, steep: true })).toBe(true);
    expect(withPiece({ ...tetrahedron, faces: [...tetrahedron.faces.slice(0, 3), [1, 2, 4]] })).toBe(false);
    expect(withPiece({ ...tetrahedron, faces: [...tetrahedron.faces.slice(0, 3), [1, 2, 2]] })).toBe(false);
    expect(withPiece({ ...tetrahedron, steep: false })).toBe(false);
  });

  it('rejects nonfinite model-frame coordinates', () => {
    expect(safeParse(NeutralModelSchema, model).success).toBe(true);
    expect(
      safeParse(NeutralModelSchema, { ...model, anchors: { fixture: [0, Number.POSITIVE_INFINITY, 0] } }).success,
    ).toBe(false);
  });
});

describe('motion', () => {
  const slide = (share: number) => ({ kind: 'slide', direction: [0, 0, -1], travel: 0.5, share });
  const stop = (name: string, clock: number) => ({ name, clock });
  const restOpen = [stop('rest', 0), stop('open', 1)];
  const withMotion = (stages: unknown, stops: unknown = restOpen) =>
    safeParse(NeutralModelSchema, { ...model, motion: { stages, stops } }).success;

  it('holds each stage to a share above 0 and the shares to a sum of 1', () => {
    expect(withMotion([slide(0.25), slide(0.75)])).toBe(true);
    expect(withMotion([slide(0), slide(1)])).toBe(false);
    expect(withMotion([slide(0.25), slide(0.5)])).toBe(false);
  });

  it('requires stops, running from 0 to 1 in order, each named once', () => {
    const stages = [slide(1)];
    expect(safeParse(NeutralModelSchema, { ...model, motion: { stages } }).success).toBe(false);
    expect(withMotion(stages, [stop('rest', 0), stop('half', 0.5), stop('open', 1)])).toBe(true);
    expect(withMotion(stages, [stop('rest', 0)])).toBe(false);
    expect(withMotion(stages, [stop('rest', 0.1), stop('open', 1)])).toBe(false);
    expect(withMotion(stages, [stop('rest', 0), stop('open', 0.9)])).toBe(false);
    expect(withMotion(stages, [stop('rest', 0), stop('half', 0.5), stop('back', 0.4), stop('open', 1)])).toBe(false);
    expect(withMotion(stages, [stop('rest', 0), stop('rest', 1)])).toBe(false);
  });

  it('holds a turn to a nonzero lock, to being its motion alone, and to the stops its clock reaches', () => {
    const turn = (lock: number, share = 1) => ({
      kind: 'turn',
      axis: { from: [0, 0, 0], to: [0.8, 0.6, 0] },
      lock,
      share,
    });
    const locks = [stop('rest', 0), stop('first_lock', 1 / 3), stop('second_lock', 1)];
    expect(withMotion([turn(540)], locks)).toBe(true);
    expect(withMotion([turn(-540)], locks)).toBe(true);
    expect(withMotion([turn(0)], locks)).toBe(false);
    expect(withMotion([turn(540)])).toBe(false);
    expect(withMotion([turn(540, 0.5), slide(0.5)], locks)).toBe(false);
    expect(withMotion([{ ...turn(540), toward: 'up' }], locks)).toBe(false);
  });

  // The swing check sweeps every turn of a lock again, so a lock is held to three turns, 1080 degrees, each way.
  it('holds a turn to at most three turns each way', () => {
    const turn = (lock: number) => ({ kind: 'turn', axis: { from: [0, 0, 0], to: [0, 0, 1] }, lock, share: 1 });
    const locks = [stop('rest', 0), stop('first_lock', 1 / 3), stop('second_lock', 1)];
    for (const lock of [1080, -1080]) expect(withMotion([turn(lock)], locks)).toBe(true);
    for (const lock of [360 * 3.01, -360 * 3.01, 1e305, Infinity, -Infinity, Number.NaN]) {
      expect(withMotion([turn(lock)], locks)).toBe(false);
    }
  });
});

describe('stowage', () => {
  const frame = { position: [0, 1, 0], normal: [0, 1, 0], up: [1, 0, 0] };
  const slot = (id: string) => ({
    id,
    accepts: ['case'],
    envelope: { min: [0, -0.1, -0.1], max: [0.3, 0.1, 0.1] },
    frame,
  });
  const withStowage = (stowage: unknown) => safeParse(NeutralModelSchema, { ...model, stowage }).success;

  it('takes slots, seats or both', () => {
    expect(withStowage({ slots: [slot('left'), slot('right')] })).toBe(true);
    expect(withStowage({ seats: [{ standard: 'case', frame }] })).toBe(true);
    expect(withStowage({ slots: [slot('left')], seats: [{ standard: 'case', frame }] })).toBe(true);
  });

  // A load-out names a slot by its id and fills it by its words and envelope, so a slot short of any cannot be filled.
  it('refuses stowage that names no port, a slot twice, or a slot without its words or envelope', () => {
    expect(withStowage({})).toBe(false);
    expect(withStowage({ slots: [] })).toBe(false);
    expect(withStowage({ slots: [slot('left'), slot('left')] })).toBe(false);
    expect(withStowage({ slots: [{ ...slot('left'), accepts: [] }] })).toBe(false);
    const { envelope: _envelope, ...open } = slot('left');
    expect(withStowage({ slots: [open] })).toBe(false);
    expect(withStowage({ slots: [{ ...slot('left'), frame: { ...frame, up: [0, 1, 0] } }] })).toBe(false);
  });
});

describe('openings', () => {
  // A horizontal component of a thousandth that a test of the vertical component alone would round into a unit.
  const LEAN = 0.001;
  const TRUE = Math.sqrt(1 - LEAN * LEAN);
  const door = {
    id: 'door',
    frame: { position: [0.5, 0.5, 0.2], normal: [1, 0, 0], up: [0, 1, 0] },
    envelope: { min: [-0.1, -0.4, -0.3], max: [0, 0.4, 0.3] },
  };
  const hatch = {
    id: 'hatch',
    frame: { position: [0, 1, 0], normal: [0, 1, 0], up: [1, 0, 0] },
    envelope: { min: [-0.05, -0.3, -0.3], max: [0, 0.3, 0.3] },
    exit: [0, 0, 1],
  };
  const withOpenings = (openings: unknown) => safeParse(NeutralModelSchema, { ...model, openings }).success;
  const broken = (opening: typeof door | typeof hatch, change: object) => ({ ...opening, ...change });
  const frameOf = (opening: typeof door | typeof hatch, change: object) => ({
    ...opening,
    frame: { ...opening.frame, ...change },
  });

  it('takes a door and a hatch', () => {
    expect(withOpenings([door, hatch])).toBe(true);
  });

  it.each([
    ['a normal neither horizontal nor vertical', frameOf(door, { normal: [0.6, 0.8, 0] })],
    ['an up not across the normal', frameOf(door, { up: [1, 0, 0] })],
    [
      'a hatch normal tilted a milliradian off vertical',
      frameOf(hatch, { normal: [LEAN, TRUE, 0], up: [TRUE, -LEAN, 0] }),
    ],
    ['a door up tilted a milliradian off vertical', frameOf(door, { normal: [0, 0, 1], up: [LEAN, TRUE, 0] })],
    ['a door whose up is not vertical', frameOf(door, { up: [0, 0, 1] })],
    ['a hatch without its exit', { ...hatch, exit: undefined }],
    ['a door with an exit', broken(door, { exit: [0, 0, 1] })],
    ['an exit that is not horizontal', broken(hatch, { exit: [0, 1, 0] })],
    ['an exit that is not a unit vector', broken(hatch, { exit: [0, 0, 2] })],
    [
      'an envelope whose outward face is off the port',
      broken(door, { envelope: { ...door.envelope, max: [0.01, 0.4, 0.3] } }),
    ],
    ['an envelope not centred across', broken(door, { envelope: { min: [-0.1, -0.4, -0.2], max: [0, 0.4, 0.3] } })],
    ['an envelope not centred along up', broken(door, { envelope: { min: [-0.1, -0.3, -0.3], max: [0, 0.4, 0.3] } })],
    ['an envelope with no depth', broken(door, { envelope: { min: [0, -0.4, -0.3], max: [0, 0.4, 0.3] } })],
    ['an envelope with no width', broken(door, { envelope: { min: [-0.1, -0.4, 0], max: [0, 0.4, 0] } })],
    ['an envelope with no height', broken(door, { envelope: { min: [-0.1, 0, -0.3], max: [0, 0, 0.3] } })],
  ])('refuses %s', (_name, opening) => {
    expect(withOpenings([opening])).toBe(false);
  });

  it('refuses two openings of one id and a list of none', () => {
    expect(withOpenings([door, door])).toBe(false);
    expect(withOpenings([])).toBe(false);
  });
});

describe('fillers', () => {
  const cap = {
    id: 'cap',
    frame: { position: [0.5, 0.5, 0.2], normal: [1, 0, 0], up: [0, 1, 0] },
    envelope: { min: [0, -0.1, -0.1], max: [0.25, 0.1, 0.1] },
  };
  const withFiller = (change: object) =>
    safeParse(NeutralModelSchema, { ...model, fillers: [{ ...cap, ...change }] }).success;

  it('takes a filler whose envelope runs out from its port', () => {
    expect(withFiller({})).toBe(true);
  });

  it.each([
    [
      'a normal neither horizontal nor vertical',
      { frame: { ...cap.frame, normal: [0.6, 0.8, 0], up: [-0.8, 0.6, 0] } },
    ],
    ['an envelope that starts behind the port', { envelope: { ...cap.envelope, min: [-0.1, -0.1, -0.1] } }],
    ['an envelope with no depth', { envelope: { ...cap.envelope, max: [0, 0.1, 0.1] } }],
    ['an envelope off centre across', { envelope: { ...cap.envelope, max: [0.25, 0.1, 0.2] } }],
  ])('refuses %s', (_name, change) => {
    expect(withFiller(change)).toBe(false);
  });
});

describe('material table', () => {
  it('requires valid appearance and rejects retired density inputs', () => {
    const material = {
      colour: [0.2, 0.3, 0.4],
      finish: { metallic: 0, roughness: 0.5 },
    };
    expect(Object.keys(MATERIALS).length).toBeGreaterThan(0);
    expect(safeParse(MaterialSchema, material).success).toBe(true);
    expect(safeParse(MaterialSchema, { ...material, densityKgPerM3: 1000 }).success).toBe(false);
    expect(safeParse(MaterialSchema, { ...material, colour: [0, 0, 2] }).success).toBe(false);
    expect(safeParse(MaterialSchema, { ...material, finish: { metallic: 0 } }).success).toBe(false);
  });

  it('takes a fabric grain only on a non-metallic finish with a sheen', () => {
    const fabric = { kind: 'knit', grain: 0.003, relief: 0.5, noise: 0.1, crease: 0.2, fold: 0.08 };
    const sheen = { colour: [0.6, 0.6, 0.6], roughness: 0.5 };
    const cloth = { colour: [0.2, 0.3, 0.4], finish: { metallic: 0, roughness: 0.9, sheen, fabric } };
    expect(safeParse(MaterialSchema, cloth).success).toBe(true);
    expect(safeParse(MaterialSchema, { ...cloth, finish: { ...cloth.finish, metallic: 1 } }).success).toBe(false);
    expect(safeParse(MaterialSchema, { ...cloth, finish: { metallic: 0, roughness: 0.9, fabric } }).success).toBe(
      false,
    );
    expect(
      safeParse(MaterialSchema, { ...cloth, finish: { ...cloth.finish, fabric: { ...fabric, kind: 'chainmail' } } })
        .success,
    ).toBe(false);
  });

  it('takes a shader surface, checked by its kind, and never beside a fabric', () => {
    const bark = Object.values(MATERIALS).find(({ finish }) => finish.surface?.kind === 'bark');
    expect(bark).toBeDefined();
    if (bark === undefined) return;
    const surface = bark.finish.surface;
    expect(safeParse(MaterialSchema, bark).success).toBe(true);
    expect(
      safeParse(MaterialSchema, { ...bark, finish: { ...bark.finish, surface: { ...surface, relief: 9 } } }).success,
    ).toBe(false);
    expect(safeParse(MaterialSchema, { ...bark, finish: { ...bark.finish, surface: { kind: 'moss' } } }).success).toBe(
      false,
    );
    const fabric = { kind: 'felt', grain: 0.003, relief: 0.5, noise: 0.1, crease: 0.2, fold: 0.08 };
    const sheen = { colour: [0.6, 0.6, 0.6], roughness: 0.5 };
    expect(safeParse(MaterialSchema, { ...bark, finish: { ...bark.finish, sheen, fabric } }).success).toBe(false);
  });
});
