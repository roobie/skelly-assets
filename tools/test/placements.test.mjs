import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { compileJsonnetFile, evaluateJsonnet } from '../jsonnet/index.mjs';
import { buildManifest } from '../manifest.mjs';
import { MATERIALS } from '../packages/thing-core/src/materials.ts';
import { exportPlacements, placementProblems } from '../placements.mjs';

/** @import { LoadedOpenings } from '../openings.mjs' */
/** @import { PlacementSite, Placements, VehiclePlacements } from '../placements.mjs' */
/** @import { Vocabulary } from '../taxonomy.mjs' */

/** @param {string[]} names */
const terms = (...names) => ({ meaning: 'fixture', terms: new Map(names.map((name) => [name, name])) });
/** @type {Vocabulary} */
const vocabulary = {
  untaggedPacks: new Set(),
  categories: new Map(),
  facets: new Map([
    ['vehicle-body', terms('van')],
    ['vehicle-role', terms('emergency', 'farm')],
  ]),
  dimensions: { keyword: { meaning: 'fixture' }, form: { meaning: 'fixture', terms: new Map() } },
  keywords: new Map(),
};
const van = { tags: { 'vehicle-body': ['van'] } };
const models = [
  { id: 'fixture_van_body', pack: 'fixture.vans', taxonomy: van },
  { id: 'fixture_light_bar', pack: 'fixture.rescue' },
  { id: 'fixture_door', pack: 'fixture.vans', paintable: ['paint'] },
  { id: 'fixture_engine', pack: 'fixture.vans' },
  { id: 'fixture_motor', pack: 'fixture.vans' },
  { id: 'fixture_twice', pack: 'fixture.vans' },
  { id: 'fixture_twice', pack: 'fixture.rescue' },
];
/** @type {PlacementSite} */
const body = { id: 'body', part: 'fixture_van_body', at: [0, 0, 0] };
/** @type {PlacementSite[]} */
const vanSites = [
  body,
  { id: 'door_near', part: 'fixture_door', at: [0, 0, 0] },
  { id: 'door_far', part: 'fixture_door', at: [0, 0, 0], mirror: true },
];
// The ambulance borrows the van's body from another pack and adds its own light bar and role.
/** @type {VehiclePlacements} */
const ambulance = {
  title: 'Fixture Ambulance',
  forward: '+z',
  sites: [...vanSites, { id: 'light_bar', part: 'fixture_light_bar', at: [0, 2, 0] }],
  tags: { 'vehicle-role': ['emergency'] },
};
const vehicleRows = {
  van: ['fixture_van_body', 'fixture_door', 'fixture_engine', 'fixture_motor'],
  ambulance: ['fixture_light_bar'],
};
/** @type {Record<string, string[]>} */
const dependsOn = { 'fixture.rescue': ['fixture.vans'] };
// None of these vehicles stows kit or hides a site behind a closure.
const stowage = { items: new Map(), moving: new Set() };
// Nor does any of them frame a doorway or a hatch.
/** @type {LoadedOpenings} */
const noOpenings = { ports: new Map(), moving: new Set(), fillers: new Map() };
const credit = () => ({ author: 'fixture', licence: 'fixture' });
// Some fixtures are malformed on purpose, which the placements type forbids, so the checker is handed them as read.
/** @param {unknown} placements */
const malformed = (placements) => /** @type {Placements} */ (placements);
/**
 * @param {Placements} placements
 * @param {Record<string, string[]>} deps
 * @param {LoadedOpenings} openings
 */
const problems = (placements, deps = dependsOn, openings = noOpenings) =>
  placementProblems({
    placements,
    models,
    vehicleRows,
    dependsOn: deps,
    vocabulary,
    finishes: MATERIALS,
    stowage,
    openings,
  }).join('\n');

test('sites that name built models, each once, at a point, in reachable packs, assemble without problems', () => {
  assert.equal(problems({ van: { title: 'Fixture Van', forward: '+z', sites: vanSites }, ambulance }), '');
});

// Each would place nothing, the wrong model or a part nowhere, and only the showcase or a game would notice.
test('a site that cannot be assembled from the built models is a problem', () => {
  /** @param {unknown} site */
  const broken = (site) => problems(malformed({ van: { title: 'Fixture Van', forward: '+z', sites: [body, site] } }));
  assert.match(broken({ id: 'gone', part: 'fixture_missing', at: [0, 0, 0] }), /not a built model/);
  assert.match(broken({ id: 'twice', part: 'fixture_twice', at: [0, 0, 0] }), /2 packs/);
  assert.match(broken({ ...body }), /two sites of one id/);
  assert.match(broken({ id: 'flat', part: 'fixture_door', at: [0, 0] }), /three finite numbers/);
  assert.match(broken({ id: 'far', part: 'fixture_door', at: [0, 0, 0], mirror: false }), /mirror/);
  assert.match(broken({ id: 'turned', part: 'fixture_door', at: [0, 0, 0], yaw: 1 }), /unknown keys yaw/);
  assert.match(problems({ van: { title: 'Fixture Van', forward: '+z', sites: [] } }), /no sites/);
  assert.match(
    problems(malformed({ van: { title: 'Fixture Van', forward: '+y', sites: vanSites } })),
    /forward is not one of/,
  );
});

// A finish seeds the paint of the part's copy, so one outside the library or on a part with nothing to paint would set
// nothing, and only a game would notice.
test('a site finish names a library material on a part that takes paint', () => {
  const paint = Object.keys(MATERIALS)[0];
  /** @param {unknown} site */
  const sites = (site) => problems(malformed({ van: { title: 'Fixture Van', forward: '+z', sites: [body, site] } }));
  assert.equal(sites({ id: 'door', part: 'fixture_door', at: [0, 0, 0], finish: { paint } }), '');
  assert.match(
    sites({ id: 'door', part: 'fixture_door', at: [0, 0, 0], finish: { paint: 'fixture-unknown' } }),
    /not in the finish library/,
  );
  assert.match(
    sites({ id: 'engine', part: 'fixture_engine', at: [0, 0, 0], finish: { paint } }),
    /unknown paint area paint/,
  );
  for (const finish of [paint, null, []]) {
    assert.match(sites({ id: 'door', part: 'fixture_door', at: [0, 0, 0], finish }), /must be a map/);
  }
  for (const finish of [{ paint: 42 }, { paint: null }]) {
    assert.match(sites({ id: 'door', part: 'fixture_door', at: [0, 0, 0], finish }), /not in the finish library/);
  }
});

test('an unknown paint area is refused by name', () => {
  const [material] = Object.keys(MATERIALS);
  assert.ok(material, 'the finish library holds a material');
  const finish = { unknown_area: material };
  /** @type {PlacementSite} */
  const site = { id: 'door', part: 'fixture_door', at: [0, 0, 0], finish };
  assert.match(
    problems({ van: { title: 'Fixture Van', forward: '+z', sites: [body, site] } }),
    /unknown paint area unknown_area/,
  );
});

// A copied part would drift from its source unseen; an undeclared reference would load without its pack.
test("a part from another pack needs a declared dependency of the vehicle's pack", () => {
  assert.match(
    problems({ ambulance }, {}),
    /ambulance\/body: fixture_van_body is in fixture.vans, which fixture.rescue does not declare/,
  );
});

test("a vehicle's extra tags are held to the vocabulary", () => {
  assert.match(
    problems({ ambulance: { ...ambulance, tags: { 'vehicle-role': ['ambulance'] } } }),
    /vehicle-role ambulance is not in/,
  );
});

test("a vehicle ships in the pack of its own rows, with its body's tags and its own", () => {
  const out = mkdtempSync(join(tmpdir(), 'placements-'));
  try {
    const extra = { ...ambulance, tags: { ...ambulance.tags, 'vehicle-body': ['van'] } };
    const placed = exportPlacements({
      placements: { ambulance: extra },
      models,
      vehicleRows,
      dependsOn,
      vocabulary,
      finishes: MATERIALS,
      stowage,
      openings: noOpenings,
      out,
    });
    assert.deepEqual(placed.vehicles, [
      {
        id: 'ambulance',
        title: 'Fixture Ambulance',
        pack: 'fixture.rescue',
        path: 'vehicles/ambulance.placements.json',
        tags: { 'vehicle-body': ['van'], 'vehicle-role': ['emergency'] },
      },
    ]);
    const [shipped] = placed.files;
    assert.ok(shipped, 'the ambulance ships its placements');
    assert.deepEqual(JSON.parse(readFileSync(join(out, shipped), 'utf8')), { sites: ambulance.sites });
    const manifest = buildManifest({ models: [], vehicles: placed.vehicles, files: placed.files, credit });
    assert.deepEqual(
      manifest.vehicles.map(({ id, title, pack, path, tags }) => ({ id, title, pack, path, tags })),
      placed.vehicles,
    );
    assert.throws(() => buildManifest({ models: [], vehicles: placed.vehicles, files: [], credit }), /ambulance/);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

// A variant shares its parent's build: laid out from the parent's sites, it ships where the parent's rows do and carries
// the parent's tags, and a parent that is missing would leave it nowhere to ship.
test("a variant is laid out from its parent's sites, in its parent's pack, with its parent's tags and its own", () => {
  /** @type {Record<string, VehiclePlacements>} */
  const placements = JSON.parse(
    compileJsonnetFile(join(import.meta.dirname, 'fixtures/variants.jsonnet'), join(import.meta.dirname, '../..')),
  );
  const { van: fixtureVan, electric_van: electricVan } = placements;
  assert.ok(fixtureVan && electricVan, 'the fixture holds a van and its electric variant');
  const van = { ...fixtureVan, tags: { 'vehicle-role': ['emergency'] } };
  assert.deepEqual(
    electricVan.sites.map(({ id }) => id),
    ['body', 'motor'],
  );
  assert.match(problems(placements), /^orphan_van: unknown parent gone_van$/);
  assert.match(
    problems({ van, electric_van: { ...electricVan, parent: 'electric_van' } }),
    /parent electric_van is itself a variant/,
  );
  assert.match(
    problems({ van, ambulance: { ...ambulance, parent: 'van' } }),
    /a variant's rows belong in its parent's file/,
  );
  const out = mkdtempSync(join(tmpdir(), 'placements-'));
  try {
    const placed = exportPlacements({
      placements: { van, electric_van: electricVan },
      models,
      vehicleRows,
      dependsOn,
      vocabulary,
      finishes: MATERIALS,
      stowage,
      openings: noOpenings,
      out,
    });
    assert.deepEqual(
      placed.vehicles.find(({ id }) => id === 'electric_van'),
      {
        id: 'electric_van',
        title: 'Fixture Electric Van',
        pack: 'fixture.vans',
        path: 'vehicles/electric_van.placements.json',
        tags: { 'vehicle-body': ['van'], 'vehicle-role': ['emergency', 'farm'] },
      },
    );
    const shippedFile = placed.files.find((file) => file.endsWith('electric_van.placements.json'));
    assert.ok(shippedFile, 'the electric van ships its placements');
    // The motor site as the electric van's shipped file holds it.
    const shippedMotor = () => {
      /** @type {{ sites: { id: string; at: number[]; swing?: unknown }[] }} */
      const shipped = JSON.parse(readFileSync(join(out, shippedFile), 'utf8'));
      const motor = shipped.sites.find(({ id }) => id === 'motor');
      assert.ok(motor, 'the electric van ships its motor');
      return motor;
    };
    assert.deepEqual(shippedMotor().at, [0, 0, 1], 'a site laid out ahead along x ships ahead along +z');
    assert.equal(shippedMotor().swing, undefined, 'a site that does not move ships no swing');
    exportPlacements({
      placements: { van, electric_van: electricVan },
      models,
      vehicleRows,
      dependsOn,
      vocabulary,
      finishes: MATERIALS,
      stowage,
      openings: noOpenings,
      swings: { electric_van: { motor: { clear: 0.5, stop: 'body' } } },
      out,
    });
    assert.deepEqual(shippedMotor().swing, { clear: 0.5, stop: 'body' });
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

// A listed overlap that names a site the vehicle lacks, has no depth cap or gives no text would silence nothing or
// hide why.
test('a listed overlap names two different sites of the vehicle, its depth cap and its text', () => {
  /**
   * @param {string} textKey
   * @param {Record<string, unknown>} extra
   */
  const entry = (textKey, extra = {}) => ({
    sites: ['door_near', 'door_far'],
    depth: 0.05,
    [textKey]: 'the doors are seated in the body',
    ...extra,
  });
  /** @type {[string, string][]} */
  const lists = [
    ['overlaps', 'why'],
    ['unjudged', 'note'],
    ['swingContacts', 'why'],
    ['swingUnjudged', 'note'],
  ];
  for (const [listKey, textKey] of lists) {
    /** @param {unknown} entries */
    const listing = (entries) =>
      problems(malformed({ van: { title: 'Fixture Van', forward: '+z', sites: vanSites, [listKey]: entries } }));
    assert.equal(listing([entry(textKey)]), '');
    assert.match(listing([entry(textKey, { sites: ['door_near', 'gone'] })]), /two different sites of the vehicle/);
    assert.match(
      listing([entry(textKey, { sites: ['door_near', 'door_near'] })]),
      /two different sites of the vehicle/,
    );
    assert.match(listing([entry(textKey, { depth: 0 })]), /needs a depth above 0/);
    assert.match(listing([entry(textKey, { [textKey]: '' })]), new RegExp(`needs a ${textKey}`));
    assert.match(listing([entry(textKey, { extra: 1 })]), /unknown keys extra/);
    assert.match(listing('door_near'), new RegExp(`${listKey} is not a list`));
  }
});

// A rider is posed by its carrier, so a carrier that is not a site, or that comes back to the rider, would pose it by nothing.
test('a rider names another site of its vehicle, and no chain of carriers comes back to it', () => {
  /** @param {PlacementSite[]} riders */
  const riding = (...riders) => problems({ van: { title: 'Fixture Van', forward: '+z', sites: [body, ...riders] } });
  /**
   * @param {string} id
   * @param {string} rides
   * @returns {PlacementSite}
   */
  const rider = (id, rides) => ({ id, part: 'fixture_door', at: [0, 0, 0], rides });
  assert.equal(riding(rider('a', 'body'), rider('b', 'a')), '');
  assert.match(riding(rider('a', 'gone')), /a: rides names another site of the vehicle, not gone/);
  assert.match(riding(rider('a', 'a')), /a: rides names another site/);
  assert.match(riding(rider('a', 'b'), rider('b', 'a')), /a: rides comes back to a/);
  assert.doesNotMatch(riding(rider('a', 'b'), rider('b', 'c'), rider('c', 'b')), /a: /);
});

// An opening that nothing shuts, or that a missing, motionless or already-used closure shuts, would be checked against
// no door, or the wrong one.
test('every opening port of a placed part is bound to a list of moving closure sites or to null', () => {
  /** @type {LoadedOpenings} */
  const loaded = {
    ports: new Map([['fixture_van_body', ['door_near', 'door_far']]]),
    moving: new Set(['fixture_door']),
    fillers: new Map(),
  };
  /** @param {PlacementSite['openings']} openings @param {PlacementSite[]} extra */
  const framed = (openings, ...extra) =>
    problems(
      {
        van: {
          title: 'Fixture Van',
          forward: '+z',
          sites: [{ ...body, ...(openings === undefined ? {} : { openings }) }, ...vanSites.slice(1), ...extra],
        },
      },
      dependsOn,
      loaded,
    );
  const shut = { door_near: ['door_near'], door_far: ['door_far'] };
  assert.equal(framed(shut), '');
  assert.equal(framed({ door_near: ['door_near'], door_far: null }), '', 'a side open by design is bound to null');
  assert.equal(framed({ door_near: ['door_near', 'door_far'], door_far: null }), '', 'coupled sites shut one side');
  assert.match(framed(undefined), /body: opening door_near is not bound/);
  assert.match(framed({ door_near: ['door_near'] }), /body: opening door_far is not bound/);
  assert.match(framed({ ...shut, hatch: null }), /body.hatch: fixture_van_body has no opening hatch/);
  assert.match(framed({ ...shut, door_far: ['gone'] }), /body.door_far: names gone, which is not a site/);
  assert.match(framed({ ...shut, door_far: ['body'] }), /body.door_far: names body, whose part has no motion/);
  for (const closure of [[], 'door_far', [7]])
    assert.match(
      framed({ ...shut, door_far: /** @type {string[]} */ (/** @type {unknown} */ (closure)) }),
      /body.door_far: names .*, not a list of the sites of its closure/,
    );
  assert.match(
    framed({ door_near: ['door_near'], door_far: ['door_near'] }),
    /names door_near, which already shuts van\/body.door_near/,
  );
  assert.match(
    framed({ door_near: ['door_near', 'door_near'], door_far: ['door_far'] }),
    /names door_near, which already shuts van\/body.door_near/,
  );
});

// A cap bound to nothing, or a tank with no cap or two, leaves a game no way, or two, to fill it.
test('every filler port is bound to a fuel tank or null, and each tank of a filled vehicle has exactly one', () => {
  /** @type {LoadedOpenings} */
  const loaded = { ...noOpenings, fillers: new Map([['fixture_van_body', ['near', 'far']]]) };
  /** @param {Record<string, string | null> | undefined} fillers */
  const filled = (fillers) =>
    problems(
      {
        van: {
          title: 'Fixture Van',
          forward: '+z',
          sites: [
            { ...body, ...(fillers === undefined ? {} : { fillers }) },
            { id: 'tank', part: 'fixture_fuel_tank', at: [0, 0, 0] },
            ...vanSites.slice(1),
          ],
        },
      },
      dependsOn,
      loaded,
    )
      .split('\n')
      .filter((line) => /fill|fuel tank/.test(line));
  assert.deepEqual(filled({ near: 'tank', far: null }), [], 'a cap that leads to no tank here is bound to null');
  assert.match(filled(undefined).join(), /body: filler near is not bound/);
  assert.match(filled({ near: null, far: null }).join(), /van\/tank: no filler fills this tank/);
  assert.match(
    filled({ near: 'tank', far: 'tank' }).join(),
    /body.far: names tank, which van\/body.near already fills/,
  );
  assert.match(filled({ near: 'door_near', far: 'tank' }).join(), /body.near: names "door_near", not a fuel tank site/);
  assert.match(filled({ near: 'tank', far: null, lid: null }).join(), /body.lid: fixture_van_body has no filler lid/);
});

// The opening check drives what rides a closure on its own clock, so a closure riding another would be proved uncoupled.
test('a closure may ride a member of its own closure but not of another', () => {
  /** @type {LoadedOpenings} */
  const loaded = {
    ports: new Map([['fixture_van_body', ['door_near', 'door_far']]]),
    moving: new Set(['fixture_door']),
    fillers: new Map(),
  };
  /** @param {NonNullable<PlacementSite['openings']>} openings */
  const withFlap = (openings) =>
    problems(
      {
        van: {
          title: 'Fixture Van',
          forward: '+z',
          sites: [
            { ...body, openings },
            ...vanSites.slice(1),
            { id: 'flap', part: 'fixture_door', at: [0, 0, 0], rides: 'door_near' },
          ],
        },
      },
      dependsOn,
      loaded,
    );
  assert.equal(withFlap({ door_near: ['door_near', 'flap'], door_far: ['door_far'] }), '');
  assert.match(
    withFlap({ door_near: ['door_near'], door_far: ['flap'] }),
    /body.door_far: names flap, which rides door_near, a closure of van\/body.door_near; a closure may not ride another/,
  );
});

// A pair declares one port, so its twins share the binding and each takes the closure on its own side.
test('a pair binds each twin to the closure of its own side', () => {
  const [near, far] = JSON.parse(
    evaluateJsonnet(`
      local site = import 'models/vehicles/site.libsonnet';
      site.pair('body', 'fixture_van_body', openings={ door: ['door', 'flap'], hatch: null })
    `),
  );
  assert.deepEqual(near.openings, { door: ['door_near', 'flap_near'], hatch: null });
  assert.deepEqual(far.openings, { door: ['door_far', 'flap_far'], hatch: null });
});

// A variant is checked as itself, so one that drops its parent's closure leaves the inherited binding dangling.
test('a variant that drops the closure its parent binds is a problem of its own', () => {
  const sites = (/** @type {string} */ dropped) =>
    JSON.parse(
      evaluateJsonnet(`
        local site = import 'models/vehicles/site.libsonnet';
        site.variants({
          van: {
            title: 'Fixture Van',
            sites: [site.one('body', 'fixture_van_body', openings={ door_near: ['door_near'], door_far: ['door_far'] })]
              + site.pair('door', 'fixture_door'),
          },
          electric_van: { title: 'Fixture Electric Van', parent: 'van', sites(base): [s for s in base if s.id != '${dropped}'] },
        })
      `),
    );
  /** @type {LoadedOpenings} */
  const loaded = {
    ports: new Map([['fixture_van_body', ['door_near', 'door_far']]]),
    moving: new Set(['fixture_door']),
    fillers: new Map(),
  };
  const check = (/** @type {string} */ dropped) => problems(sites(dropped), dependsOn, loaded);
  assert.equal(check('none'), '');
  assert.match(check('door_far'), /electric_van\/body.door_far: names door_far, which is not a site/);
});
