import assert from 'node:assert/strict';
import { test } from 'node:test';
import { evaluateJsonnet } from '../jsonnet/index.mjs';
import { solid } from '../pieceSolid.mjs';
import { siteOverlaps } from '../siteOverlap.mjs';
import { withId } from './itemAt.mjs';

/** @import { Piece } from '../pieceSolid.mjs' */
/** @import { OverlapSite } from '../siteOverlap.mjs' */
/** @typedef {OverlapSite & { readonly supportedBy: readonly string[] }} ColumnSite */

const SITES = ['dash_beam', 'dashboard', 'instruments', 'steering_column', 'steering_wheel'];
// The depth a piece may sink into another, so the column's clearances hold to a millimetre and not to the shared
// allowance the seating fits give the dashboard.
const MILLIMETRE = 0.001;
const TOUCH = 1e-9;

// The blueprint's own sites for the column and what it meets, each with its part's pieces placed where it sits.
/** @type {ColumnSite[]} */
const sites = JSON.parse(
  evaluateJsonnet(`
  local kit = import 'models/vehicles/kit.libsonnet';
  local rows = import 'models/kits/vehicle-parts.libsonnet';
  local piecesOf(part) = std.parseJson([row for row in rows if row.id == part][0].parts[0].params.pieces);
  [
    { id: site.id, part: site.part, supportedBy: site.supportedBy,
      pieces: [kit.moved(piece, site.at) for piece in piecesOf(site.part)] }
    for site in (import 'models/vehicle-blueprints/hatchback.json').fittings
    if std.member(${JSON.stringify(SITES)}, site.id)
  ]`),
);
/** @param {string} id */
const siteOf = (id) => withId(sites, id, 'site');
/**
 * @param {string} siteId
 * @param {string} pieceId
 * @returns {Piece}
 */
const pieceOf = (siteId, pieceId) => withId(siteOf(siteId).pieces, pieceId, `${siteId} piece`);

test('the wheel rests on the column, which rests on the dashboard beam', () => {
  assert.deepEqual(siteOf('steering_wheel').supportedBy, ['steering_column']);
  assert.deepEqual(siteOf('steering_column').supportedBy, ['dash_beam']);
});

test("the column's shaft meets the wheel's hub", () => {
  const hub = solid(pieceOf('steering_wheel', 'hub'));
  const shaft = solid(pieceOf('steering_column', 'shaft'));
  assert.ok(Math.abs(shaft.min[0] - hub.max[0]) < TOUCH, `hub ends at ${hub.max[0]}, shaft starts at ${shaft.min[0]}`);
  for (const axis of /** @type {const} */ ([1, 2])) {
    const offset = (shaft.min[axis] + shaft.max[axis] - hub.min[axis] - hub.max[axis]) / 2;
    assert.ok(Math.abs(offset) < TOUCH, `shaft and hub axes differ by ${offset} on axis ${axis}`);
  }
});

test("both of the column's cheeks reach the beam's cabin face", () => {
  const tube = solid(pieceOf('dash_beam', 'tube'));
  const middleY = (tube.min[1] + tube.max[1]) / 2;
  for (const side of ['plus_z', 'minus_z']) {
    const cheek = solid(pieceOf('steering_column', `cheek_${side}_beam_side`));
    const middleZ = (cheek.min[2] + cheek.max[2]) / 2;
    assert.ok(Math.abs(cheek.max[0] - tube.min[0]) < TOUCH, `${side} cheek ends at ${cheek.max[0]}, not at the beam`);
    assert.ok(cheek.min[2] >= tube.min[2] && cheek.max[2] <= tube.max[2], `${side} cheek lies within the beam's width`);
    assert.ok(
      cheek.distance([tube.min[0] - MILLIMETRE, middleY, middleZ]) < 0,
      `${side} cheek is not on the beam's cabin face`,
    );
  }
});

test('the column clears the dashboard and the instruments to a millimetre', () => {
  const touching = siteOverlaps(sites, MILLIMETRE).filter(({ sites: pair }) => pair.includes('steering_column'));
  assert.deepEqual(
    touching.filter(({ sites: pair }) => pair.some((id) => id === 'dashboard' || id === 'instruments')),
    [],
  );
});
