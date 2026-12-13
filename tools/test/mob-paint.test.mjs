import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { readMobRows } from '../layout.mjs';
import { installJsonnetSources } from '../sources.mjs';

await installJsonnetSources();
const { templateFor } = await import('../mobTemplates.mjs');

/** @param {(root: string, sheet: Record<string, unknown>) => void} check */
function withSheet(check) {
  const root = mkdtempSync(join(tmpdir(), 'mob-paint-'));
  const sheet = JSON.parse(readFileSync(new URL('../../models/mobs.json', import.meta.url), 'utf8'));
  mkdirSync(join(root, 'models'));
  try {
    check(root, sheet);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

test('paint is a named content map, independent of the row template; absence stays unopted', () => {
  withSheet((root, sheet) => {
    const shared = { areas: { skin: 'skin', hair: 'hair' } };
    const own = { areas: { beard: 'hair' } };
    const base = { template: 'humanoid', seed: 1, pack: 'fixture' };
    sheet.paint = { shared, own };
    sheet.mobs = [
      { ...base, id: 'plain' },
      { ...base, id: 'shared', paint: 'shared' },
      { ...base, id: 'own', paint: 'own' },
    ];
    writeFileSync(join(root, 'models/mobs.json'), JSON.stringify(sheet));
    const [plain, mapped, local] = readMobRows(root);
    assert(plain && mapped && local);
    assert(!Object.hasOwn(plain, 'paint'));
    assert.deepEqual(mapped.paint, shared);
    assert.deepEqual(local.paint, own);
    templateFor(mapped);
    templateFor(local);
  });
});

test('an unlisted paint area is refused by name, row and material', () => {
  const [row] = readMobRows();
  assert(row);
  assert.throws(
    () => templateFor({ ...row, id: 'synthetic-row', paint: { areas: { syntheticMaterial: 'not-an-area' } } }),
    /synthetic-row material syntheticMaterial names unlisted paint area not-an-area/,
  );
});

test('a row bakes its clothes only when it says so', () => {
  const [row] = readMobRows();
  assert(row);
  const { baked_clothes: _own, ...ordinary } = row;
  assert.equal(templateFor({ ...ordinary, id: 'dressed-by-the-game' }).bakedClothes, undefined);
  assert.equal(templateFor({ ...ordinary, id: 'authored-clothes', baked_clothes: true }).bakedClothes, true);
});

test('a row of a body that has no clothes to bake refuses baked_clothes by its id', () => {
  const [row] = readMobRows();
  assert(row);
  assert.throws(
    () => templateFor({ ...row, id: 'clothed-acid', template: 'acid', baked_clothes: true }),
    /clothed-acid sets baked_clothes on a acid body/,
  );
});

test('no paint map of the sheet names underwear, which is the bare body and not a surface a game paints', () => {
  const sheet = JSON.parse(readFileSync(new URL('../../models/mobs.json', import.meta.url), 'utf8'));
  for (const [name, { areas }] of Object.entries(sheet.paint))
    assert(!Object.hasOwn(areas, 'underwear'), `paint map ${name}`);
});

test('gore and the cut material are refused by row and material at the shared body/part boundary', async () => {
  const { CUT_MATERIAL } = await import('../severedPartBake.mjs');
  withSheet((root, sheet) => {
    for (const material of ['gore', CUT_MATERIAL]) {
      sheet.paint = { hostile: { areas: { [material]: 'skin' } } };
      sheet.mobs = [{ id: 'synthetic-row', template: 'humanoid', seed: 1, pack: 'fixture', paint: 'hostile' }];
      writeFileSync(join(root, 'models/mobs.json'), JSON.stringify(sheet));
      const [row] = readMobRows(root);
      assert(row);
      assert.throws(
        () => templateFor(row),
        (error) => error instanceof Error && error.message.includes(`synthetic-row material ${material}`),
      );
    }
  });
});

test('missing names, old opt-in shapes and malformed named maps fail at the content boundary', () => {
  withSheet((root, sheet) => {
    const base = { id: 'synthetic', template: 'humanoid', seed: 1, pack: 'fixture' };
    for (const paint of [undefined, {}, { other: { areas: {} } }]) {
      sheet.paint = paint;
      sheet.mobs = [{ ...base, paint: 'missing' }];
      writeFileSync(join(root, 'models/mobs.json'), JSON.stringify(sheet));
      assert.throws(() => readMobRows(root), /synthetic names missing paint map missing/);
    }
    for (const paint of [true, false, null, {}, { areas: { skin: 'skin' } }]) {
      sheet.mobs = [{ ...base, paint }];
      writeFileSync(join(root, 'models/mobs.json'), JSON.stringify(sheet));
      assert.throws(() => readMobRows(root), /synthetic needs a paint map name/);
    }
    for (const map of [false, null, {}, { areas: [] }, { areas: { skin: 1 } }]) {
      sheet.paint = { malformed: map };
      sheet.mobs = [{ ...base, paint: 'malformed' }];
      writeFileSync(join(root, 'models/mobs.json'), JSON.stringify(sheet));
      assert.throws(() => readMobRows(root), /synthetic needs a paint\.areas map/);
    }
  });
});
