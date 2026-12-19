import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { installJsonnetSources } from '../sources.mjs';
import { itemAt } from './itemAt.mjs';

/** @import { ToolItem } from '../packages/thing-authoring-tool/src/catalogue.ts' */
/** @typedef {{ id: string; kind: string; title?: string; source?: string; voxel?: { grain: number }; options?: { mass: string | undefined } }} FixtureRow A row of a recipe file, as far as these tests write one. */

await installJsonnetSources();
const catalogue = (await import('../packages/thing-authoring-tool/src/cli/content.ts')).readCatalogue();
// The gun tool's own exported rows, read as it wrote them.
/** @type {FixtureRow[]} */
const gunRows = JSON.parse(
  readFileSync(join(import.meta.dirname, '../packages/gun-authoring-tool/exports/deadvox.json'), 'utf8'),
);
export const inventoryItems = catalogue.items.filter((entry) => entry.exportMass === 'inventory-atom');

/**
 * The gun row of a kind, which the gun tool exports.
 * @param {string} kind
 */
export const gunRowOfKind = (kind) => {
  const row = gunRows.find((entry) => entry.kind === kind);
  if (row === undefined) throw new Error(`the gun tool exports no row of kind ${kind}`);
  return structuredClone(row);
};
// A gun row that reads no file, so it exports from any root, and an item row of the thing catalogue.
export const gunRow = () => ({ ...gunRowOfKind('part'), title: 'Fixture Gun Part' });
/**
 * A row exporting a catalogue item.
 * @param {string} id
 * @param {ToolItem} item
 * @returns {FixtureRow}
 */
export const itemRowOf = (id, item) => ({
  id,
  kind: 'item',
  title: 'Fixture Item',
  source: item.id,
  voxel: { grain: 0.01 },
  options: { mass: item.exportMass },
});
export const itemRow = () => itemRowOf(`${gunRow().id}_item`, itemAt(inventoryItems, 0));

/**
 * A scratch root under `parent` holding `rows` as the recipe file of `packId`, which the caller removes.
 * @param {string} packId
 * @param {readonly FixtureRow[]} rows
 * @param {string} [parent]
 */
export const recipeRoot = (packId, rows, parent = tmpdir()) => {
  const root = mkdtempSync(join(parent, 'build-recipes-'));
  mkdirSync(join(root, 'models/recipes'), { recursive: true });
  for (const extension of ['jsonnet', 'json'])
    writeFileSync(join(root, 'models/recipes', `${packId}.${extension}`), JSON.stringify(rows));
  return root;
};

/**
 * Runs `work` over a scratch root holding `rows` as the recipe file of `packId`, and a scratch output folder.
 * @param {string} packId
 * @param {readonly FixtureRow[]} rows
 * @param {(root: string, out: string) => Promise<void>} work
 */
export const withRoot = async (packId, rows, work) => {
  const root = recipeRoot(packId, rows);
  const out = mkdtempSync(join(tmpdir(), 'build-output-'));
  try {
    await work(root, out);
  } finally {
    rmSync(root, { recursive: true, force: true });
    rmSync(out, { recursive: true, force: true });
  }
};
