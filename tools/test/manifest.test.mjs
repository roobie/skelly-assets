import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { safeParse } from 'valibot';
import { schemaViolations } from '../check-built.mjs';
import { outputPath } from '../layout.mjs';
import { buildManifest, manifestFiles, manifestJson, mobManifest, readCredits, treeDifferences } from '../manifest.mjs';
import { SURFACE_CONTRACT } from '../packages/surfaces/src/contract.ts';
import { MANIFEST_FORMAT_VERSION } from '../packages/thing-core/src/manifestFormat.ts';
import { manifestJsonSchema } from '../packages/thing-core/src/manifestJsonSchema.ts';
import { ManifestSchema } from '../packages/thing-core/src/manifestSchema.ts';

/**
 * @param {string} text
 * @param {(root: string) => void} work
 */
const withReuse = (text, work) => {
  const root = mkdtempSync(join(tmpdir(), 'manifest-'));
  try {
    writeFileSync(join(root, 'REUSE.toml'), text);
    work(root);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
};

const REUSE = [
  'version = 1',
  '',
  '[[annotations]]',
  'path = ["built/**"]',
  'SPDX-FileCopyrightText = "Fixture Author"',
  'SPDX-License-Identifier = "fixture-licence-a"',
  '',
  '[[annotations]]',
  'path = ["built/fixture.b/**", "other/*.txt"]',
  'SPDX-FileCopyrightText = "Other Author"',
  'SPDX-License-Identifier = "fixture-licence-b"',
  '',
].join('\n');

test('credits come from REUSE.toml: the last annotation whose path matches names the author and licence', () => {
  withReuse(REUSE, (root) => {
    const credit = readCredits(root);
    assert.deepEqual(credit('built/fixture.a/assets/models/x.glb'), {
      author: 'Fixture Author',
      licence: 'fixture-licence-a',
    });
    assert.deepEqual(credit('built/fixture.b/assets/models/x.glb'), {
      author: 'Other Author',
      licence: 'fixture-licence-b',
    });
    assert.deepEqual(credit('other/x.txt'), { author: 'Other Author', licence: 'fixture-licence-b' });
    assert.throws(() => credit('other/deeper/x.txt'), /no REUSE.toml annotation/);
    assert.throws(() => credit('elsewhere/x.glb'), /no REUSE.toml annotation/);
  });
});

test('a REUSE.toml line the reader does not know is refused, not skipped', () => {
  withReuse(`${REUSE}\nunknown line\n`, (root) => assert.throws(() => readCredits(root), /REUSE.toml/));
  withReuse(REUSE.replace('SPDX-FileCopyrightText = "Other Author"\n', ''), (root) =>
    assert.throws(() => readCredits(root), /REUSE.toml/),
  );
});

const credit = () => ({ author: 'Fixture Author', licence: 'fixture-licence' });
const fixtureManifest = () =>
  buildManifest({
    models: [
      {
        id: 'fixture_b',
        title: 'Fixture B',
        kind: 'item',
        pack: 'fixture.b',
        path: 'assets/models/fixture_b.glb',
        nodes: ['b:part'],
      },
      {
        id: 'fixture_a',
        title: 'Fixture A',
        kind: 'design',
        pack: 'fixture.a',
        path: 'assets/models/fixture_a.glb',
        nodes: ['a:part'],
      },
    ],
    files: [
      'fixture.b/assets/models/fixture_b.glb',
      'fixture.b/things/fixture_b.model.json',
      'fixture.b/things/index.json',
      'fixture.a/assets/models/fixture_a.glb',
      'fixture.a/gungen/fixture_a.model.json',
    ],
    credit,
  });

test('the manifest names every produced file under its pack and every model with its pack, path, nodes and credits', () => {
  const manifest = fixtureManifest();
  const files = manifestFiles(manifest);
  for (const model of manifest.models) {
    assert.ok(
      files.has(`built/${outputPath(model.pack, model.path)}`),
      `${model.id}'s path is not among its pack's files`,
    );
    assert.deepEqual(model.credits, credit());
    assert.ok(Array.isArray(model.nodes));
  }
  for (const [pack, { files: packFiles }] of Object.entries(manifest.packs)) {
    for (const file of packFiles) assert.ok(files.has(`built/${outputPath(pack, file)}`));
  }
  assert.ok(files.has('built/manifest.json'));
});

test('the manifest names the surface contract its materials are written for', () => {
  assert.equal(fixtureManifest().surfaceContract, SURFACE_CONTRACT);
});

test('the manifest states the version of its shape and carries no prose of its own', () => {
  const manifest = fixtureManifest();
  assert.equal(manifest.formatVersion, MANIFEST_FORMAT_VERSION);
  assert.equal(Object.hasOwn(manifest, '_doc'), false);
});

/** @param {unknown} manifest */
const schemaIssues = (manifest) => {
  const result = safeParse(ManifestSchema, manifest);
  return result.success ? [] : result.issues.map(({ message }) => message);
};

test('the manifest a build writes holds to its schema', () => {
  assert.deepEqual(schemaIssues(JSON.parse(manifestJson(fixtureManifest()))), []);
});

test('the slice of a built tree the smooth-fit checks read holds to the manifest schema', () => {
  const slice = JSON.parse(readFileSync(join(import.meta.dirname, 'fixtures/smooth-fit/manifest.json'), 'utf8'));
  assert.deepEqual(schemaIssues(slice), []);
});

test('a manifest of another format version, or with a field the schema does not know, is refused', () => {
  const manifest = JSON.parse(manifestJson(fixtureManifest()));
  assert.notDeepEqual(schemaIssues({ ...manifest, formatVersion: MANIFEST_FORMAT_VERSION + 1 }), []);
  assert.notDeepEqual(schemaIssues({ ...manifest, formatVersion: undefined }), []);
  assert.notDeepEqual(schemaIssues({ ...manifest, _doc: 'prose' }), []);
});

test('a model whose path is not among the produced files is refused', () => {
  assert.throws(
    () =>
      buildManifest({
        models: [
          {
            id: 'fixture_a',
            title: 'Fixture A',
            kind: 'item',
            pack: 'fixture.a',
            path: 'assets/models/fixture_a.glb',
            nodes: [],
          },
        ],
        files: [],
        credit,
      }),
    /fixture_a/,
  );
});

test('motions whose rig file the tree does not hold are refused, so a consumer never loads clips it cannot pose', () => {
  assert.throws(
    () =>
      buildManifest({
        models: [],
        motions: [
          {
            id: 'fixture_moves',
            pack: 'fixture.a',
            path: 'motions/fixture.moves.json',
            rig: 'motions/fixture.rig.json',
          },
        ],
        files: ['fixture.a/motions/fixture.moves.json'],
        credit,
      }),
    /fixture_moves/,
  );
});

test("a doll whose rig file the tree does not hold is refused, and one that does is listed with its parts' models", () => {
  const doll = {
    id: 'fixture',
    pack: 'fixture.a',
    rig: 'motions/fixture.rig.json',
    models: { bust: 'fixture_bust', arm: 'fixture_arm' },
  };
  assert.throws(() => buildManifest({ models: [], dolls: [doll], files: [], credit }), /doll fixture/);
  const { dolls } = buildManifest({
    models: [],
    dolls: [doll],
    files: ['fixture.a/motions/fixture.rig.json'],
    credit,
  });
  assert.deepEqual(dolls, [doll]);
});

test('the manifest carries what a worn shell covers, so a consumer reads it without opening the model entry', () => {
  const { models } = buildManifest({
    models: [
      {
        id: 'fixture_a',
        title: 'Fixture A',
        kind: 'item',
        pack: 'fixture.a',
        path: 'assets/models/fixture_a.glb',
        nodes: [],
        covers: ['trunk'],
      },
    ],
    files: ['fixture.a/assets/models/fixture_a.glb'],
    credit,
  });
  assert.deepEqual(models[0]?.covers, ['trunk']);
});

test('the manifest carries the doll part a wearable sits on, and leaves it out of a model that is not worn', () => {
  const { models } = buildManifest({
    models: [
      {
        id: 'fixture_a',
        title: 'Fixture A',
        kind: 'item',
        pack: 'fixture.a',
        path: 'assets/models/fixture_a.glb',
        wornOn: { part: 'foot', both: true },
      },
      { id: 'fixture_b', title: 'Fixture B', kind: 'item', pack: 'fixture.a', path: 'assets/models/fixture_b.glb' },
    ],
    files: ['fixture.a/assets/models/fixture_a.glb', 'fixture.a/assets/models/fixture_b.glb'],
    credit,
  });
  assert.deepEqual(
    models.map(({ wornOn }) => wornOn),
    [{ part: 'foot', both: true }, undefined],
  );
});

test("the manifest carries a model's mass and drawn volume, and leaves them out where its tool authors none", () => {
  const { models } = buildManifest({
    models: [
      {
        id: 'fixture_a',
        title: 'Fixture A',
        kind: 'item',
        pack: 'fixture.a',
        path: 'assets/models/fixture_a.glb',
        nodes: [],
        massKg: 2,
        volumeM3: 0.004,
      },
      {
        id: 'fixture_b',
        title: 'Fixture B',
        kind: 'item',
        pack: 'fixture.a',
        path: 'assets/models/fixture_b.glb',
        nodes: [],
      },
    ],
    files: ['fixture.a/assets/models/fixture_a.glb', 'fixture.a/assets/models/fixture_b.glb'],
    credit,
  });
  const [weighed, unweighed] = models;
  assert.ok(weighed && unweighed);
  assert.deepEqual([weighed.massKg, weighed.volumeM3], [2, 0.004]);
  assert.ok(!Object.hasOwn(unweighed, 'massKg') && !Object.hasOwn(unweighed, 'volumeM3'));
});

/** @param {Record<string, string>} renames */
const withRenames = (renames) =>
  buildManifest({
    models: [
      {
        id: 'fixture_a',
        title: 'Fixture A',
        kind: 'item',
        pack: 'fixture.a',
        path: 'assets/models/fixture_a.glb',
        nodes: [],
      },
    ],
    files: ['fixture.a/assets/models/fixture_a.glb'],
    credit,
    renames,
  });

test('the manifest carries each retired id with the current id that replaces it', () => {
  assert.deepEqual(withRenames({ fixture_old: 'fixture_a' }).renames, { fixture_old: 'fixture_a' });
});

test('a retired id that names a current model is refused, so no lookup is ambiguous', () => {
  assert.throws(() => withRenames({ fixture_a: 'fixture_a' }), /fixture_a is retired/);
});

test('a rename to an id the build does not hold is refused, so one lookup always lands on a model', () => {
  assert.throws(() => withRenames({ fixture_old: 'fixture_gone' }), /fixture_gone/);
});

test('a mob row joins the manifest with its actor files, its rigged GLB and no part nodes', () => {
  const actorFiles = {
    clips: 'fixture_mob.clips.json',
    body: 'fixture_mob.body.json',
    genome: 'fixture_mob.genome.json',
  };
  const models = mobManifest([
    { id: 'fixture_mob', title: 'Fixture mob', pack: 'fixture.mobs', glb: 'fixture_mob.glb', ...actorFiles },
  ]);
  assert.deepEqual(models, [
    {
      id: 'fixture_mob',
      title: 'Fixture mob',
      kind: 'mob',
      pack: 'fixture.mobs',
      path: 'fixture_mob.glb',
      ...actorFiles,
      rigged: { pack: 'fixture.mobs.rigged', path: 'fixture_mob.glb' },
    },
  ]);
  assert.ok(models[0] && !Object.hasOwn(models[0], 'nodes'));
});

test('the tree check holds a fresh tree to its manifest and the declared packs', () => {
  const manifest = fixtureManifest();
  const files = [...manifestFiles(manifest), 'built/manifest.schema.json'].sort();
  const declared = new Set(Object.keys(manifest.packs));
  /**
   * @param {string[]} tree
   * @param {ReadonlySet<string>} [packs]
   */
  const differences = (tree, packs = declared) => treeDifferences({ files: tree, manifest, declared: packs });
  assert.deepEqual(differences(files), []);
  /**
   * @param {readonly string[]} lines
   * @param {string} needle
   */
  const reports = (lines, needle) =>
    assert.ok(
      lines.some((line) => line.includes(needle)),
      `${needle} is not reported:\n${lines.join('\n')}`,
    );
  reports(
    differences(files.filter((file) => file !== 'built/manifest.schema.json')),
    'flat file not produced: built/manifest.schema.json',
  );
  reports(differences([...files, 'built/flat.glb']), 'built/flat.glb');
  reports(differences([...files, 'built/fixture.a/new.glb']), 'built/fixture.a/new.glb');
  reports(differences(files.filter((file) => !file.endsWith('fixture_a.glb'))), 'fixture_a.glb');
  reports(differences(files, new Set(['fixture.a'])), 'fixture.b');
  reports(differences(files, new Set([...declared, 'fixture.unbuilt'])), 'fixture.unbuilt');
});

for (const role of /** @type {const} */ (['smooth', 'rigged']))
  test(`a model's ${role} file is named beside it, must be produced, and makes its pack a modelled one`, () => {
    const companion = { pack: `fixture.a.${role}`, path: 'assets/models/fixture_a.glb' };
    const model = {
      id: 'fixture_a',
      title: 'Fixture A',
      kind: 'item',
      pack: 'fixture.a',
      path: 'assets/models/fixture_a.glb',
      [role]: companion,
    };
    const files = ['fixture.a/assets/models/fixture_a.glb', `fixture.a.${role}/assets/models/fixture_a.glb`];
    const manifest = buildManifest({ models: [model], files, credit });
    const [entry] = manifest.models;
    assert.ok(entry);
    assert.deepEqual(entry[role], companion);
    const tree = [...files.map((file) => `built/${file}`), 'built/manifest.json', 'built/manifest.schema.json'];
    assert.deepEqual(
      treeDifferences({ files: tree, manifest, declared: new Set(['fixture.a', `fixture.a.${role}`]) }),
      [],
    );
    assert.throws(
      () => buildManifest({ models: [model], files: files.slice(0, 1), credit }),
      new RegExp(`its ${role} file is not a produced file`),
    );
  });

test('the schema a release ships accepts the manifest the build writes and refuses a changed one', () => {
  const schema = manifestJsonSchema();
  assert.deepEqual(schemaViolations(schema, fixtureManifest()), []);
  assert.notDeepEqual(
    schemaViolations(schema, { ...fixtureManifest(), formatVersion: MANIFEST_FORMAT_VERSION + 1 }),
    [],
  );
  assert.notDeepEqual(schemaViolations(schema, { ...fixtureManifest(), unknown: 1 }), []);
});

test('the schema a release ships refuses a tuple of the wrong length, as the manifest schema does', () => {
  const schema = manifestJsonSchema();
  /** @param {number[]} baseColorFactor */
  const withFinish = (baseColorFactor) => ({
    ...fixtureManifest(),
    finishes: {
      paint: {
        name: 'paint',
        pbrMetallicRoughness: { baseColorFactor, metallicFactor: 0, roughnessFactor: 1 },
        extras: { materialId: 'paint', colourMultiplier: [1, 1, 1] },
      },
    },
  });
  assert.deepEqual(schemaViolations(schema, withFinish([1, 1, 1, 1])), []);
  assert.notDeepEqual(schemaViolations(schema, withFinish([1, 1, 1, 1, 1])), []);
  assert.notDeepEqual(schemaViolations(schema, withFinish([1, 1, 1])), []);
});
