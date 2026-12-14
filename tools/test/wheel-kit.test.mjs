/** @import { DrawnPieces, overlappingPairs } from './pieces.mjs' */
/** @import { WorkerPool } from '../workerPool.mjs' */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { lookup } from '../../site/lookup.mjs';
import { readAssemblies } from '../assemblies.mjs';
import { evaluateJsonnet } from '../jsonnet/index.mjs';
import { solid } from '../pieceSolid.mjs';
import { workerPool } from '../workerPool.mjs';
import { itemAt } from './itemAt.mjs';
import { shapes, touches } from './pieces.mjs';

/** @typedef {DrawnPieces & { readonly part: string; readonly mass: number }} WheelPart A part as its site draws it, and what it weighs. */
/** @typedef {Record<string, WheelPart> & { wheel: WheelPart }} BrakeSites Each site of a fitting and the part drawn at it. */
/** @typedef {Record<'plate' | 'shoes' | 'cylinder', WheelPart>} DrumSalvage The rows a game yields from a drum's fused shoes. */
/** @typedef {{ class: string; kind: string; sites: BrakeSites; salvage?: DrumSalvage }} WheelBrake A wheel fitted with one admitted (class, kind) brake; a drum has `salvage`. */
/** @typedef {{ tyre: WheelPart; rim: WheelPart; unbraked: string[]; brakes: WheelBrake[] }} WheelCorner */
/** @typedef {{ side: 'near' | 'far'; tyre: WheelPart; rim: WheelPart; brakes: WheelBrake[] }} SidedCorner */

// Each wheel fitted at one spot `[1, 0.35, 0.8]` and its mirrored far-side twin with each admitted (class, kind) brake
// option, each part moved to where its site puts it; the wheel's tyre and rim rows in the wheel's frame at that spot;
// and a drum brake's backing plate, shoes and wheel cylinder rows where its shoe assembly sits.
/** @type {{ rowIds: string[]; wheels: Record<string, WheelCorner>; mirrored: Record<string, SidedCorner> }} */
const {
  rowIds,
  wheels: fittings,
  mirrored,
} = JSON.parse(
  evaluateJsonnet(
    `
  local kit = import 'models/vehicles/kit.libsonnet';
  local site = import 'models/vehicles/site.libsonnet';
  local wheel = import 'models/vehicles/wheel-kit.libsonnet';
  local wheels = import 'models/vehicles/wheels.libsonnet';
  local classes = import 'models/vehicles/wheel-classes.libsonnet';
  local byId = { [row.id]: row for row in wheel.rows };
  local at = [1, 0.35, 0.8];
  local farAt = [at[0], at[1], -at[2]];
  local drawn(part, placedAt=at, origin=at, mirror=false) =
    local body = byId[part].parts[0];
    local offset = [placedAt[i] - origin[i] for i in [0, 1, 2]];
    local pcs = std.parseJson(body.params.pieces);
    {
      part: part,
      mass: body.massKg,
      pieces: [kit.moved(if mirror then kit.far(p) else p, offset) for p in pcs],
      finish: body.finish,
    };
  local fitted(name, brake, class=null, isFar=false) = {
    [std.strReplace(p.id, if isFar then '_far' else '_near', '')]: p
    for p in wheel.pair(site.kit, 'wheel', name, at, brake, null, class)
    if std.objectHas(p, 'mirror') == isFar
  };
  local brakesFor(name, isFar=false) =
    local origin = if isFar then farAt else at;
    [
      local sites = fitted(name, opt.kind, opt.class, isFar);
      {
        class: opt.class,
        kind: opt.kind,
        sites: { [id]: drawn(sites[id].part, sites[id].at, origin, isFar) for id in std.objectFields(sites) },
      } + (if opt.kind == 'drum' then {
        local b = classes[opt.class].drum,
        local shoes = sites.wheel_brake_shoes.at,
        salvage: {
          plate: drawn(b.backingPlate.id, shoes, origin, isFar),
          shoes: drawn(b.shoes.id, shoes, origin, isFar),
          cylinder: drawn(b.wheelCylinder.id, shoes, origin, isFar),
        },
      } else {})
      for opt in wheel.brakeOptions(name)
    ];
  {
    rowIds: [row.id for row in wheel.rows],
    wheels: {
      [name]: {
        tyre: drawn(wheels[name].tyre.id),
        rim: drawn(wheels[name].rim.id),
        unbraked: std.objectFields(fitted(name, null)),
        brakes: brakesFor(name, false),
      }
      for name in std.objectFields(wheels)
    },
    mirrored: {
      [name]: {
        side: 'far',
        tyre: drawn(wheels[name].tyre.id, farAt, farAt, true),
        rim: drawn(wheels[name].rim.id, farAt, farAt, true),
        brakes: brakesFor(name, true),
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
// Covers every admitted (wheel, class, kind) at `[1, 0.35, 0.8]` and its mirrored twin, plus the `probe_centre` and
// `probe_face` probes, and checks the explicit bearing-face contact (disc hat on rim hub, drum face on rim).
test('every part of a wheel and its brake rests on another and cuts into none', async () => {
  /** @type {{ name: string; kind: string; parts: WheelPart[] }[]} */
  const scans = [];
  /**
   * @param {string} label
   * @param {WheelPart} tyre
   * @param {WheelPart} rim
   * @param {readonly WheelBrake[]} brakes
   */
  const checkCorner = (label, tyre, rim, brakes) => {
    const baseId = (/** @type {string} */ id) => id.replace(/_far$/, '');
    const rimHub = rim.pieces.filter((p) => baseId(p.id) === 'hub');
    assert.ok(rimHub.length > 0, `${label}: rim has no hub piece`);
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
          `${label} ${brakeClass} ${kind}: ${part.part} floats clear of ${base.part}`,
        );
      }
      // Explicit bearing-face contact at rim.face: hat on rim hub for disc, drum face on rim for drum.
      if (kind === 'disc') {
        const hat = lookup(sites, 'wheel_brake_disc', 'site').pieces.filter((p) => baseId(p.id) === 'hat');
        assert.ok(touches(hat, rimHub, STEP), `${label} ${brakeClass} disc: hat does not bear on rim hub`);
      } else if (kind === 'drum') {
        const face = lookup(sites, 'wheel_brake_drum', 'site').pieces.filter((p) => baseId(p.id) === 'face');
        assert.ok(touches(face, rim.pieces, STEP), `${label} ${brakeClass} drum: drum face does not bear on rim`);
      }
      scans.push({
        name: label,
        kind: `${brakeClass} ${kind}`,
        parts: [tyre, rim, ...new Set(pairs.flat())].filter((p, i, list) => list.indexOf(p) === i),
      });
    }
  };

  for (const [name, { tyre, rim, brakes }] of wheels) {
    checkCorner(`${name} near`, tyre, rim, brakes);
    const far = lookup(mirrored, name, 'mirrored wheel');
    checkCorner(`${name} far`, far.tyre, far.rim, far.brakes);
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

  // Probes: `probe_centre` on the 16-inch wheels and `probe_face` on `wheel_205_55r16`.
  /** @type {{ label: string; tyre: WheelPart; rim: WheelPart; brakes: WheelBrake[] }[]} */
  const probeCorners = JSON.parse(
    evaluateJsonnet(`
      local kit = import 'models/vehicles/kit.libsonnet';
      local site = import 'models/vehicles/site.libsonnet';
      local classes = import 'models/vehicles/wheel-classes.libsonnet';
      local wheels = import 'models/vehicles/wheels.libsonnet';
      local wheel = (import 'models/vehicles/wheel-kit.libsonnet') + {
        classes+:: {
          probe_centre: {
            disc: classes.light.disc + {
              mount: { datum: 'centre', face: 0.030, axle: -2 * kit.grain, wheelClasses: ['light'] },
              disc+: { id: 'probe_centre_disc', radius: 0.115 },
              caliper+: { id: 'probe_centre_caliper', outer: 0.145 },
            },
            drum: classes.light.drum + {
              mount: { datum: 'centre', face: 0.030, axle: -2 * kit.grain, wheelClasses: ['light'] },
              drum+: { id: 'probe_centre_drum' },
              backingPlate+: { id: 'probe_centre_plate' },
              shoes+: { id: 'probe_centre_shoes' },
              wheelCylinder+: { id: 'probe_centre_cyl' },
              shoeAssembly+: { id: 'probe_centre_shoe_assembly' },
            },
          },
          probe_face: {
            disc: classes.light.disc + {
              mount: { datum: 'face', face: 0.030, wheelClasses: ['light'] },
              disc+: { id: 'probe_face_disc' },
              caliper+: { id: 'probe_face_caliper' },
            },
          },
        },
      };
      local byId = { [row.id]: row for row in wheel.rows };
      local at = [1, 0.35, 0.8];
      local drawn(part, placedAt=at) =
        local body = byId[part].parts[0];
        local offset = [placedAt[i] - at[i] for i in [0, 1, 2]];
        { part: part, mass: body.massKg, pieces: [kit.moved(p, offset) for p in std.parseJson(body.params.pieces)], finish: body.finish };
      local fitted(name, brake, class) = {
        [std.strReplace(p.id, '_near', '')]: p
        for p in wheel.pair(site.kit, 'wheel', name, at, brake, null, class)
        if !std.objectHas(p, 'mirror')
      };
      local brakeOf(name, cls, kind) =
        local sites = fitted(name, kind, cls);
        {
          class: cls,
          kind: kind,
          sites: { [id]: drawn(sites[id].part, sites[id].at) for id in std.objectFields(sites) },
        } + (if kind == 'drum' then {
          local b = wheel.classes[cls].drum,
          local shoes = sites.wheel_brake_shoes.at,
          salvage: {
            plate: drawn(b.backingPlate.id, shoes),
            shoes: drawn(b.shoes.id, shoes),
            cylinder: drawn(b.wheelCylinder.id, shoes),
          },
        } else {});
      [
        {
          label: name + ' probe_centre',
          tyre: drawn(wheels[name].tyre.id),
          rim: drawn(wheels[name].rim.id),
          brakes: [brakeOf(name, 'probe_centre', 'disc'), brakeOf(name, 'probe_centre', 'drum')],
        }
        for name in ['wheel_205_55r16', 'wheel_205_55r16_steel']
      ] + [
        {
          label: 'wheel_205_55r16 probe_face',
          tyre: drawn(wheels.wheel_205_55r16.tyre.id),
          rim: drawn(wheels.wheel_205_55r16.rim.id),
          brakes: [brakeOf('wheel_205_55r16', 'probe_face', 'disc')],
        },
      ]
    `),
  );
  for (const { label, tyre, rim, brakes } of probeCorners) checkCorner(label, tyre, rim, brakes);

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

// Centre-datum builders draw in the wheel-centre frame where their sites sit: disc pieces within
// `[mount.axle - caliper.housing, mount.face]` and drum pieces within `[mount.axle, mount.face]`; hat and drum face
// reach `mount.face`, and for `compact` the hat's inboard end and the backing plate's inboard face reach `mount.axle`.
test('centre-datum brakes draw within their axial datum bounds', () => {
  /** @typedef {{ label: string; cls: string; kind: 'disc' | 'drum'; axle: number; face: number; housing?: number; pieces: WheelPart['pieces']; primary: WheelPart['pieces']; plate?: WheelPart['pieces'] }} AxialCase */
  /** @type {AxialCase[]} */
  const cases = JSON.parse(
    evaluateJsonnet(`
      local kit = import 'models/vehicles/kit.libsonnet';
      local classes = import 'models/vehicles/wheel-classes.libsonnet';
      local wheel = (import 'models/vehicles/wheel-kit.libsonnet') + {
        classes+:: {
          probe_centre: {
            disc: classes.light.disc + {
              mount: { datum: 'centre', face: 0.030, axle: -2 * kit.grain, wheelClasses: ['light'] },
              disc+: { id: 'probe_centre_disc', radius: 0.115 },
              caliper+: { id: 'probe_centre_caliper', outer: 0.145 },
            },
            drum: classes.light.drum + {
              mount: { datum: 'centre', face: 0.030, axle: -2 * kit.grain, wheelClasses: ['light'] },
              drum+: { id: 'probe_centre_drum' },
              backingPlate+: { id: 'probe_centre_plate' },
              shoes+: { id: 'probe_centre_shoes' },
              wheelCylinder+: { id: 'probe_centre_cyl' },
              shoeAssembly+: { id: 'probe_centre_shoe_assembly' },
            },
          },
        },
      };
      local byId = { [row.id]: std.parseJson(row.parts[0].params.pieces) for row in wheel.rows };
      [
        {
          label: cls + ' disc',
          cls: cls,
          kind: 'disc',
          axle: wheel.classes[cls].disc.mount.axle,
          face: wheel.classes[cls].disc.mount.face,
          housing: wheel.classes[cls].disc.caliper.housing,
          pieces: byId[wheel.classes[cls].disc.disc.id] + byId[wheel.classes[cls].disc.caliper.id],
          primary: byId[wheel.classes[cls].disc.disc.id],
        }
        for cls in ['compact', 'probe_centre']
      ] + [
        {
          label: cls + ' drum',
          cls: cls,
          kind: 'drum',
          axle: wheel.classes[cls].drum.mount.axle,
          face: wheel.classes[cls].drum.mount.face,
          pieces: byId[wheel.classes[cls].drum.drum.id] + byId[wheel.classes[cls].drum.shoeAssembly.id],
          primary: byId[wheel.classes[cls].drum.drum.id],
          plate: byId[wheel.classes[cls].drum.backingPlate.id],
        }
        for cls in ['compact', 'probe_centre']
      ]
    `),
  );

  const EPS = 1e-9;
  for (const c of cases) {
    const zMin = c.kind === 'disc' ? c.axle - (c.housing ?? 0) : c.axle;
    for (const p of c.pieces) {
      const s = solid(p);
      assert.ok(s.min[2] >= zMin - EPS, `${c.label} ${p.id}: min z ${s.min[2]} < ${zMin}`);
      assert.ok(s.max[2] <= c.face + EPS, `${c.label} ${p.id}: max z ${s.max[2]} > ${c.face}`);
    }
    const bearingId = c.kind === 'disc' ? 'hat' : 'face';
    const bearing = c.primary.find((p) => p.id === bearingId);
    assert.ok(bearing !== undefined, `${c.label}: missing ${bearingId}`);
    assert.ok(Math.abs(solid(bearing).max[2] - c.face) < EPS, `${c.label}: ${bearingId} max z != ${c.face}`);
    if (c.cls === 'compact') {
      if (c.kind === 'disc') {
        assert.ok(Math.abs(solid(bearing).min[2] - c.axle) < EPS, `${c.label}: hat min z != ${c.axle}`);
      } else {
        const plate = c.plate?.find((p) => p.id === 'plate');
        assert.ok(plate !== undefined, `${c.label}: missing plate`);
        assert.ok(Math.abs(solid(plate).min[2] - c.axle) < EPS, `${c.label}: plate min z != ${c.axle}`);
      }
    }
  }
});

test('pair rejects too-small bore, wrong rim face, load-class mismatch, lattice clash and unmounted cross-class calls, and allows brake=null for non-kit wheels', () => {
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
        local wheels = import 'models/vehicles/wheels.libsonnet';
        local wheel = (import 'models/vehicles/wheel-kit.libsonnet') + {
          classes+:: {
            probe_centre: {
              disc: classes.light.disc + {
                mount: { datum: 'centre', face: 0.030, axle: -2 * k.grain, wheelClasses: ['light'] },
                disc+: { radius: 0.115 },
                caliper+: { outer: 0.145 },
              },
              drum: classes.light.drum + {
                mount: { datum: 'centre', face: 0.030, axle: -2 * k.grain, wheelClasses: ['light'] },
              },
            },
            probe_oversize: {
              disc: classes.heavy.disc + { mount: { datum: 'centre', face: 0.030, axle: -2 * k.grain, wheelClasses: ['light'] } },
              drum: classes.medium.drum + { mount: { datum: 'centre', face: 0.030, axle: -2 * k.grain, wheelClasses: ['light'] } },
            },
            probe_wide_hat: {
              disc: classes.compact.disc + { disc+: { hub: 0.095 } },
            },
            probe_face: {
              disc: classes.light.disc + { mount: { datum: 'face', face: 0.030, wheelClasses: ['light'] } },
            },
          },
          wheels+:: {
            probe_medium_030: wheels.wheel_8_25_20 + { rim+: { face: 0.030 } },
            probe_heavy_030: wheels.wheel_295_80r22_5 + { rim+: { face: 0.030 } },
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

  // Compact disc fails the lattice bore check on the 15-inch rims (smooth bore 0.1705 m clears 0.145 m, but lattice
  // reach 159.34 mm exceeds lattice bore 156.25 mm), while compact drum is admitted.
  for (const rim15 of ['wheel_165_65r15', 'wheel_185_60r15']) {
    assert.throws(
      () => probe(`wheel.pair(site.kit, 'wheel', '${rim15}', [0, 0, 0], 'disc', null, 'compact')`),
      new RegExp(`${rim15}'s rim does not admit compact disc brake`),
    );
    /** @type {BrakeOption[]} */
    const opts15 = probe(`wheel.brakeOptions('${rim15}')`);
    assert.ok(!opts15.some((o) => o.class === 'compact' && o.kind === 'disc'), `${rim15} must not admit compact disc`);
    assert.ok(
      opts15.some((o) => o.class === 'compact' && o.kind === 'drum'),
      `${rim15} must admit compact drum`,
    );
  }

  // Both 16-inch light wheels admit compact disc and compact drum, yielding exactly 6 compact assemblies beside the 44
  // existing ones.
  for (const rim16 of ['wheel_205_55r16', 'wheel_205_55r16_steel']) {
    /** @type {BrakeOption[]} */
    const opts16 = probe(`wheel.brakeOptions('${rim16}')`);
    assert.ok(
      opts16.some((o) => o.class === 'compact' && o.kind === 'disc'),
      `${rim16} must admit compact disc`,
    );
    assert.ok(
      opts16.some((o) => o.class === 'compact' && o.kind === 'drum'),
      `${rim16} must admit compact drum`,
    );
  }
  const compactAssemblies = readAssemblies()
    .map((a) => a.id)
    .filter((id) => id.includes('_compact_'))
    .sort();
  assert.deepEqual(compactAssemblies, [
    'wheel_165_65r15_compact_drum_assembly',
    'wheel_185_60r15_compact_drum_assembly',
    'wheel_205_55r16_compact_disc_assembly',
    'wheel_205_55r16_compact_drum_assembly',
    'wheel_205_55r16_steel_compact_disc_assembly',
    'wheel_205_55r16_steel_compact_drum_assembly',
  ]);
  assert.equal(readAssemblies().length, 50);

  // Load-class gate: medium and heavy wheels with a 0.030 m face and wide bore are refused compact by load class alone.
  for (const heavyWheel of ['probe_medium_030', 'probe_heavy_030']) {
    assert.throws(
      () => probe(`wheel.pair(site.kit, 'wheel', '${heavyWheel}', [0, 0, 0], 'disc', null, 'compact')`),
      new RegExp(`${heavyWheel}'s rim does not admit compact disc brake`),
    );
    assert.throws(
      () => probe(`wheel.pair(site.kit, 'wheel', '${heavyWheel}', [0, 0, 0], 'drum', null, 'compact')`),
      new RegExp(`${heavyWheel}'s rim does not admit compact drum brake`),
    );
  }

  // Hat-within-hub gate: a centre-datum disc whose hat (0.095 m) exceeds the rim's hub (0.085 m) is refused.
  assert.throws(
    () => probe(`wheel.pair(site.kit, 'wheel', 'wheel_205_55r16', [0, 0, 0], 'disc', null, 'probe_wide_hat')`),
    /wheel_205_55r16's rim does not admit probe_wide_hat disc brake/,
  );

  // Missing `wheelClasses` on a `mount` fails evaluation.
  assert.throws(
    () =>
      evaluateJsonnet(`
        local k = import 'models/vehicles/kit.libsonnet';
        local classes = import 'models/vehicles/wheel-classes.libsonnet';
        local wheel = (import 'models/vehicles/wheel-kit.libsonnet') + {
          classes+:: {
            bad_mount: {
              disc: classes.light.disc + { mount: { datum: 'centre', face: 0.030, axle: -2 * k.grain } },
            },
          },
        };
        wheel.brakeOptions('wheel_205_55r16')
      `),
    /mount must declare wheelClasses/,
  );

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

  // Compact brake class: brakeMass equals the rounded sum of its rows, and shoeAssembly keeps sum and pieceMassKg union.
  /** @type {{ discMass: number; drumMass: number; disc: WeighedPart; caliper: WeighedPart; drum: WeighedPart; plate: WeighedPart; shoes: WeighedPart; cyl: WeighedPart; assembly: WeighedPart }} */
  const compact = JSON.parse(
    evaluateJsonnet(`
      local wheel = import 'models/vehicles/wheel-kit.libsonnet';
      local byId = { [row.id]: row.parts[0] for row in wheel.rows };
      {
        discMass: wheel.brakeMass('compact', 'disc'),
        drumMass: wheel.brakeMass('compact', 'drum'),
        disc: byId.brake_disc_compact,
        caliper: byId.brake_caliper_compact,
        drum: byId.brake_drum_compact,
        plate: byId.brake_backing_plate_compact,
        shoes: byId.brake_shoes_compact,
        cyl: byId.brake_wheel_cylinder_compact,
        assembly: byId.brake_shoe_assembly_compact,
      }
    `),
  );
  assert.equal(compact.discMass, sum([compact.disc.massKg, compact.caliper.massKg]));
  assert.equal(
    compact.drumMass,
    sum([compact.drum.massKg, compact.plate.massKg, compact.shoes.massKg, compact.cyl.massKg]),
  );
  assert.equal(compact.assembly.massKg, sum([compact.plate.massKg, compact.shoes.massKg, compact.cyl.massKg]));
  assert.deepEqual(compact.assembly.pieceMassKg, {
    ...compact.plate.pieceMassKg,
    ...compact.shoes.pieceMassKg,
    ...compact.cyl.pieceMassKg,
  });
});
