// @ts-check
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';
/** @import { Vec3 } from '../packages/construct/src/foundation/math.ts' */
/** @import { Box, DollDressing, DollParts, DollRecord, DressModel, FigureModel, ModelPart, PieceSite, WornOn } from '../dress.mjs' */
/** @import { Gltf, GltfAccessor, GltfMesh } from '../glb.mjs' */
import { lookup, valueFor } from '../../site/lookup.mjs';
import { withWornOn } from '../build.mjs';
import { modelSources } from '../check-sources.mjs';
import { readDollParts } from '../dollParts.mjs';
import {
  coveringItems,
  coversProblems,
  dollDressing,
  dollDressings,
  dollOf,
  isPieceSite,
  isWearable,
  modelBox,
  modelParts,
  PLAYER,
  placeOf,
  wornOnParts,
  wornPiece,
  wornPieces,
  wornRefusal,
  wornSites,
} from '../dress.mjs';
import { readDressing } from '../dressingFiles.mjs';
import { facetTerms, tagsOf } from '../facetTerms.mjs';
import { writeGlb } from '../glb.mjs';
import { evaluateJsonnet } from '../jsonnet/index.mjs';
import { perAxis } from '../packages/construct/src/foundation/math.ts';
import { itemAt, withId } from './itemAt.mjs';

const repo = resolve(import.meta.dirname, '../..');
/**
 * @param {Vec3} min
 * @param {Vec3} max
 * @returns {Box}
 */
const box = (min, max) => ({ min, max });
// A toy part drawn as a box, whose vertices are its corners.
/**
 * @param {string} part
 * @param {Vec3} at
 * @param {Vec3} min
 * @param {Vec3} max
 * @returns {ModelPart}
 */
const boxPart = (part, at, min, max) => ({
  part,
  at,
  box: box(min, max),
  points: [0, 1, 2, 3, 4, 5, 6, 7].map((i) => perAxis((a) => ((i >> a) & 1 ? max[a] : min[a]))),
});
// Unlike the scalar `close` of architecture-helpers.mjs, this reads a point or a turn component by component.
/**
 * @param {readonly number[]} actual
 * @param {readonly number[]} expected
 */
const close = (actual, expected) =>
  actual.forEach((x, i) => assert.ok(Math.abs(x - itemAt(expected, i)) < 1e-9, `${actual} is not ${expected}`));

const BODY_SLOT = { slot: 'torso', part: 'chest' };
const CUFF_SLOT = { slot: 'arms', part: 'sleeve' };
// A doll of a bust with one limb on each side, hung by its own anchor, which sits off the limb's origin.
/** @type {DollDressing} */
const dressing = {
  id: 'test',
  pack: 'test.body',
  rigPath: 'test.rig.json',
  rig: {
    id: 'test',
    revision: 1,
    root: 'chest',
    reference: 'right',
    clips: 'test',
    eye: [0, 0, 0],
    bones: {},
  },
  boneSuffix: { right: '.R', left: '.L' },
  bust: 'bust',
  limbs: [{ name: 'arm', model: 'limb', anchor: 'shoulder' }],
  sides: ['right', 'left'],
  mirrored: 'left',
  piece: 'body',
  layers: ['over-jacket'],
  lying: ['folded'],
  places: [
    { slot: 'torso', part: 'chest', against: [0, 0, 1], sink: 0.5 },
    { slot: 'arms', part: 'sleeve', both: true, against: [0, -1, 0], sink: 0 },
    { slot: 'hands', part: 'sleeve', against: [0, 0, 0], sink: 0 },
    { slot: 'head', anchor: 'brow' },
    { slot: 'face', anchor: 'nose' },
    { slot: 'feet', part: 'sleeve', both: true, against: [0, -1, 0], sink: 1 },
  ],
  slots: { body: BODY_SLOT, cuff: CUFF_SLOT },
  regions: { belly: ['chest#belly'], yoke: ['chest#yoke', 'sleeve'] },
};
/** @type {{ bust: FigureModel; limb: FigureModel }} */
const figure = {
  bust: {
    parts: [boxPart('chest', [0, 0, 0], [-0.2, 0, -0.1], [0.2, 0.6, 0.1])],
    anchors: { shoulder_right: [-0.3, 0.5, 0], shoulder_left: [0.3, 0.5, 0], brow: [0, 0.8, 0.05] },
  },
  limb: {
    parts: [boxPart('sleeve', [0, -0.2, 0], [-0.05, -0.4, -0.05], [0.1, 0, 0.05])],
    anchors: { shoulder: [0, 0.1, 0] },
  },
};
const doll = dollOf(dressing, figure);
/**
 * @param {string} id
 * @param {unknown} [tags]
 * @returns {DressModel}
 */
const model = (id, tags = {}) => ({ id, tags });
// The copies of the doll's part `part`, which it must have.
/** @param {typeof doll} of @param {string} part */
const copiesOf = (of, part) => valueFor(of.parts, part, 'doll part');
/** @typedef {Parameters<typeof wornSites>[1]} WornOptions */
// What a worn view reads, with the boxes and anchors of the loose models it is given, which a piece is drawn without.
/**
 * @param {Pick<WornOptions, 'dressing' | 'doll' | 'models'> & Partial<Pick<WornOptions, 'boxOf' | 'anchorsOf'>>} options
 * @returns {WornOptions}
 */
const viewOf = (options) => ({
  boxOf: () => assert.fail('a piece is placed by its slot alone'),
  anchorsOf: () => assert.fail('a piece is placed by its slot alone'),
  ...options,
});
// The sites that show `wearable` worn, past the doll's own, each one a piece's.
/**
 * @param {DressModel} wearable
 * @param {Pick<WornOptions, 'dressing' | 'doll' | 'models'>} options
 * @returns {PieceSite[]}
 */
const pieceSitesOf = (wearable, options) =>
  wornSites(wearable, viewOf(options))
    .slice(options.doll.sites.length)
    .map((site) => {
      assert.ok(isPieceSite(site), `${site.model} is drawn as a whole model, not as a piece`);
      return site;
    });
// The one site that shows a loose `wearable` worn, past the doll's own.
/**
 * @param {DressModel} wearable
 * @param {Parameters<typeof viewOf>[0]} options
 */
const looseSiteOf = (wearable, options) => itemAt(wornSites(wearable, viewOf(options)), options.doll.sites.length);

test('each limb hangs by its own anchor from the bust anchor of its side, the left one mirrored', () => {
  assert.deepEqual(
    doll.sites.map(({ model: id }) => id),
    ['bust', 'limb', 'limb'],
  );
  close(itemAt(doll.sites, 1).at, [-0.3, 0.4, 0]);
  close(itemAt(doll.sites, 2).at, [0.3, 0.4, 0]);
  assert.equal(itemAt(doll.sites, 1).mirror, undefined);
  assert.equal(itemAt(doll.sites, 2).mirror, true);
  const right = itemAt(copiesOf(doll, 'sleeve'), 0);
  const left = itemAt(copiesOf(doll, 'sleeve'), 1);
  close(right.at, [-0.3, 0.2, 0]);
  close(left.at, [0.3, 0.2, 0]);
  close(right.box.min, [-0.35, 0, -0.05]);
  close(left.box.max, [0.35, 0.4, 0.05]);
});

test("a worn piece is drawn in every copy of its segment's part, the left one mirrored, and a body-frame piece in the piece part", () => {
  const coat = model('coat', { slot: ['torso'] });
  const models = [coat, model('coat_worn_cuff', { fit: ['worn'] }), model('coat_worn', { fit: ['worn'] })];
  const pieces = pieceSitesOf(coat, { dressing, doll, models });
  assert.deepEqual(
    pieces.map(({ model: id, mirror }) => [id, Boolean(mirror)]),
    [
      ['coat_worn_cuff', false],
      ['coat_worn_cuff', true],
      ['coat_worn', false],
    ],
  );
  close(itemAt(pieces, 1).at, itemAt(copiesOf(doll, 'sleeve'), 1).at);
  close(itemAt(pieces, 2).at, [0, 0, 0]);
});

test("a piece whose part the doll has as a part of the bust on each side is drawn in each side's, the mirrored side's mirrored", () => {
  /** @type {DollDressing} */
  const strapped = {
    ...dressing,
    slots: { ...dressing.slots, yoke: { slot: 'torso', part: { right: 'yoke_r', left: 'yoke_l' } } },
  };
  const strappedDoll = dollOf(strapped, {
    ...figure,
    bust: {
      ...figure.bust,
      parts: [
        ...figure.bust.parts,
        boxPart('yoke_r', [-0.1, 0.5, 0], [-0.2, 0.45, -0.05], [-0.05, 0.55, 0.05]),
        boxPart('yoke_l', [0.1, 0.5, 0], [0.05, 0.45, -0.05], [0.2, 0.55, 0.05]),
      ],
    },
  });
  const coat = model('coat', { slot: ['torso'] });
  const models = [coat, model('coat_worn_yoke', { fit: ['worn'] })];
  const pieces = pieceSitesOf(coat, { dressing: strapped, doll: strappedDoll, models });
  assert.deepEqual(
    pieces.map(({ part, side, mirror }) => [part, side, Boolean(mirror)]),
    [
      ['yoke_r', 'centre', false],
      ['yoke_l', 'centre', true],
    ],
  );
  close(itemAt(pieces, 1).at, [0.1, 0.5, 0]);
  assert.match(wornRefusal(coat, { dressing: strapped, doll, models }) ?? '', /the doll has no part yoke_r or yoke_l/);
});

test("a slot's origin, the fitted part's in its own, is where its pieces are drawn, mirrored with the copy", () => {
  /** @type {DollDressing} */
  const shifted = {
    ...dressing,
    slots: {
      body: { ...BODY_SLOT, origin: [0, -0.1, 0.02] },
      cuff: { ...CUFF_SLOT, origin: [0.05, 0.1, 0] },
    },
  };
  const coat = model('coat', { slot: ['torso'] });
  const models = [coat, model('coat_worn_body', { fit: ['worn'] }), model('coat_worn_cuff', { fit: ['worn'] })];
  const sites = pieceSitesOf(coat, { dressing: shifted, doll, models });
  close(itemAt(sites, 0).at, [0, -0.1, 0.02]);
  close(itemAt(sites, 1).at, [-0.25, 0.3, 0]);
  close(itemAt(sites, 2).at, [0.25, 0.3, 0]);
});

test('a piece that covers some of its part names, in every copy, the doll site that draws that copy', () => {
  const coat = model('coat', { slot: ['torso'] });
  const models = [
    coat,
    { ...model('coat_worn_cuff', { fit: ['worn'] }), covers: ['sleeve'] },
    model('coat_worn', { fit: ['worn'] }),
  ];
  const pieces = pieceSitesOf(coat, { dressing, doll, models });
  assert.deepEqual(
    pieces.map(({ covers, bodySite }) => [covers, bodySite]),
    [
      [['sleeve'], itemAt(copiesOf(doll, 'sleeve'), 0).site],
      [['sleeve'], itemAt(copiesOf(doll, 'sleeve'), 1).site],
      [undefined, undefined],
    ],
  );
});

test('a piece leaves bare the parts that hold the rest of a region it hides none of', () => {
  /** @param {readonly string[]} covers */
  const barePart = (covers) => {
    const coat = model('coat', { slot: ['torso'] });
    const models = [coat, { ...model('coat_worn', { fit: ['worn'] }), covers }];
    return itemAt(pieceSitesOf(coat, { dressing, doll, models }), 0).bare;
  };
  assert.deepEqual(barePart(['belly']), ['sleeve']);
  assert.equal(barePart(['belly', 'yoke']), undefined);
  assert.equal(barePart(['chest']), undefined);
});

test('a piece leaves bare the rest of a region that holds its own part whole', () => {
  const whole = { ...dressing, regions: { belly: ['chest#belly'], shoulders: ['chest', 'sleeve'] } };
  const coat = model('coat', { slot: ['torso'] });
  const models = [coat, { ...model('coat_worn', { fit: ['worn'] }), covers: ['belly'] }];
  assert.deepEqual(itemAt(pieceSitesOf(coat, { dressing: whole, doll, models }), 0).bare, ['sleeve']);
});

test("an item is dressed to check its pieces' covers whether or not the tree holds the item itself", () => {
  const models = [
    { ...model('coat_worn_cuff', { fit: ['worn'] }), covers: ['sleeve'] },
    { ...model('coat_worn', { fit: ['worn'] }), covers: ['chest'] },
    { ...model('vest_worn', { fit: ['worn'] }), covers: ['chest'] },
    model('scarf_worn', { fit: ['worn'] }),
    { ...model('coat_hood_worn_body', { fit: ['worn'] }), covers: ['chest'] },
    { ...model('coat_worn_jacket_cuff', { fit: ['over-jacket'] }), covers: ['sleeve'] },
  ];
  assert.deepEqual(coveringItems(models), ['coat', 'vest', 'coat_hood']);
});

test("pieces fitted over other clothing and other items' pieces are not worn with an item", () => {
  const models = [
    model('coat_worn_cuff', { fit: ['worn'] }),
    model('coat_worn_jacket', { fit: ['over-jacket'] }),
    model('coat_hood_worn_body', { fit: ['worn'] }),
  ];
  assert.deepEqual(wornPieces('coat', models, dressing), [{ model: 'coat_worn_cuff', part: 'sleeve' }]);
  assert.throws(() => wornPieces('coat', [model('coat_worn_tail', { fit: ['worn'] })], dressing), /tail/);
});

test('a wearable is a loose model that names a slot or has worn pieces, never a piece itself', () => {
  const models = [
    model('cap', { slot: ['head'] }),
    model('sling'),
    model('sling_worn', { fit: ['worn'] }),
    model('rock'),
  ];
  assert.deepEqual(
    models.filter((m) => isWearable(m, models)).map(({ id }) => id),
    ['cap', 'sling'],
  );
});

test("a worn piece sits on the part its frame is, one over other clothing on its worn twin's, and a wearable with no pieces on its place's part, on the first side's copy of a limb's", () => {
  const models = [
    model('coat', { slot: ['torso'] }),
    model('coat_worn_cuff', { fit: ['worn'] }),
    model('coat_worn', { fit: ['worn'] }),
    model('coat_worn_jacket', { fit: ['over-jacket'] }),
    model('plate_worn_body', { fit: ['worn'] }),
    model('vest', { slot: ['hands', 'torso'] }),
    model('boots', { slot: ['feet'] }),
    model('hat', { slot: ['head'] }),
    model('gloves', { slot: ['hands'] }),
    model('cap', { slot: ['head'], fit: ['worn'] }),
    model('rock'),
  ];
  /** @type {DollParts} */
  const dollParts = { anchors: { brow: 'chest' }, sided: ['sleeve'] };
  assert.deepEqual(Object.fromEntries(wornOnParts(models, dressing, dollParts)), {
    coat_worn_cuff: { part: 'sleeve' },
    coat_worn: { part: 'chest' },
    coat_worn_jacket: { part: 'chest' },
    plate_worn_body: { part: 'chest' },
    vest: { part: 'chest' },
    boots: { part: 'sleeve', both: true },
    gloves: { part: 'sleeve', side: 'right' },
    hat: { part: 'chest', anchor: 'brow' },
  });
  assert.throws(() => wornOnParts([model('mask', { slot: ['face'] })], dressing, dollParts), /nose/);
  assert.throws(
    () => wornOnParts([model('sling_worn_jacket', { fit: ['over-jacket'] })], dressing, dollParts),
    /sling_worn/,
  );
});

test('a dressing with no doll of the id asked for is refused by the dolls it has, and so is one whose doll restates a shared field', () => {
  const dressing = readDressing(repo);
  assert.throws(
    () => dollDressing(dressing, 'nobody'),
    new RegExp(`the dressing has no doll nobody; it has ${Object.keys(dressing.dolls).join(', ')}`),
  );
  const [shared] = Object.keys(dressing).filter((key) => key !== 'dolls');
  assert.ok(shared, 'the dressing holds a shared field');
  // A record that restates a shared field with a value of no type, which is what the refusal is for.
  const twin = /** @type {DollRecord} */ (/** @type {unknown} */ ({ [shared]: 1 }));
  assert.throws(
    () => dollDressing({ ...dressing, dolls: { twin } }, 'twin'),
    new RegExp(`doll twin: ${shared} is also a shared field of the dressing`),
  );
});

test("every worn piece, over other clothing too, and every wearable with no pieces sits on the part worn-slots or its place names, which the rig binds, on the side of the rig's copy", async () => {
  const dressing = dollDressing(readDressing(repo), PLAYER);
  /** @type {Readonly<Record<string, { part: string }>>} */
  const wornSlots = JSON.parse(evaluateJsonnet("import 'models/worn-slots.libsonnet'", repo));
  const dollParts = await readDollParts(dressing);
  const bones = Object.values(dressing.rig.bones);
  const bound = new Set(bones.map(({ part }) => part));
  assert.deepEqual(new Set(dollParts.sided), new Set(bones.filter(({ sided }) => sided).map(({ part }) => part)));
  const sources = await modelSources(repo);
  /**
   * @param {{ taxonomy?: unknown }} entry
   * @param {string} facet
   */
  const tags = (entry, facet) => facetTerms(tagsOf(entry.taxonomy), facet);
  const pieces = sources.filter((entry) => tags(entry, 'fit').includes('worn') && wornPiece(entry.id) !== undefined);
  const garments = new Set(pieces.map(({ id }) => wornPiece(id)?.garment));
  const placed = sources.filter(
    (entry) => tags(entry, 'fit').length === 0 && tags(entry, 'slot').length > 0 && !garments.has(entry.id),
  );
  /** @type {Map<string, WornOn>} */
  const pieceParts = new Map(
    pieces.map(({ id }) => {
      const segment = wornPiece(id)?.segment;
      return [id, { part: lookup(wornSlots, segment ?? dressing.piece, 'worn slot').part }];
    }),
  );
  const layered = sources.filter((entry) => tags(entry, 'fit').some((fit) => dressing.layers.includes(fit)));
  assert.ok(layered.length > 0);
  /** @type {Map<string, WornOn>} */
  const expected = new Map([
    ...pieceParts,
    ...layered.map(
      /** @returns {[string, WornOn]} */ ({ id }) => [id, valueFor(pieceParts, id.replace(/_[^_]+$/, ''), 'worn twin')],
    ),
    ...placed.map(
      /** @returns {[string, WornOn]} */ (entry) => {
        const place = dressing.places.find(({ slot }) => tags(entry, 'slot').includes(slot));
        assert.ok(place, `${entry.id} names a slot with no place`);
        const { anchor } = place;
        const part = anchor === undefined ? place.part : lookup(dollParts.anchors, anchor, 'bust anchor');
        const copy = place.both
          ? { both: true }
          : dollParts.sided.includes(part)
            ? { side: itemAt(dressing.sides, 0) }
            : {};
        return [entry.id, { part, ...copy, ...(anchor === undefined ? {} : { anchor }) }];
      },
    ),
  ]);
  const worn = withWornOn(sources, dressing, dollParts).flatMap(({ id, wornOn }) =>
    wornOn === undefined ? [] : [{ id, wornOn }],
  );
  assert.deepEqual(new Map(worn.map(({ id, wornOn }) => [id, wornOn])), expected);
  assert.deepEqual(
    worn.filter(({ wornOn }) => !bound.has(wornOn.part)).map(({ id }) => id),
    [],
  );
});

test("a wearable with no pieces rests against its place's part, sunk by its share of its own depth and centred across", () => {
  const vest = model('vest', { slot: ['hands', 'torso'] });
  const site = looseSiteOf(vest, {
    dressing,
    doll,
    models: [vest],
    boxOf: () => box([-1, -1, -0.1], [1, 1, 0.1]),
  });
  // torso is listed before hands, so the chest takes it: its front face at the chest's, half of it sunk in.
  close(site.at, [0, 0.3, 0.1]);
  assert.equal(site.turn, undefined);
});

test("a loose shoe that declares a sole lift stands the bare sole on its deck, that far above the shoe's floor", () => {
  const soleLift = 0.04;
  const skates = { ...model('skates', { slot: ['feet'] }), soleLift };
  const shoe = box([-0.1, 0, -0.1], [0.1, 0.15, 0.1]);
  const site = looseSiteOf(skates, { dressing, doll, models: [skates], boxOf: () => shoe });
  const bareSole = Math.min(...copiesOf(doll, 'sleeve').map(({ box: part }) => part.min[1]));
  assert.ok(
    Math.abs(site.at[1] + shoe.min[1] + soleLift - bareSole) < 1e-9,
    `the deck stands at ${site.at[1] + shoe.min[1] + soleLift}, the bare sole at ${bareSole}`,
  );
  assert.equal(site.soleLift, soleLift);
});

test('a wearable placed by an anchor stands with its origin at the bust anchor, whatever its box', () => {
  const hat = model('hat', { slot: ['head'] });
  const site = looseSiteOf(hat, {
    dressing,
    doll,
    models: [hat],
    boxOf: () => box([-0.2, 0, -0.2], [0.2, 0.9, 0.2]),
    anchorsOf: () => ({}),
  });
  close(site.at, [0, 0.8, 0.05]);
  const mask = model('mask', { slot: ['face'] });
  assert.throws(
    () =>
      wornSites(
        mask,
        viewOf({
          dressing,
          doll,
          models: [mask],
          boxOf: () => box([0, 0, 0], [1, 1, 1]),
          anchorsOf: () => ({}),
        }),
      ),
    /nose/,
  );
});

test("a wearable with its own anchor of the place's name stands with that anchor at the bust anchor", () => {
  const helm = model('helm', { slot: ['head'] });
  const site = looseSiteOf(helm, {
    dressing,
    doll,
    models: [helm],
    boxOf: () => box([-0.2, 0, -0.2], [0.2, 0.3, 0.2]),
    anchorsOf: () => ({ brow: [0, 0.15, 0.01] }),
  });
  close(site.at, [0, 0.65, 0.04]);
});

test('a place on both sides spans both copies of its part', () => {
  const cuffs = model('cuffs', { slot: ['arms'] });
  const site = looseSiteOf(cuffs, {
    dressing,
    doll,
    models: [cuffs],
    boxOf: () => box([-0.1, 0, -0.1], [0.1, 0.2, 0.1]),
  });
  close(site.at, [0, -0.2, 0]);
});

test('a wearable lying folded stands up, head end up and front forward, before it is placed', () => {
  const shirt = model('shirt', { slot: ['torso'], state: ['folded'] });
  // Lying on its back: thin along y, its head end at -z.
  const site = looseSiteOf(shirt, {
    dressing,
    doll,
    models: [shirt],
    boxOf: () => box([-0.2, 0, -0.5], [0.2, 0.04, 0.1]),
  });
  assert.ok(site.turn !== undefined, 'the shirt is turned to stand');
  close(site.turn, [Math.SQRT1_2, 0, 0, Math.SQRT1_2]);
  // Stood up it spans y -0.1..0.5 and z 0..0.04: centred on the chest's height and resting on its front, half sunk.
  close(site.at, [0, 0.1, 0.08]);
});

test('a wearable none of whose slots has a place is refused', () => {
  const ring = model('ring', { slot: ['finger'] });
  assert.throws(
    () => wornSites(ring, viewOf({ dressing, doll, models: [ring], boxOf: () => box([0, 0, 0], [1, 1, 1]) })),
    /ring/,
  );
});

test('a wearable is refused with its reason where the doll has no place to wear it, never stood on it as a prop', () => {
  /** @type {DollDressing} */
  const winged = { ...dressing, slots: { ...dressing.slots, wing: { slot: 'back', part: 'wing' } } };
  /** @param {string} id */
  const piece = (id) => model(id, { fit: ['worn'] });
  const cape = model('cape', { slot: ['back'] });
  const models = [
    cape,
    piece('cape_worn_body'),
    piece('cape_worn_wing'),
    model('tunic', { slot: ['torso'] }),
    piece('tunic_worn_body'),
    model('mask', { slot: ['face'] }),
    model('crown', { slot: ['head'] }),
  ];
  /** @param {string} id */
  const refusal = (id) => wornRefusal(withId(models, id, 'model'), { dressing: winged, doll, models });
  assert.match(refusal('cape') ?? '', /no part wing, which its pieces are drawn in/);
  assert.equal(refusal('tunic'), undefined);
  assert.match(refusal('mask') ?? '', /no anchor nose/);
  assert.equal(refusal('crown'), undefined);
  assert.throws(
    () => wornSites(cape, viewOf({ dressing: winged, doll, models, boxOf: () => box([0, 0, 0], [1, 1, 1]) })),
    /cape: the doll has no part wing/,
  );
});

// A GLB whose every mesh draws the unit cube's corners.
const unitCorners = [0, 1, 2, 3, 4, 5, 6, 7].flatMap((i) => [0, 1, 2].map((a) => (i >> a) & 1));
/** @param {Pick<Gltf, 'scenes' | 'nodes' | 'meshes' | 'accessors'>} gltf */
const glb = (gltf) => writeGlb({ asset: { version: '2.0' }, ...gltf }, [new Float32Array(unitCorners)]);
/** @type {GltfMesh} */
const unitMesh = { primitives: [{ attributes: { POSITION: 0 } }] };
/** @type {GltfAccessor[]} */
const unitBounds = [{ bufferView: 0, componentType: 5126, count: 8, type: 'VEC3', min: [0, 0, 0], max: [1, 1, 1] }];

test("a model's parts, box and vertices are read in the model frame, through each node's transform", () => {
  const buffer = glb({
    scenes: [{ nodes: [0] }],
    nodes: [
      { children: [1], translation: [0, 1, 0] },
      { extras: { part: 'arm' }, translation: [2, 0, 0], mesh: 0, children: [2] },
      { rotation: [0, 0, Math.SQRT1_2, Math.SQRT1_2], mesh: 0 },
    ],
    meshes: [unitMesh],
    accessors: unitBounds,
  });
  const arm = itemAt(modelParts(buffer), 0);
  assert.equal(arm.part, 'arm');
  close(arm.at, [2, 1, 0]);
  // The child is turned a quarter about z, so its unit cube spans x -1..0 of the arm's frame.
  close(arm.box.min, [1, 1, 0]);
  close(arm.box.max, [3, 2, 1]);
  close(modelBox(buffer).max, [3, 2, 1]);
  assert.equal(arm.points.length, 16);
  close(
    perAxis((a) => Math.min(...arm.points.map((p) => p[a]))),
    [1, 1, 0],
  );
  close(
    perAxis((a) => Math.max(...arm.points.map((p) => p[a]))),
    [3, 2, 1],
  );
});

test("a doll part turned off its model's axes is refused, as a piece in its frame would be drawn askew", () => {
  const buffer = glb({
    scenes: [{ nodes: [0] }],
    nodes: [{ extras: { part: 'arm' }, rotation: [0, 0, Math.SQRT1_2, Math.SQRT1_2], mesh: 0 }],
    meshes: [unitMesh],
    accessors: unitBounds,
  });
  assert.throws(() => modelParts(buffer), /arm/);
});

test('every body slot the vocabulary names has a place on the doll, and every segment a part', () => {
  const { places, slots } = dollDressing(readDressing(repo), PLAYER);
  /** @type {{ facets: { slot: { terms: Readonly<Record<string, unknown>> } } }} */
  const taxonomy = JSON.parse(readFileSync(resolve(repo, 'models/taxonomy.json'), 'utf8'));
  const terms = Object.keys(taxonomy.facets.slot.terms);
  assert.deepEqual(
    terms.filter((slot) => !places.some((place) => place.slot === slot)),
    [],
  );
  assert.deepEqual(
    Object.entries(slots)
      .filter(([, { part }]) => !part)
      .map(([segment]) => segment),
    [],
  );
});

test('on every doll a watch rests on the back of the wrist, the hand end of the part its forearm pieces are drawn in', () => {
  const watch = model('watch', { slot: ['wrist'] });
  for (const dressing of dollDressings(readDressing(repo))) {
    const place = placeOf(watch, dressing);
    assert.equal(
      place.part,
      lookup(dressing.slots, 'fore', 'slot').part,
      `${dressing.id}: the watch is placed off the forearm`,
    );
    assert.ok(place.part !== undefined, `${dressing.id}: the watch is rested against a part`);
    assert.ok(place.against[1] < 0, `${dressing.id}: the watch does not rest at the forearm's hand end`);
  }
});

test("a piece's covers reach the sites in the doll's own names, in each copy of a part and for a region held as several parts", () => {
  /** @type {DollDressing} */
  const split = {
    ...dressing,
    slots: {
      body: { slot: 'torso', part: 'spine', as: 'torso' },
      clavicle: { slot: 'torso', part: { right: 'clavicle_r', left: 'clavicle_l' }, as: 'clavicle' },
    },
    regions: { shoulders: ['spine', 'clavicle_r', 'clavicle_l'] },
  };
  const splitDoll = dollOf(split, {
    ...figure,
    bust: {
      ...figure.bust,
      parts: [
        boxPart('spine', [0, 0.5, 0], [-0.1, 0.4, -0.05], [0.1, 0.6, 0.05]),
        boxPart('clavicle_r', [-0.1, 0.5, 0], [-0.2, 0.45, -0.05], [-0.05, 0.55, 0.05]),
        boxPart('clavicle_l', [0.1, 0.5, 0], [0.05, 0.45, -0.05], [0.2, 0.55, 0.05]),
      ],
    },
  });
  const vest = model('vest', { slot: ['torso'] });
  const models = [
    vest,
    { ...model('vest_worn_body', { fit: ['worn'] }), covers: ['torso', 'shoulders'] },
    { ...model('vest_worn_clavicle', { fit: ['worn'] }), covers: ['clavicle'] },
  ];
  const pieces = pieceSitesOf(vest, { dressing: split, doll: splitDoll, models });
  assert.deepEqual(
    pieces.map(({ part, mirror, covers }) => [part, Boolean(mirror), covers]),
    [
      ['spine', false, ['spine']],
      ['clavicle_r', false, ['clavicle_r']],
      ['clavicle_l', true, ['clavicle_l']],
    ],
  );
  assert.deepEqual(coversProblems(models, split), []);
});
