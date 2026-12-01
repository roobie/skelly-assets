// @ts-check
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

test('paint is explicit row content; a row can use the shared map or its own, independently of its template', () => {
  withSheet((root, sheet) => {
    const shared = { areas: { skin: 'skin', hair: 'hair' } };
    const own = { areas: { beard: 'hair' } };
    const base = { template: 'humanoid', seed: 1, pack: 'fixture' };
    sheet.paint = shared;
    sheet.mobs = [
      { ...base, id: 'plain' },
      { ...base, id: 'shared', paint: true },
      { ...base, id: 'own', paint: own },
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

test('gore and the cut material are refused by row and material at the shared body/part boundary', async () => {
  const { CUT_MATERIAL } = await import('../severedPartBake.mjs');
  const [row] = readMobRows();
  assert(row);
  for (const material of ['gore', CUT_MATERIAL])
    assert.throws(
      () => templateFor({ ...row, id: 'synthetic-row', paint: { areas: { [material]: 'skin' } } }),
      (error) => error instanceof Error && error.message.includes(`synthetic-row material ${material}`),
    );
});

test('missing shared maps and malformed row maps are refused at the content boundary', () => {
  withSheet((root, sheet) => {
    delete sheet.paint;
    const base = { id: 'synthetic', template: 'humanoid', seed: 1, pack: 'fixture' };
    sheet.mobs = [{ ...base, paint: true }];
    writeFileSync(join(root, 'models/mobs.json'), JSON.stringify(sheet));
    assert.throws(() => readMobRows(root), /synthetic opts into a missing paint map/);
    for (const paint of [false, null, {}, { areas: [] }, { areas: { skin: 1 } }]) {
      sheet.mobs = [{ ...base, paint }];
      writeFileSync(join(root, 'models/mobs.json'), JSON.stringify(sheet));
      assert.throws(() => readMobRows(root), /synthetic needs a paint\.areas map/);
    }
  });
});
