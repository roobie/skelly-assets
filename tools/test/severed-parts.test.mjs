import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { installJsonnetSources } from '../sources.mjs';

await installJsonnetSources();
const { safeParse } = await import('valibot');
const { NeutralModelSchema } = await import('../packages/thing-core/src/schema.ts');
const { glbJson } = await import('../glb.mjs');
const { partMassProperties } = await import('../actorMass.mjs');
const { exportMob, mobStore, severedIndexFiles } = await import('../mobs.mjs');
const { outputPath } = await import('../layout.mjs');
const { CUT_MATERIAL } = await import('../severedPartBake.mjs');
const { readSeveredParts, SEVERED_INDEX, severedPartPlan } = await import('../severedParts.mjs');
const { mobManifest } = await import('../manifest.mjs');

// The bone ids a cut at `bone` takes, walked down the body file's parent links.
const subtreeOf = (bones, bone) => {
  const taken = new Set([bone]);
  for (const { id, parent } of bones) if (taken.has(parent)) taken.add(id);
  return taken;
};

test("every cut point of each named mob type bakes a part for each set of cut points below it already gone, weighing its template's share of the body less theirs", async () => {
  const plans = await readSeveredParts();
  assert(plans.length > 0, 'the sheet must name a mob type with severed parts');
  const out = mkdtempSync(join(tmpdir(), 'severed-parts-'));
  try {
    for (const plan of plans) {
      const { cuts: map } = exportMob(plan.source, out, undefined, plan);
      const body = JSON.parse(readFileSync(join(out, outputPath(plan.source.pack, plan.source.body))));
      const actor = glbJson(readFileSync(join(out, outputPath(plan.source.pack, plan.source.glb))));
      const bodyAreas = actor.nodes[0].extras.paintAreas ?? [];
      const cuts = body.bones.filter((bone) => bone.disposition === 'sever').map((bone) => bone.id);
      assert.deepEqual(Object.keys(map).sort(), [...cuts].sort(), `${plan.mob}: parts at every cut point`);
      const bodyVoxelCount = body.bones.reduce((n, bone) => n + (bone.voxels?.length ?? 0), 0);
      const pointsOf = (taken) => body.bones.filter((b) => taken.has(b.id)).flatMap((b) => b.voxels ?? []);
      const shareOf = (bone) =>
        partMassProperties({
          points: pointsOf(subtreeOf(body.bones, bone)),
          voxelSize: body.voxelSize,
          bodyVoxelCount,
          bodyMassKg: body.bodyMassKg,
          massFractions: body.massFractions,
          part: bone,
        }).mass;
      for (const bone of cuts) {
        const below = cuts.filter((cut) => cut !== bone && subtreeOf(body.bones, bone).has(cut));
        assert.deepEqual(map[bone][0].without, [], `${plan.mob} ${bone}: its whole part first`);
        for (const cut of below)
          assert(
            map[bone].some(({ without }) => without.length === 1 && without[0] === cut),
            `${plan.mob} ${bone}: a part without ${cut}`,
          );
        for (const { without, model } of map[bone]) {
          assert(safeParse(NeutralModelSchema, model).success, `${model.id}: a neutral model sidecar`);
          assert(
            without.every((cut) => below.includes(cut)),
            `${model.id}: gone only below its cut point`,
          );
          const expected = without.reduce((mass, cut) => mass - shareOf(cut), shareOf(bone));
          assert(
            Math.abs(model.parts[bone].massKg - expected) <= 1e-9 * expected,
            `${model.id}: its share less the shares already gone`,
          );
          const gltf = glbJson(readFileSync(join(out, outputPath(plan.pack, model.file))));
          const partAreas = [
            ...new Set(gltf.materials.flatMap(({ extras }) => (extras?.paintable ? [extras.paintable] : []))),
          ];
          assert(
            partAreas.every((area) => bodyAreas.includes(area)),
            `${model.id}: areas belong to its body`,
          );
          assert.deepEqual([...(model.paintable ?? [])].sort(), partAreas.sort());
          for (const material of gltf.materials)
            if (material.name === plan.materials[CUT_MATERIAL] || material.name === plan.materials.gore)
              assert.equal(material.extras?.paintable, undefined);
          assert(
            gltf.materials.some(({ name }) => name === plan.materials[CUT_MATERIAL]),
            `${model.id}: shows the face it was cut at`,
          );
        }
      }
    }
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test('part finish groups inherit one body area, never cut faces or gore, and refuse mixed areas', async () => {
  const { partGlb } = await import('../severedPartBake.mjs');
  const { actorGlb } = await import('../actorBake.mjs');
  const { meshBones } = await import('../packages/mobgen/src/core/mesh.ts');
  const voxels = {
    size: 0.1,
    origin: [0, 0, 0],
    dims: [5, 1, 1],
    owner: new Uint8Array([1, 1, 1, 1, 2]),
    color: new Uint8Array([0, 4, 8, 12, 0]),
    materials: ['outer', 'mottle', 'tuft', 'gore'],
  };
  const realized = {
    voxels,
    meshes: meshBones(voxels, 2),
    body: {
      bones: [{ id: 'root' }, { id: 'other' }],
      materials: Object.fromEntries(voxels.materials.map((name) => [name, { color: [0.2, 0.3, 0.4], emissive: 0 }])),
    },
  };
  const materials = {
    outer: 'skin-finish',
    mottle: 'skin-finish',
    tuft: 'hair-finish',
    gore: 'gore-finish',
    cut: 'gore-finish',
  };
  const paint = { areas: { outer: 'skin', mottle: 'skin', tuft: 'hair' } };
  const bake = (finish = materials, map = paint) =>
    partGlb('synthetic', realized, new Set([0]), new Set([1]), [0, 0, 0], finish, map);
  const actor = glbJson(actorGlb({ id: 'synthetic', fused: false, paint }, realized, realized.meshes));
  const { glb, paintable } = bake();
  const json = glbJson(glb);
  assert(paintable.every((area) => actor.nodes[0].extras.paintAreas.includes(area)));
  for (const material of json.materials) {
    const expected = material.name === materials.outer ? 'skin' : material.name === materials.tuft ? 'hair' : undefined;
    assert.equal(material.extras?.paintable, expected);
  }
  assert.deepEqual(
    glbJson(bake(materials, { areas: { ...paint.areas, gore: 'skin', cut: 'skin' } }).glb),
    json,
    'gore and cuts cannot be made paintable even by a material map',
  );
  assert.throws(
    () => bake({ ...materials, tuft: materials.outer }),
    /synthetic: finish skin-finish mixes paint areas skin and hair at material tuft/,
  );
  assert.throws(
    () => bake(materials, { areas: { outer: 'skin', tuft: 'hair' } }),
    /mixes paint areas skin and unpainted at material mottle/,
  );
  const plain = partGlb('synthetic', realized, new Set([0]), new Set([1]), [0, 0, 0], materials);
  assert.deepEqual(plain.paintable, []);
  assert(glbJson(plain.glb).materials.every((material) => !material.extras));
});

test('flesh chunk skin exports through the ordinary thing paint contract without marking gore', async () => {
  const { compileJsonnetFile } = await import('../jsonnet/index.mjs');
  const { exportItem } = await import('../packages/thing-authoring-tool/src/exports.ts');
  const { settings } = await import('../packages/thing-authoring-tool/src/settings.ts');
  const chunks = JSON.parse(
    compileJsonnetFile(new URL('../../models/catalogue/sets/flesh-chunks.libsonnet', import.meta.url).pathname),
  );
  assert(chunks.length > 0);
  for (const chunk of chunks) {
    const { glb, modelEntry } = exportItem(
      chunk,
      settings,
      { id: chunk.id, file: 'assets/models/fixture.glb' },
      { voxelGrain: chunk.voxelGrain },
    );
    assert.deepEqual(modelEntry.paintable, ['skin']);
    const materials = glbJson(Buffer.from(glb)).materials;
    for (const material of materials)
      assert.equal(
        material.extras?.paintable,
        material.extras?.materialId === chunk.parts[0].finish.skin ? 'skin' : undefined,
      );
    assert(materials.some((material) => material.extras?.paintable === 'skin'));
    assert(materials.some((material) => !material.extras?.paintable));
  }
});

test('a severed-part source row served from the cache gives the sidecars a fresh bake does', async () => {
  const [plan] = await readSeveredParts();
  const root = mkdtempSync(join(tmpdir(), 'severed-cache-'));
  try {
    const store = mobStore(join(root, 'cache'));
    const fresh = exportMob(plan.source, join(root, 'stored'), store, plan);
    const served = exportMob(plan.source, join(root, 'served'), store, plan);
    assert.deepEqual([served.entry.reused, served.cuts], [true, fresh.cuts]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("the manifest lists each severed part with its taxonomy, the mob type and bone it is cut at, the cut points already gone below, and its pack's index", () => {
  const plan = {
    mob: 'm',
    pack: 'p',
    index: SEVERED_INDEX,
    parts: [
      {
        bone: 'arm.L',
        without: ['hand.L'],
        id: 'm_arm_l_without_hand_l',
        title: 'M left arm without hand',
        path: 'assets/models/m_arm_l_without_hand_l.glb',
        taxonomy: { category: 'body' },
      },
    ],
  };
  const { models, files } = mobManifest([], [plan]);
  assert.deepEqual(models, [
    {
      id: 'm_arm_l_without_hand_l',
      title: 'M left arm without hand',
      kind: 'severed-part',
      pack: 'p',
      path: 'assets/models/m_arm_l_without_hand_l.glb',
      taxonomy: { category: 'body' },
      cut: { mob: 'm', bone: 'arm.L', without: ['hand.L'], index: SEVERED_INDEX },
    },
  ]);
  assert.deepEqual(files.sort(), ['p/assets/models/m_arm_l_without_hand_l.glb', `p/${SEVERED_INDEX}`]);
});

test("a pack's severed index holds every type cut into it, by type", () => {
  const cuts = new Map([
    ['a', { head: { id: 'a_head' } }],
    ['b', { head: { id: 'b_head' } }],
  ]);
  const files = severedIndexFiles(
    [
      { mob: 'b', pack: 'p' },
      { mob: 'a', pack: 'p' },
    ],
    cuts,
  );
  assert.deepEqual(
    files.map(([file, json]) => [file, JSON.parse(json)]),
    [[`p/${SEVERED_INDEX}`, { a: cuts.get('a'), b: cuts.get('b') }]],
  );
});

test("a severed type without a row in its pack, a cut point without a title or a title for its part's remnant, or a material drawn as no catalogue material, is refused", () => {
  const row = { id: 'm.1', type: 'm', pack: 'p' };
  const sheet = (mobs, cuts, materials = {}) => ({ pack: 'body', taxonomy: {}, mobs, cuts, without: {}, materials });
  const bones = [
    { id: 'head', parent: null, disposition: 'sever' },
    { id: 'maw', parent: 'head', disposition: 'sever' },
  ];
  const plan = (severed) => severedPartPlan(severed, [row], () => bones, new Set(['body-gore']));
  assert.throws(() => plan(sheet({ q: { m: 'M' } }, { head: 'head', maw: 'jaw' })), /q has no row of type m/);
  assert.throws(() => plan(sheet({ p: { m: 'M' } }, { maw: 'jaw' })), /cuts has no title for head/);
  assert.throws(() => plan(sheet({ p: { m: 'M' } }, { head: 'head', maw: 'jaw' })), /without has no title for maw/);
  assert.throws(() => plan(sheet({ p: { m: 'M' } }, { head: 'head' }, { cut: 'gore' })), /draws cut as gore/);
});
