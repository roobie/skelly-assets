import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { after, before, test } from 'node:test';
import { modelMeshes } from '../dress.mjs';
import { entryFindings, readMeets } from '../head-fit.mjs';
import { evaluateJsonnetAsync, REPOSITORY_ROOT } from '../jsonnet/index.mjs';
import { loadCatalogue } from '../packages/thing-authoring-tool/src/catalogue.ts';
import { exportItem } from '../packages/thing-authoring-tool/src/exports.ts';

// The jsonnet module's root is the tools folder, which it searches beside the folder above it.
const REPOSITORY = resolve(REPOSITORY_ROOT, '..');
const BUST = 'models/measures/bust.libsonnet';
/** @typedef {{ id: string; voxelGrain: number }} Row A catalogue row, as the jsonnet gives it. */
// The rows that draw the player bust and each kit's head piece that models/head-meets.libsonnet names, so a compile can
// read them over other measures.
const ROWS = `local meets = import 'models/head-meets.libsonnet';
{
  settings: import 'models/item-settings.libsonnet',
  rows: [r for r in (import 'models/catalogue/sets/avatar.libsonnet') if r.id == 'player_bust']
    + [r for kit in std.objectValues(import 'models/kits/index.libsonnet') for r in kit if std.objectHas(meets, r.id)],
}`;

/** @type {string} */
let scratch;
before(() => {
  scratch = mkdtempSync(join(tmpdir(), 'helmet-follow-'));
});
after(() => rmSync(scratch, { recursive: true, force: true }));

// The bust and the helmets as built over the bust's measures with the head drawn `headHeight` tall and `headDepth` deep:
// each exported in-process.
/**
 * @param {number} headHeight
 * @param {number} headDepth
 */
async function builtOver(headHeight, headDepth) {
  const overlay = join(scratch, `${headHeight}-${headDepth}`);
  mkdirSync(join(overlay, 'models/measures'), { recursive: true });
  writeFileSync(
    join(overlay, BUST),
    `(import '${join(REPOSITORY, BUST)}') + { headHeight: ${headHeight}, headDepth: ${headDepth} }`,
  );
  /** @type {{ settings: Record<string, unknown>; rows: Row[] }} */
  const { settings, rows } = JSON.parse(await evaluateJsonnetAsync(ROWS, REPOSITORY_ROOT, { overlay }));
  /** @param {Row} row */
  const built = (row) => {
    const {
      items: [item],
      ...loaded
    } = loadCatalogue({ ...settings, items: [row] });
    assert.ok(item, `${row.id} is not in the catalogue loaded from its row`);
    const exported = exportItem(
      item,
      loaded,
      { id: row.id, file: `assets/models/${row.id}.glb` },
      { voxelGrain: row.voxelGrain },
    );
    const brow = exported.modelEntry.anchors?.brow;
    assert.ok(brow, `${row.id} exports no brow anchor`);
    return { glb: Buffer.from(exported.glb), brow };
  };
  const [bust, ...pieces] = rows;
  assert.ok(bust?.id === 'player_bust', 'the rows do not start with the player bust');
  return { bust: built(bust), pieces: pieces.map((row) => ({ id: row.id, ...built(row) })) };
}

// A kit's head piece is drawn to hold the head, so a smaller or larger head than the bust's still meets each as its
// entry says.
/** @type {[headHeight: number, headDepth: number][]} */
const HEADS = [
  [0.235, 0.2],
  [0.3, 0.24],
];
for (const [headHeight, headDepth] of HEADS) {
  test(`every kit's head piece meets a head ${headHeight} tall and ${headDepth} deep`, async () => {
    const { bust, pieces } = await builtOver(headHeight, headDepth);
    const head = modelMeshes(bust.glb).find(({ part }) => part === 'head');
    assert.ok(head, 'the built player bust has no head part');
    assert.ok(pieces.length > 0, 'no kit draws a head piece that models/head-meets.libsonnet names');
    const entries = readMeets(REPOSITORY_ROOT);
    const findings = pieces.flatMap(({ id, glb, brow }) => {
      const entry = entries[id];
      assert.ok(entry, `${id} is drawn, but models/head-meets.libsonnet does not name it`);
      return entryFindings({
        head,
        headBrow: bust.brow,
        meshes: modelMeshes(glb),
        slotMeshes: (slot) => modelMeshes(glb, (_part, _piece, own) => own === slot),
        brow,
        entry,
        model: id,
      });
    });
    assert.deepEqual(findings, []);
  });
}
