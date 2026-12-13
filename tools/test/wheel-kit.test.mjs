/** @import { DrawnPieces, overlappingPairs } from './pieces.mjs' */
/** @import { WorkerPool } from '../workerPool.mjs' */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { lookup } from '../../site/lookup.mjs';
import { evaluateJsonnet } from '../jsonnet/index.mjs';
import { workerPool } from '../workerPool.mjs';
import { itemAt } from './itemAt.mjs';
import { shapes, touches } from './pieces.mjs';

/** @typedef {DrawnPieces & { readonly part: string; readonly mass: number }} WheelPart A part as its site draws it, and what it weighs. */
/** @typedef {Record<string, WheelPart> & { wheel: WheelPart }} BrakeSites Each site of a fitting and the part drawn at it. */
/** @typedef {Record<'plate' | 'shoes' | 'cylinder', WheelPart>} DrumSalvage The rows a game yields from a drum's fused shoes. */
/** @typedef {{ class: string; kind: string; sites: BrakeSites; salvage?: DrumSalvage }} WheelBrake A wheel fitted with one admitted (class, kind) brake; a drum has `salvage`. */
/** @typedef {{ tyre: WheelPart; rim: WheelPart; unbraked: string[]; brakes: WheelBrake[] }} WheelCorner */

// Each wheel fitted at one near-side spot with each admitted (class, kind) brake option, each part moved to where its
// site puts it; the wheel's tyre and rim rows in the wheel's frame at that spot; and a drum brake's backing plate,
// shoes and wheel cylinder rows where its shoe assembly sits.
/** @type {{ rowIds: string[]; wheels: Record<string, WheelCorner> }} */
const { rowIds, wheels: fittings } = JSON.parse(
  evaluateJsonnet(
    `
  local kit = import 'models/vehicles/kit.libsonnet';
  local site = import 'models/vehicles/site.libsonnet';
  local wheel = import 'models/vehicles/wheel-kit.libsonnet';
  local wheels = import 'models/vehicles/wheels.libsonnet';
  local classes = import 'models/vehicles/wheel-classes.libsonnet';
  local byId = { [row.id]: row for row in wheel.rows };
  local at = [1, 0.35, 0.8];
  local drawn(part, placedAt=at) =
    local body = byId[part].parts[0];
    local offset = [placedAt[i] - at[i] for i in [0, 1, 2]];
    { part: part, mass: body.massKg, pieces: [kit.moved(p, offset) for p in std.parseJson(body.params.pieces)], finish: body.finish };
  local fitted(name, brake, class=null) = { [std.strReplace(p.id, '_near', '')]: p for p in wheel.pair(site.kit, 'wheel', name, at, brake, null, class) if !std.objectHas(p, 'mirror') };
  {
    rowIds: [row.id for row in wheel.rows],
    wheels: {
      [name]: {
        tyre: drawn(wheels[name].tyre.id),
        rim: drawn(wheels[name].rim.id),
        unbraked: std.objectFields(fitted(name, null)),
        brakes: [
          local sites = fitted(name, opt.kind, opt.class);
          {
            class: opt.class,
            kind: opt.kind,
            sites: { [id]: drawn(sites[id].part, sites[id].at) for id in std.objectFields(sites) },
          } + (if opt.kind == 'drum' then {
            local b = classes[opt.class].drum,
            local shoes = sites.wheel_brake_shoes.at,
            salvage: { plate: drawn(b.backingPlate.id, shoes), shoes: drawn(b.shoes.id, shoes), cylinder: drawn(b.wheelCylinder.id, shoes) },
          } else {})
          for opt in wheel.brakeOptions(name)
        ],
      }
      for name in std.objectFields(wheels)
    },
  }`,
  ),
);

const wheels = Object.entries(fittings);
// Each kind of brake's parts at their sites, and the parts a game yields from them.
/** @type {Readonly<Record<string, { sites: string[]; salvage?: Record<string, string[]> }>>} */
const kinds = {
  disc: { sites: ['wheel_brake_disc', 'wheel_caliper'] },
  drum: {
    sites: ['wheel_brake_drum', 'wheel_brake_shoes'],
    salvage: { wheel_brake_shoes: ['plate', 'shoes', 'cylinder'] },
  },
};

test('wheel-kit emits every row id once, including shared tyres', () => {
  const seen = new Set();
  const duplicates = [];
  for (const id of rowIds) {
    if (seen.has(id)) duplicates.push(id);
    seen.add(id);
  }
  assert.deepEqual(duplicates, [], `duplicate wheel-kit row ids: ${duplicates.join(', ')}`);
});

// A game turns the wheel's site, so the tyre must be drawn by the model at that site and the brake by models elsewhere.
test("a wheel's site carries the whole wheel and its brake sits at sites of its own", () => {
  for (const kind of Object.keys(kinds))
    assert.ok(
      wheels.some(([, { brakes }]) => brakes.some((b) => b.kind === kind)),
      kind,
    );
  for (const [name, { unbraked, brakes }] of wheels) {
    assert.ok(brakes.length > 0, `${name} offers no brake`);
    assert.deepEqual(unbraked, ['wheel'], name);
    for (const { class: brakeClass, kind, sites } of brakes) {
      assert.deepEqual(
        Object.keys(sites).sort(),
        ['wheel', ...lookup(kinds, kind, 'brake kind').sites].sort(),
        `${name} ${brakeClass} ${kind}`,
      );
      assert.equal(sites.wheel.part, name);
    }
  }
});

test('a fused part weighs and looks the same as the rows a game yields from it', () => {
  for (const [name, { tyre, rim, brakes }] of wheels) {
    /** @type {[WheelPart, readonly WheelPart[]][]} */
    const yields = [[itemAt(brakes, 0).sites.wheel, [tyre, rim]]];
    for (const { class: brakeClass, kind, sites, salvage } of brakes) {
      for (const [site, parts] of Object.entries(lookup(kinds, kind, 'brake kind').salvage ?? {})) {
        assert.ok(salvage !== undefined, `${name} ${brakeClass} ${kind} yields no salvage`);
        yields.push([lookup(sites, site, 'site'), parts.map((p) => lookup(salvage, p, 'salvaged row'))]);
      }
    }
    for (const [whole, parts] of yields) {
      const mass = parts.reduce((sum, p) => sum + p.mass, 0);
      assert.ok(Math.abs(whole.mass - mass) < 1e-9, `${name}: ${whole.part} ${whole.mass} kg, parts ${mass} kg`);
      assert.deepEqual(shapes([whole]), shapes(parts), `${name}: ${whole.part}`);
    }
  }
});

// Each part of a corner and the part it rests on: the tyre on the rim; a disc's hat against the rim's face and its
// caliper over the ring; a drum's face against the rim's, its backing plate across the drum's open end and the shoes and
// wheel cylinder on the plate inside it.
const STEP = 0.004;
/** @type {Readonly<Record<string, (sites: BrakeSites, salvage: DrumSalvage | undefined) => [WheelPart, WheelPart | 'rim'][]>>} */
const rests = {
  disc: (s) => [
    [lookup(s, 'wheel_brake_disc', 'site'), 'rim'],
    [lookup(s, 'wheel_caliper', 'site'), lookup(s, 'wheel_brake_disc', 'site')],
  ],
  drum: (s, salvage) => {
    assert.ok(salvage !== undefined, 'a drum is fitted with its salvage rows');
    return [
      [lookup(s, 'wheel_brake_drum', 'site'), 'rim'],
      [salvage.plate, lookup(s, 'wheel_brake_drum', 'site')],
      [salvage.shoes, salvage.plate],
      [salvage.cylinder, salvage.plate],
    ];
  },
};

// No part cuts into another, so the scans find none and run whole; each fitting's is a task of a worker pool.
test('every part of a wheel and its brake rests on another and cuts into none', async () => {
  /** @type {{ name: string; kind: string; parts: WheelPart[] }[]} */
  const scans = [];
  for (const [name, { tyre, rim, brakes }] of wheels) {
    for (const { class: brakeClass, kind, sites, salvage } of brakes) {
      const named = (/** @type {WheelPart | 'rim'} */ p) => (p === 'rim' ? rim : p);
      const restOf = lookup(rests, kind, 'brake kind');
      /** @type {[WheelPart, WheelPart][]} */
      const pairs = [
        [tyre, rim],
        ...restOf(sites, salvage).map(/** @returns {[WheelPart, WheelPart]} */ ([a, b]) => [a, named(b)]),
      ];
      for (const [part, base] of pairs) {
        assert.ok(
          touches(part.pieces, base.pieces, STEP),
          `${name} ${brakeClass} ${kind}: ${part.part} floats clear of ${base.part}`,
        );
      }
      scans.push({
        name,
        kind: `${brakeClass} ${kind}`,
        parts: [tyre, rim, ...new Set(pairs.flat())].filter((p, i, list) => list.indexOf(p) === i),
      });
    }
    const trimPieces = rim.pieces.filter((p) => p.id.startsWith('trim_'));
    if (trimPieces.length > 0) {
      const steelPieces = rim.pieces.filter((p) => !p.id.startsWith('trim_'));
      assert.ok(touches(trimPieces, steelPieces, STEP), `${name}: wheel trim floats clear of steel rim`);
      scans.push({
        name,
        kind: 'trim',
        parts: [
          { ...rim, part: `${rim.part}:steel`, pieces: steelPieces },
          { ...rim, part: `${rim.part}:trim`, pieces: trimPieces },
        ],
      });
    }
  }
  /** @type {WorkerPool<typeof overlappingPairs>} */
  const pool = workerPool(new URL('./pieces.mjs', import.meta.url), 'overlappingPairs');
  try {
    const found = await Promise.all(scans.map(({ parts }) => pool.run({ parts, step: STEP })));
    for (const [at, { name, kind, parts }] of scans.entries()) {
      for (const [i, j] of itemAt(found, at))
        assert.fail(`${name} ${kind}: ${itemAt(parts, i).part} cuts into ${itemAt(parts, j).part}`);
    }
  } finally {
    await pool.close();
  }
});

test('pair rejects too-small bore, wrong rim face, and unmounted cross-class calls, and allows brake=null for non-kit wheels', () => {
  /** @typedef {{ id: string; part: string; at: number[]; mirror?: boolean }} ProbeSite */
  /** @typedef {{ class: string; kind: string }} BrakeOption */
  /**
   * @template T
   * @param {string} expr
   * @returns {T}
   */
  const probe = (expr) =>
    JSON.parse(
      evaluateJsonnet(`
        local k = import 'models/vehicles/kit.libsonnet';
        local site = import 'models/vehicles/site.libsonnet';
        local classes = import 'models/vehicles/wheel-classes.libsonnet';
        local wheel = (import 'models/vehicles/wheel-kit.libsonnet') + {
          classes+:: {
            probe_centre: {
              disc: classes.light.disc + { mount: { datum: 'centre', face: 0.030, axle: -2 * k.grain } },
              drum: classes.light.drum + { mount: { datum: 'centre', face: 0.030, axle: -2 * k.grain } },
            },
            probe_oversize: {
              disc: classes.heavy.disc + { mount: { datum: 'centre', face: 0.030, axle: -2 * k.grain } },
              drum: classes.medium.drum + { mount: { datum: 'centre', face: 0.030, axle: -2 * k.grain } },
            },
            probe_face: {
              disc: classes.light.disc + { mount: { datum: 'face', face: 0.030 } },
            },
          },
        };
        ${expr}
      `),
    );

  // Too-small bore on a mount-declaring class: light 16-inch rim (bore 0.183 m, face 0.030 m) cannot take heavy disc
  // (outer 0.25 m) or medium drum (outer 0.216 m).
  assert.throws(
    () => probe(`wheel.pair(site.kit, 'wheel', 'wheel_205_55r16', [0, 0, 0], 'disc', null, 'probe_oversize')`),
    /wheel_205_55r16's rim does not admit probe_oversize disc brake/,
  );
  assert.throws(
    () => probe(`wheel.pair(site.kit, 'wheel', 'wheel_205_55r16', [0, 0, 0], 'drum', null, 'probe_oversize')`),
    /wheel_205_55r16's rim does not admit probe_oversize drum brake/,
  );

  // Unmounted cross-class call: light disc has no `mount`, so pair rejects fitting it on the drum-only medium wheel.
  assert.throws(
    () => probe(`wheel.pair(site.kit, 'wheel', 'wheel_8_25_20', [0, 0, 0], 'disc', null, 'light')`),
    /wheel_8_25_20's rim does not admit light disc brake/,
  );

  // Unknown wheel in brakes(name, class) even when class is explicit.
  assert.throws(() => probe(`wheel.brakes('unknown_wheel', 'light')`), /unknown wheel unknown_wheel/);

  // Wrong face: heavy 22.5-inch rim has face 0.04 m, which does not match 0.030 m for either centre or face datum.
  assert.throws(
    () => probe(`wheel.pair(site.kit, 'wheel', 'wheel_295_80r22_5', [0, 0, 0], 'disc', null, 'probe_centre')`),
    /wheel_295_80r22_5's rim does not admit probe_centre disc brake/,
  );
  assert.throws(
    () => probe(`wheel.pair(site.kit, 'wheel', 'wheel_295_80r22_5', [0, 0, 0], 'drum', null, 'probe_centre')`),
    /wheel_295_80r22_5's rim does not admit probe_centre drum brake/,
  );
  assert.throws(
    () => probe(`wheel.pair(site.kit, 'wheel', 'wheel_295_80r22_5', [0, 0, 0], 'disc', null, 'probe_face')`),
    /wheel_295_80r22_5's rim does not admit probe_face disc brake/,
  );

  // Matching centre datum: sites sit at the wheel centre (dz = 0), and brakeOptions admits it only for matching rims.
  const at = [1, 0.35, 0.8];
  /** @type {ProbeSite[]} */
  const discSites = probe(
    `wheel.pair(site.kit, 'wheel', 'wheel_205_55r16', [1, 0.35, 0.8], 'disc', null, 'probe_centre')`,
  );
  const nearDiscSites = discSites.filter((s) => !s.mirror);
  assert.deepEqual(
    nearDiscSites.map((s) => [s.id, s.at]),
    [
      ['wheel_near', at],
      ['wheel_brake_disc_near', at],
      ['wheel_caliper_near', at],
    ],
  );
  /** @type {ProbeSite[]} */
  const drumSites = probe(
    `wheel.pair(site.kit, 'wheel', 'wheel_205_55r16', [1, 0.35, 0.8], 'drum', null, 'probe_centre')`,
  );
  const nearDrumSites = drumSites.filter((s) => !s.mirror);
  assert.deepEqual(
    nearDrumSites.map((s) => [s.id, s.at]),
    [
      ['wheel_near', at],
      ['wheel_brake_drum_near', at],
      ['wheel_brake_shoes_near', at],
    ],
  );

  /** @type {BrakeOption[]} */
  const lightOpts = probe(`wheel.brakeOptions('wheel_205_55r16')`);
  assert.ok(lightOpts.some((o) => o.class === 'probe_centre' && o.kind === 'disc'));
  assert.ok(lightOpts.some((o) => o.class === 'probe_centre' && o.kind === 'drum'));
  assert.ok(lightOpts.some((o) => o.class === 'probe_face' && o.kind === 'disc'));
  assert.ok(!lightOpts.some((o) => o.class === 'probe_oversize'));
  /** @type {BrakeOption[]} */
  const heavyOpts = probe(`wheel.brakeOptions('wheel_295_80r22_5')`);
  assert.ok(!heavyOpts.some((o) => o.class === 'probe_centre'));
  assert.ok(!heavyOpts.some((o) => o.class === 'probe_face'));

  // Non-kit wheel with brake = null (as bus-body and truck-cab pass) must not fail fit or wheel lookup.
  /** @type {ProbeSite[]} */
  const unbraked = probe(`wheel.pair(site.kit, 'wheel', 'wheel_8r19_5', [0, 0, 0], null, 'front_axle')`);
  assert.equal(unbraked.length, 2);
  assert.equal(itemAt(unbraked, 0).part, 'wheel_8r19_5');
});

test('weighed brake specs flow through parts(b), shoeAssembly and brakeMass', () => {
  /** @typedef {{ massKg: number; pieceMassKg: Record<string, number> }} WeighedPart */
  /** @type {{ discMass: number; drumMass: number; disc: WeighedPart; caliper: WeighedPart; drum: WeighedPart; plate: WeighedPart; shoes: WeighedPart; cyl: WeighedPart; assembly: WeighedPart }} */
  const result = JSON.parse(
    evaluateJsonnet(`
      local classes = import 'models/vehicles/wheel-classes.libsonnet';
      local iron = { kgPerM3: 7200 * 0.5 };
      local wheel = (import 'models/vehicles/wheel-kit.libsonnet') + {
        classes+:: {
          probe_weighed: {
            disc: {
              disc: classes.light.disc.disc { id: 'probe_disc', massKg:: null, weigh: { hat: iron, ring: iron } },
              caliper: classes.light.disc.caliper { id: 'probe_caliper', massKg:: null, weigh: { body: iron } },
            },
            drum: {
              drum: classes.light.drum.drum { id: 'probe_drum', massKg:: null, weigh: { drum: iron }, weighByPiece: { face: { kgPerM3: 7200 * 0.4 } } },
              backingPlate: classes.light.drum.backingPlate { id: 'probe_plate', massKg:: null, weigh: { plate: iron } },
              shoes: classes.light.drum.shoes { id: 'probe_shoes', massKg:: null, weigh: { shoe: iron } },
              wheelCylinder: classes.light.drum.wheelCylinder { id: 'probe_cyl', massKg:: null, weigh: { cylinder: iron } },
              shoeAssembly: classes.light.drum.shoeAssembly { id: 'probe_shoe_assembly' },
            },
          },
        },
      };
      local byId = { [row.id]: row.parts[0] for row in wheel.rows };
      {
        discMass: wheel.brakeMass('probe_weighed', 'disc'),
        drumMass: wheel.brakeMass('probe_weighed', 'drum'),
        disc: byId.probe_disc,
        caliper: byId.probe_caliper,
        drum: byId.probe_drum,
        plate: byId.probe_plate,
        shoes: byId.probe_shoes,
        cyl: byId.probe_cyl,
        assembly: byId.probe_shoe_assembly,
      }
    `),
  );

  const sum = (/** @type {number[]} */ xs) => Math.round(10 * xs.reduce((a, b) => a + b, 0)) / 10;
  assert.equal(result.discMass, sum([result.disc.massKg, result.caliper.massKg]));
  assert.equal(result.drumMass, sum([result.drum.massKg, result.plate.massKg, result.shoes.massKg, result.cyl.massKg]));
  assert.equal(result.assembly.massKg, sum([result.plate.massKg, result.shoes.massKg, result.cyl.massKg]));
  assert.deepEqual(result.assembly.pieceMassKg, {
    ...result.plate.pieceMassKg,
    ...result.shoes.pieceMassKg,
    ...result.cyl.pieceMassKg,
  });
});
