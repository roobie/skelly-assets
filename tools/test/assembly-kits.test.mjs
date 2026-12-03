// @ts-check
/** @import { FittedPart } from './pieces.mjs' */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { evaluateJsonnet } from '../jsonnet/index.mjs';
import { meeting, shapes } from './pieces.mjs';

// Each assembly of every kit fitted both ways at one spot, with the rows each way fits: the fused part alone, or the
// core and each accessory at its own site. Pieces are compared in the vehicle frame, the accessories' moved to where
// their sites put them, so a mismatch is one fitting drawing something the other does not.
/** @type {Record<string, { fused: FittedPart[]; assembly: FittedPart[] }>} */
const fittings = JSON.parse(
  evaluateJsonnet(
    `
  local kit = import 'models/vehicles/kit.libsonnet';
  local kits = {
    engine: import 'models/vehicles/engine-kit.libsonnet',
    turret: import 'models/vehicles/turret-kit.libsonnet',
    radiator: import 'models/vehicles/cooling-kit.libsonnet',
    'fuel tank': import 'models/vehicles/fuel-tank-kit.libsonnet',
    track: import 'models/vehicles/track-kit.libsonnet',
  };
  local at = [1, 0.5, 0.25];
  {
    [kind + ' ' + name]: (
      local byId = { [row.id]: row for row in kits[kind].rows };
      local drawn(placed) =
        local body = byId[placed.part].parts[0];
        local offset = [placed.at[i] - at[i] for i in [0, 1, 2]];
        { mass: body.massKg, pieces: [kit.moved(p, offset) for p in std.parseJson(body.params.pieces)], finish: body.finish, site: placed.id };
      {
        fused: [drawn(p) for p in kits[kind].sites(name, at, 'fused')],
        assembly: [drawn(p) for p in kits[kind].sites(name, at, 'assembly')],
      }
    )
    for kind in std.objectFields(kits)
    for name in kits[kind].names
  }`,
  ),
);

const assemblies = Object.entries(fittings);
/**
 * @param {number} a
 * @param {number} b
 */
const near = (a, b) => Math.abs(a - b) < 1e-9;

test('every assembly is fitted either fused or as a core with its accessories', () => {
  assert.ok(assemblies.length > 0);
  for (const [name, { fused, assembly }] of assemblies) {
    const [core] = assembly;
    assert.ok(core, `${name}'s assembly has a core`);
    assert.deepEqual(
      fused.map((d) => d.site),
      [core.site],
      `${name} fits its fused part at its core's site`,
    );
    assert.ok(assembly.length > 1, `${name}'s assembly has accessories`);
    assert.equal(new Set(assembly.map((d) => d.site)).size, assembly.length, `${name}'s assembly sites are distinct`);
  }
});

test('an assembly weighs the same fused as assembled', () => {
  for (const [name, { fused, assembly }] of assemblies) {
    const [whole] = fused;
    assert.ok(whole, `${name} is fitted fused`);
    const total = assembly.reduce((sum, d) => sum + d.mass, 0);
    assert.ok(near(whole.mass, total), `${name}: fused ${whole.mass} kg, assembly ${total} kg`);
  }
});

test('an assembly looks the same fused as assembled', () => {
  for (const [name, { fused, assembly }] of assemblies) assert.deepEqual(shapes(fused), shapes(assembly), name);
});

// A track's band and wheels span metres, so they take a coarser step than the default, still a fifth of its thinnest piece.
const STEP = new Map([['track', 0.006]]);

test('every accessory of an assembly rests on its core and cuts into nothing', () => {
  for (const [name, { assembly }] of assemblies) {
    const space = name.indexOf(' ');
    assert.ok(space > 0, `${name} is named by its kind and then its own name`);
    const step = STEP.get(name.slice(0, space));
    const [core, ...accessories] = assembly;
    assert.ok(core, `${name}'s assembly has a core`);
    for (const [i, accessory] of accessories.entries()) {
      const onCore = meeting(accessory.pieces, core.pieces, step);
      assert.ok(onCore.touches, `${name}: ${accessory.site} floats clear of the core`);
      assert.ok(!onCore.overlaps, `${name}: ${accessory.site} cuts into the core`);
      for (const other of accessories.slice(i + 1)) {
        assert.ok(
          !meeting(accessory.pieces, other.pieces, step).overlaps,
          `${name}: ${accessory.site} cuts into ${other.site}`,
        );
      }
    }
  }
});
