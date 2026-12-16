import assert from 'node:assert/strict';
import { test } from 'node:test';
import { evaluateJsonnet } from '../jsonnet/index.mjs';
import { meshForSolid } from '../packages/construct/src/shapes/mesh.ts';
import { compound } from '../packages/thing-authoring-tool/src/families/compound.ts';
import { fillVoxels } from '../packages/thing-export/src/voxelize.ts';
import { itemAt } from './itemAt.mjs';
import { clipOf } from './pieces.mjs';

/** @import { Authored } from './pieces.mjs' */
/** @typedef {Authored & { owner: string }} Placed */

const grain = 0.03125;

// What the Jsonnet below evaluates to, which is the models' own output, so it is typed by what this test reads of it.
/** @type {{ waist: number; roof: number; tumble: number; placed: Placed[] }} */
const { waist, roof, tumble, placed } = JSON.parse(
  evaluateJsonnet(`
local s = import 'models/vehicles/classic_4x4.spec.libsonnet';
local k = import 'models/vehicles/kit.libsonnet';
local drawn = {
  [row.id]: std.parseJson(row.parts[0].params.pieces)
  for row in std.flattenArrays(std.objectValues(import 'models/vehicles/index.libsonnet'))
};
{
  waist: s.waist,
  roof: s.roof,
  tumble: s.tumble,
  placed: std.flattenArrays([
    [k.moved(p, site.at) + { owner: site.id } for p in drawn[site.part]]
    for site in (import 'models/vehicles/placements.libsonnet').classic_4x4.sites
    if std.objectHas(drawn, site.part) && !std.objectHas(site, 'mirror')
  ]),
}`),
);

// Every piece of the glasshouse above the waist, by the site that places it.
const cabin = [
  'shell/a_pillar_near',
  'shell/b_pillar_head_near',
  'shell/c_pillar_near',
  'shell/c_vent_near',
  'shell/d_pillar_near',
  'shell/quarter_light_near',
  'shell/quarter_light_aft_near',
  'shell/slide_frame_near',
  'front_door_near/glass',
  'windscreen/glass',
  'tailgate_upper/glass',
];
// The panes that span the car narrow from both sides as they lean; the rest lean in on the near side.
const across = ['windscreen/glass', 'tailgate_upper/glass'];

/** @param {string} name */
const pieceOf = (name) => {
  const matching = placed.filter((p) => `${p.owner}/${p.id}` === name);
  assert.equal(matching.length, 1, `${name} is drawn once`);
  return itemAt(matching, 0);
};

/**
 * Where a leaning piece's two clip planes cross a line along z through the piece's first profile point, at height `y`.
 * @param {Authored} piece
 * @param {number} y
 * @returns {[number, number]}
 */
const spanAt = (piece, y) => {
  if (piece.kind !== 'prism') throw new Error(`piece ${piece.id} is a ${piece.kind}, not a prism`);
  const [x] = itemAt(piece.profile, 0);
  const [low, high] = clipOf(piece)
    .map(({ normal: n, offset }) => (offset - n[0] * x - n[1] * y) / n[2])
    .sort((a, b) => a - b);
  if (low === undefined || high === undefined) throw new Error(`piece ${piece.id} is not clipped by two planes`);
  return [low, high];
};

test('the classic 4x4 glasshouse leans its full tumble as single clipped prisms, not stacked bands', () => {
  for (const name of cabin) {
    const piece = pieceOf(name);
    assert.equal(piece.kind, 'prism', name);
    assert.equal(clipOf(piece).length, 2, name);
    const [low, high] = spanAt(piece, waist);
    for (const t of [0.25, 0.5, 0.75, 1]) {
      const lean = t * tumble;
      const [atLow, atHigh] = spanAt(piece, waist + t * (roof - waist));
      const expected = across.includes(name) ? [low + lean, high - lean] : [low - lean, high - lean];
      assert.ok(
        Math.abs(atLow - itemAt(expected, 0)) < 1e-9 && Math.abs(atHigh - itemAt(expected, 1)) < 1e-9,
        `${name} at ${t}`,
      );
    }
  }
  const bands = cabin.map((name) => new RegExp(`^${name.split('/')[1]?.replace(/_near$/, '')}_\\d`));
  assert.deepEqual(
    placed.filter((p) => bands.some((band) => band.test(p.id))).map((p) => `${p.owner}/${p.id}`),
    [],
  );
});

// The C-pillar's inner face stands at the glass's inner line, which the spare wheel's site and the bonnet's pins share,
// and faces only the load space.
const offLine = ['shell/c_pillar_near:inner'];

test('the classic 4x4 glasshouse faces stand on voxel lines at the waist and the roof', () => {
  for (const name of cabin) {
    for (const y of [waist, roof]) {
      const [inner, outer] = spanAt(pieceOf(name), y);
      for (const [face, z] of Object.entries({ inner, outer })) {
        if (offLine.includes(`${name}:${face}`)) continue;
        const lines = z / grain;
        assert.ok(Math.abs(lines - Math.round(lines)) < 1e-6, `${name} at ${y}: ${z} is off a voxel line`);
      }
    }
  }
});

test('the classic 4x4 roof frame draws no voxel of its own, so none shows under the headliner', () => {
  /** @type {{ params: Record<string, string>; turnedSides: number; facets: number }} */
  const shell = JSON.parse(
    evaluateJsonnet(`
local settings = import 'models/item-settings.libsonnet';
local rows = std.flattenArrays(std.objectValues(import 'models/vehicles/index.libsonnet'));
{
  params: [row for row in rows if row.id == 'classic_4x4_shell'][0].parts[0].params,
  turnedSides: settings.turnedSides,
  facets: settings.facets,
}`),
  );
  const solids = compound(shell.params, shell.turnedSides);
  const frame = solids.filter(({ id }) => /^roof_(header|bow)_/.test(id));
  assert.ok(frame.length > 0, 'the shell draws a roof frame');
  // The shell stands at the vehicle's origin, so its lattice is anchored there.
  const fill = fillVoxels(
    solids.map((solid) => meshForSolid(solid, 0, shell.facets)),
    grain,
    [0, 0, 0],
  );
  for (const solid of frame) {
    assert.ok(fill.measures[solids.indexOf(solid)] !== undefined, `${solid.id} still fills voxels to weigh it by`);
  }
  const shown = fill.cells.keys().filter((key) => frame.includes(itemAt(solids, fill.cells.get(key) ?? -1)));
  assert.equal(shown.length, 0, 'the roof and headliner take every voxel the frame shares with them');
});

test('the classic 4x4 sun visors and interior mirror touch the headliner as drawn, across their two grains', () => {
  /** @type {{ shell: { params: Record<string, string> }; fittings: { id: string; params: Record<string, string>; grain: number; y: number }[]; turnedSides: number; facets: number }} */
  const { shell, fittings, turnedSides, facets } = JSON.parse(
    evaluateJsonnet(`
local settings = import 'models/item-settings.libsonnet';
local rows = { [row.id]: row for row in std.flattenArrays(std.objectValues(import 'models/vehicles/index.libsonnet')) };
local sites = (import 'models/vehicles/placements.libsonnet').classic_4x4.sites;
{
  shell: { params: rows.classic_4x4_shell.parts[0].params },
  fittings: [
    { id: site.id, params: rows[site.part].parts[0].params, grain: rows[site.part].voxelGrain, y: site.at[1] }
    for site in sites
    if site.part == 'classic_4x4_sun_visor' || site.part == 'classic_4x4_interior_mirror'
  ],
  turnedSides: settings.turnedSides,
  facets: settings.facets,
}`),
  );
  /**
   * Each solid's drawn bounds, filled on a lattice anchored at the part's origin as the build fills it.
   * @param {Record<string, string>} params
   * @param {number} at
   */
  const drawn = (params, at) => {
    const solids = compound(params, turnedSides);
    const fill = fillVoxels(
      solids.map((solid) => meshForSolid(solid, 0, facets)),
      at,
    );
    return new Map(solids.map((solid, index) => [solid.id, fill.measures[index]]));
  };
  const headliner = drawn(shell.params, grain).get('headliner');
  assert.ok(headliner, 'the shell draws its headliner');
  const underside = headliner.min[1];
  assert.equal(fittings.length, 3, 'two visors and a mirror');
  for (const { id, params, grain: fine, y } of fittings) {
    // What each part stands against the roof with: a visor's pad and pivot, the mirror's bracket.
    const mounted = [...drawn(params, fine)].filter(([piece]) => ['pad', 'pivot', 'bracket'].includes(piece));
    assert.ok(mounted.length > 0, `${id} draws what it mounts by`);
    for (const [piece, measure] of mounted) {
      assert.ok(measure, `${id}/${piece} fills voxels`);
      const top = measure.max[1] + y;
      // Touching: no gap below the headliner, and sunk into it less than the fitting's own grain.
      assert.ok(
        top >= underside - 1e-9,
        `${id}/${piece} stops ${((underside - top) * 1000).toFixed(1)} mm short of the headliner`,
      );
      assert.ok(
        top - underside < fine,
        `${id}/${piece} sinks ${((top - underside) * 1000).toFixed(1)} mm into the headliner`,
      );
    }
  }
});
