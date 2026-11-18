import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { coversProblems, readDressing } from '../dress.mjs';
import { evaluateJsonnet } from '../jsonnet/index.mjs';
import { installJsonnetSources } from '../sources.mjs';

const repo = resolve(import.meta.dirname, '../..');

test('a covers name is the part its piece is drawn on or a region the dressing cuts that part into', () => {
  const dressing = { piece: 'chest', slots: { cuff: { part: 'sleeve' } }, regions: { chest: ['belly'] } };
  const problems = coversProblems(
    [
      { id: 'coat_worn', covers: ['belly'] },
      { id: 'coat_worn_cuff', covers: ['sleeve'] },
      { id: 'vest_worn', covers: ['chest', 'sleeve'] },
      { id: 'mitt_worn_cuff', covers: ['belly'] },
      { id: 'coat_worn_tail', covers: ['tail'] },
      { id: 'coat', covers: ['chest'] },
      { id: 'scarf_worn' },
    ],
    dressing,
  );
  assert.equal(problems.length, 4);
  assert.match(problems[0], /vest_worn covers sleeve/);
  assert.match(problems[1], /mitt_worn_cuff covers belly/);
  assert.match(problems[2], /segment tail/);
  assert.match(problems[3], /coat declares .* no worn piece/);
});

// The authored items, which carry what each worn shell covers into its export.
await installJsonnetSources();
const { items } = JSON.parse(readFileSync(resolve(repo, 'tools/packages/thing-authoring-tool/items.json'), 'utf8'));

test('every worn shell names in covers only its doll part or the regions the dressing cuts it into', () => {
  assert.ok(
    items.some(({ covers }) => covers),
    'no item declares what it covers, so nothing was checked',
  );
  assert.deepEqual(coversProblems(items, readDressing(repo)), []);
});

test("the combat boots' foot piece declares the sole below the ankle, which a consumer hides while they are worn", () => {
  assert.deepEqual(items.find(({ id }) => id === 'combat_boots_worn_foot')?.covers, ['sole']);
});

// The fitted garments' Deadvox entries beside their worn rows, from the templates that author both.
const fitted = JSON.parse(
  evaluateJsonnet(
    `[{ rows: t.rows, figureModels: t.figureModels } for t in std.objectValues(import 'models/catalogue/worn.libsonnet')]`,
  ),
);

test('a game figure entry hides only what its worn shell encloses', () => {
  const hiddenBeyondCover = fitted.flatMap(({ rows, figureModels }) =>
    figureModels.flatMap(({ model, frame, covers }) => {
      const encloses = rows.find(({ id }) => id === model)?.covers ?? [];
      return covers.filter((name) => !encloses.includes(name)).map((name) => `${model} on ${frame} hides ${name}`);
    }),
  );
  assert.ok(
    fitted.some(({ figureModels }) => figureModels.length > 0),
    'no template wrote figure entries, so nothing was checked',
  );
  assert.deepEqual(hiddenBeyondCover, []);
});
