// @ts-check
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { wieldClassProblems } from '../wieldClasses.mjs';
import { readWields } from '../wields.mjs';

const wields = Object.entries(readWields().classes);
// A class that holds nothing has no weapon to be held in it.
const classes = wields.flatMap(([name, { weapon }]) => (weapon ? [name] : []));
const unarmed = wields.flatMap(([name, { weapon }]) => (weapon ? [] : [name]));

/** @param {object} sidecar the sidecar of a model `weapon` */
const check = (sidecar) => {
  const out = mkdtempSync(join(tmpdir(), 'wield-classes-'));
  try {
    mkdirSync(join(out, 'fixture.a/things'), { recursive: true });
    writeFileSync(join(out, 'fixture.a/things/weapon.model.json'), JSON.stringify({ id: 'weapon', ...sidecar }));
    return wieldClassProblems({
      files: ['fixture.a/things/weapon.model.json', 'fixture.a/things/weapon.glb'],
      out,
      classes,
    });
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
};

const strike = { strike: [0, 0, 1] };

test('a melee weapon naming a class the wields bake is accepted', () => {
  for (const wield of classes) assert.deepEqual(check({ wield, anchors: strike }), []);
});

test('a melee weapon with no wield class is refused, naming the classes', () => {
  const [problem, ...rest] = check({ anchors: strike });
  assert.deepEqual(rest, []);
  assert.ok(problem, 'no problem reported');
  assert.match(problem, /weapon.*no wield class.*widegrip/);
});

test('a melee weapon naming an unknown wield class is refused', () => {
  const [problem, ...rest] = check({ wield: 'threehand', anchors: strike });
  assert.deepEqual(rest, []);
  assert.ok(problem, 'no problem reported');
  assert.match(problem, /weapon.*threehand.*not one the wields bake/);
});

test('a class that holds no weapon is refused, and is not offered', () => {
  assert.notDeepEqual(unarmed, [], 'the wields have no class without a weapon');
  for (const wield of unarmed) {
    const [problem, ...rest] = check({ wield, anchors: strike });
    assert.deepEqual(rest, []);
    assert.ok(problem, 'no problem reported');
    assert.match(problem, /not one the wields bake/);
    assert.deepEqual(problem.match(/\((.*)\)$/)?.[1]?.split(', '), classes);
  }
});

test('a model that is no melee weapon needs no class, and a gun is none', () => {
  assert.deepEqual(check({ anchors: { grip: [0, 0, 0] } }), []);
  assert.deepEqual(check({ gun: { action: 'semi' } }), []);
});
