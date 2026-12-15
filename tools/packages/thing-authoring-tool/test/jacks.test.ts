import { authoredMeasure } from '@skelly/thing-export/drawn.ts';
import { describe, expect, it } from 'vitest';
import { modelBox } from '../../../dress.mjs';
import { loadOutProblems, slotProblems } from '../../../stowage.mjs';
import { buildItem } from '../src/catalogue.ts';
import { readCatalogue } from '../src/cli/content.ts';
import { checkDrawnDensity, type DensityBounds } from '../src/density.ts';
import { exportItem } from '../src/exports.ts';
import { scissorJack } from '../src/families/jacks.ts';

// The stowage types are JSDoc typedefs of stowage.mjs and placements.mjs, which cannot be imported by name, so they
// are read off the signatures that take them.
type PlacementSite = Parameters<typeof loadOutProblems>[1];
type Stowable = Parameters<typeof loadOutProblems>[2] extends ReadonlyMap<string, infer Item> ? Item : never;
type Slot = Stowable['slots'][number];

const catalogue = readCatalogue(['scissor_jack', 'makeshift_jack']);
const JACKS = ['scissor_jack', 'makeshift_jack'] as const;
const itemOf = (id: string) => catalogue.items.find((item) => item.id === id)!;
const voxelOf = (id: string) => ({ voxelGrain: itemOf(id).voxelGrain! });
const exported = (id: string) =>
  exportItem(itemOf(id), catalogue, { id, file: `assets/models/${id}.glb` }, voxelOf(id));

// The drawn densities, in kg/m3, a jack's mass may have. The ceiling is solid steel, 7850: a jack cannot weigh more
// than the steel its drawing fills. The floor, a fifth of that, is no physical minimum: it is a plausibility guard
// that refuses a mass too light to be the steel the drawing fills, and a test choice that may be moved.
const STEEL_BOUNDS: DensityBounds = { min: 1500, max: 7850 };

describe.each(JACKS)('%s', (id) => {
  it('rests on its base: nothing below the pad in either export', () => {
    const { glb, smoothGlb } = exported(id);
    for (const file of [glb, smoothGlb]) {
      expect(modelBox(Buffer.from(file)).min[1]).toBeCloseTo(0, 6);
    }
  });
  it('weighs what its drawn steel can, and an implausible mass is refused', () => {
    const item = itemOf(id);
    const built = buildItem(item, catalogue, voxelOf(id));
    const part = item.parts[0]!;
    const check = (massKg: number) =>
      checkDrawnDensity(item, built.report.resolved, built.drawn, { [part.id]: massKg }, STEEL_BOUNDS);
    expect(() => check(part.massKg)).not.toThrow();
    expect(() => check(10)).toThrow(/implausible/);
    expect(() => check(0.05)).toThrow(/implausible/);
  });
  it('exports its authored mass with its centre of mass inside its bounds', () => {
    const { physical, glb } = exported(id);
    const box = modelBox(Buffer.from(glb));
    expect(physical.massKg).toBe(itemOf(id).parts[0]!.massKg);
    physical.centreOfMass.forEach((value, axis) => {
      expect(value).toBeGreaterThan(box.min[axis]!);
      expect(value).toBeLessThan(box.max[axis]!);
    });
  });
});

describe('the scissor jack family', () => {
  const { params } = itemOf('scissor_jack').parts[0]!;
  it('cuts every link at the plates, where uncut it stood 3 mm below the pad', () => {
    const links = scissorJack(params).flatMap((solid) => (solid.kind === 'extruded-polygon' ? [solid] : []));
    expect(links).toHaveLength(8);
    expect(Math.min(...links.map((link) => authoredMeasure(link).min[1]))).toBeGreaterThanOrEqual(0);
    expect(Math.min(...links.map((link) => authoredMeasure({ ...link, clip: [] }).min[1]))).toBeLessThan(-0.003);
  });
  it('refuses links that overhang the saddle', () => {
    expect(() => scissorJack({ ...params, saddleWidth: '0.06' })).toThrow(/overhang the saddle/);
  });
});

describe('the scissor jack stows by its own word', () => {
  const { stowage } = exported('scissor_jack').modelEntry;
  const bounds = modelBox(Buffer.from(exported('scissor_jack').glb));
  const jack: Stowable = { slots: [], seats: [...stowage!.seats!], bounds };
  const [seat] = jack.seats;
  // A slot facing up out of a carrier, its kit facing +z: its envelope is the jack's height, then its width across,
  // then `along` its length, centred on the slot.
  const slot = (accepts: string[], along: number): Slot => ({
    id: 'jack',
    accepts,
    envelope: { min: [0, -0.06, -along / 2], max: [0.12, 0.06, along / 2] },
    frame: { position: [0, 0.5, 0], normal: [0, 1, 0], up: [0, 0, 1] },
  });
  const problems = (accepts: string[], along: number, item: Stowable = jack, name = 'scissor_jack') => {
    const site: PlacementSite = { id: 'carrier', part: 'carrier', at: [0, 0, 0], stowed: { jack: name } };
    const carrier: Stowable = { slots: [slot(accepts, along)], seats: [], bounds };
    return loadOutProblems(
      'fixture',
      site,
      new Map([
        ['carrier', carrier],
        [name, item],
      ]),
    ).join('\n');
  };

  it('has one seat on its footprint, on its base, facing +z', () => {
    expect(jack.seats).toHaveLength(1);
    expect(seat!.standard).toBe('scissor-jack');
    expect(seat!.frame.position).toEqual([0.02, 0, 0]);
    expect(seat!.frame.normal).toEqual([0, -1, 0]);
    expect(seat!.frame.up).toEqual([0, 0, 1]);
  });
  it('fits a 300 x 120 x 120 mm slot, and a 250 mm one only by that seat', () => {
    expect(problems(['scissor-jack'], 0.3)).toBe('');
    expect(problems(['scissor-jack'], 0.25)).toBe('');
    const byBase: Stowable = { ...jack, seats: [{ ...seat!, frame: { ...seat!.frame, position: [0, 0, 0] } }] };
    expect(problems(['scissor-jack'], 0.25, byBase)).toMatch(/does not fit/);
  });
  it('rests on a temporary pad that its slot touches and, lowered 4 mm, would reach into', () => {
    const pad = {
      id: 'pad',
      kind: 'box' as const,
      min: [-0.15, 0.48, -0.06] as const,
      max: [0.15, 0.5, 0.06] as const,
    };
    const flush = slot(['scissor-jack'], 0.3);
    expect(slotProblems({ id: 'tray', slots: [flush], pieces: [pad] }, 0.002)).toEqual([]);
    const sunk: Slot = { ...flush, envelope: { min: [-0.004, -0.06, -0.15], max: [0.12, 0.06, 0.15] } };
    expect(slotProblems({ id: 'tray', slots: [sunk], pieces: [pad] }, 0.002).join('\n')).toMatch(
      /reaches 4 mm into pad/,
    );
  });
  it('is refused by a machine slot, and a machine by a jack slot', () => {
    expect(problems(['machine'], 0.3)).toMatch(/stows as scissor-jack, which the slot does not accept/);
    const machine: Stowable = { ...jack, seats: [{ ...seat!, standard: 'machine' }] };
    expect(problems(['scissor-jack'], 0.3, machine, 'portable_fire_pump')).toMatch(
      /stows as machine, which the slot does not accept/,
    );
  });
});

it('leaves the makeshift jack without a seat', () => {
  expect(exported('makeshift_jack').modelEntry.stowage).toBeUndefined();
});
