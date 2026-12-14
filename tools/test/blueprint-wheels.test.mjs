/** @import { Vec3 } from '../packages/construct/src/foundation/math.ts' */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { evaluateJsonnet } from '../jsonnet/index.mjs';
import { AXES } from '../packages/construct/src/foundation/math.ts';

/**
 * @typedef {{ id: string; part: string; at: Vec3; mirror?: boolean; supportedBy?: string[] }} Fitting
 * @typedef {{ id: string; fittings: Fitting[] }} Blueprint
 * @typedef {{ id: string; part: string; at: Vec3; mirror?: boolean }} KitSite
 * @typedef {{ class: string; kind: string; sites: KitSite[] }} BrakeOptionTemplate
 */

const BLUEPRINTS_DIR = new URL('../../models/vehicle-blueprints/', import.meta.url);
const NEAR = '_near';
const FAR = '_far';
const EPS = 1e-9;

/** @param {Vec3} a @param {Vec3} b */
const samePos = (a, b) => AXES.every((i) => Math.abs(a[i] - b[i]) < EPS);

/**
 * Derive all kit wheel ids, all brake row ids (including loose salvage rows), brake site suffixes, and `[0, 0, 0]`
 * `wheelKit.pair` templates in a single Jsonnet evaluation.
 * @type {{
 *   kitWheels: string[];
 *   brakeParts: string[];
 *   brakeSuffixes: string[];
 *   unbrakedByWheel: Record<string, KitSite[]>;
 *   optionsByWheel: Record<string, BrakeOptionTemplate[]>;
 * }}
 */
const kitMeta = JSON.parse(
  evaluateJsonnet(`
    local site = import 'models/vehicles/site.libsonnet';
    local wheel = import 'models/vehicles/wheel-kit.libsonnet';
    local wheelNames = std.objectFields(wheel.wheels);
    local nonBrakeIds = std.set(
      wheelNames
      + [wheel.wheels[n].tyre.id for n in wheelNames]
      + [wheel.wheels[n].rim.id for n in wheelNames]
    );
    local brakeParts = std.set([
      r.id
      for r in wheel.rows
      if !std.member(nonBrakeIds, r.id)
    ]);
    local unbrakedByWheel = {
      [name]: wheel.pair(site.kit, '', name, [0, 0, 0], null, null, null)
      for name in wheelNames
    };
    local optionsByWheel = {
      [name]: [
        {
          class: opt.class,
          kind: opt.kind,
          sites: wheel.pair(site.kit, '', name, [0, 0, 0], opt.kind, null, opt.class),
        }
        for opt in wheel.brakeOptions(name)
      ]
      for name in wheelNames
    };
    local brakeSuffixes = std.set(std.flattenArrays([
      [
        local tail = if std.get(s, 'mirror', false) then '_far' else '_near';
        std.substr(s.id, 0, std.length(s.id) - std.length(tail))
        for opt in optionsByWheel[name]
        for s in opt.sites
        if s.id != '_near' && s.id != '_far'
      ]
      for name in wheelNames
    ]));
    {
      kitWheels: wheelNames,
      brakeParts: brakeParts,
      brakeSuffixes: brakeSuffixes,
      unbrakedByWheel: unbrakedByWheel,
      optionsByWheel: optionsByWheel,
    }
  `),
);

const kitWheelSet = new Set(kitMeta.kitWheels);
const brakePartSet = new Set(kitMeta.brakeParts);

/**
 * Instantiate a `[0, 0, 0]` `wheelKit.pair` template at `(stem, nearAt)`.
 * @param {readonly KitSite[]} template
 * @param {string} stem
 * @param {Vec3} nearAt
 * @returns {KitSite[]}
 */
function instantiatePair(template, stem, nearAt) {
  return template.map((s) => ({
    ...s,
    id: stem + s.id,
    at: s.mirror
      ? [nearAt[0] + s.at[0], nearAt[1] + s.at[1], -nearAt[2] + s.at[2]]
      : [nearAt[0] + s.at[0], nearAt[1] + s.at[1], nearAt[2] + s.at[2]],
  }));
}

/**
 * Validate that every kit wheel and brake fitting in a blueprint matches `wheelKit.pair` exactly.
 * @param {string} file
 * @param {Blueprint} blueprint
 * @returns {{ checkedWheelPairs: number; checkedBrakePairs: number }}
 */
function validateBlueprintWheels(file, blueprint) {
  const byId = new Map(blueprint.fittings.map((f) => [f.id, f]));
  assert.equal(byId.size, blueprint.fittings.length, `${file}: duplicate fitting id`);

  /** @type {Set<string>} */
  const claimedBrakeIds = new Set();
  /** @type {Set<string>} */
  const seenWheelStems = new Set();
  let checkedWheelPairs = 0;
  let checkedBrakePairs = 0;

  for (const fitting of blueprint.fittings) {
    if (!kitWheelSet.has(fitting.part)) continue;
    const isNear = fitting.id.endsWith(NEAR);
    const isFar = fitting.id.endsWith(FAR);
    assert.ok(isNear || isFar, `${file}: kit wheel ${fitting.id} must end in ${NEAR} or ${FAR}`);
    const stem = fitting.id.slice(0, fitting.id.length - (isNear ? NEAR.length : FAR.length));
    if (seenWheelStems.has(stem)) continue;
    seenWheelStems.add(stem);

    const near = byId.get(stem + NEAR);
    const far = byId.get(stem + FAR);
    assert.ok(near, `${file}: missing ${stem + NEAR} for kit wheel pair`);
    assert.ok(far, `${file}: missing ${stem + FAR} for kit wheel pair`);
    assert.equal(near.part, far.part, `${file}: ${stem} near/far wheel parts differ`);
    assert.ok(near.at[2] > 0, `${file}: ${near.id} must sit on near side (z > 0), got ${near.at[2]}`);
    assert.equal(near.mirror, undefined, `${file}: ${near.id} must omit mirror`);
    assert.equal(far.mirror, true, `${file}: ${far.id} must set mirror: true`);

    const stemBrakeIds = kitMeta.brakeSuffixes.flatMap((suffix) => [stem + suffix + NEAR, stem + suffix + FAR]);
    const presentBrakes = stemBrakeIds.flatMap((id) => {
      const found = byId.get(id);
      return found ? [found] : [];
    });
    for (const b of presentBrakes) claimedBrakeIds.add(b.id);

    /** @type {KitSite[] | null} */
    let matchedExpected = null;
    if (presentBrakes.length === 0) {
      const template = kitMeta.unbrakedByWheel[near.part];
      assert.ok(template, `${file}: missing unbraked template for ${near.part}`);
      matchedExpected = instantiatePair(template, stem, near.at);
    } else {
      const options = kitMeta.optionsByWheel[near.part] ?? [];
      for (const opt of options) {
        const candidate = instantiatePair(opt.sites, stem, near.at);
        const candidateBrakes = candidate.filter((s) => s.id !== near.id && s.id !== far.id);
        if (candidateBrakes.length !== presentBrakes.length) continue;
        const partsMatch = candidateBrakes.every((s) => {
          const actual = byId.get(s.id);
          return actual !== undefined && actual.part === s.part;
        });
        if (partsMatch) {
          matchedExpected = candidate;
          break;
        }
      }
      assert.ok(
        matchedExpected !== null,
        `${file}: ${stem} (${near.part}) brake fittings [${presentBrakes.map((b) => `${b.id}:${b.part}`).join(', ')}] do not match any admitted wheelKit.pair option`,
      );
      checkedBrakePairs += 1;
    }

    for (const site of matchedExpected) {
      const actual = byId.get(site.id);
      assert.ok(actual, `${file}: missing expected site ${site.id}`);
      assert.equal(actual.part, site.part, `${file}: ${site.id} part mismatch`);
      assert.equal(actual.mirror, site.mirror, `${file}: ${site.id} mirror mismatch`);
      assert.ok(
        samePos(actual.at, site.at),
        `${file}: ${site.id} at ${JSON.stringify(actual.at)} differs from wheelKit.pair ${JSON.stringify(site.at)}`,
      );
      /** @type {Fitting} */
      const wheelSide = site.mirror ? far : near;
      assert.deepEqual(
        actual.supportedBy,
        wheelSide.supportedBy,
        `${file}: ${site.id} supportedBy must match ${wheelSide.id}`,
      );
    }
    checkedWheelPairs += 1;
  }

  for (const fitting of blueprint.fittings) {
    if (brakePartSet.has(fitting.part)) {
      assert.ok(
        claimedBrakeIds.has(fitting.id),
        `${file}: brake fitting ${fitting.id} (${fitting.part}) is not paired with a matching kit wheel`,
      );
    }
  }

  return { checkedWheelPairs, checkedBrakePairs };
}

/** @type {{ file: string; blueprint: Blueprint }[]} */
const blueprints = readdirSync(BLUEPRINTS_DIR)
  .filter((name) => name.endsWith('.json'))
  .sort()
  .map((file) => ({
    file,
    blueprint: JSON.parse(readFileSync(new URL(file, BLUEPRINTS_DIR), 'utf8')),
  }));

test('every blueprint kit wheel and brake fitting matches wheelKit.pair exactly', () => {
  assert.ok(blueprints.length > 0, 'no blueprints found');
  let checkedWheelPairs = 0;
  let checkedBrakePairs = 0;

  for (const { file, blueprint } of blueprints) {
    const counts = validateBlueprintWheels(file, blueprint);
    checkedWheelPairs += counts.checkedWheelPairs;
    checkedBrakePairs += counts.checkedBrakePairs;
  }

  assert.ok(checkedWheelPairs > 0, 'expected at least one blueprint kit wheel pair');
  assert.ok(checkedBrakePairs > 0, 'expected at least one blueprint kit brake pair');
});

test('validateBlueprintWheels accepts an unbraked kit wheel pair', () => {
  /** @type {Blueprint} */
  const unbraked = {
    id: 'unbraked_fixture',
    fittings: [
      {
        id: 'front_wheel_near',
        part: 'wheel_205_55r16_steel',
        at: [1.24, 0.316, 0.75],
        supportedBy: ['front_strut_near'],
      },
      {
        id: 'front_wheel_far',
        part: 'wheel_205_55r16_steel',
        at: [1.24, 0.316, -0.75],
        mirror: true,
        supportedBy: ['front_strut_far'],
      },
    ],
  };
  assert.deepEqual(validateBlueprintWheels('unbraked.json', unbraked), {
    checkedWheelPairs: 1,
    checkedBrakePairs: 0,
  });
});

test('validateBlueprintWheels rejects drifted parts, options, offsets, mirror, supportedBy and orphan/salvage brakes', () => {
  /** @returns {Blueprint} */
  const validCompactFront = () => ({
    id: 'compact_front_fixture',
    fittings: [
      {
        id: 'front_wheel_near',
        part: 'wheel_205_55r16_steel',
        at: [1.24, 0.316, 0.75],
        supportedBy: ['front_strut_near'],
      },
      {
        id: 'front_wheel_far',
        part: 'wheel_205_55r16_steel',
        at: [1.24, 0.316, -0.75],
        mirror: true,
        supportedBy: ['front_strut_far'],
      },
      {
        id: 'front_wheel_brake_disc_near',
        part: 'brake_disc_compact',
        at: [1.24, 0.316, 0.75],
        supportedBy: ['front_strut_near'],
      },
      {
        id: 'front_wheel_brake_disc_far',
        part: 'brake_disc_compact',
        at: [1.24, 0.316, -0.75],
        mirror: true,
        supportedBy: ['front_strut_far'],
      },
      {
        id: 'front_wheel_caliper_near',
        part: 'brake_caliper_compact',
        at: [1.24, 0.316, 0.75],
        supportedBy: ['front_strut_near'],
      },
      {
        id: 'front_wheel_caliper_far',
        part: 'brake_caliper_compact',
        at: [1.24, 0.316, -0.75],
        mirror: true,
        supportedBy: ['front_strut_far'],
      },
    ],
  });

  /**
   * Clone the baseline fixture, patching fittings by id and optionally appending extra fittings.
   * @param {Record<string, Partial<Fitting>>} patches
   * @param {Fitting[]} [extra]
   * @returns {Blueprint}
   */
  const mutated = (patches, extra = []) => {
    const bp = validCompactFront();
    bp.fittings = [...bp.fittings.map((f) => ({ ...f, ...patches[f.id] })), ...extra];
    return bp;
  };

  // Baseline fixture passes.
  assert.deepEqual(validateBlueprintWheels('valid.json', validCompactFront()), {
    checkedWheelPairs: 1,
    checkedBrakePairs: 1,
  });

  // Drifted brake part (mismatched class between disc and caliper).
  assert.throws(
    () =>
      validateBlueprintWheels(
        'drifted-part.json',
        mutated({ front_wheel_brake_disc_near: { part: 'brake_disc_light' } }),
      ),
    /do not match any admitted/,
  );

  // Inadmissible option: compact disc is not admitted on 15-inch wheel_165_65r15.
  assert.throws(
    () =>
      validateBlueprintWheels(
        'inadmissible.json',
        mutated({ front_wheel_near: { part: 'wheel_165_65r15' }, front_wheel_far: { part: 'wheel_165_65r15' } }),
      ),
    /do not match any admitted/,
  );

  // Drifted offset on brake site.
  assert.throws(
    () =>
      validateBlueprintWheels(
        'drifted-offset.json',
        mutated({ front_wheel_brake_disc_near: { at: [1.24, 0.316, 0.78] } }),
      ),
    /differs from wheelKit\.pair/,
  );

  // Swapped near/far sign (near.at[2] < 0).
  const swappedSign = validCompactFront();
  for (const f of swappedSign.fittings) f.at = [f.at[0], f.at[1], -f.at[2]];
  assert.throws(() => validateBlueprintWheels('swapped-sign.json', swappedSign), /must sit on near side/);

  // Explicit mirror: false on near site (wheelKit.pair omits mirror).
  assert.throws(
    () => validateBlueprintWheels('explicit-mirror.json', mutated({ front_wheel_brake_disc_near: { mirror: false } })),
    /mirror mismatch/,
  );

  // Drifted supportedBy on brake site.
  assert.throws(
    () =>
      validateBlueprintWheels(
        'drifted-support.json',
        mutated({ front_wheel_brake_disc_near: { supportedBy: ['front_wheel_near'] } }),
      ),
    /supportedBy must match/,
  );

  // Orphan fitted brake part under a non-kit site id.
  assert.throws(
    () =>
      validateBlueprintWheels(
        'orphan-fitted.json',
        mutated({}, [
          { id: 'spare_disc_near', part: 'brake_disc_compact', at: [0, 0.3, 0.5], supportedBy: ['front_strut_near'] },
        ]),
      ),
    /not paired with a matching kit wheel/,
  );

  // Orphan loose salvage brake row (brake_shoes_compact, brake_backing_plate_compact).
  for (const salvagePart of ['brake_shoes_compact', 'brake_backing_plate_compact']) {
    assert.throws(
      () =>
        validateBlueprintWheels(
          `orphan-${salvagePart}.json`,
          mutated({}, [
            { id: 'rear_shoes_near', part: salvagePart, at: [-1.27, 0.316, 0.75], supportedBy: ['rear_axle'] },
          ]),
        ),
      /not paired with a matching kit wheel/,
    );
  }
});
