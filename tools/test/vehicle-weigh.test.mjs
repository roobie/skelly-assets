import assert from 'node:assert/strict';
import test from 'node:test';
import { evaluateJsonnet } from '../jsonnet/index.mjs';

/** @param {string} expression the kit as `k`, evaluated */
const kit = (expression) =>
  JSON.parse(evaluateJsonnet(`local k = import 'models/vehicles/kit.libsonnet'; ${expression}`));
/** @param {string} args `k.weigh`'s arguments, its total evaluated */
const weigh = (args) => kit(`k.weigh(${args}).massKg`);
const steel = '{ kgPerM2: 9.42 }';

test('a sheet weighs its broad face, however its pieces split it', () => {
  // A 1 m by 2 m panel drawn 0.1 m thick, as one box, as two boxes, and as a z prism and an x prism of its section.
  const whole = weigh(`[k.box('a', 'p', [0, 0, 0], [1, 0.1, 2])], { p: ${steel} }`);
  const halves = weigh(
    `[k.box('a', 'p', [0, 0, 0], [1, 0.1, 1]), k.box('b', 'p', [0, 0, 1], [1, 0.1, 2])], { p: ${steel} }`,
  );
  const zPrism = weigh(`[k.prism('a', 'p', [[0, 0], [1, 0], [1, 0.1], [0, 0.1]], [0, 2])], { p: ${steel} }`);
  const xPrism = weigh(`[k.xPrism('a', 'p', [[0, 0], [0.1, 0], [0.1, 2], [0, 2]], [0, 1])], { p: ${steel} }`);
  assert.equal(whole, 18.8);
  assert.deepEqual([halves, zPrism, xPrism], [whole, whole, whole]);
});

test('a solid weighs its volume by its density and fill', () => {
  assert.equal(weigh(`[k.box('a', 's', [0, 0, 0], [0.1, 0.2, 0.5])], { s: { kgPerM3: 7200 * 0.3 } }`), 21.6);
  // A rod 0.04 m in radius and 1 m long, its volume swept about its axis.
  assert.equal(weigh(`[k.turned('a', 's', 'x', k.disc(0.04, 0, 1))], { s: { kgPerM3: 1000 } }`), 5);
});

test('a closed section weighs the faces round its length, and what runs along it its length', () => {
  // A 2 m member 0.1 m by 0.05 m: its four long faces are 0.6 m² of sheet, its ends left open.
  const member = `{ closedKgPerM2: 10, kgPerM: 1 }`;
  assert.equal(weigh(`[k.box('a', 'm', [0, 0, 0], [2, 0.1, 0.05])], { m: ${member} }`), 8);
  // The same member leaning, as a pillar is drawn: a z prism whose length lies in its profile, 0.125 m wide along x to
  // be 0.1 m across its slope.
  const leaning = `k.prism('a', 'm', [[0, 0], [0.125, 0], [0.125 + 1.2, 1.6], [1.2, 1.6]], [0, 0.05])`;
  assert.equal(weigh(`[${leaning}], { m: ${member} }`), 8);
  // A turned piece has no length to run along.
  assert.throws(
    () => weigh(`[k.turned('a', 'm', 'x', k.disc(0.1, 0, 1), [0, 0, 0])], { m: ${member} }`),
    /a is turned, which has no length/,
  );
});

test('a sheet’s rim weighs the edge round its broad face, and what a piece carries its own kg', () => {
  // A 1 m by 2 m pane: 6 m of edge at 0.5 kg/m, on 18.8 kg of sheet.
  assert.equal(weigh(`[k.box('a', 'p', [0, 0, 0], [1, 0.1, 2])], { p: ${steel} + { edgeKgPerM: 0.5 } }`), 21.8);
  // A 1 kg/m³ box of 0.01 m³ carrying 2.5 kg of parts inside it.
  assert.equal(weigh(`[k.box('a', 's', [0, 0, 0], [0.1, 0.1, 1])], { s: { kgPerM3: 1, itemsKg: 2.5 } }`), 2.5);
  assert.throws(
    () => weigh(`[k.turned('a', 'p', 'x', k.disc(0.1, 0, 1), [0, 0, 0])], { p: { edgeKgPerM: 1 } }`),
    /a is turned, which has no length/,
  );
});

test('a piece named apart weighs by its own material, and a slot with none is refused', () => {
  const pieces = `[k.box('a', 'p', [0, 0, 0], [1, 0.1, 1]), k.box('b', 'p', [0, 0, 1], [1, 0.1, 2])]`;
  assert.equal(weigh(`${pieces}, { p: ${steel} }, { b: { kgPerM2: 3.24 } }`), 12.7);
  assert.throws(() => weigh(`${pieces}, { q: ${steel} }`), /a draws p, which has no material/);
  assert.throws(() => weigh(`${pieces}, { p: ${steel} }, { c: ${steel} }`), /byPiece names a piece not drawn/);
});

test('each piece weighs its share of the rounded total, scaled alike so their centre stays put', () => {
  // 0.942 and 0.324 kg round to a 1.3 kg total; each is scaled by 1.3 / 1.266.
  const pieces = `[k.box('a', 'p', [0, 0, 0], [0.1, 0.01, 1]), k.box('b', 'p', [0, 0, 1], [0.1, 0.01, 2])]`;
  const weighed = kit(`k.weigh(${pieces}, { p: ${steel} }, { b: { kgPerM2: 3.24 } })`);
  assert.equal(weighed.massKg, 1.3);
  const { a, b } = weighed.pieceMassKg;
  assert.ok(Math.abs(a + b - 1.3) < 1e-12);
  assert.ok(Math.abs(a / b - 0.942 / 0.324) < 1e-9);
  assert.throws(
    () => kit(`k.weigh([k.box('a', 'p', [0, 0, 0], [1, 1, 1])], { p: { kgPerM3: 0 } })`),
    /a piece weighs nothing: a/,
  );
  // A part too light to show at a tenth of a kilogram, and no part at all, are refused.
  assert.throws(
    () => kit(`k.weigh([k.box('a', 'p', [0, 0, 0], [0.1, 0.1, 0.1])], { p: { kgPerM3: 10 } })`),
    /the part of a weighs 0.01\d* kg, which rounds to nothing/,
  );
  assert.throws(() => kit(`k.weigh([], {})`), /weigh is given no pieces/);
});

test('a compound weighed from its pieces carries exactly the masses weigh gives them', () => {
  // Two unequal pieces, 9.42 and 3.24 kg.
  const pieces = `[k.box('a', 'p', [0, 0, 0], [1, 0.1, 1]), k.box('b', 'p', [0, 0, 1], [1, 0.1, 2])]`;
  const weighed = `k.weigh(${pieces}, { p: ${steel} }, { b: { kgPerM2: 3.24 } })`;
  const row = kit(`k.compound('x', ${weighed}, ${pieces}, { p: 'steel-grey' })`);
  assert.equal(row.parts[0].massKg, 12.7);
  assert.deepEqual(row.parts[0].pieceMassKg, kit(`${weighed}.pieceMassKg`));
  // A figure carries no piece masses.
  assert.equal(kit(`k.compound('x', 12.7, ${pieces}, { p: 'steel-grey' })`).parts[0].pieceMassKg, undefined);
  assert.throws(
    () => kit(`k.compound('x', ${weighed}, [k.box('a', 'p', [0, 0, 0], [1, 0.1, 1])], { p: 'steel-grey' })`),
    /x is weighed by other pieces than it draws/,
  );
  // Pieces drawn on both sides are weighed by the ids they are drawn under.
  const sides = `k.bothSides([k.box('a', 'p', [0, 0, 0.1], [1, 0.1, 1])])`;
  const sided = kit(`k.compound('x', k.weigh(${sides}, { p: ${steel} }), ${sides}, { p: 'steel-grey' })`);
  assert.deepEqual(Object.keys(sided.parts[0].pieceMassKg).sort(), ['a_far', 'a_near']);
  assert.equal(sided.parts[0].pieceMassKg.a_near, sided.parts[0].pieceMassKg.a_far);
});

test('ballast adds to a weighed part, spread over its pieces so its centre holds', () => {
  // Two unequal pieces, 9.42 and 3.24 kg, carrying 7.3 kg of ballast between them.
  const pieces = `[k.box('a', 'p', [0, 0, 0], [1, 0.1, 1]), k.box('b', 'p', [0, 0, 1], [1, 0.1, 2])]`;
  const row = `k.compound('x', k.weigh(${pieces}, { p: ${steel} }, { b: { kgPerM2: 3.24 } }), ${pieces}, { p: 'steel-grey' })`;
  const decision = `'D-0000000000000000'`;
  /**
   * @type {{ parts: { massKg: number; pieceMassKg: { a: number; b: number }; ballast?: object }[] }[]}
   */
  const rows = kit(`[${row}, k.ballasted(${row}, 7.3, ${decision})]`);
  const [own, ballasted] = rows.map(({ parts }) => parts[0]);
  if (!own || !ballasted) throw new Error('the kit gave no parts');
  assert.equal(ballasted.massKg, 20);
  // What the part weighs on its own, the ballast and the ruling that allows it stay beside the total.
  assert.deepEqual(ballasted.ballast, { kg: 7.3, weighedKg: 12.7, decision: 'D-0000000000000000' });
  assert.equal(own.ballast, undefined);
  const pieceKg = Object.values(ballasted.pieceMassKg);
  assert.ok(Math.abs(pieceKg.reduce((sum, kg) => sum + kg, 0) - 20) < 1e-9);
  assert.ok(Math.abs(ballasted.pieceMassKg.a / ballasted.pieceMassKg.b - own.pieceMassKg.a / own.pieceMassKg.b) < 1e-9);
  // A part given as a figure has no pieces to spread ballast over.
  assert.throws(
    () => kit(`k.ballasted(k.compound('x', 12.7, ${pieces}, { p: 'steel-grey' }), 7.3, ${decision})`),
    /x is not one part weighed by its pieces/,
  );
  // Ballast is a positive mass, and only an owner's ruling allows it.
  for (const kg of ['-1', '0', `'7.3'`]) {
    assert.throws(() => kit(`k.ballasted(${row}, ${kg}, ${decision})`), /which is not a positive mass/, kg);
  }
  for (const named of [`''`, 'null']) {
    assert.throws(() => kit(`k.ballasted(${row}, 7.3, ${named})`), /names no decision ruling it/, named);
  }
});

const tank = `local f = import 'models/vehicles/fluids.libsonnet';
  local part = { pieces: [k.box('b', 'p', [0, 0, 1], [1, 0.1, 3]), k.box('a', 'p', [0, 0, 0], [1, 0.1, 1])],
    finish: { p: 'steel-grey' } };
  local holder(ids) = f.holder('tank', part, ids, [0, 0, 0], 0.5);
  local fuel(ids) = f.liquid('fuel', 'Fuel', 1000, [holder(ids)]);`;

test('a liquid holder selects pieces in drawing order and refuses any missing piece', () => {
  assert.deepEqual(kit(`${tank} [p.id for p in holder(['a']).pieces]`), ['a']);
  assert.deepEqual(kit(`${tank} [p.id for p in holder(['a', 'b']).pieces]`), ['b', 'a']);
  for (const ids of [`['a', 'typo']`, `['typo']`]) {
    assert.throws(() => kit(`${tank} holder(${ids}).pieces`), /liquid holder tank has no piece typo/);
    assert.throws(() => kit(`${tank} fuel(${ids})`), /liquid holder tank has no piece typo/);
  }
});

test('a liquid carries each filled piece under its holder-named id, by its volume, level and share', () => {
  // Pieces of 0.1 and 0.2 m³ half full of a liquid of 1000 kg/m³: 50 and 100 kg.
  const row = kit(`${tank} fuel(['a', 'b'])`);
  const { tank_a, tank_b, ...others } = row.parts[0].pieceMassKg;
  assert.deepEqual(others, {});
  assert.equal(row.parts[0].massKg, 150);
  assert.ok(Math.abs(tank_a - 50) < 1e-9 && Math.abs(tank_b - 100) < 1e-9);
});

test('a fused part weighs every fitting of an accessory by its drawing’s own slots and pieces', () => {
  // A 10 kg core and one accessory fitted twice: its 1 kg arm by its slot, its pin by its own 2 kg.
  const parts = `local a = import 'models/vehicles/assembly.libsonnet';
    local core = { pieces: [k.box('body', 'c', [0, 0, 0], [1, 1, 1])], finish: { c: 'steel-grey' } };
    local drawn = { pieces: [k.box('arm', 's', [0, 0, 0], [0.1, 0.1, 0.1]), k.box('pin', 's', [0, 0.1, 0], [0.1, 0.2, 0.1])],
      finish: { s: 'steel-grey' } };
    local fittings = [{ site: site, id: 'arm', massKg: 1, drawn: drawn, at: [0, 1, 0] } for site in ['left', 'right']];
    local weighed(byPiece) = a.weigh(core, fittings, { c: { kgPerM3: 10 }, s: { kgPerM3: 1000 } }, byPiece);`;
  const weighed = kit(`${parts} weighed({ pin: { kgPerM3: 2000 } })`);
  assert.equal(weighed.massKg, 16);
  const kg = Object.fromEntries(
    Object.entries(weighed.pieceMassKg).map(([id, mass]) => [id, Math.round(mass * 1e9) / 1e9]),
  );
  assert.deepEqual(kg, { body: 10, left_arm: 1, left_pin: 2, right_arm: 1, right_pin: 2 });
  assert.throws(() => kit(`${parts} weighed({ bolt: { kgPerM3: 2000 } })`), /byPiece names a piece not drawn/);
});

test('a fused part refuses a weighed piece that the core and an accessory, or two accessories, both draw', () => {
  const parts = `local a = import 'models/vehicles/assembly.libsonnet';
    local box(id, slot) = k.box(id, slot, [0, 0, 0], [0.1, 0.1, 0.1]);
    local core = { pieces: [box('body', 'c'), box('pin', 'c')], finish: { c: 'steel-grey' } };
    local accessory(id, pieces) = { site: id, id: id, massKg: 1, drawn: { pieces: pieces, finish: { s: 'steel-grey' } }, at: [0, 1, 0] };
    local fittings = [accessory('arm', [box('pin', 's'), box('cap', 's')]), accessory('lid', [box('cap', 's')])];
    local weighed(byPiece) = a.weigh(core, fittings, { c: { kgPerM3: 10 }, s: { kgPerM3: 1000 } }, byPiece);`;
  for (const name of ['pin', 'cap']) {
    assert.throws(() => kit(`${parts} weighed({ ${name}: { kgPerM3: 2000 } })`), /drawn by two parts/);
  }
});
