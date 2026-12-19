/** @import { BodyFile } from '../actorBake.mjs' */
/** @import { Gltf } from '../glb.mjs' */
/** @import { MobPaint, MobRow } from '../layout.mjs' */
/** @import { Voxels } from '../packages/mobgen/src/core/voxelize.ts' */
/** @import { Bone, MaterialDef } from '../packages/mobgen/src/core/body.ts' */
/** @import { Realized } from '../packages/mobgen/src/core/generate.ts' */
/** @import { SeveredSheet } from '../severedParts.mjs' */
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { lookup } from '../../site/lookup.mjs';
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

/**
 * A GLB's materials, which the exports of these parts always write.
 * @param {Gltf} gltf
 * @param {string} what
 */
const materialsOf = ({ materials }, what) => {
  if (materials === undefined) throw new Error(`${what}: a GLB with materials`);
  return materials;
};

// The bone ids a cut at `bone` takes, walked down the body file's parent links.
/**
 * @param {readonly { id: string; parent: string | null }[]} bones
 * @param {string} bone
 */
const subtreeOf = (bones, bone) => {
  const taken = new Set([bone]);
  for (const { id, parent } of bones) if (parent !== null && taken.has(parent)) taken.add(id);
  return taken;
};

test("every cut point of each named mob type bakes a part for each set of cut points below it already gone, weighing its template's share of the body less theirs", async () => {
  const plans = await readSeveredParts();
  assert(plans.length > 0, 'the sheet must name a mob type with severed parts');
  const out = mkdtempSync(join(tmpdir(), 'severed-parts-'));
  try {
    for (const plan of plans) {
      const { cuts: map } = exportMob(plan.source, out, undefined, plan);
      assert.ok(map, `${plan.mob}: a severed plan bakes its cuts`);
      // A read typed by the writer of the body file (tools/actorBake.mjs), as an annotated JSON.parse is.
      /** @type {BodyFile} */
      const body = JSON.parse(readFileSync(join(out, outputPath(plan.source.pack, plan.source.body)), 'utf8'));
      const actor = glbJson(readFileSync(join(out, outputPath(plan.source.pack, plan.source.glb))));
      const actorExtras = actor.nodes[0]?.extras;
      assert.ok(actorExtras, `${plan.mob}: the actor's first node carries extras`);
      const bodyAreas = actorExtras.paintAreas ?? [];
      const cuts = body.bones.filter((bone) => bone.disposition === 'sever').map((bone) => bone.id);
      assert.deepEqual(Object.keys(map).sort(), [...cuts].sort(), `${plan.mob}: parts at every cut point`);
      const bodyVoxelCount = body.bones.reduce((n, bone) => n + (bone.voxels?.length ?? 0), 0);
      /** @param {ReadonlySet<string>} taken */
      const pointsOf = (taken) => body.bones.filter((b) => taken.has(b.id)).flatMap((b) => b.voxels ?? []);
      /** @param {string} bone */
      const shareOf = (bone) =>
        partMassProperties({
          points: pointsOf(subtreeOf(body.bones, bone)),
          voxelSize: body.voxelSize,
          bodyVoxelCount,
          bodyMassKg: body.bodyMassKg,
          ...(body.massFractions === undefined ? {} : { massFractions: body.massFractions }),
          part: bone,
        }).mass;
      for (const bone of cuts) {
        const below = cuts.filter((cut) => cut !== bone && subtreeOf(body.bones, bone).has(cut));
        // Annotated, since the assertions below that read it would otherwise make its own type circular.
        /** @type {NonNullable<typeof map>[string]} */
        const leaving = lookup(map, bone, `${plan.mob} cut point`);
        assert.deepEqual(leaving[0]?.without, [], `${plan.mob} ${bone}: its whole part first`);
        for (const cut of below)
          assert(
            leaving.some(({ without }) => without.length === 1 && without[0] === cut),
            `${plan.mob} ${bone}: a part without ${cut}`,
          );
        for (const { without, model } of leaving) {
          assert(safeParse(NeutralModelSchema, model).success, `${model.id}: a neutral model sidecar`);
          assert(
            without.every((cut) => below.includes(cut)),
            `${model.id}: gone only below its cut point`,
          );
          const expected = without.reduce((mass, cut) => mass - shareOf(cut), shareOf(bone));
          assert.ok(model.parts, `${model.id}: its physical parts`);
          assert(
            Math.abs(lookup(model.parts, bone, `${model.id} part`).massKg - expected) <= 1e-9 * expected,
            `${model.id}: its share less the shares already gone`,
          );
          const gltf = glbJson(readFileSync(join(out, outputPath(plan.pack, model.file))));
          const materials = materialsOf(gltf, model.id);
          const partAreas = [
            ...new Set(materials.flatMap(({ extras }) => (extras?.paintable ? [extras.paintable] : []))),
          ];
          assert(
            partAreas.every((area) => bodyAreas.includes(area)),
            `${model.id}: areas belong to its body`,
          );
          assert.deepEqual([...(model.paintable ?? [])].sort(), partAreas.sort());
          for (const material of materials)
            if (material.name === plan.materials[CUT_MATERIAL] || material.name === plan.materials.gore)
              assert.equal(material.extras?.paintable, undefined);
          // A cut limb of a body that wears no baked clothes is bare: the game dresses it.
          for (const clothing of ['shirt', 'pants', 'shoe', 'underwear'])
            assert(
              !materials.some(({ name }) => name === plan.materials[clothing]),
              `${model.id}: draws no baked ${clothing}`,
            );
          assert(
            materials.some(({ name }) => name === plan.materials[CUT_MATERIAL]),
            `${model.id}: shows the face it was cut at`,
          );
        }
      }
    }
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test('part finish groups inherit source body areas and refuse mixed-area finishes', async () => {
  const { partGlb } = await import('../severedPartBake.mjs');
  const { actorMesh } = await import('../actorMesh.mjs');
  const { meshBones } = await import('../packages/mobgen/src/core/mesh.ts');
  /** @type {Voxels} */
  const voxels = {
    size: 0.1,
    origin: [0, 0, 0],
    dims: [5, 1, 1],
    owner: new Uint8Array([1, 1, 1, 1, 2]),
    color: new Uint8Array([0, 4, 8, 12, 0]),
    materials: ['outer', 'mottle', 'tuft', 'gore'],
  };
  /** @type {MaterialDef} */
  const flesh = { color: [0.2, 0.3, 0.4], emissive: 0 };
  // Two bones along the five voxels: the root owns the first four, and the other the last.
  /** @type {readonly Bone[]} */
  const bones = [
    { id: 'root', parent: null, head: [0, 0, 0], tail: [0.4, 0, 0] },
    { id: 'other', parent: 'root', head: [0.4, 0, 0], tail: [0.5, 0, 0] },
  ];
  /** @type {Pick<Realized, 'voxels' | 'meshes' | 'body'>} */
  const realized = {
    voxels,
    meshes: meshBones(voxels, 2),
    body: { bones, features: [], materials: Object.fromEntries(voxels.materials.map((name) => [name, flesh])) },
  };
  const materials = {
    outer: 'skin-finish',
    mottle: 'skin-finish',
    tuft: 'hair-finish',
    gore: 'gore-finish',
    cut: 'gore-finish',
  };
  /** @type {MobPaint} */
  const paint = { areas: { outer: 'skin', mottle: 'skin', tuft: 'hair' } };
  /**
   * @param {Readonly<Record<string, string>>} [finish]
   * @param {MobPaint} [map]
   */
  const bake = (finish = materials, map = paint) =>
    partGlb('synthetic', realized, new Set([0]), new Set([1]), [0, 0, 0], finish, map);
  const { paintAreas } = actorMesh({ fused: false, paint }, realized, realized.meshes);
  const { glb, paintable } = bake();
  const json = glbJson(glb);
  assert(paintable.every((area) => paintAreas.includes(area)));
  for (const material of materialsOf(json, 'the part')) {
    const expected = material.name === materials.outer ? 'skin' : material.name === materials.tuft ? 'hair' : undefined;
    assert.equal(material.extras?.paintable, expected);
  }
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
  assert(materialsOf(glbJson(plain.glb), 'the plain part').every((material) => !material.extras));
});

test('flesh chunk skin exports through the ordinary thing paint contract without marking gore', async () => {
  const { compileJsonnetFile } = await import('../jsonnet/index.mjs');
  const { exportItem } = await import('../packages/thing-authoring-tool/src/exports.ts');
  const { settings } = await import('../packages/thing-authoring-tool/src/settings.ts');
  const { loadItem } = await import('../packages/thing-authoring-tool/src/catalogue.ts');
  /** @type {unknown} */
  const evaluated = JSON.parse(
    compileJsonnetFile(new URL('../../models/catalogue/sets/flesh-chunks.libsonnet', import.meta.url).pathname),
  );
  assert.ok(Array.isArray(evaluated), 'the flesh chunks evaluate to a list of items');
  const chunks = evaluated.map((/** @type {unknown} */ chunk) => loadItem(chunk, settings));
  assert(chunks.length > 0);
  for (const chunk of chunks) {
    assert.ok(chunk.voxelGrain !== undefined, `${chunk.id}: a voxel grain to export at`);
    const { glb, modelEntry } = exportItem(
      chunk,
      settings,
      { id: chunk.id, file: 'assets/models/fixture.glb' },
      { voxelGrain: chunk.voxelGrain },
    );
    assert.deepEqual(modelEntry.paintable, ['skin']);
    const materials = materialsOf(glbJson(Buffer.from(glb)), chunk.id);
    const [part] = chunk.parts;
    assert.ok(part, `${chunk.id}: a part to hold its skin finish`);
    for (const material of materials)
      assert.equal(material.extras?.paintable, material.extras?.materialId === part.finish.skin ? 'skin' : undefined);
    assert(materials.some((material) => material.extras?.paintable === 'skin'));
    assert(materials.some((material) => !material.extras?.paintable));
  }
});

test('a severed-part source row served from the cache gives the sidecars a fresh bake does', async () => {
  const [plan] = await readSeveredParts();
  assert.ok(plan, 'the sheet must name a mob type with severed parts');
  const root = mkdtempSync(join(tmpdir(), 'severed-cache-'));
  try {
    const store = mobStore(join(root, 'cache'));
    const fresh = exportMob(plan.source, join(root, 'stored'), store, plan);
    const served = exportMob(plan.source, join(root, 'served'), store, plan);
    assert.ok(served.entry, 'a bake through a store reports its entry');
    assert.deepEqual([served.entry.reused, served.cuts], [true, fresh.cuts]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("a plan's own copy of its source row is not read by the bake: the row it is baked from gives the paint", async () => {
  const plan = (await readSeveredParts()).find((candidate) => candidate.source.paint);
  assert.ok(plan, 'content exercises cut parts from an opted-in row');
  const root = mkdtempSync(join(tmpdir(), 'severed-source-'));
  try {
    const { paint: _, ...unpainted } = plan.source;
    const fromRow = exportMob(plan.source, join(root, 'row'), undefined, plan);
    const fromPlan = exportMob(plan.source, join(root, 'plan'), undefined, { ...plan, source: unpainted });
    assert.deepEqual(fromPlan.cuts, fromRow.cuts);
    for (const part of plan.parts) {
      const file = outputPath(plan.pack, part.path);
      assert.deepEqual(readFileSync(join(root, 'plan', file)), readFileSync(join(root, 'row', file)), part.id);
    }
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

/**
 * @param {string} json
 * @returns {unknown}
 */
const parsed = (json) => JSON.parse(json);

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
    files.map(([file, json]) => [file, parsed(json)]),
    [[`p/${SEVERED_INDEX}`, { a: cuts.get('a'), b: cuts.get('b') }]],
  );
});

test("a severed type without a row in its pack, a cut point without a title or a title for its part's remnant, or a material drawn as no catalogue material, is refused", () => {
  /** @type {MobRow} */
  const row = {
    id: 'm.1',
    type: 'm',
    pack: 'p',
    glb: 'm.glb',
    body: 'm.body.json',
    clips: 'm.clips.json',
    genome: 'm.genome.json',
    template: 'm',
    seed: 1,
    scale: 1,
    lod_divisor: 1,
    walk_speed: 1,
    walkCycles: 1,
    step_timing: 'even',
    walk_frames: 1,
    attack_frames: 1,
    crawl_stride: 1,
    idle: 'idle',
    crawls: false,
    taxonomy: undefined,
  };
  /**
   * @param {SeveredSheet['mobs']} mobs
   * @param {SeveredSheet['cuts']} cuts
   * @param {SeveredSheet['materials']} [materials]
   * @returns {SeveredSheet}
   */
  const sheet = (mobs, cuts, materials = {}) => ({ pack: 'body', taxonomy: {}, mobs, cuts, without: {}, materials });
  /** @type {readonly Bone[]} */
  const bones = [
    { id: 'head', parent: null, head: [0, 1.5, 0], tail: [0, 1.7, 0], disposition: 'sever' },
    { id: 'maw', parent: 'head', head: [0, 1.5, 0.05], tail: [0, 1.45, 0.1], disposition: 'sever' },
  ];
  /** @param {SeveredSheet} severed */
  const plan = (severed) => severedPartPlan(severed, [row], () => bones, new Set(['body-gore']));
  assert.throws(() => plan(sheet({ q: { m: 'M' } }, { head: 'head', maw: 'jaw' })), /q has no row of type m/);
  assert.throws(() => plan(sheet({ p: { m: 'M' } }, { maw: 'jaw' })), /cuts has no title for head/);
  assert.throws(() => plan(sheet({ p: { m: 'M' } }, { head: 'head', maw: 'jaw' })), /without has no title for maw/);
  assert.throws(() => plan(sheet({ p: { m: 'M' } }, { head: 'head' }, { cut: 'gore' })), /draws cut as gore/);
});
