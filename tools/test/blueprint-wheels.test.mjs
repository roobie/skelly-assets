/** @import { Vec3 } from '../packages/construct/src/foundation/math.ts' */
/** @import { SlottedPiece } from '../pieceSolid.mjs' */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { evaluateJsonnet } from '../jsonnet/index.mjs';
import { AXES } from '../packages/construct/src/foundation/math.ts';
import { meeting } from './pieces.mjs';

/**
 * @typedef {{ id: string; part: string; at: Vec3; mirror?: boolean; supportedBy?: string[] }} Fitting
 * @typedef {{ id: string; fittings: Fitting[] }} Blueprint
 * @typedef {{ id: string; part: string; at: Vec3; mirror?: boolean }} KitSite
 * @typedef {{ class: string; kind: string; mountAxle?: number; sites: KitSite[] }} BrakeOption
 */

const BLUEPRINTS_DIR = new URL('../../models/vehicle-blueprints/', import.meta.url);
const NEAR = '_near';
const FAR = '_far';
const EPS = 1e-9;

/** @param {Vec3} a @param {Vec3} b */
const samePos = (a, b) => AXES.every((i) => Math.abs(a[i] - b[i]) < EPS);

/**
 * @type {{
 *   kitWheels: string[];
 *   brakeParts: string[];
 *   brakeSuffixes: string[];
 *   optionsByWheel: Record<string, { class: string; kind: string; mountAxle?: number }[]>;
 * }}
 */
const kitMeta = JSON.parse(
  evaluateJsonnet(`
    local wheel = import 'models/vehicles/wheel-kit.libsonnet';
    local classes = wheel.classes;
    local brakeParts = std.set(std.flattenArrays([
      [
        if kind == 'disc' then [classes[c][kind].disc.id, classes[c][kind].caliper.id]
        else [classes[c][kind].drum.id, classes[c][kind].shoeAssembly.id]
        for kind in std.objectFields(classes[c])
      ]
      for c in std.objectFields(classes)
    ]));
    {
      kitWheels: std.objectFields(wheel.wheels),
      brakeParts: std.flattenArrays(brakeParts),
      brakeSuffixes: ['_brake_disc', '_caliper', '_brake_drum', '_brake_shoes'],
      optionsByWheel: {
        [name]: [
          opt + (
            local b = classes[opt.class][opt.kind];
            if std.objectHas(b, 'mount') && std.objectHas(b.mount, 'axle')
            then { mountAxle: b.mount.axle }
            else {}
          )
          for opt in wheel.brakeOptions(name)
        ]
        for name in std.objectFields(wheel.wheels)
      },
    }
  `),
);

const kitWheelSet = new Set(kitMeta.kitWheels);
const brakePartSet = new Set(kitMeta.brakeParts);

/** @type {{ file: string; blueprint: Blueprint }[]} */
const blueprints = readdirSync(BLUEPRINTS_DIR)
  .filter((name) => name.endsWith('.json'))
  .sort()
  .map((file) => ({
    file,
    blueprint: JSON.parse(readFileSync(new URL(file, BLUEPRINTS_DIR), 'utf8')),
  }));

/**
 * Evaluate `wheelKit.pair(site.kit, stem, wheelPart, nearAt, kind, null, brakeClass)`.
 * @param {string} stem
 * @param {string} wheelPart
 * @param {Vec3} nearAt
 * @param {string | null} kind
 * @param {string | null} brakeClass
 * @returns {KitSite[]}
 */
function expectedPair(stem, wheelPart, nearAt, kind, brakeClass) {
  return JSON.parse(
    evaluateJsonnet(`
      local site = import 'models/vehicles/site.libsonnet';
      local wheel = import 'models/vehicles/wheel-kit.libsonnet';
      wheel.pair(
        site.kit,
        ${JSON.stringify(stem)},
        ${JSON.stringify(wheelPart)},
        ${JSON.stringify(nearAt)},
        ${JSON.stringify(kind)},
        null,
        ${JSON.stringify(brakeClass)},
      )
    `),
  );
}

/**
 * Placed pieces of selected fittings from a blueprint (compound rows from vehicle-parts or wheel-kit).
 * @param {Fitting[]} fittings
 * @returns {Record<string, SlottedPiece[]>}
 */
function placedPieces(fittings) {
  return JSON.parse(
    evaluateJsonnet(`
      local k = import 'models/vehicles/kit.libsonnet';
      local rows = (import 'models/kits/vehicle-parts.libsonnet') + (import 'models/vehicles/wheel-kit.libsonnet').rows;
      local parts = { [r.id]: r for r in rows };
      local fittings = ${JSON.stringify(fittings)};
      local drawn(r) = if r.parts[0].family == 'compound' then std.parseJson(r.parts[0].params.pieces) else [];
      {
        [f.id]: [k.moved(if std.get(f, 'mirror', false) then k.far(p) else p, f.at) for p in drawn(parts[f.part])]
        for f in fittings
        if std.objectHas(parts, f.part)
      }
    `),
  );
}

test('every blueprint kit wheel and brake fitting matches wheelKit.pair exactly', () => {
  assert.ok(blueprints.length > 0, 'no blueprints found');
  let checkedWheelPairs = 0;
  let checkedBrakePairs = 0;

  for (const { file, blueprint } of blueprints) {
    const byId = new Map(blueprint.fittings.map((f) => [f.id, f]));
    assert.equal(byId.size, blueprint.fittings.length, `${file}: duplicate fitting id`);

    /** @type {Set<string>} */
    const claimedBrakeIds = new Set();
    /** @type {Set<string>} */
    const seenWheelStems = new Set();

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
      assert.ok(!near.mirror, `${file}: ${near.id} must not be mirrored`);
      assert.equal(Boolean(far.mirror), true, `${file}: ${far.id} must be mirrored`);

      // Collect any brake fittings attached to this wheel stem.
      const stemBrakeIds = kitMeta.brakeSuffixes.flatMap((suffix) => [stem + suffix + NEAR, stem + suffix + FAR]);
      const presentBrakes = stemBrakeIds.flatMap((id) => {
        const found = byId.get(id);
        return found ? [found] : [];
      });
      for (const b of presentBrakes) claimedBrakeIds.add(b.id);

      if (presentBrakes.length === 0) {
        const expected = expectedPair(stem, near.part, near.at, null, null);
        for (const site of expected) {
          const actual = byId.get(site.id);
          assert.ok(actual, `${file}: missing expected site ${site.id}`);
          assert.equal(actual.part, site.part, `${file}: ${site.id} part mismatch`);
          assert.equal(Boolean(actual.mirror), Boolean(site.mirror), `${file}: ${site.id} mirror mismatch`);
          assert.ok(samePos(actual.at, site.at), `${file}: ${site.id} at mismatch`);
        }
        checkedWheelPairs += 1;
        continue;
      }

      const options = kitMeta.optionsByWheel[near.part] ?? [];
      /** @type {KitSite[] | null} */
      let matchedExpected = null;
      for (const opt of options) {
        const candidate = expectedPair(stem, near.part, near.at, opt.kind, opt.class);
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

      for (const site of matchedExpected) {
        const actual = byId.get(site.id);
        assert.ok(actual, `${file}: missing expected site ${site.id}`);
        assert.equal(actual.part, site.part, `${file}: ${site.id} part mismatch`);
        assert.equal(Boolean(actual.mirror), Boolean(site.mirror), `${file}: ${site.id} mirror mismatch`);
        assert.ok(
          samePos(actual.at, site.at),
          `${file}: ${site.id} at ${JSON.stringify(actual.at)} differs from wheelKit.pair ${JSON.stringify(site.at)}`,
        );
      }
      checkedWheelPairs += 1;
      checkedBrakePairs += 1;
    }

    // No orphan kit brake fittings left unclaimed by a kit wheel pair.
    for (const fitting of blueprint.fittings) {
      if (brakePartSet.has(fitting.part)) {
        assert.ok(
          claimedBrakeIds.has(fitting.id),
          `${file}: brake fitting ${fitting.id} (${fitting.part}) is not paired with a matching kit wheel`,
        );
      }
    }
  }

  assert.ok(checkedWheelPairs > 0, 'expected at least one blueprint kit wheel pair');
  assert.ok(checkedBrakePairs > 0, 'expected at least one blueprint kit brake pair');
});

test('hatchback compact brakes meet their hubs at mount.axle without overlapping', () => {
  const entry = blueprints.find((b) => b.blueprint.id === 'hatchback');
  assert.ok(entry, 'hatchback blueprint missing');
  const byId = new Map(entry.blueprint.fittings.map((f) => [f.id, f]));

  const relevantIds = [
    'front_strut_near',
    'front_strut_far',
    'front_wheel_brake_disc_near',
    'front_wheel_brake_disc_far',
    'front_wheel_caliper_near',
    'front_wheel_caliper_far',
    'rear_axle',
    'rear_wheel_brake_shoes_near',
    'rear_wheel_brake_shoes_far',
  ];
  const relevant = relevantIds.map((id) => {
    const f = byId.get(id);
    assert.ok(f, `hatchback missing ${id}`);
    return f;
  });
  const pieces = placedPieces(relevant);

  /** @param {string} id @param {(p: SlottedPiece) => boolean} pred */
  const select = (id, pred) => {
    const matched = (pieces[id] ?? []).filter(pred);
    assert.ok(matched.length > 0, `no pieces selected for ${id}`);
    return matched;
  };

  for (const side of ['near', 'far']) {
    const suffix = side === 'far' ? '_far' : '';
    const bearing = select(`front_strut_${side}`, (p) => p.id === `bearing${suffix}`);
    const lug = select(`front_strut_${side}`, (p) => p.id === `caliper_lug${suffix}`);
    const hat = select(`front_wheel_brake_disc_${side}`, (p) => p.id === `hat${suffix}`);
    const housing = select(`front_wheel_caliper_${side}`, (p) => p.id.startsWith('housing_'));

    const hubToDisc = meeting(bearing, hat);
    assert.ok(hubToDisc.touches, `front_${side} bearing must touch disc hat at mount.axle`);
    assert.ok(!hubToDisc.overlaps, `front_${side} bearing must not overlap disc hat`);

    const lugToCaliper = meeting(lug, housing);
    assert.ok(lugToCaliper.touches, `front_${side} caliper_lug must touch caliper housing`);
    assert.ok(!lugToCaliper.overlaps, `front_${side} caliper_lug must not overlap caliper housing`);

    const stub = select('rear_axle', (p) => p.id === `stub_${side}`);
    const plate = select(`rear_wheel_brake_shoes_${side}`, (p) => p.id === `plate${suffix}`);
    const stubToPlate = meeting(stub, plate);
    assert.ok(stubToPlate.touches, `rear_${side} stub must touch backing plate at mount.axle`);
    assert.ok(!stubToPlate.overlaps, `rear_${side} stub must not overlap backing plate`);
  }
});
