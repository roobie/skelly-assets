// @ts-check
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { dollDressings } from '../dress.mjs';
import { readDressing } from '../dressingFiles.mjs';
import { probeGarment } from '../garmentProbe.mjs';
import { keyedTask, restPokeReport, restPokeResults } from '../restPoke.mjs';
import { partGlb } from './boxes.mjs';
import { assertHermetic } from './hermetic.mjs';

/** @import { Allowances, ModelFiles } from '../restPoke.mjs' */
/** @import { PointBounds } from './boxes.mjs' */

// A doll of one torso on a one-bone rig, wearing a vest narrower than the torso across x, so each side of the torso
// stands out of the vest it passes beneath by the difference. A second, toy doll of the same shape wears it too,
// since a garment is fitted to every doll.
/** @type {PointBounds} */
const TORSO = [
  [-0.1, 0, -0.1],
  [0.1, 0.5, 0.1],
];
const SIDE = 0.02;
/** @type {PointBounds} */
const VEST = [
  [-0.1 + SIDE, 0.1, -0.12],
  [0.1 - SIDE, 0.4, 0.12],
];
const rig = {
  id: 'fixture',
  revision: 1,
  root: 'spine',
  reference: 'left',
  bones: {
    spine: {
      model: 'bust',
      nodeRotation: [0, 0, 0, 1],
      part: 'torso',
      parent: null,
      pivot: 'origin',
      along: [0, 1, 0],
      limits: { flex: [0, 0], twist: [0, 0], abduct: [0, 0] },
    },
  },
};
const root = mkdtempSync(join(tmpdir(), 'rest-poke-'));
after(() => rmSync(root, { recursive: true, force: true }));
mkdirSync(join(root, 'models'), { recursive: true });
const dressing = {
  dolls: {
    player: {
      bust: 'bust',
      limbs: [],
      sides: ['right', 'left'],
      mirrored: 'left',
      slots: { body: { slot: 'torso', part: 'torso' } },
      regions: {},
      places: [],
      rig,
    },
    toy: {
      bust: 'toybust',
      limbs: [],
      sides: ['right', 'left'],
      mirrored: 'left',
      slots: { body: { slot: 'torso', part: 'torso' } },
      regions: {},
      places: [],
      rig,
    },
  },
  piece: 'body',
};
writeFileSync(join(root, 'models/dressing.libsonnet'), JSON.stringify(dressing));
const files = {
  bust: { glb: partGlb('torso', TORSO), entry: { anchors: {} } },
  toybust: { glb: partGlb('torso', TORSO), entry: { anchors: {} } },
  vest_worn: { glb: partGlb('torso', VEST), entry: {} },
};
/** @type {Map<string, ModelFiles>} */
const fileMap = new Map(Object.entries(files));
/** @param {string} id */
const fileOf = (id) => {
  const found = fileMap.get(id);
  assert.ok(found, `${id} is not a fixture model`);
  return found;
};
const generated = {
  models: [{ id: 'bust' }, { id: 'toybust' }, { id: 'vest_worn', tags: { fit: ['worn'] } }],
  modelOf: async (/** @type {string} */ id) => fileOf(id),
};
const cache = join(root, 'cache');
const probed = await restPokeResults(generated, { root, cache, workers: 1 });
const { player: onPlayer, toy: onToy } = probed.results;
assert.ok(onPlayer && onToy, 'the vest is probed on both dolls');
const vestOnPlayer = onPlayer.vest;
assert.ok(vestOnPlayer, 'the vest is probed on the player');
const [player] = dollDressings(readDressing(root));
assert.ok(player, 'the dressing has a doll');

test('the check finds the body poking out of the piece meant to cover it, by its depth', () => {
  const [poke, ...others] = vestOnPlayer.pokes;
  assert.ok(poke, 'the vest pokes');
  assert.deepEqual(others, []);
  assert.equal(`${poke.bone} out of ${poke.piece}`, 'spine out of vest_worn');
  assert.ok(Math.abs(poke.depth - SIDE) < 1e-6, `pokes by ${poke.depth} m, not ${SIDE} m`);
});

test('a garment keeps what probeGarment returns for it', () => {
  const direct = probeGarment({
    garment: 'vest',
    dressing: player,
    doll: { bust: { glb: files.bust.glb, anchors: {} } },
    pieces: [{ id: 'vest_worn', tags: { fit: ['worn'] }, glb: files.vest_worn.glb }],
  });
  assert.deepEqual(vestOnPlayer, direct);
});

// A probe is keyed by its task as JSON with the GLBs as digests, so the key holds all of what the worker is posted: the
// task must come back from JSON as the task it was, but for the bytes.
test('the task a probe is keyed by holds all of what the worker is posted', () => {
  const task = {
    garment: 'vest',
    dressing: player,
    doll: { bust: { glb: files.bust.glb, anchors: {} } },
    pieces: [{ id: 'vest_worn', tags: { fit: ['worn'] }, glb: files.vest_worn.glb }],
  };
  /**
   * @param {unknown} value
   * @returns {unknown}
   */
  const digested = (value) =>
    value instanceof Uint8Array
      ? createHash('sha256').update(value).digest('hex')
      : Array.isArray(value)
        ? value.map(digested)
        : value !== null && typeof value === 'object'
          ? Object.fromEntries(Object.entries(value).map(([name, inner]) => [name, digested(inner)]))
          : value;
  assert.deepEqual(JSON.parse(keyedTask(task)), digested(structuredClone(task)));
});

test('a probe returns the same from the files its key lists alone', async () => {
  await assertHermetic('garmentProbe.mjs', 'probeGarment', {
    garment: 'vest',
    dressing: player,
    doll: { bust: { glb: files.bust.glb, anchors: {} } },
    pieces: [{ id: 'vest_worn', tags: { fit: ['worn'] }, glb: files.vest_worn.glb }],
  });
});

test('a garment is probed on every doll', () => {
  assert.deepEqual(Object.keys(probed.results), ['player', 'toy']);
  assert.deepEqual(Object.keys(onPlayer), ['vest']);
  assert.deepEqual(onToy, onPlayer);
});

test('a garment whose inputs are unchanged is not probed again', async () => {
  assert.equal(probed.probed, 2);
  const again = await restPokeResults(generated, { root, cache, workers: 1 });
  assert.deepEqual(
    { reused: again.reused, probed: again.probed, results: again.results },
    { reused: 2, probed: 0, results: probed.results },
  );
});

// Content writes a cap as the depth rounded up to the millimetre.
/** @param {number} depth */
const allowance = (depth) => ({ doll: 'player', garment: 'vest', bone: 'spine', piece: 'vest_worn', depth });
/** @param {number} depth */
const entry = (depth) => ({ ...allowance(depth), why: 'fixture' });
/**
 * @param {number} depth
 * @param {string} note
 */
const unjudgedEntry = (depth, note) => ({ ...allowance(depth), note });
/** @type {Allowances} */
const none = { pokes: [], unjudged: [] };
// The entries for the doll's poke on each doll.
/**
 * @template {object} Entry
 * @param {Entry} own
 */
const onBoth = (own) => ['player', 'toy'].map((doll) => ({ ...own, doll }));

test('a poke fails unless an entry allows it to its depth', () => {
  assert.match(
    restPokeReport(probed.results, none).problems.join('\n'),
    /vest on player: the doll's spine pokes out of vest_worn at rest by 20\.0 mm\nvest on toy: /,
  );
  assert.match(
    restPokeReport(probed.results, { ...none, pokes: onBoth(entry(0.015)) }).problems.join('\n'),
    /more than the 15\.0 mm allowed/,
  );
  assert.deepEqual(restPokeReport(probed.results, { ...none, pokes: onBoth(entry(0.021)) }), {
    problems: [],
    notes: [],
  });
});

test('an unjudged poke passes and is said on every run', () => {
  const { problems, notes } = restPokeReport(probed.results, {
    ...none,
    unjudged: onBoth(unjudgedEntry(0.021, 'awaiting a refit')),
  });
  assert.deepEqual(problems, []);
  assert.match(
    notes.join('\n'),
    /spine pokes out of vest_worn at rest by 20\.0 mm and is not judged: awaiting a refit/,
  );
});

test('an entry that is stale, doubled or capped loose fails', () => {
  /** @param {Partial<Allowances>} allowances */
  const problems = (allowances) => restPokeReport(probed.results, { ...none, ...allowances }).problems.join('\n');
  assert.match(
    problems({ pokes: [...onBoth(entry(0.021)), { ...entry(0.01), bone: 'neck' }] }),
    /neck out of vest_worn is stale/,
  );
  assert.match(problems({ pokes: onBoth(entry(0.021)), unjudged: [unjudgedEntry(0.021, 'twice')] }), /listed twice/);
  assert.match(problems({ pokes: onBoth(entry(0.025)) }), /capped at 25\.0 mm, far above the 20\.0 mm it measures/);
});

test('an entry is judged against the doll it names', () => {
  const { problems } = restPokeReport(probed.results, { ...none, pokes: [entry(0.021)] });
  assert.deepEqual(problems, ["vest on toy: the doll's spine pokes out of vest_worn at rest by 20.0 mm"]);
});

test('a piece that declares it covers body it does not enclose fails, whatever the entries allow', async () => {
  const declaring = {
    ...generated,
    modelOf: async (/** @type {string} */ id) =>
      id === 'vest_worn' ? { ...files.vest_worn, entry: { covers: ['torso'] } } : fileOf(id),
  };
  const { results } = await restPokeResults(declaring, { root, workers: 1 });
  assert.deepEqual(vestOnPlayer.gaps, []);
  assert.match(
    restPokeReport(results, { ...none, pokes: onBoth(entry(0.021)) }).problems.join('\n'),
    /^vest on player: vest_worn \(\w+\) covers torso but would hide body it does not enclose: \d+ samples show/,
  );
});
