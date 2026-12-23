import { toModelFrame } from '@skelly/thing-core/frame';
import { describe, expect, it } from 'vitest';
import { placementProblems } from '../../../placements.mjs';
import { vehicleMass } from '../../../vehicle-mass.mjs';
import {
  blueprintIssues,
  checkedExport,
  createMirroredPair,
  loadSavedBlueprint,
  removeFitting,
  renameFitting,
  saveBlueprint,
  setAt,
  setStowed,
  toggleMirror,
} from '../src/editor.ts';
import type { VehicleBlueprintInput, VehicleFittingExport } from '../src/export.ts';

// A blueprint that carries kit, taken through the editor, and its export through the placement checks and the mass
// that the build runs. The built models are stood in for by what the build would read of them (tools/stowage.mjs,
// Stowable): the shapes the checks take, not a second copy of their rules.

// The .mjs tools' JSDoc types are not importable by name, so the shapes are read off the functions that take them.
type VehicleMassArgs = Parameters<typeof vehicleMass>;
type PlacementSite = VehicleMassArgs[0][number];
type WeighedPart = ReturnType<VehicleMassArgs[1]>[number];
type Stowable = NonNullable<ReturnType<VehicleMassArgs[2]['get']>>;

const LOCKER = 'fixture_locker';
const CAN = 'fixture_can';

const blueprint: VehicleBlueprintInput = {
  id: 'fixture_van',
  name: 'Fixture van',
  fittings: [
    // Authored with the front on +x (FORWARD), a metre either side of the locker.
    { id: 'front_axle', part: 'fixture_axle', at: [1, 0, 0], supportedBy: [] },
    { id: 'rear_axle', part: 'fixture_axle', at: [-1, 0, 0], supportedBy: [] },
    { id: 'locker', part: LOCKER, at: [0, 0.5, 0.4], supportedBy: [], stowed: { left: CAN } },
  ],
};

const item = (standard: string, height: number): Stowable => ({
  slots: [],
  seats: [{ standard, frame: { position: [0, 0, 0], normal: [0, -1, 0], up: [1, 0, 0] } }],
  bounds: { min: [-0.1, 0, -0.1], max: [0.1, height, 0.1] },
});
const canItem = item('can', 0.3);
const FORWARD = '+x';
const stowables: [string, Stowable][] = [
  [
    LOCKER,
    {
      slots: [
        {
          id: 'left',
          accepts: ['can'],
          envelope: { min: [0, -0.2, -0.15], max: [0.4, 0.2, 0.15] },
          frame: { position: [0, 1, 0.5], normal: [0, 1, 0], up: [1, 0, 0] },
        },
      ],
      seats: [],
      bounds: { min: [-1, 0, 0], max: [1, 2, 1] },
    },
  ],
  [CAN, canItem],
  ['fixture_tall_can', item('can', 0.402)],
  ['fixture_crate', item('crate', 0.3)],
  ['fixture_two_seats', { ...canItem, seats: [...canItem.seats, ...canItem.seats] }],
  ['fixture_loose', canItem],
  ['fixture_axle', { slots: [], seats: [], bounds: { min: [-0.1, 0, -0.1], max: [0.1, 0.2, 0.1] } }],
];
const stowage = { items: new Map(stowables), moving: new Set<string>() };
const model = (id: string, pack: string) => ({ id, pack, path: `assets/models/${id}.glb` });
const models = [
  model('fixture_axle', 'fixture.vans'),
  model(LOCKER, 'fixture.vans'),
  model(CAN, 'fixture.kit'),
  model('fixture_tall_can', 'fixture.kit'),
  model('fixture_crate', 'fixture.kit'),
  model('fixture_two_seats', 'fixture.kit'),
  model('fixture_loose', 'fixture.loose'),
];
const parts: Record<string, WeighedPart[]> = {
  fixture_axle: [{ massKg: 50, centreOfMass: [0, 0, 0] }],
  [LOCKER]: [{ massKg: 10, centreOfMass: [0, 0.5, 0.5] }],
  [CAN]: [{ massKg: 2, centreOfMass: [0, 0.1, 0] }],
};
const vocabulary = {
  untaggedPacks: new Set<string>(),
  categories: new Map(),
  facets: new Map(),
  dimensions: { keyword: { meaning: 'fixture' }, form: { meaning: 'fixture', terms: new Map() } },
  keywords: new Map(),
} as Parameters<typeof placementProblems>[0]['vocabulary'];

/** A fitting is a site of the same id, part and place; its mirror and load-out carry over as they are. */
const sitesOf = (fittings: readonly VehicleFittingExport[]): PlacementSite[] =>
  fittings.map(({ id, part, at, mirror, stowed }) => ({
    id,
    part,
    at,
    ...(mirror ? { mirror } : {}),
    ...(stowed ? { stowed } : {}),
  }));

const problemsOf = (edited: VehicleBlueprintInput) =>
  placementProblems({
    placements: { van: { title: 'Fixture Van', forward: FORWARD, sites: sitesOf(edited.fittings) } },
    models,
    vehicleRows: { van: ['fixture_axle', LOCKER] },
    dependsOn: { 'fixture.vans': ['fixture.kit'] },
    vocabulary,
    finishes: {},
    stowage,
    openings: { ports: new Map(), moving: new Set(), fillers: new Map() },
  } as Parameters<typeof placementProblems>[0]);

/** The mass tool weighs sites as the build writes them: in the model frame, whose front is +z. */
const weigh = (edited: VehicleBlueprintInput) =>
  vehicleMass(
    sitesOf(edited.fittings).map((site) => ({ ...site, at: toModelFrame(FORWARD, site.at) })),
    (id) => parts[id] ?? [],
    new Map(stowables),
    { front: 'front_axle', rear: 'rear_axle' },
  );

const loaded = (edited: VehicleBlueprintInput, id = 'locker') => edited.fittings.find((fitting) => fitting.id === id);

describe('a blueprint that carries kit', () => {
  it('opens, edits, saves, reopens and exports with its load-out intact and counted once', () => {
    let edited = loadSavedBlueprint(saveBlueprint(blueprint));
    expect(blueprintIssues(edited)).toEqual([]);

    edited = setAt(edited, 'locker', [0, 0.5, 0.45]);
    edited = renameFitting(edited, 'locker', 'carrier');
    edited = toggleMirror(edited, 'carrier');
    const reopened = loadSavedBlueprint(saveBlueprint(edited));
    const exported = checkedExport(reopened).vehicleBlueprints[0];

    expect(exported).toEqual(reopened);
    expect(loaded(exported, 'carrier')).toEqual({
      id: 'carrier',
      part: LOCKER,
      at: [0, 0.5, 0.45],
      mirror: true,
      supportedBy: [],
      stowed: { left: CAN },
    });
    expect(problemsOf(exported)).toEqual([]);
    const weight = weigh(exported);
    expect(weight.masses.filter(({ model }) => model === CAN).map(({ site }) => site)).toEqual(['carrier/left']);
    expect(weight.totalKg).toBe(50 + 50 + 10 + 2);
    // The locker and its can sit ahead of the midpoint between the axles, so the front carries more.
    expect(Number.isFinite(weight.frontKg) && Number.isFinite(weight.rearKg)).toBe(true);
    expect(weight.frontKg + weight.rearKg).toBeCloseTo(weight.totalKg);
    expect(weight.frontKg).toBeGreaterThan(weight.rearKg);
    expect(weight.rearKg).toBeGreaterThan(0);
  });

  it('toggles the mirror of a loaded fitting on and off without changing its one load', () => {
    const once = toggleMirror(blueprint, 'locker');
    const twice = toggleMirror(once, 'locker');
    expect(loaded(once)?.stowed).toEqual({ left: CAN });
    expect(twice).toEqual(blueprint);
    expect(weigh(once).masses.filter(({ model }) => model === CAN)).toHaveLength(1);
  });

  it('removes the load-out with its fitting, and clears it without leaving a key', () => {
    expect(weigh(removeFitting(blueprint, 'locker')).masses.map(({ model }) => model)).not.toContain(CAN);
    const cleared = setStowed(blueprint, 'locker', undefined);
    expect(Object.keys(loaded(cleared)!)).not.toContain('stowed');
    expect(saveBlueprint(cleared)).not.toContain('stowed');
    expect(blueprintIssues(setStowed(blueprint, 'locker', {}))).toEqual(['fittings.2.stowed: stows nothing']);
  });

  it('refuses a pair of a loaded fitting, and pairs it once cleared with each twin stowed on its own', () => {
    const choices = { base: 'carrier', supports: {}, outside: {} };
    expect(() => createMirroredPair(blueprint, 'locker', choices)).toThrow('load-out');

    const paired = createMirroredPair(setStowed(blueprint, 'locker', undefined), 'locker', choices);
    expect(paired.fittings.some((fitting) => fitting.stowed)).toBe(false);
    const stowed = setStowed(setStowed(paired, 'carrier_near', { left: CAN }), 'carrier_far', { left: CAN });
    expect(problemsOf(stowed)).toEqual([]);
    expect(weigh(stowed).masses.filter(({ model }) => model === CAN)).toHaveLength(2);
  });

  it('rejects malformed load-outs at export, and `behind`, which stays unsupported', () => {
    // Read as a saved file would be, so the malformed shapes need no cast.
    const opened = (stowed: unknown, extra: object = {}) =>
      loadSavedBlueprint(JSON.stringify({ ...blueprint, fittings: [{ ...loaded(blueprint), stowed, ...extra }] }));
    const issues = (stowed: unknown, extra?: object) => blueprintIssues(opened(stowed, extra)).join('\n');
    expect(issues({ Left: CAN })).toContain('stowed');
    expect(issues({ left: 'Can' })).toContain('stowed');
    expect(issues([CAN])).toContain('stowed');
    expect(issues({ left: CAN }, { behind: 'door' })).toContain('behind');
    expect(issues({ left: CAN })).toBe('');
    expect(() => checkedExport(opened({}))).toThrow('stows nothing');
  });

  it('is judged by the placement checks, where the models are known', () => {
    const stowing = (stowed: Record<string, string>) => problemsOf(setStowed(blueprint, 'locker', stowed)).join('\n');
    expect(stowing({ right: CAN })).toContain('fixture_locker has no stowage slot right');
    expect(stowing({ left: 'fixture_crate' })).toContain('stows as crate, which the slot does not accept');
    expect(stowing({ left: 'fixture_tall_can' })).toContain("does not fit the slot's envelope along its x");
    expect(stowing({ left: 'fixture_two_seats' })).toContain('has 2 stowage seats, not one');
    expect(stowing({ left: 'fixture_loose' })).toContain('fixture_loose is in fixture.loose');
    expect(stowing({ left: 'fixture_gone' })).toContain('fixture_gone is not a built model');
  });
});
