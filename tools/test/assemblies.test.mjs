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
// more than one brake class (e.g. `light` and `compact`), so candidate assemblies sharing a `core.part` and fitting
// site set are checked together: every vehicle core carrying all fitting site IDs of any candidate must match one
// candidate's parts and positions.
test('an assembly lays its parts out about its core as every vehicle that fits it whole does', () => {
  const vehicles = Object.values(readPlacements()).map(
    ({ forward, sites }) => new Map(sites.map((site) => [site.id, { ...site, at: toModelFrame(forward, site.at) }])),
  );
  /** @type {Map<string, typeof assemblies>} */
  const byCorePart = new Map();
  for (const assembly of assemblies) {
    const [core] = assembly.sites;
    assert.ok(core, `${assembly.id} has no core`);
    const group = byCorePart.get(core.part);
    if (group) group.push(assembly);
    else byCorePart.set(core.part, [assembly]);
  }
  /**
   * @param {Vec3} a
   * @param {Vec3} b
   */
  const close = (a, b) => AXES.every((i) => Math.abs(a[i] - b[i]) < 1e-9);
  const near = '_near';
  let checked = 0;
  for (const vehicleSites of vehicles) {
    for (const placed of vehicleSites.values()) {
      if (placed.mirror) continue;
      const candidates = byCorePart.get(placed.part);
      if (!candidates) continue;
      const side = placed.id.endsWith(near) ? near : '';
      const stem = placed.id.slice(0, placed.id.length - side.length);
      /** @type {Map<string, { id: string; laid: { fitting: (typeof assemblies)[number]['sites'][number]; site: NonNullable<ReturnType<typeof vehicleSites.get>> }[] }[]>} */
      const bySiteSet = new Map();
      for (const { id, sites } of candidates) {
        const [core, ...fitted] = sites;
        assert.ok(core, `${id} has no core`);
        /** @param {string} fitting */
        const siteOf = (fitting) =>
          (fitting.startsWith(core.id) ? stem + fitting.slice(core.id.length) : fitting) + side;
        const laid = fitted.flatMap((fitting) => {
          const site = vehicleSites.get(siteOf(fitting.id));
          return site ? [{ fitting, site }] : [];
        });
        if (laid.length < fitted.length) continue;
        const siteKey = laid
          .map(({ site }) => site.id)
          .sort()
          .join(',');
        const bucket = bySiteSet.get(siteKey);
        if (bucket) bucket.push({ id, laid });
        else bySiteSet.set(siteKey, [{ id, laid }]);
      }
      for (const bucket of bySiteSet.values()) {
        const matched = bucket.filter(({ laid }) => laid.every(({ fitting, site }) => site.part === fitting.part));
        assert.ok(
          matched.length > 0,
          `${placed.id} (${placed.part}) carries fitting sites for ${bucket.map((c) => c.id).join(', ')} with mismatched parts`,
        );
        for (const { id, laid } of matched) {
          for (const { fitting, site } of laid) {
            assert.ok(close(site.at, add(placed.at, fitting.at)), `${id} is laid out unlike ${placed.id}`);
          }
          checked += 1;
        }
      }
    }
  }
  assert.ok(checked > 0);
});
