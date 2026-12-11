import assert from 'node:assert/strict';
import test from 'node:test';
import { evaluateJsonnet } from '../jsonnet/index.mjs';

/** @param {string} expression the kit as `k`, evaluated */
const kit = (expression) =>
  JSON.parse(evaluateJsonnet(`local k = import 'models/vehicles/kit.libsonnet'; ${expression}`));
const steel = '{ kgPerM2: 9.42 }';

test('a sheet weighs its broad face, however its pieces split it', () => {
  // A 1 m by 2 m panel drawn 0.1 m thick, as one box, as two boxes, and as a z prism and an x prism of its section.
  const whole = kit(`k.weigh([k.box('a', 'p', [0, 0, 0], [1, 0.1, 2])], { p: ${steel} })`);
  const halves = kit(
    `k.weigh([k.box('a', 'p', [0, 0, 0], [1, 0.1, 1]), k.box('b', 'p', [0, 0, 1], [1, 0.1, 2])], { p: ${steel} })`,
  );
  const zPrism = kit(`k.weigh([k.prism('a', 'p', [[0, 0], [1, 0], [1, 0.1], [0, 0.1]], [0, 2])], { p: ${steel} })`);
  const xPrism = kit(`k.weigh([k.xPrism('a', 'p', [[0, 0], [0.1, 0], [0.1, 2], [0, 2]], [0, 1])], { p: ${steel} })`);
  assert.equal(whole, 18.8);
  assert.deepEqual([halves, zPrism, xPrism], [whole, whole, whole]);
});

test('a solid weighs its volume by its density and fill', () => {
  assert.equal(kit(`k.weigh([k.box('a', 's', [0, 0, 0], [0.1, 0.2, 0.5])], { s: { kgPerM3: 7200 * 0.3 } })`), 21.6);
  // A rod 0.04 m in radius and 1 m long, its volume swept about its axis.
  assert.equal(kit(`k.weigh([k.turned('a', 's', 'x', k.disc(0.04, 0, 1))], { s: { kgPerM3: 1000 } })`), 5);
});

test('a piece named apart weighs by its own material, and a slot with none is refused', () => {
  const pieces = `[k.box('a', 'p', [0, 0, 0], [1, 0.1, 1]), k.box('b', 'p', [0, 0, 1], [1, 0.1, 2])]`;
  assert.equal(kit(`k.weigh(${pieces}, { p: ${steel} }, { b: { kgPerM2: 3.24 } })`), 12.7);
  assert.throws(() => kit(`k.weigh(${pieces}, { q: ${steel} })`), /a draws p, which has no material/);
  assert.throws(() => kit(`k.weigh(${pieces}, { p: ${steel} }, { c: ${steel} })`), /byPiece names a piece not drawn/);
});
