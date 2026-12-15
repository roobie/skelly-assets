import assert from 'node:assert/strict';
import { test } from 'node:test';
import { evaluateJsonnet } from '../jsonnet/index.mjs';
import { AXES } from '../packages/construct/src/foundation/math.ts';
import { fitDepth, siteOverlaps } from '../siteOverlap.mjs';

/** @import { Piece } from '../pieceSolid.mjs' */
/** @import { Fit, PiecedSite } from '../siteOverlap.mjs' */

// The intact car uses a blueprint outside the placement index. Check its actual fittings here so its
// larger cooling passages need no increase to the shared coolant limits in seating.libsonnet.
test('hatchback liquids stay in their selected boxes and clear unrelated compound fittings', () => {
  /** @type {{ sites: (PiecedSite & { supportedBy: string[] })[]; grain: number; fits: Fit[]; coolantDepth: Record<string, number> }} */
  const { sites, grain, fits, coolantDepth } = JSON.parse(
    evaluateJsonnet(`
    local k = import 'models/vehicles/kit.libsonnet';
    local voxel = import 'tools/jsonnet/lib/voxel-grains.libsonnet';
    local rows = (import 'models/kits/vehicle-parts.libsonnet') + (import 'models/vehicles/wheel-kit.libsonnet').rows;
    local parts = { [r.id]: r for r in rows };
    // Primitive fittings such as the battery have no authored pieces for siteOverlaps.
    local drawn(row) = local p = row.parts[0]; if p.family == 'compound' then std.parseJson(p.params.pieces) else [];
    {
      grain: k.grain,
      coolantDepth: (import 'models/vehicles/hatchback.spec.libsonnet').coolantDepth,
      fits: (import 'models/vehicles/seating.libsonnet').fits,
      sites: [
        s + {
          grain: voxel.of(voxel.vehicle, parts[s.part]).grain,
          pieces: [k.moved(if std.get(s, 'mirror', false) then k.far(p) else p, s.at) for p in drawn(parts[s.part])],
        }
        for s in (import 'models/vehicle-blueprints/hatchback.json').fittings
      ],
    }
  `),
  );
  const contacts = siteOverlaps(sites, grain);
  const holders = {
    fuel: { fuel_tank: ['tank'] },
    engine_oil: { engine: ['sump'] },
    gear_oil: { gearbox: ['lower_case', 'differential'] },
    coolant: { engine: ['block'], radiator: ['core'] },
  };
  for (const [id, selected] of Object.entries(holders)) {
    const liquid = sites.find((s) => s.id === id);
    assert.ok(liquid, id);
    const supports = Object.keys(selected).sort();
    assert.deepEqual([...liquid.supportedBy].sort(), supports);
    const touching = contacts.filter((c) => c.sites.includes(id));
    assert.deepEqual(touching.flatMap((c) => c.sites.filter((s) => s !== id)).sort(), supports);
    assert.equal(liquid.pieces.length, Object.values(selected).flat().length);
    for (const [holder, names] of Object.entries(selected)) {
      const contact = touching.find((c) => c.sites.includes(holder));
      const cap = id === 'coolant' ? coolantDepth[holder] : fitDepth(fits, id, holder);
      assert.ok(contact && cap && contact.depth <= cap + 1e-9, `${id} in ${holder}`);
      const site = sites.find((s) => s.id === holder);
      for (const name of names) {
        const box = site?.pieces.find((p) => p.id === name);
        /** @type {Piece | undefined} */
        const fill = liquid.pieces.find((p) => p.id === `${holder}_${name}`);
        assert.ok(box?.kind === 'box' && fill?.kind === 'box', name);
        for (const axis of AXES) {
          assert.ok(fill.min[axis] >= box.min[axis] && fill.max[axis] <= box.max[axis], fill.id);
        }
      }
    }
  }
});
