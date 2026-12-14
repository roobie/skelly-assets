/** @import { Vec3 } from '../packages/construct/src/foundation/math.ts' */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ASSEMBLY_SUFFIX, readAssemblies } from '../assemblies.mjs';
import { AXES, add } from '../packages/construct/src/foundation/math.ts';
import { toModelFrame } from '../packages/thing-core/src/frame.ts';
import { readPlacements } from '../placements.mjs';

const assemblies = readAssemblies();

test('each assembly is a core at its own origin with at least one part fitted to it, under an id of its own', () => {
  assert.ok(assemblies.length > 0);
  for (const { id, sites } of assemblies) {
    const [core, ...fitted] = sites;
    assert.ok(core, `${id} has no core`);
    assert.ok(id.endsWith(ASSEMBLY_SUFFIX), id);
    assert.deepEqual(core.at, [0, 0, 0], id);
    assert.ok(fitted.length > 0, id);
  }
  assert.equal(new Set(assemblies.map(({ id }) => id)).size, assemblies.length);
});

// An assembly drawn on its own must look as its kit fits it to a vehicle, or its review would judge another layout. A
// vehicle fits a fitting at the site named as the kit names it about the core's site, so a part fitted elsewhere, such
// as the front wheels' brake on a car whose rear wheels have drums, is not taken for the core's own. A wheel may admit
// more than one brake class (e.g. `light` and `compact`), so a vehicle is matched to an assembly only when every
// fitting's site carries that assembly's part; positions are still checked whenever they match.
test('an assembly lays its parts out about its core as every vehicle that fits it whole does', () => {
  const vehicles = Object.values(readPlacements()).map(
    ({ forward, sites }) => new Map(sites.map((site) => [site.id, { ...site, at: toModelFrame(forward, site.at) }])),
  );
  /**
   * @param {Vec3} a
   * @param {Vec3} b
   */
  const close = (a, b) => AXES.every((i) => Math.abs(a[i] - b[i]) < 1e-9);
  const near = '_near';
  let checked = 0;
  for (const { id, sites } of assemblies) {
    const [core, ...fitted] = sites;
    assert.ok(core, `${id} has no core`);
    for (const vehicleSites of vehicles) {
      for (const placed of vehicleSites.values()) {
        if (placed.part !== core.part || placed.mirror) continue;
        const side = placed.id.endsWith(near) ? near : '';
        const stem = placed.id.slice(0, placed.id.length - side.length);
        /** @param {string} fitting */
        const siteOf = (fitting) =>
          (fitting.startsWith(core.id) ? stem + fitting.slice(core.id.length) : fitting) + side;
        const laid = fitted.flatMap((fitting) => {
          const site = vehicleSites.get(siteOf(fitting.id));
          return site ? [{ fitting, site }] : [];
        });
        if (laid.length < fitted.length) continue;
        if (!laid.every(({ fitting, site }) => site.part === fitting.part)) continue;
        for (const { fitting, site } of laid) {
          assert.ok(close(site.at, add(placed.at, fitting.at)), `${id} is laid out unlike ${placed.id}`);
        }
        checked += 1;
      }
    }
  }
  assert.ok(checked > 0);
});
