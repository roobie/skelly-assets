/** @import { ToolItem } from '../packages/thing-authoring-tool/src/catalogue.ts' */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { safeParse } from 'valibot';
import { lookup } from '../../site/lookup.mjs';
import { buildManifest, manifestJson } from '../manifest.mjs';
import { ManifestSchema } from '../packages/thing-core/src/manifestSchema.ts';
import { readPlacements } from '../placements.mjs';
import { installJsonnetSources } from '../sources.mjs';

/** @typedef {{ extras?: Record<string, unknown> }} ExportedMaterial A glTF material as the finish library and an export write it. */

await installJsonnetSources();
const { finishLibrary, loadThingRecipe } = await import('../packages/thing-authoring-tool/src/exports.ts');
const { settings } = await import('../packages/thing-authoring-tool/src/settings.ts');

const repo = resolve(import.meta.dirname, '../..');
// The finishes as the manifest writes them.
/** @type {{ finishes: Record<string, ExportedMaterial> }} */
const manifest = JSON.parse(
  manifestJson(
    buildManifest({
      models: [],
      files: [],
      credit: () => ({ author: 'a', licence: 'l' }),
      finishes: finishLibrary(settings),
    }),
  ),
);
const { finishes: shipped } = manifest;
const named = [
  ...new Set(
    Object.values(readPlacements(repo)).flatMap(({ sites }) =>
      sites.flatMap(({ finish }) => Object.values(finish ?? {})),
    ),
  ),
];

/** @param {Uint8Array} bytes */
const glbJson = (bytes) => {
  const buffer = Buffer.from(bytes);
  /** @type {{ materials: ExportedMaterial[] }} */
  const json = JSON.parse(buffer.subarray(20, 20 + buffer.readUInt32LE(12)).toString());
  return json;
};

/**
 * @param {ExportedMaterial} material
 * @returns {material is ExportedMaterial & { extras: Record<string, unknown> }}
 */
const isPaintable = (material) => Boolean(material.extras?.paintable);

// One fixture surface that takes paint, finished in the given finish, exported as a catalogue part is.
/** @param {string} finish */
const paintedMaterials = (finish) => {
  /** @type {{ recipe: unknown; item: ToolItem }} */
  const fixture = JSON.parse(readFileSync(new URL('./fixtures/unknown-material.json', import.meta.url), 'utf8'));
  const item = {
    ...fixture.item,
    parts: fixture.item.parts.map((part) => {
      assert.ok(part.params?.pieces, `the fixture part ${part.id} draws pieces`);
      /** @type {{ slot: string }[]} */
      const pieces = JSON.parse(part.params.pieces);
      return {
        ...part,
        params: { pieces: JSON.stringify(pieces.map((piece) => ({ ...piece, slot: 'paint' }))) },
        finish: { paint: finish },
        paintable: ['paint'],
      };
    }),
  };
  const [row] = loadThingRecipe(fixture.recipe, { ...settings, items: [item] });
  assert.ok(row, 'the fixture recipe loads a row');
  return glbJson(row.generate().glb).materials.filter(isPaintable);
};

test('the manifest the finishes are written into holds to its schema', () => {
  const result = safeParse(ManifestSchema, manifest);
  assert.deepEqual(result.success ? [] : result.issues.map(({ message }) => message), []);
});

test('shipped finishes are area-independent', () => {
  assert.ok(Object.keys(shipped).length > 0);
  for (const [id, material] of Object.entries(shipped)) {
    assert.ok(material.extras, `${id} carries extras`);
    assert.ok(!Object.hasOwn(material.extras, 'paintable'), id);
  }
});

test('every finish a vehicle site names is in the shipped finish library', () => {
  assert.ok(named.length > 0, 'no site names a finish');
  assert.deepEqual(
    named.filter((finish) => !Object.hasOwn(shipped, finish)),
    [],
  );
});

// A consumer puts the shipped entry in place of a paintable material, so it must be what an export in that finish
// writes; the default material is skipped, so an exporter falling back to it cannot pass.
test('a shipped finish is the material an export painted in it carries', () => {
  const finish = named.find((id) => id !== settings.defaultMaterial);
  assert.ok(finish, 'every finish a site names is the default material');
  const materials = paintedMaterials(finish);
  assert.ok(materials.length > 0, 'the fixture exports no paintable material');
  for (const material of materials) {
    const { paintable, ...extras } = material.extras;
    assert.equal(paintable, 'paint');
    assert.deepEqual({ ...material, extras }, lookup(shipped, finish, 'shipped finish'));
  }
});
