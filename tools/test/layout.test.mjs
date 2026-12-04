// @ts-check
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import process from 'node:process';
import { test } from 'node:test';
import { clipEntries, clipPlaySeconds, isClipNode, isFramedClip, sampleClip } from '../../site/clipFrames.mjs';
import { dollDressing, isWearable, PLAYER, placeOf, wornPieces } from '../dress.mjs';
import { readDressing } from '../dressingFiles.mjs';
import {
  declaredPacks,
  outputPath,
  readMobRows,
  readRoster,
  smoothPack,
  thingEntryFile,
  undeclaredDirectories,
} from '../layout.mjs';
import { buildManifest, MANIFEST, manifestJson, mobManifest, readCredits } from '../manifest.mjs';
import { installJsonnetSources } from '../sources.mjs';

/**
 * A model as the showcase's models.json lists it (site/build.mjs), as far as the test reads it.
 * @typedef {object} ShownModel
 * @property {string} id
 * @property {string} file
 * @property {string} title
 * @property {string} form
 * @property {string | null} [clips]
 * @property {string | null} [body]
 * @property {{ file: string }} [smooth]
 * @property {readonly string[]} [paintable]
 * @property {Readonly<Record<string, unknown>>} [paint]
 */
/** @typedef {Record<string, unknown> & { death?: Record<string, Record<string, unknown>> }} ClipSet */
/**
 * A model's clips file: its clips by name, in a set per stance when the model has stances.
 * @typedef {ClipSet & { standing?: ClipSet; crawling?: ClipSet }} ClipsFile
 */

const repo = resolve(import.meta.dirname, '../..');
await installJsonnetSources();

/**
 * @param {unknown} value
 * @returns {value is Readonly<Record<string, unknown>>}
 */
const isNode = (value) => typeof value === 'object' && value !== null;

/** @param {string} directory */
const filesUnder = (directory) =>
  readdirSync(directory, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(directory, join(entry.parentPath, entry.name)))
    .sort();

const rosterModel = () => {
  const [first] = readRoster();
  assert.ok(first, 'the roster declares a model');
  return first;
};

function fixtureRoot() {
  const root = mkdtempSync(join(tmpdir(), 'layout-'));
  mkdirSync(join(root, 'models/recipes'), { recursive: true });
  writeFileSync(join(root, 'models/recipes/fixture.recipe.jsonnet'), '[]');
  mkdirSync(join(root, 'models/sounds'), { recursive: true });
  writeFileSync(join(root, 'models/sounds/fixture.sounds.jsonnet'), '{}');
  writeFileSync(join(root, 'models/export.json'), JSON.stringify({ 'fixture.roster': ['fixture_gun'] }));
  writeFileSync(
    join(root, 'models/mobs.json'),
    JSON.stringify({
      defaults: { pack: 'fixture.mobs' },
      mobs: [{ id: 'fixture_mob', glb: 'fixture_mob.glb', clips: 'fixture_mob_clips.json' }],
    }),
  );
  return root;
}

test("every pack a recipe file, a roster pack, a mob row or a sound file names is declared, with each model pack's smooth copy and each mob pack's rigged one, and nothing else", () => {
  const root = fixtureRoot();
  try {
    assert.deepEqual(
      declaredPacks(root),
      new Set([
        'fixture.recipe',
        'fixture.roster',
        'fixture.mobs',
        'fixture.sounds',
        'fixture.recipe.smooth',
        'fixture.roster.smooth',
        'fixture.mobs.rigged',
      ]),
    );
    assert.deepEqual(readRoster(root), [{ packId: 'fixture.roster', id: 'fixture_gun' }]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

for (const companion of ['fixture.roster.smooth', 'fixture.mobs.rigged'])
  test(`a source naming a pack as a companion, ${companion}, is refused, so no companion pack is two packs`, () => {
    const root = fixtureRoot();
    try {
      writeFileSync(join(root, 'models/export.json'), JSON.stringify({ [companion]: ['fixture_gun'] }));
      assert.throws(
        () => declaredPacks(root),
        new RegExp(`companion pack's name: ${companion.replaceAll('.', '\\.')}`),
      );
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

test('a directory under built/ that no pack declares is reported; flat files are not directories', () => {
  const declared = new Set(['fixture.a']);
  assert.deepEqual(
    undeclaredDirectories(
      ['built/flat.glb', 'built/fixture.a/assets/models/x.glb', 'built/fixture.b/x.glb', 'built/fixture.b/y.glb'],
      declared,
    ),
    ['built/fixture.b'],
  );
});

test('the roster is a map from valid pack ids to ids, each id in one pack', () => {
  const roster = readRoster();
  assert.ok(roster.length > 0);
  const ids = roster.map((row) => row.id);
  assert.equal(new Set(ids).size, ids.length);
});

test('every mob row names a pack and actor output paths', () => {
  const rows = readMobRows();
  assert.ok(rows.length > 0);
  for (const row of rows) {
    assert.equal(typeof row.pack, 'string', `${row.id} has no pack`);
    for (const file of [row.glb, row.body, row.clips]) outputPath(row.pack, file);
  }
});

test('a mob row whose run is not a speed above zero and numeric params is refused by its id', () => {
  const root = mkdtempSync(join(tmpdir(), 'mob-run-'));
  const sheet = JSON.parse(readFileSync(join(repo, 'models/mobs.json'), 'utf8'));
  mkdirSync(join(root, 'models'));
  try {
    for (const run of [
      2,
      { params: {} },
      { speed: 0, params: {} },
      { speed: 2 },
      { speed: 2, params: { limp: 'x' } },
    ]) {
      sheet.mobs = [{ id: 'runner', template: 'humanoid', pack: 'fixture', run }];
      writeFileSync(join(root, 'models/mobs.json'), JSON.stringify(sheet));
      assert.throws(() => readMobRows(root), /runner needs .*run/, JSON.stringify(run));
    }
    sheet.mobs = [{ id: 'runner', template: 'humanoid', pack: 'fixture', run: { speed: 2, params: { limp: 0 } } }];
    writeFileSync(join(root, 'models/mobs.json'), JSON.stringify(sheet));
    assert.deepEqual(readMobRows(root)[0]?.run, { speed: 2, params: { limp: 0 } });
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('a mob row takes the step timing it names, and one it does not know is refused by its id', () => {
  const root = mkdtempSync(join(tmpdir(), 'mob-timing-'));
  const sheet = JSON.parse(readFileSync(join(repo, 'models/mobs.json'), 'utf8'));
  mkdirSync(join(root, 'models'));
  try {
    for (const step_timing of ['distance', 'even']) {
      sheet.mobs = [{ id: 'walker', template: 'humanoid', pack: 'fixture', step_timing }];
      writeFileSync(join(root, 'models/mobs.json'), JSON.stringify(sheet));
      assert.equal(readMobRows(root)[0]?.step_timing, step_timing);
    }
    for (const step_timing of ['time', 1, null]) {
      sheet.mobs = [{ id: 'walker', template: 'humanoid', pack: 'fixture', step_timing }];
      writeFileSync(join(root, 'models/mobs.json'), JSON.stringify(sheet));
      assert.throws(() => readMobRows(root), /walker needs a step_timing/, String(step_timing));
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('the roster builder writes each id at its pack path, with its sidecar and its smooth copy, and nowhere else', () => {
  const { packId, id } = rosterModel();
  const out = mkdtempSync(join(tmpdir(), 'roster-'));
  try {
    execFileSync(process.execPath, [join(repo, 'tools/build.mjs'), '--no-cache', '--out', out, id], {
      cwd: repo,
      stdio: 'pipe',
    });
    assert.deepEqual(
      filesUnder(out),
      [
        outputPath(packId, `assets/models/${id}.glb`),
        thingEntryFile(packId, id),
        outputPath(smoothPack(packId), `assets/models/${id}.glb`),
      ].sort(),
    );
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test('every roster wearable the doll seats by an anchor builds with that anchor, so it is not seated by its origin', () => {
  const dressing = dollDressing(readDressing(repo), PLAYER);
  const roster = new Map(readRoster().map((row) => [row.id, row]));
  /** @type {{ id: string; taxonomy: { tags: unknown } }[]} */
  const rows = JSON.parse(readFileSync(join(repo, 'tools/packages/thing-authoring-tool/exports/deadvox.json'), 'utf8'));
  const models = rows.filter(({ id }) => roster.has(id)).map(({ id, taxonomy }) => ({ id, tags: taxonomy.tags }));
  const seated = models.flatMap((model) => {
    if (!isWearable(model, models) || wornPieces(model.id, models, dressing).length > 0) return [];
    const anchor = placeOf(model, dressing).anchor;
    return anchor === undefined ? [] : [{ id: model.id, anchor }];
  });
  assert.ok(seated.length > 0);
  const out = mkdtempSync(join(tmpdir(), 'roster-'));
  try {
    execFileSync(
      process.execPath,
      [join(repo, 'tools/build.mjs'), '--no-cache', '--out', out, ...seated.map(({ id }) => id)],
      { cwd: repo, stdio: 'pipe' },
    );
    for (const { id, anchor } of seated) {
      const row = roster.get(id);
      assert.ok(row, `${id} is not in the roster`);
      const sidecar = join(out, thingEntryFile(row.packId, id));
      assert.ok(existsSync(sidecar), `${id} builds no sidecar`);
      assert.ok(JSON.parse(readFileSync(sidecar, 'utf8')).anchors?.[anchor], `${id} has no ${anchor} anchor`);
    }
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

// One mob row per template bakes every clip shape the templates make, so the showcase must compose each of them.
const mobRowPerTemplate = () => [...new Map(readMobRows().map((row) => [row.template, row])).values()];

test("the showcase lists every model of the manifest at its pack path, ships the file there with any smooth copy and can play every template's clips", async () => {
  const root = mkdtempSync(join(tmpdir(), 'site-'));
  const built = join(root, 'built');
  const out = join(root, 'site');
  try {
    const { finishLibrary } = await import('../packages/thing-authoring-tool/src/exports.ts');
    const { settings } = await import('../packages/thing-authoring-tool/src/settings.ts');
    const { readSeveredParts } = await import('../severedParts.mjs');
    const { exportMob, severedIndexFiles } = await import('../mobs.mjs');
    const paintedPlan = (await readSeveredParts()).find((plan) => plan.source.paint);
    assert(paintedPlan, 'content exercises cut parts from an opted-in row');
    const rows = [...new Map([...mobRowPerTemplate(), paintedPlan.source].map((row) => [row.id, row])).values()];
    execFileSync(
      process.execPath,
      [join(repo, 'tools/mobs.mjs'), '--no-cache', '--out', built, ...rows.map((row) => row.id)],
      { cwd: repo, stdio: 'pipe' },
    );
    // A roster model beside the mobs, since a mob has no smooth copy and the model has.
    const { packId, id } = rosterModel();
    execFileSync(process.execPath, [join(repo, 'tools/build.mjs'), '--no-cache', '--out', built, id], {
      cwd: repo,
      stdio: 'pipe',
    });
    const { cuts } = exportMob(paintedPlan.source, built, undefined, paintedPlan);
    assert.ok(cuts, 'a severed plan bakes the parts its cut points leave');
    for (const [file, json] of severedIndexFiles([paintedPlan], new Map([[paintedPlan.mob, cuts]]))) {
      mkdirSync(dirname(join(built, file)), { recursive: true });
      writeFileSync(join(built, file), json);
    }
    const path = `assets/models/${id}.glb`;
    const thing = { id, title: id, kind: 'thing', pack: packId, path, smooth: { pack: smoothPack(packId), path } };
    const manifest = buildManifest({
      models: [...mobManifest(rows, [paintedPlan]).models, thing],
      finishes: finishLibrary(settings),
      files: filesUnder(built),
      credit: readCredits(repo),
    });
    writeFileSync(join(built, MANIFEST), manifestJson(manifest));
    execFileSync(process.execPath, [join(repo, 'site/build.mjs'), '--built', built, out], { cwd: repo, stdio: 'pipe' });
    /** @type {{ models: ShownModel[]; taxonomy: { dimensions: { form: { terms: Record<string, string> } } } }} */
    const { models, taxonomy } = JSON.parse(readFileSync(join(out, 'models.json'), 'utf8'));
    const listed = new Map(models.map((model) => [model.file, model]));
    assert.ok(manifest.models.length > 0);
    for (const row of manifest.models) {
      const file = outputPath(row.pack, row.path);
      const clips = row.clips === undefined ? null : outputPath(row.pack, row.clips);
      assert.equal(listed.get(file)?.clips, clips, `${file} is not listed with its clips`);
      assert.equal(listed.get(file)?.title, row.title, `${file} is not listed under its authored title`);
      const smooth = row.smooth === undefined ? undefined : outputPath(row.smooth.pack, row.smooth.path);
      assert.equal(listed.get(file)?.smooth?.file, smooth, `${file} is not listed with its smooth copy`);
    }
    let paintedParts = 0;
    for (const parts of Object.values(cuts))
      for (const { model } of parts) {
        const shown = listed.get(outputPath(paintedPlan.pack, model.file));
        assert.ok(shown, `${model.file} is not listed`);
        assert.deepEqual(shown.paintable, model.paintable);
        assert.deepEqual(Object.keys(shown.paint ?? {}).sort(), [...(model.paintable ?? [])].sort());
        if (model.paintable?.length) paintedParts++;
      }
    assert(paintedParts > 0);
    assert.ok(models.some((model) => model.smooth) && models.some((model) => !model.smooth));
    for (const model of models)
      assert.ok(taxonomy.dimensions.form.terms[model.form], `${model.id} has a form with no meaning`);
    assert.equal(new Set(models.map((model) => model.id)).size, models.length, 'two showcase models share an id');
    let sampledDeaths = 0;
    for (const model of models) {
      assert.ok(existsSync(join(out, 'built', model.file)), `${model.file} is not shipped`);
      if (model.smooth)
        assert.ok(existsSync(join(out, 'built', model.smooth.file)), `${model.smooth.file} is not shipped`);
      if (model.clips) assert.ok(existsSync(join(out, 'built', model.clips)), `${model.clips} is not shipped`);
      if (model.body) assert.ok(existsSync(join(out, 'built', model.body)), `${model.file} is missing its actor body`);
      if (model.clips) {
        assert.ok(model.body, `${model.file} has clips the viewer cannot pose`);
        /** @type {ClipsFile} */
        const clips = JSON.parse(readFileSync(join(out, 'built', model.clips), 'utf8'));
        const set = clips.standing ?? clips.crawling ?? clips;
        // The viewer times every clip by the seconds it plays over once (site/app.js clipTime), which a pose held still
        // has none of.
        for (const [path, clip] of clipEntries(clips)) {
          const where = `${model.file} ${path.join('/')}`;
          // raylib keeps 31 characters of a rigged animation's name, which is its clip's path.
          assert.ok(path.join('/').length <= 31, `${where} is ${path.join('/').length} characters long`);
          // A clip holds no clip, or a reader that plays it would hide what it holds from one that lists.
          for (const [key, child] of Object.entries(clip))
            if (isNode(child)) assert.ok(!isClipNode(child), `${where} holds a clip at ${key}`);
          assert.ok(isFramedClip(clip), `${where} has no frames`);
          /** @type {number | undefined} */
          let seconds;
          assert.doesNotThrow(() => {
            seconds = clipPlaySeconds(clip, 1);
          }, where);
          const still = !clip.loop && clip.frames.length === 1;
          assert.ok(
            still ? seconds === 0 : seconds !== undefined && seconds > 0 && Number.isFinite(seconds),
            `${where} plays over ${seconds} s`,
          );
        }
        const PLAYABLE_KINDS = ['pose', 'overlay', 'jointDelta'];
        assert.ok(
          [...clipEntries(set)].some(([, clip]) => PLAYABLE_KINDS.some((kind) => kind === clip.kind)),
          `${model.file} has no viewer-playable clip`,
        );
        for (const [path, clip] of clipEntries(set))
          if (clip.kind === 'pose') {
            assert.ok(isFramedClip(clip), `${model.file} has a ${path.join('/')} pose with no frames`);
            for (const time of [0, 1.234])
              assert.ok(
                sampleClip(clip, time, (a) => a),
                `${model.file} has an unsampleable ${path.join('/')} clip`,
              );
          }
        // Death falls run on the render clock, so its span key differs from every other finite clip's.
        for (const [direction, clip] of Object.entries(set.death ?? {}))
          for (const time of [0, 1.234]) {
            assert.equal(clip.kind, 'pose');
            assert.ok(isFramedClip(clip), `${model.file} has a death ${direction} pose with no frames`);
            assert.ok(
              sampleClip(clip, time, (a) => a),
              `${model.file} has an unsampleable death ${direction} clip`,
            );
            sampledDeaths++;
          }
      }
    }
    assert.ok(sampledDeaths > 0, 'no showcase death clip was sampled');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
