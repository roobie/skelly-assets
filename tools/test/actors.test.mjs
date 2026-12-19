/** @import { Body, Bone, MaterialDef } from '../packages/mobgen/src/core/body.ts' */
/** @import { BoneMesh } from '../packages/mobgen/src/core/mesh.ts' */
/** @import { Genome } from '../packages/mobgen/src/core/template.ts' */
/** @import { Mat3, Quat, Vec3 } from '../packages/mobgen/src/core/math.ts' */
/** @import { Pose } from '../packages/mobgen/src/core/pose.ts' */
/** @import { Voxels } from '../packages/mobgen/src/core/voxelize.ts' */
/** @import { BodyFile } from '../actorBake.mjs' */
/** @import { HumanoidRow } from '../actorClips.mjs' */
/** @import { Figure } from '../actorFigure.mjs' */
/** @import { FileBody, JointDeltaClip } from '../actorCompose.mjs' */
/** @import { GaitClock } from '../packages/mobgen/src/mob/gait.ts' */
/** @import { ClipDef } from '../packages/mobgen/src/mob/keyframes.ts' */
/** @import { FrameOptions as LeaperOptions } from '../packages/mobgen/src/mob/leaper/motion.ts' */
/** @import { FrameOptions as WalkerOptions } from '../packages/mobgen/src/mob/walker/motion.ts' */
/** @import { MobPaint, MobRow } from '../layout.mjs' */
/** @import { BuiltClips, BuiltPose } from '../plainClips.mjs' */
/** @import { Frame } from '../../site/clipFrames.mjs' */
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import test from 'node:test';
import { Mesh } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { isList } from '../../site/isList.mjs';
import { lookup, valueFor } from '../../site/lookup.mjs';
import { isObject } from '../facetTerms.mjs';
import { readRecipeRows } from '../packages/thing-export/src/recipe.ts';
import { installJsonnetSources } from '../sources.mjs';
import { mapValues } from '../wieldBake.mjs';
import { itemAt, present, withId } from './itemAt.mjs';
import { closeVector } from './vectors.mjs';

await installJsonnetSources();
const { meshBones } = await import('../packages/mobgen/src/core/mesh.ts');
const { cellCoords, cellIndex, worldPosition } = await import('../packages/mobgen/src/core/voxelize.ts');
const { TO_MODEL_FRAME } = await import('../packages/mobgen/src/core/conventions.ts');
const { IDENTITY_M, cross, length, sub } = await import('../packages/mobgen/src/core/math.ts');
const { turnPoint } = await import('../actorFrame.mjs');
const { pointAt } = await import('../dress.mjs');
const { exportMob, exportMobs, mobStore } = await import('../mobs.mjs');
const { outputPath, readMobRows } = await import('../layout.mjs');
const { deltaAt, leafAt, motionAt, overlayAt, poseAt } = await import('./builtClips.mjs');

const [FLIP_X, FLIP_Y, FLIP_Z] = TO_MODEL_FRAME;

/**
 * A rotation seen from the other frame: each entry takes the signs of its row's and its column's axis.
 * @param {Mat3} m
 * @returns {Mat3}
 */
const turnMatrix = ([a, b, c, d, e, f, g, h, i]) => [
  a * FLIP_X * FLIP_X,
  b * FLIP_X * FLIP_Y,
  c * FLIP_X * FLIP_Z,
  d * FLIP_Y * FLIP_X,
  e * FLIP_Y * FLIP_Y,
  f * FLIP_Y * FLIP_Z,
  g * FLIP_Z * FLIP_X,
  h * FLIP_Z * FLIP_Y,
  i * FLIP_Z * FLIP_Z,
];

// The export's half turn is its own inverse, so this carries a live pose either way between mobgen's generator
// frame and the files' model frame.
/**
 * @param {Pose} pose
 * @returns {Pose}
 */
const swapFrame = ({ root, rotations, ...rest }) => ({
  ...rest,
  root: turnPoint(root),
  rotations: mapValues(rotations, turnMatrix),
});

/**
 * Asserts two poses agree to `tolerance`; a bone only one of them rotates is compared with no rotation.
 * @param {Pose} actual
 * @param {Pose} expected
 * @param {string} [message] names the pose in a failure
 * @param {number} [tolerance]
 */
const closePose = (actual, expected, message = '', tolerance = 1e-9) => {
  closeVector(actual.root, expected.root, `${message} root`, tolerance);
  for (const id of new Set([...Object.keys(actual.rotations), ...Object.keys(expected.rotations)]))
    closeVector(
      actual.rotations[id] ?? IDENTITY_M,
      expected.rotations[id] ?? IDENTITY_M,
      `${message} ${id}`,
      tolerance,
    );
};

/**
 * Like `closePose`, but the two rotate the same bones.
 * @param {Pose} actual
 * @param {Pose} expected
 */
const closeFrame = (actual, expected) => {
  assert.deepEqual(Object.keys(actual.rotations).sort(), Object.keys(expected.rotations).sort());
  closePose(actual, expected);
};

/**
 * The frame a baked actor rests in: a humanoid's slack idle base, a legless one's crawling idle, else the standing idle.
 * @param {BuiltClips} clips
 * @param {string} model
 */
const restFrame = (clips, model) =>
  model === 'humanoid'
    ? motionAt(clips, 'standing/idle/slack').base
    : itemAt(poseAt(clips, `${model === 'legless-humanoid' ? 'crawling' : 'standing'}/idle`).frames, 0);

// Exercise the on-disk row boundary while sharing the existing live-pose assertions. Async, so a row the bake refuses
// is a rejection a test can assert.
/** @param {MobRow} row */
async function bakeRow(row) {
  const out = mkdtempSync(join(tmpdir(), 'actor-clips-'));
  try {
    const { model: indexModel } = exportMob(row, out);
    /** @param {string} file */
    const bytes = (file) => readFileSync(join(out, outputPath(row.pack, file)));
    // The files are read as the shapes their writers give them (tools/actorBake.mjs, tools/plainClips.mjs).
    /** @type {BodyFile} */
    const body = JSON.parse(bytes(row.body).toString('utf8'));
    /** @type {BuiltClips} */
    const clips = JSON.parse(bytes(row.clips).toString('utf8'));
    /** @type {Genome} */
    const genome = JSON.parse(bytes(row.genome).toString('utf8'));
    return { body, clips, genome, glb: bytes(row.glb), indexModel };
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
}

/**
 * @param {string} model
 * @param {Partial<MobRow>} [options]
 */
function bakeFixture(model, options = {}) {
  return bakeRow({
    id: `fixture.${model}`,
    type: `fixture.${model}`,
    template: model,
    model,
    seed: 1,
    scale: 1,
    pack: 'fixture.pack',
    lod_divisor: 0,
    walkCycles: 1,
    step_timing: 'even',
    walk_speed: 0.8,
    walk_frames: 8,
    attack_frames: 9,
    idle: 'slack',
    crawls: true,
    crawl_stride: 1.2,
    taxonomy: undefined,
    glb: 'fixture/actor.glb',
    body: 'fixture/actor.body.json',
    clips: 'fixture/actor.clips.json',
    genome: 'fixture/actor.genome.json',
    ...options,
  });
}

/** @returns {Voxels} */
const cellFixture = () => ({
  size: 0.25,
  origin: [-1, 0, 2],
  dims: [3, 2, 1],
  owner: new Uint8Array([1, 1, 2, 1, 0, 2]),
  color: new Uint8Array(6).fill(3),
  materials: [],
});

/**
 * The owner of the cell at `coordinates`, or 0 where that lies outside the grid.
 * @param {Pick<Voxels, 'dims' | 'owner'>} grid
 * @param {readonly number[]} coordinates
 */
const ownerAt = ({ dims, owner }, coordinates) => {
  if (!coordinates.every((x, c) => x >= 0 && x < itemAt(dims, c))) return 0;
  const [i = 0, j = 0, k = 0] = coordinates;
  return itemAt(owner, cellIndex(dims, i, j, k));
};

test('per-cell faces retain their owning cell, including bone boundaries, without changing surface area', () => {
  const voxels = cellFixture();
  const meshes = meshBones(voxels, 2, { perCell: true });
  /** @param {{ readonly indices: Uint32Array; readonly positions: Float32Array }} mesh */
  const area = (mesh) => {
    let result = 0;
    for (let t = 0; t < mesh.indices.length; t += 3) {
      const [first, second, third] = Array.from(mesh.indices.slice(t, t + 3), (v) => pointAt(mesh.positions, v * 3));
      assert(first && second && third, 'a triangle has three vertices');
      result += length(cross(sub(second, first), sub(third, first))) / 2;
    }
    return result;
  };
  const merged = meshBones(voxels, 2);
  let sawBoundary = false;
  for (const [bone, mesh] of meshes) {
    const cellIndex = present(mesh.cellIndex, 'a per-cell mesh has its cell indices');
    assert.equal(cellIndex.length, mesh.positions.length / 3);
    const whole = merged.get(bone);
    assert(whole, `merging keeps bone ${bone}`);
    assert.equal(area(mesh), area(whole));
    /** @type {Set<string>} */
    const exposed = new Set();
    for (let t = 0; t < mesh.indices.length; t += 3) {
      const vertices = Array.from(mesh.indices.slice(t, t + 3));
      const cell = itemAt(cellIndex, itemAt(vertices, 0));
      assert(vertices.every((v) => itemAt(cellIndex, v) === cell));
      assert.equal(itemAt(voxels.owner, cell), bone + 1);
      const [i, j, k] = cellCoords(voxels.dims, cell);
      const center = worldPosition(voxels, i, j, k);
      const normal = pointAt(mesh.normals, itemAt(vertices, 0) * 3);
      const axis = normal.findIndex((n) => n !== 0);
      for (const vertex of vertices) {
        const point = pointAt(mesh.positions, vertex * 3);
        for (let c = 0; c < 3; c++) {
          const delta = itemAt(point, c) - itemAt(center, c);
          assert.equal(Math.abs(delta), voxels.size / 2);
          if (c === axis) assert.equal(delta, (itemAt(normal, c) * voxels.size) / 2);
        }
      }
      const neighbour = itemAt(mesh.neighbourBone, itemAt(vertices, 0));
      assert(vertices.every((v) => mesh.neighbourBone[v] === neighbour));
      const adjacent = [i, j, k];
      adjacent[axis] = itemAt(adjacent, axis) + itemAt(normal, axis);
      const expected = ownerAt(voxels, adjacent) - 1;
      assert.equal(neighbour, expected);
      assert.notEqual(neighbour, bone);
      if (neighbour >= 0) sawBoundary = true;
      exposed.add(`${cell}:${normal.join(',')}`);
    }
    for (let cell = 0; cell < voxels.owner.length; cell++) {
      if (voxels.owner[cell] !== bone + 1) continue;
      const coordinates = cellCoords(voxels.dims, cell);
      for (let axis = 0; axis < 3; axis++)
        for (const sign of [-1, 1]) {
          const adjacent = [...coordinates];
          adjacent[axis] = itemAt(adjacent, axis) + sign;
          const owner = ownerAt(voxels, adjacent);
          const normal = [0, 0, 0];
          normal[axis] = sign;
          assert.equal(exposed.has(`${cell}:${normal.join(',')}`), owner !== bone + 1);
        }
    }
  }
  assert(sawBoundary);
});

test('baked figures face +z with their left at +x', async () => {
  for (const model of ['humanoid', 'dog']) {
    const { body } = await bakeFixture(model);
    /** @param {string} id */
    const bone = (id) => withId(body.bones, id, 'bone');
    assert(bone('head').tail[2] > bone('pelvis').head[2], `${model} head lies forward of its pelvis`);
    const sides = body.bones.filter((b) => /\.[LR]$/.test(b.id));
    assert(sides.length > 0);
    for (const { id, head } of sides)
      assert(id.endsWith('.L') ? head[0] > 0 : head[0] < 0, `${model} ${id} lies on its own side`);
  }
  const { body } = await bakeFixture('humanoid');
  const foot = withId(body.bones, 'foot.L', 'bone');
  assert(foot.tail[2] > foot.head[2], 'toes point forward');
});

test('turned cells keep each owner at the turned centre of its source cell', async () => {
  const { fileBody, turnCellIndex } = await import('../actorFrame.mjs');
  const voxels = cellFixture();
  /**
   * @param {Pick<Voxels, 'size' | 'origin' | 'dims'>} grid
   * @param {number} cell
   */
  const at = (grid, cell) => worldPosition(grid, ...cellCoords(grid.dims, cell));
  /** @type {[cell: number, owner: number][]} */
  const filled = Array.from(voxels.owner).flatMap((owner, i) => (owner ? [[i, owner]] : []));
  const { cells } = fileBody({ cells: { size: voxels.size, origin: voxels.origin, dims: voxels.dims, filled } });
  const turned = new Map(cells.filled);
  assert.equal(turned.size, filled.length);
  for (const [cell, owner] of filled) {
    const index = turnCellIndex(voxels.dims)(cell);
    assert.equal(turned.get(index), owner);
    const expected = turnPoint(at(voxels, cell));
    for (const [a, v] of at(cells, index).entries()) assert(v === expected[a], `axis ${a}: ${v} != ${expected[a]}`);
  }
});

test('the emitted hull reproduces the generator ground fit after a JSON round trip', async () => {
  const { groundFit } = await import('../actorCompose.mjs');
  const { hullCentersByBone, posedVoxelSurfaceBounds, posedVoxelSurfaceBoundsForBones } = await import(
    '../packages/mobgen/src/core/voxelBounds.ts'
  );
  const { rotX, rotZ, mulMM, add, scale, applyPoint } = await import('../packages/mobgen/src/core/math.ts');
  const { boneTransforms } = await import('../packages/mobgen/src/core/pose.ts');
  const voxels = cellFixture();
  /** @type {Bone[]} */
  const bones = [
    { id: 'root', parent: null, head: [0, 0, 0], tail: [0, 1, 0] },
    { id: 'chest', parent: 'root', head: [0, 1, 0], tail: [0, 2, 0] },
    { id: 'empty', parent: 'chest', head: [0, 2, 0], tail: [0, 3, 0] },
  ];
  const realized = { body: { bones, features: [], materials: {} }, voxels };
  const hull = hullCentersByBone(realized);
  // What a consumer reads of the body file, as it is after the round trip through JSON.
  /** @type {Pick<FileBody, 'bones' | 'voxelSize'>} */
  const body = JSON.parse(
    JSON.stringify({ voxelSize: voxels.size, bones: bones.map((b) => ({ ...b, hull: hull.get(b.id) })) }),
  );
  assert(hull.size > 0);
  /** @type {Pose['rotations'][]} */
  const turns = [{}, { root: rotZ(29), chest: mulMM(rotX(47), rotZ(-31)) }];
  for (const rotations of turns) {
    /** @type {Pose} */
    const pose = { root: [0.3, -0.7, 0.2], rotations };
    const expected = posedVoxelSurfaceBounds(realized, pose);
    assert.deepEqual(
      groundFit(
        body,
        pose,
        bones.map((b) => b.id),
      ),
      expected,
    );
    assert.deepEqual(
      groundFit(body, pose, ['chest']).byBone,
      posedVoxelSurfaceBoundsForBones(realized, pose, ['chest']),
    );
    // Independent all-cell sweep protects the projected half-height, not just the mapping.
    const transforms = boneTransforms(bones, pose);
    let lowest = Infinity;
    for (let cell = 0; cell < voxels.owner.length; cell++) {
      const owner = itemAt(voxels.owner, cell);
      if (!owner) continue;
      const center = worldPosition(voxels, ...cellCoords(voxels.dims, cell));
      const transform = valueFor(transforms, itemAt(bones, owner - 1).id, 'transform of bone');
      for (const x of [-1, 1])
        for (const y of [-1, 1])
          for (const z of [-1, 1]) {
            const corner = add(center, scale([x, y, z], voxels.size / 2));
            lowest = Math.min(lowest, applyPoint(transform, corner)[1]);
          }
    }
    assert(Math.abs(expected.lowest - lowest) < 1e-12);
  }
});

// The combined absolute/relative mass rule is deliberately separate from pose tolerance.
/**
 * @param {unknown} actual a number, or lists of them as deep as `reference`
 * @param {unknown} reference
 */
const massAgreement = (actual, reference) => {
  if (isList(reference)) {
    assert(isList(actual) && actual.length === reference.length, `${actual} is not as long as ${reference}`);
    reference.forEach((value, i) => massAgreement(actual[i], value));
  } else {
    assert(typeof actual === 'number' && typeof reference === 'number', `${actual} or ${reference} is no number`);
    assert(Number.isFinite(actual));
    assert(Math.abs(actual - reference) <= 1e-9 * (1 + Math.abs(reference)), `${actual} disagrees with ${reference}`);
  }
};

test("the emitted body reproduces the generator's mass laws", async () => {
  const { bodyGeometry } = await import('../actorBody.mjs');
  const { voxelMassProperties, voxelBounds, partMassProperties } = await import('../actorMass.mjs');
  const { figureFor } = await import('../actorFigure.mjs');
  const { templateFigure } = await import('../packages/mobgen/src/mob/humanoidFigure.ts');
  const { consumableTemplate } = await import('../packages/mobgen/src/core/template.ts');
  const { massProperties, voxelBounds: liveBounds } = await import('../packages/mobgen/src/core/massProperties.ts');
  const { templatePartMassProperties } = await import('../packages/mobgen/src/core/templateMass.ts');
  const { severableParts, severedBoneSet } = await import('../packages/mobgen/src/mob/dismember.ts');
  const template = consumableTemplate('humanoid');
  const figure = figureFor(templateFigure(template.name, 1), template, 1);
  const { realized } = figure;
  const { bones } = realized.body;
  /** @type {ReturnType<typeof bodyGeometry>} */
  const body = JSON.parse(JSON.stringify(bodyGeometry(figure, template)));
  const parts = severableParts(bones);
  assert(parts.length > 0);
  const subtrees = parts.map((part) => bones.filter((bone) => severedBoneSet(bones, [part]).has(bone.id)));
  const selections = [bones, ...bones.filter((b) => figure.voxelCentersByBone.has(b.id)).map((b) => [b]), ...subtrees];
  let sawHullReduction = false;
  for (const [i, bone] of body.bones.entries()) {
    const expected = figure.voxelCentersByBone.get(bone.id);
    assert.deepEqual(bone.voxels, expected);
    if (expected) {
      const hull = present(bone.hull, `the hull of ${bone.id}`);
      assert(hull.length > 0);
      assert(hull.every((p) => expected.some((q) => p.every((v, a) => v === q[a]))));
      sawHullReduction ||= hull.length < expected.length;
    } else assert.equal(bone.hull, undefined);
    const { voxels, hull, ...metadata } = bone;
    const { marrowMaterial, ...source } = itemAt(bones, i);
    assert.deepEqual(metadata, source);
    for (const absent of ['mass', 'massCenter', 'box']) assert(!Object.hasOwn(bone, absent));
  }
  assert(sawHullReduction, 'fixture must distinguish hull candidates from owned voxels');
  assert.equal(body.voxelSize, realized.voxels.size);
  /** @param {readonly Bone[]} selection */
  const pointsFor = (selection) =>
    body.bones.filter((b) => selection.some((s) => s.id === b.id)).flatMap((b) => b.voxels ?? []);
  for (const selected of selections) {
    const indices = selected.map((b) => bones.indexOf(b));
    const points = pointsFor(selected);
    assert(points.length > 0);
    const actual = voxelMassProperties(points, body.voxelSize, 1000 * body.voxelSize ** 3);
    const expected = massProperties(realized.voxels, indices, realized.voxels.size);
    assert.equal(actual.mass, expected.mass);
    assert.deepEqual(voxelBounds(points, body.voxelSize), liveBounds(realized.voxels, indices));
    massAgreement(actual.center, expected.center);
    massAgreement(actual.inertia, expected.inertia);
  }
  const bodyVoxelCount = pointsFor(bones).length;
  let authored = 0;
  let fallback = 0;
  for (const [i, part] of parts.entries()) {
    const subtree = itemAt(subtrees, i);
    const points = pointsFor(subtree);
    const actual = partMassProperties({
      points,
      voxelSize: body.voxelSize,
      bodyVoxelCount,
      bodyMassKg: body.bodyMassKg,
      massFractions: present(body.massFractions, 'the body states its mass fractions'),
      part,
    });
    const expected = templatePartMassProperties({
      voxels: realized.voxels,
      partBoneIndices: subtree.map((b) => bones.indexOf(b)),
      bodyBoneIndices: bones.map((_, b) => b),
      voxelSize: body.voxelSize,
      template,
      part,
    });
    if (template.massFractions?.[part] !== undefined) {
      authored++;
      assert.equal(actual.mass, expected.mass);
      assert.equal(actual.fraction, expected.fraction);
    } else {
      fallback++;
      massAgreement(actual.mass, expected.mass);
      massAgreement(actual.fraction, expected.fraction);
    }
    massAgreement(actual.center, expected.center);
    massAgreement(actual.inertia, expected.inertia);
    massAgreement(
      voxelBounds(points, body.voxelSize, actual.center).corners,
      liveBounds(
        realized.voxels,
        subtree.map((b) => bones.indexOf(b)),
        expected.center,
      ).corners,
    );
  }
  assert(authored > 0 && fallback > 0);
});

test('point-list mass keeps the assigned product and rejects empty or invalid inputs', async () => {
  const { voxelMassProperties, voxelBounds, partMassProperties } = await import('../actorMass.mjs');
  /** @type {Vec3[]} */
  const points = [
    [-1, 0, 0],
    [0, 0, 0],
    [1, 0, 0],
  ];
  const input = { points, voxelSize: 0.5, bodyVoxelCount: 3, bodyMassKg: 1, massFractions: { arm: 0.42 }, part: 'arm' };
  assert.equal(partMassProperties(input).mass, 0.42);
  assert.equal(partMassProperties(input).fraction, 0.42);
  const { massFractions, ...unfractioned } = input;
  assert.equal(partMassProperties(unfractioned).fraction, 1);
  assert.throws(() => voxelMassProperties([], 1, 1), RangeError);
  assert.throws(() => voxelBounds([], 1), RangeError);
  for (const voxelSize of [0, -1, Infinity, NaN])
    assert.throws(() => voxelMassProperties(points, voxelSize, 1), RangeError);
  for (const voxelMass of [0, -1, Infinity, NaN])
    assert.throws(() => voxelMassProperties(points, 1, voxelMass), RangeError);
  for (const fraction of [0, -1, 1.1, Infinity, NaN])
    assert.throws(() => partMassProperties({ ...input, massFractions: { arm: fraction } }), RangeError);
  for (const bodyMassKg of [0, -1, Infinity, NaN])
    assert.throws(() => partMassProperties({ ...input, bodyMassKg }), RangeError);
});

test('actor body metadata preserves figure regions, support geometry and template action timing', async () => {
  const { actorBody } = await import('../actorBody.mjs');
  const { figureFor } = await import('../actorFigure.mjs');
  const { templateFigure } = await import('../packages/mobgen/src/mob/humanoidFigure.ts');
  const { consumableTemplate } = await import('../packages/mobgen/src/core/template.ts');
  const { planOf } = await import('../packages/mobgen/src/core/generate.ts');
  const { footRestExtents } = await import('../packages/mobgen/src/mob/gait.ts');
  const { GROUND_CONTACT_BONES } = await import('../packages/mobgen/src/mob/crawl.ts');
  const { burstBones } = await import('../packages/mobgen/src/mob/dismember.ts');
  const { attackClipFor } = await import('../packages/mobgen/src/mob/attack.ts');
  const { flinchClipFor } = await import('../packages/mobgen/src/mob/reactions.ts');
  const { LOOK_AT_PROFILES } = await import('../packages/mobgen/src/mob/lookAtProfiles.ts');
  const fixture = { type: 'fixture.actor', model: 'humanoid', seed: 1, scale: 1 };
  const template = consumableTemplate(fixture.model);
  const figure = figureFor(templateFigure(fixture.model, fixture.seed), template, fixture.scale);
  /** @type {ReturnType<typeof actorBody>} */
  const body = JSON.parse(
    JSON.stringify(actorBody(figure, template, { ...fixture, lookAt: LOOK_AT_PROFILES[fixture.model] })),
  );
  assert.deepEqual({ type: body.type, model: body.model, seed: body.seed, scale: body.scale }, fixture);
  assert.equal(body.bodyPlan, template.bodyPlan);
  assert.deepEqual(body.regions, planOf(template.bodyPlan).regionBones);
  assert.deepEqual(body.boxes, figure.boxes);
  assert.deepEqual(body.severableParts, figure.severableParts);
  assert.deepEqual(body.burstBones, burstBones(figure.realized.body.bones));
  assert.deepEqual(
    body.extents,
    Object.fromEntries(footRestExtents(figure.realized.body.bones, figure.realized.voxels)),
  );
  assert(GROUND_CONTACT_BONES.length > 0);
  assert.deepEqual(body.groundContactBones, GROUND_CONTACT_BONES);
  assert.deepEqual(body.anchors, figure.realized.body.anchors ?? {});
  assert.deepEqual(body.lookAt, LOOK_AT_PROFILES[fixture.model]);
  const attack = attackClipFor(template);
  assert.deepEqual(body.animation, {
    attackPeakAtSimSeconds: attack.hitTime,
    attackDurationSimSeconds: attack.duration,
    hitDurationSimSeconds: flinchClipFor(template).duration,
  });
  const heights = [...figure.realized.meshes.values()].flatMap((mesh) =>
    Array.from(mesh.positions).filter((_, i) => i % 3 === 1),
  );
  assert(heights.length > 0);
  assert.equal(body.height, Math.max(...heights) - Math.min(...heights));
  assert.equal(body.bodyMassKg, template.bodyMassKg);
  assert.deepEqual(body.massFractions, template.massFractions);
  assert(body.bones.some((bone) => bone.voxels?.length));
  assert(body.bones.every((bone) => !Object.hasOwn(bone, 'mass') && !Object.hasOwn(bone, 'box')));
});

test('standing walk frame count scales with walk cycles while crawling does not', async () => {
  const { clips } = await bakeFixture('humanoid', { walkCycles: 3, walk_frames: 8 });
  const standing = poseAt(clips, 'standing/walk');
  const crawling = poseAt(clips, 'crawling/walk');
  assert.equal(
    standing.frames.length,
    present(standing.cycles, 'the standing walk states its cycles') * crawling.frames.length,
  );
  assert.equal(crawling.frames.length, 8);
});

test('humanoid pose clips reproduce live standing and crawling poses over a closing gait cycle', async () => {
  const { humanoidParams, humanoidPoseClips } = await import('../actorClips.mjs');
  const { decodeFrame } = await import('../actorCompose.mjs');
  const { templateFigure } = await import('../packages/mobgen/src/mob/humanoidFigure.ts');
  const { advanceClock, createGaitCache, footRestExtents, INITIAL_CLOCK, legGeometryFor, stepLengthMeters, walkPose } =
    await import('../packages/mobgen/src/mob/gait.ts');
  const { idleBasePose } = await import('../packages/mobgen/src/mob/idle.ts');
  const { crawlGaitPose } = await import('../packages/mobgen/src/mob/crawl.ts');
  const figure = templateFigure('humanoid', 1);
  /** @type {HumanoidRow} */
  const row = {
    walkCycles: 3,
    step_timing: 'even',
    walk_frames: 8,
    attack_frames: 9,
    walk_speed: 0.8,
    crawls: true,
    crawl_stride: 1.2,
  };
  const { clips } = await bakeFixture('humanoid', row);
  const actor = {
    bones: figure.realized.body.bones,
    extents: footRestExtents(figure.realized.body.bones, figure.realized.voxels),
    params: humanoidParams(figure.genome),
    seed: figure.seed,
    cache: createGaitCache(),
    planPeriodSteps: 2 * row.walkCycles,
  };
  for (const stance of /** @type {const} */ (['slack', 'aggravated']))
    closeFrame(decodeFrame(motionAt(clips, `standing/idle/${stance}`).base), swapFrame(idleBasePose(actor, stance)));
  const walk = poseAt(clips, 'standing/walk');
  assert.equal(walk.cycles, row.walkCycles);
  assert.equal(walk.loop, true);
  const basis = {
    params: actor.params,
    geomL: legGeometryFor(actor.bones, actor.extents, 'L'),
    speed: row.walk_speed,
    seed: actor.seed,
    cache: actor.cache,
    planPeriodSteps: actor.planPeriodSteps,
  };
  const loopMetres = Array.from({ length: actor.planPeriodSteps }, (_, step) => stepLengthMeters(basis, step)).reduce(
    (sum, length) => sum + length,
    0,
  );
  assert.equal(walk.periodSimSeconds, undefined);
  assert(
    Math.abs(present(walk.strideMetres, 'the walk states its stride') * row.walkCycles - loopMetres) <= 1e-12,
    'the walk loop spans its plan period in strides',
  );
  /**
   * @param {BuiltPose} walkClip
   * @param {(share: number) => GaitClock} clockAt the live clock at a share of the loop
   */
  const reproduces = (walkClip, clockAt) => {
    for (const [i, frame] of walkClip.frames.entries()) {
      const pose = walkPose(actor, clockAt(i / walkClip.frames.length), row.walk_speed);
      closeFrame(decodeFrame(frame), swapFrame({ root: pose.root, rotations: pose.rotations }));
    }
  };
  reproduces(walk, (share) => {
    const steps = share * actor.planPeriodSteps;
    return { stepIndex: Math.floor(steps), progress: steps % 1 };
  });
  const byDistance = (await bakeFixture('humanoid', { ...row, step_timing: 'distance' })).clips;
  const distanceWalk = poseAt(byDistance, 'standing/walk');
  assert.equal(distanceWalk.strideMetres, walk.strideMetres);
  reproduces(distanceWalk, (share) => advanceClock(INITIAL_CLOCK, share * loopMetres, basis));
  const end = walkPose(actor, { stepIndex: 2 * row.walkCycles, progress: 0 }, row.walk_speed);
  closeFrame(decodeFrame(itemAt(walk.frames, 0)), swapFrame({ root: end.root, rotations: end.rotations }));
  closeFrame(
    decodeFrame(itemAt(poseAt(clips, 'crawling/idle').frames, 0)),
    swapFrame(crawlGaitPose(figure.realized, 0, 0)),
  );
  const crawl = poseAt(clips, 'crawling/walk');
  assert.equal(crawl.cycles, 1);
  assert.equal(crawl.strideMetres, 1.2, "the crawl walk states the row's authored crawl stride");
  for (const [i, frame] of crawl.frames.entries())
    closeFrame(
      decodeFrame(frame),
      swapFrame(crawlGaitPose(figure.realized, (2 * Math.PI * i) / crawl.frames.length, row.walk_speed)),
    );
  const legless = humanoidPoseClips(templateFigure('legless-humanoid', 1), {
    ...row,
    crawls: true,
    crawl_stride: 0.9,
    legCut: 0.55,
  });
  assert(!Object.hasOwn(legless, 'standing'));
  const leglessCrawl = present(legless.crawling, 'a legless humanoid crawls').walk;
  assert(leglessCrawl.frames.length > 1);
  assert.equal(leglessCrawl.strideMetres, 0.9);
  assert.throws(
    () => humanoidPoseClips(templateFigure('legless-humanoid', 1), { ...row, crawls: false, legCut: 0.55 }),
    RangeError,
  );
});

test("a row's run is a second standing gait by motion params of its own at a pace it states, leaving the walk as drawn", async () => {
  const { humanoidPoseClips } = await import('../actorClips.mjs');
  const { templateFigure } = await import('../packages/mobgen/src/mob/humanoidFigure.ts');
  const figure = templateFigure('humanoid', 1);
  /** @type {HumanoidRow} */
  const row = {
    walkCycles: 1,
    step_timing: 'distance',
    walk_frames: 8,
    attack_frames: 9,
    walk_speed: 0.8,
    crawls: false,
    crawl_stride: 1.2,
  };
  const walking = present(humanoidPoseClips(figure, row).standing, 'a standing humanoid bakes its gaits');
  assert(!Object.hasOwn(walking, 'run'), 'a row without a run bakes none');
  const running = present(
    humanoidPoseClips(figure, { ...row, run: { speed: 2.4, params: { armSwing: 30 } } }).standing,
    'a standing humanoid bakes its gaits',
  );
  assert.deepEqual(running.walk, walking.walk);
  const run = present(running.run, 'a row with a run bakes it');
  assert.equal(run.loop, true);
  assert.equal(run.speedMetresPerSecond, 2.4);
  assert(present(run.strideMetres, 'the run states its stride') > 0);
  assert.notDeepEqual(run.frames, walking.walk.frames);
  const styled = present(
    humanoidPoseClips(figure, { ...row, run: { speed: 2.4, params: { armSwing: 30, lurch: 12 } } }).standing?.run,
    'a row with a run bakes it',
  );
  assert.notDeepEqual(styled.frames, run.frames, 'a run takes gait styles no genome draws');
  assert.throws(
    () => humanoidPoseClips(figure, { ...row, run: { speed: 2.4, params: { height: 3 } } }),
    /a run sets only motion params, not height/,
  );
});

// The angle between two unit quaternions, in radians.
/**
 * @param {Quat} a
 * @param {Quat} b
 */
const turnBetween = (a, b) =>
  2 * Math.acos(Math.min(1, Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3])));

test("a mob row's run is a grounded loop without a pop that covers ground faster than its walk", async () => {
  const { decodeFrame, groundFit } = await import('../actorCompose.mjs');
  const { requirePlaySeconds } = await import('../../site/clipFrames.mjs');
  const running = readMobRows().filter((row) => row.run !== undefined);
  assert(running.length > 0, 'a row has a run');
  for (const row of running) {
    /** @param {string} clip */
    const pathOf = (clip) => row.clip_paths?.[`standing/${clip}`] ?? `standing/${clip}`;
    const { body, clips } = await bakeRow(row);
    const walk = poseAt(clips, pathOf('walk'));
    const run = leafAt(clips, pathOf('run'));
    assert(run.kind === 'pose', `${row.id} bakes its run`);
    assert.equal(run.loop, true);
    assert.equal(run.speedMetresPerSecond, present(row.run, `${row.id} has a run`).speed);
    /** @param {BuiltPose} clip */
    const metresPerSecond = (clip) =>
      (present(clip.strideMetres, 'a gait states its stride') * present(clip.cycles, 'a gait states its cycles')) /
      requirePlaySeconds(clip, row.walk_speed, `${row.id}'s gait`);
    assert(metresPerSecond(run) > metresPerSecond(walk), `${row.id}'s run outpaces its walk`);
    const boneIds = body.bones.map((bone) => bone.id);
    for (const [name, clip] of Object.entries({ walk, run })) {
      for (const [i, frame] of clip.frames.entries()) {
        const { lowest } = groundFit(body, decodeFrame(frame), boneIds);
        assert(
          Math.abs(lowest) < 0.02,
          `${row.id}'s ${name} stands on the ground at frame ${i}, not ${lowest} m off it`,
        );
      }
      // The step from the last frame round to the first is no larger than any step within the loop.
      const steps = clip.frames.map((frame, i) => {
        const next = itemAt(clip.frames, (i + 1) % clip.frames.length);
        return Math.max(
          ...Object.entries(frame.rotations).map(([id, rotation]) =>
            turnBetween(rotation, lookup(next.rotations, id, `rotation of ${row.id}'s ${name} frame ${i + 1}, bone`)),
          ),
        );
      });
      assert(
        present(steps.at(-1), `${name} has steps`) <= Math.max(...steps.slice(0, -1)),
        `${row.id}'s ${name} loops without a pop`,
      );
    }
  }
});

test('a row sets a run only where a standing humanoid bakes it, and refuses one it cannot by its id', async () => {
  const run = { speed: 2, params: { limp: 0 } };
  /** @param {string} model */
  const refused = (model) =>
    assert.rejects(bakeFixture(model, { id: 'chaser', run }), /models\/mobs\.json: chaser sets a run/, model);
  await refused('acid');
  await refused('legless-humanoid');
  const { clips } = await bakeFixture('humanoid', { run });
  assert.equal(leafAt(clips, 'standing/run').kind, 'pose');
});

test('a run keeps each gait style to the range its meaning allows, and refuses one outside it by the row id', async () => {
  const { HUMANOID_GAIT_STYLE_RANGES } = await import('../packages/mobgen/src/mob/humanoid.ts');
  for (const [name, { min, max }] of Object.entries(HUMANOID_GAIT_STYLE_RANGES))
    for (const value of [min - 1, max + 1, Number.NaN])
      await assert.rejects(
        bakeFixture('humanoid', { id: 'chaser', run: { speed: 2, params: { [name]: value } } }),
        new RegExp(`chaser sets run ${name} ${value}, which must be from ${min} to ${max}`),
      );
  for (const [name, { min, max }] of Object.entries(HUMANOID_GAIT_STYLE_RANGES))
    for (const value of [min, max]) await bakeFixture('humanoid', { run: { speed: 2, params: { [name]: value } } });
});

test('a humanoid row that does not crawl bakes no crawling set', async () => {
  const { clips } = await bakeFixture('humanoid', { crawls: false });
  assert.deepEqual(Object.keys(clips), ['standing']);
  assert.equal(overlayAt(clips, 'standing/attack').kind, 'overlay');
});

test('content rows that crawl carry a valid crawl stride; the player row bakes no crawling set', () => {
  for (const row of readMobRows().filter((r) => /humanoid$/.test(r.template) && r.crawls)) {
    assert(
      Number.isFinite(row.crawl_stride) && row.crawl_stride > 0,
      `${row.id} crawl stride must be positive and finite`,
    );
  }
  const player = present(
    readMobRows().find((r) => r.type === 'player'),
    'the mob rows have a player',
  );
  assert.equal(player.crawls, false);
});

test('serialized idle oscillators reproduce the live ordered rotation product at multiple times and seeds', async () => {
  const { applyMotion, decodeFrame } = await import('../actorCompose.mjs');
  const { applyIdleMotion } = await import('../packages/mobgen/src/mob/idle.ts');
  const { clips } = await bakeFixture('humanoid');
  const stances = /** @type {const} */ (['slack', 'aggravated']);
  for (const stance of stances) {
    const idle = motionAt(clips, `standing/idle/${stance}`);
    assert(idle.motion.length > 0);
    assert(idle.motion.every((motion) => motion.bones.length > 0));
  }
  for (const stance of stances)
    for (const time of [0, 0.37, 3.2])
      for (const seed of [2, 17]) {
        const idle = motionAt(clips, `standing/idle/${stance}`);
        const base = decodeFrame(idle.base);
        const actual = applyMotion(base, idle.motion, time, seed);
        const expected = swapFrame(applyIdleMotion(swapFrame(base), stance, time, seed));
        assert.deepEqual(actual.root, expected.root);
        for (const [id, rotation] of Object.entries(expected.rotations))
          closeVector(
            lookup(actual.rotations, id, `${stance} rotation at ${time} s, bone`),
            rotation,
            `${stance} ${id}`,
          );
      }
});

test('humanoid overlays reproduce action poses over live idle and walk bases at both sides', async () => {
  const { applyOverlay } = await import('../actorCompose.mjs');
  const { humanoidParams } = await import('../actorClips.mjs');
  const { templateFigure } = await import('../packages/mobgen/src/mob/humanoidFigure.ts');
  const { consumableTemplate } = await import('../packages/mobgen/src/core/template.ts');
  const { createGaitCache, footRestExtents, walkPose } = await import('../packages/mobgen/src/mob/gait.ts');
  const { idleBasePose } = await import('../packages/mobgen/src/mob/idle.ts');
  const { crawlGaitPose, groundCrawlPose, crawlHitPose } = await import('../packages/mobgen/src/mob/crawl.ts');
  const { attackClipFor, attackPose, attackRotations } = await import('../packages/mobgen/src/mob/attack.ts');
  const { flinchClipFor, flinchPoseWithClip } = await import('../packages/mobgen/src/mob/reactions.ts');
  const figure = templateFigure('humanoid', 1);
  const template = consumableTemplate('humanoid');
  const { body, clips } = await bakeFixture('humanoid', {
    type: 'fixture.actor',
    model: 'humanoid',
    seed: 1,
    scale: 1,
    walkCycles: 1,
    walk_frames: 8,
    walk_speed: 0.8,
    attack_frames: 9,
  });
  const actor = {
    bones: figure.realized.body.bones,
    extents: footRestExtents(figure.realized.body.bones, figure.realized.voxels),
    params: humanoidParams(figure.genome),
    seed: figure.seed,
    cache: createGaitCache(),
  };
  const attack = attackClipFor(template);
  const flinch = flinchClipFor(template);
  const crawlAttack = attackClipFor(consumableTemplate('legless-humanoid'));
  let changedBySide = false;
  for (const [stance, bases] of /** @type {const} */ ([
    ['standing', [idleBasePose(actor, 'slack'), walkPose(actor, { stepIndex: 1, progress: 0.4 }, 0.8)]],
    ['crawling', [crawlGaitPose(figure.realized, 0, 0), crawlGaitPose(figure.realized, 1.7, 0.8)]],
  ]))
    for (const base of bases)
      for (const kind of /** @type {const} */ (['attack', 'flinch'])) {
        const clip = overlayAt(clips, `${stance}/${kind}`);
        // The span and strike keys name their clock, and no clock-less twin survives.
        assert(clip.durationSimSeconds > 0);
        assert(!Object.hasOwn(clip, 'duration') && !Object.hasOwn(clip, 'hitTime') && !Object.hasOwn(clip, 'peak'));
        assert(typeof (kind === 'attack' ? clip.hitAtSimSeconds : clip.peakAtSimSeconds) === 'number');
        assert(clip.frames.length > 2);
        for (let i = 0; i < clip.frames.length; i++) {
          const time = (clip.durationSimSeconds * i) / (clip.frames.length - 1);
          for (const side of [-1, 1]) {
            const actual = applyOverlay(body, swapFrame(base), clip, time, side, stance);
            const expected = swapFrame(
              stance === 'standing'
                ? kind === 'attack'
                  ? attackPose(actor, attack, time, base)
                  : flinchPoseWithClip(actor, time, base, { clip: flinch, side })
                : kind === 'attack'
                  ? groundCrawlPose(figure.realized, {
                      ...base,
                      rotations: attackRotations(actor, crawlAttack, time, base).rotations,
                    })
                  : crawlHitPose(figure.realized, base, time, side),
            );
            closePose(actual, expected);
          }
          if (kind === 'flinch' && i > 0 && i < clip.frames.length - 1) {
            const left = applyOverlay(body, swapFrame(base), clip, time, -1, stance);
            const right = applyOverlay(body, swapFrame(base), clip, time, 1, stance);
            changedBySide ||= JSON.stringify(left.rotations) !== JSON.stringify(right.rotations);
          }
        }
      }
  assert(changedBySide);
});

test('acid clips preserve idle timing and compose joint deltas over live bases with limits and sole hold', async () => {
  const { applyJointDelta, decodeFrame } = await import('../actorCompose.mjs');
  const { templateFigure } = await import('../packages/mobgen/src/mob/humanoidFigure.ts');
  const { acidTemplate } = await import('../packages/mobgen/src/mob/acidTemplate.ts');
  const { acidIdlePose, acidWalkPose, acidStrideLength, acidAttackPose, acidWindupPose, acidHitPose } = await import(
    '../packages/mobgen/src/mob/acidPoses.ts'
  );
  const figure = templateFigure('acid', 1);
  const { body, clips } = await bakeFixture('acid', {
    type: 'fixture.acid',
    model: 'acid',
    seed: 1,
    scale: 1,
    walkCycles: 1,
    walk_frames: 8,
    attack_frames: 9,
  });
  const tuning = acidTemplate.animation;
  assert.deepEqual(body.animation, {
    attackPeakAtSimSeconds: tuning.attackPeak,
    attackDurationSimSeconds: tuning.attackDuration,
    hitDurationSimSeconds: tuning.hitDuration,
    deathDurationRealSeconds: tuning.deathDuration,
  });
  const idle = poseAt(clips, 'standing/idle');
  assert.equal(idle.periodSimSeconds, tuning.idlePeriod);
  assert.equal(idle.loop, true);
  for (const [i, frame] of idle.frames.entries())
    closePose(
      decodeFrame(frame),
      swapFrame(acidIdlePose(figure.realized, (tuning.idlePeriod * i) / idle.frames.length)),
    );
  closePose(decodeFrame(itemAt(idle.frames, 0)), swapFrame(acidIdlePose(figure.realized, tuning.idlePeriod)));
  const walk = deltaAt(clips, 'standing/walk');
  for (const speed of [-0.2, 0, 0.4, 1.4])
    for (let i = 0; i < walk.frames.length; i++) {
      const phase = (2 * Math.PI * i) / walk.frames.length;
      const base = acidIdlePose(figure.realized, 0.37);
      closePose(
        applyJointDelta(body, swapFrame(base), walk, phase, { speed }),
        swapFrame(
          acidWalkPose(figure.realized, (acidStrideLength(figure.realized) * phase) / (2 * Math.PI), speed, 0.37),
        ),
      );
    }
  const bases = [acidIdlePose(figure.realized, 0.37), acidWalkPose(figure.realized, 0.23, 0.7, 0.37)];
  let sideVaries = false;
  for (const base of bases)
    for (const name of /** @type {const} */ (['attack', 'spitDraw', 'hit'])) {
      const clip = deltaAt(clips, `standing/${name}`);
      if (name === 'spitDraw')
        assert(!Object.hasOwn(clip, 'durationSimSeconds') && !Object.hasOwn(clip, 'durationRealSeconds'));
      else {
        assert.equal(clip.durationSimSeconds, name === 'attack' ? tuning.attackDuration : tuning.hitDuration);
        assert(!Object.hasOwn(clip, 'duration') && !Object.hasOwn(clip, 'durationRealSeconds'));
      }
      for (let i = 0; i < clip.frames.length; i++)
        for (const side of [-1, 1]) {
          const cursor = ((clip.durationSimSeconds ?? 1) * i) / (clip.frames.length - 1);
          const actual = applyJointDelta(body, swapFrame(base), clip, cursor, { side });
          const expected = swapFrame(
            name === 'attack'
              ? acidAttackPose(figure.realized, base, cursor)
              : name === 'spitDraw'
                ? acidWindupPose(figure.realized, base, cursor)
                : acidHitPose(figure.realized, base, cursor, side),
          );
          closePose(actual, expected);
          if (name === 'hit')
            sideVaries ||=
              JSON.stringify(actual) !==
              JSON.stringify(applyJointDelta(body, swapFrame(base), clip, cursor, { side: -side }));
        }
    }
  assert(sideVaries);
  const { jointRotation, jointAngles, clampJointAngles } = await import('../packages/mobgen/src/core/joints.ts');
  // A deliberately excessive delta must clamp, rather than relying on authored curves staying in range.
  const bone = withId(body.bones, 'chest', 'bone');
  /** @type {Vec3} */
  const angles = [1000, -1000, 1000];
  /** @type {JointDeltaClip} */
  const excessive = {
    cursor: 'progress',
    speedWeight: false,
    sideScalesZ: false,
    footSoleHold: false,
    frames: [{ angles: { chest: angles } }],
  };
  const actual = applyJointDelta(body, { root: [0.3, 0, -0.2], rotations: {} }, excessive, 1);
  closePose(
    { ...actual, root: [0, 0, 0] },
    { root: [0, 0, 0], rotations: { chest: jointRotation(bone, clampJointAngles(bone, angles)) } },
  );
  assert.deepEqual([actual.root[0], actual.root[2]], [0.3, -0.2]);
  assert(
    jointAngles(bone, lookup(actual.rotations, 'chest', 'rotation of the clamped pose, bone')).every(Number.isFinite),
  );
});

test('acid death clips reproduce the generator fall over the rest frame at every endpoint-inclusive frame time', async () => {
  const { decodeFrame } = await import('../actorCompose.mjs');
  const { templateFigure } = await import('../packages/mobgen/src/mob/humanoidFigure.ts');
  const { acidTemplate } = await import('../packages/mobgen/src/mob/acidTemplate.ts');
  const { acidIdlePose, acidDeathPose } = await import('../packages/mobgen/src/mob/acidPoses.ts');
  const figure = templateFigure('acid', 1);
  const attackFrames = 9;
  const { body, clips } = await bakeFixture('acid', { attack_frames: attackFrames });
  const tuning = acidTemplate.animation;
  const rest = acidIdlePose(figure.realized, 0);
  assert(!Object.hasOwn(body.animation, 'death'));
  /** @param {'forward' | 'backward'} direction */
  const clip = (direction) => poseAt(clips, `standing/death/${direction}`);
  for (const [name, direction] of /** @type {const} */ ([
    ['forward', 1],
    ['backward', -1],
  ])) {
    const death = clip(name);
    assert.equal(death.loop, false);
    const seconds = present(death.durationRealSeconds, `the ${name} death states its seconds`);
    assert.equal(seconds, tuning.deathDuration);
    assert(!Object.hasOwn(death, 'durationSimSeconds'));
    assert.equal(death.frames.length, attackFrames);
    for (const [i, frame] of death.frames.entries()) {
      closePose(
        decodeFrame(frame),
        swapFrame(acidDeathPose(figure.realized, rest, (seconds * i) / (death.frames.length - 1), direction)),
      );
    }
    // Frame zero is the rest frame itself: the fall starts from idle frame zero.
    closePose(decodeFrame(itemAt(death.frames, 0)), swapFrame(rest));
  }
  // Directions fold differently, so the two clips are not copies.
  assert.notDeepEqual(clip('forward').frames.at(-1), clip('backward').frames.at(-1));
});

test('the death clips settle', async () => {
  const { decodeFrame, sampleClip } = await import('../actorCompose.mjs');
  const { templateFigure } = await import('../packages/mobgen/src/mob/humanoidFigure.ts');
  const { acidTemplate } = await import('../packages/mobgen/src/mob/acidTemplate.ts');
  const { acidIdlePose, acidDeathPose } = await import('../packages/mobgen/src/mob/acidPoses.ts');
  const figure = templateFigure('acid', 1);
  const { clips } = await bakeFixture('acid');
  const { deathDuration } = acidTemplate.animation;
  const rest = acidIdlePose(figure.realized, 0);
  for (const [name, direction] of /** @type {const} */ ([
    ['forward', 1],
    ['backward', -1],
  ])) {
    const death = poseAt(clips, `standing/death/${name}`);
    assert.equal(death.durationRealSeconds, deathDuration);
    assert(death.frames.length >= 2);
    const settled = acidDeathPose(figure.realized, rest, deathDuration, direction);
    const finalFrame = present(death.frames.at(-1), `the ${name} death has frames`);
    // The settled fold is what the generator holds from deathDuration on.
    const last = decodeFrame(finalFrame);
    for (const expected of [settled, acidDeathPose(figure.realized, rest, 2 * deathDuration, direction)].map(swapFrame))
      closePose(last, expected, name);
    // Finite sampling returns the stored settled frame at and after duration.
    assert.strictEqual(sampleClip(death, deathDuration), finalFrame);
    assert.strictEqual(sampleClip(death, 3 * deathDuration), finalFrame);
  }
});

test('fused body preserves manifest, sparse owners, scaled bounds and ground-origin strike geometry', async () => {
  const { actorBody } = await import('../actorBody.mjs');
  const { figureFor } = await import('../actorFigure.mjs');
  const { fusedClips } = await import('../actorClips.mjs');
  const { generateValid } = await import('../packages/mobgen/src/core/generate.ts');
  const { fusedMassTemplate } = await import('../packages/mobgen/src/mob/fusedMassTemplate.ts');
  const { fusedMassManifest } = await import('../packages/mobgen/src/mob/fusedMass.ts');
  const { HIT_FLINCH } = await import('../packages/mobgen/src/mob/reactions.ts');
  const { LOOK_AT_PROFILES } = await import('../packages/mobgen/src/mob/lookAtProfiles.ts');
  const generated = generateValid(fusedMassTemplate, 1, { maxAttempts: 1 });
  assert(generated);
  const scale = 1.7;
  const figure = figureFor(generated, fusedMassTemplate, scale);
  /** @type {BodyFile} */
  const body = JSON.parse(
    JSON.stringify(
      actorBody(figure, fusedMassTemplate, {
        type: 'fixture.fused',
        model: 'fused-mass',
        seed: 1,
        scale,
        lookAt: LOOK_AT_PROFILES['fused-mass'],
      }),
    ),
  );
  const voxels = generated.realized.voxels;
  const manifest = present(body.manifest, 'a fused body states its manifest');
  const regions = present(body.regions, 'a fused body states its regions');
  const boxes = present(body.boxes, 'a fused body states its boxes');
  const cells = present(body.cells, 'a fused body states its cells');
  const bounds = present(body.bounds, 'a fused body states its bounds');
  const originOffset = present(body.originOffset, 'a fused body states its origin offset');
  const restStrikeOrigin = present(body.restStrikeOrigin, 'a fused body states its rest strike origin');
  const coreInteriorPoint = present(body.coreInteriorPoint, 'a fused body states its core interior point');
  assert.deepEqual(manifest, fusedMassManifest(generated.realized.body, voxels));
  assert.deepEqual(regions, Object.fromEntries(manifest.regions.map((region) => [region.id, region.boneIds])));
  assert.deepEqual(Object.keys(boxes), Object.keys(regions));
  assert.deepEqual(cells, {
    size: voxels.size,
    origin: voxels.origin,
    dims: voxels.dims,
    filled: Array.from(voxels.owner).flatMap((owner, i) => (owner ? [[i, owner]] : [])),
  });
  assert(cells.filled.length > 0);
  for (let axis = 0; axis < 3; axis++) {
    const values = body.bones.flatMap((bone) => bone.voxels ?? []).map((p) => itemAt(p, axis));
    const lo = Math.min(...values) - body.voxelSize / 2;
    const hi = Math.max(...values) + body.voxelSize / 2;
    assert.equal(itemAt(bounds.min, axis), lo * scale);
    assert.equal(itemAt(bounds.max, axis), hi * scale);
    assert(Math.abs(itemAt(originOffset, axis) + (axis === 1 ? lo : (lo + hi) / 2) * scale) <= 1e-9);
    assert(
      Math.abs(
        itemAt(restStrikeOrigin, axis) - (itemAt(coreInteriorPoint, axis) * scale + itemAt(originOffset, axis)),
      ) <= 1e-9,
    );
  }
  for (const [region, ids] of Object.entries(regions))
    for (const id of ids) {
      const points = withId(body.bones, id, 'bone').voxels;
      if (!points) continue;
      const box = lookup(boxes, region, 'boxes of the region').find((each) => each.bone === id);
      assert(box);
      for (const p of points)
        p.forEach((v, a) => assert(Math.abs(v - itemAt(box.center, a)) <= itemAt(box.halfSize, a)));
    }
  const { voxels: coreVoxels } = withId(body.bones, 'core', 'bone');
  assert(
    present(coreVoxels, 'the core has voxels').some((p) =>
      p.every((v, a) => Math.abs(v - itemAt(coreInteriorPoint, a)) < body.voxelSize / 2),
    ),
  );
  const peak = itemAt(HIT_FLINCH.keys, 1);
  const chest = present(peak.rotations.chest, 'the flinch peak turns the chest');
  assert.deepEqual(body.animation, {
    flinch: {
      peakAtSimSeconds: peak.t,
      durationSimSeconds: HIT_FLINCH.duration,
      pitch: itemAt(chest, 0),
      roll: itemAt(chest, 2),
    },
  });
  assert.equal(body.bodyMassKg, fusedMassTemplate.bodyMassKg);
  assert(!Object.hasOwn(body, 'massFractions'));
  /** @type {BuiltClips} */
  const clips = JSON.parse(JSON.stringify(fusedClips(figure)));
  assert.deepEqual(Object.keys(present(clips.standing, 'a fused mass stands')), ['idle']);
  const idle = poseAt(clips, 'standing/idle');
  assert.equal(idle.frames.length, 1);
  assert.deepEqual(itemAt(idle.frames, 0), { root: originOffset.map((v) => v / scale), rotations: {} });
});

// The genome is what a consumer compares to tell a re-rolled figure from a rebuilt one, so it must hold every draw, each
// from the row's narrowed range rather than the base template's. The acid plan rounds its mottle count, so a range no
// whole count fits is one its draw cannot keep.
test("a row writes its declared actor files, with a genome drawing every plan param in its row's range", async () => {
  const { planOf } = await import('../packages/mobgen/src/core/generate.ts');
  const { specAllows, templateByName } = await import('../packages/mobgen/src/core/template.ts');
  /** @type {NonNullable<MobRow['params']>} */
  const params = { mottleCount: { min: 4, max: 6 } };
  const { body, clips, genome, glb } = await bakeFixture('acid', { params });
  assert(body && clips && glb.length > 0);
  assert.equal(genome.seed, 1);
  const base = templateByName('acid');
  for (const name of planOf(base.bodyPlan).paramOrder) {
    const drawn = lookup(genome.params, name, 'param of the genome');
    assert(
      specAllows(params[name] ?? lookup(base.params, name, 'param of the acid template'), drawn),
      `records ${name} = ${drawn} outside its row's range`,
    );
  }
  await assert.rejects(
    bakeFixture('acid', { params: { mottleCount: { min: 4.2, max: 4.4 } } }),
    /fixture\.acid draws mottleCount = 4 outside range \{"min":4\.2,"max":4\.4\}/,
  );
});

test('every baked body names only bones it realizes in its regions and ground contacts', async () => {
  let sawRegions = false;
  let sawGroundContacts = false;
  for (const row of readMobRows()) {
    const { body } = await bakeRow(row);
    const bones = new Set(body.bones.map((bone) => bone.id));
    for (const [region, members] of Object.entries(body.regions ?? {})) {
      sawRegions = true;
      for (const bone of members) assert(bones.has(bone), `${row.id} region ${region} names absent bone ${bone}`);
    }
    if (body.groundContactBones !== undefined) {
      sawGroundContacts = true;
      for (const bone of body.groundContactBones)
        assert(bones.has(bone), `${row.id} ground contact names absent bone ${bone}`);
    }
  }
  assert(sawRegions, 'content must exercise bodies with hit regions');
  assert(sawGroundContacts, 'content must exercise bodies with ground-contact bones');
});

test('pose fixture rows bake nested GLBs and JSON with matching bone, emission, hull and cell contracts', async () => {
  const { templateFigure } = await import('../packages/mobgen/src/mob/humanoidFigure.ts');
  const { generateValid } = await import('../packages/mobgen/src/core/generate.ts');
  const { consumableTemplate } = await import('../packages/mobgen/src/core/template.ts');
  const { figureFor } = await import('../actorFigure.mjs');
  const { crowdEmission } = await import('../packages/mobgen/src/mob/crowd.ts');
  const { materialOf } = await import('../packages/mobgen/src/core/voxelize.ts');
  const { boneTransforms } = await import('../packages/mobgen/src/core/pose.ts');
  const { applyPoint, rotX, rotZ } = await import('../packages/mobgen/src/core/math.ts');
  const { groundFit, decodeFrame } = await import('../actorCompose.mjs');
  let sawCharged = false;
  let sawEmission = false;
  for (const model of /** @type {const} */ (['humanoid', 'legless-humanoid', 'acid', 'fused-mass'])) {
    const seed = 1;
    const scale = 1.3;
    const {
      body,
      clips,
      glb: bytes,
    } = await bakeFixture(model, {
      seed,
      scale,
      glb: `fixture/assets/${model}.glb`,
      body: `fixture/actors/${model}.body.json`,
      clips: `fixture/actors/${model}.clips.json`,
      genome: `fixture/actors/${model}.genome.json`,
    });
    const gltf = await new GLTFLoader().parseAsync(
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
      '',
    );
    const node = itemAt(gltf.scene.children, 0);
    assert(node instanceof Mesh, `the ${model} glb holds a mesh`);
    const geometry = node.geometry;
    const pos = present(geometry.getAttribute('position'), 'the glb has positions');
    const nor = present(geometry.getAttribute('normal'), 'the glb has normals');
    const color = present(geometry.getAttribute('color'), 'the glb has colors');
    const bone = present(geometry.getAttribute('uv1'), 'the glb has bone owners');
    const emission = present(geometry.getAttribute('uv2'), 'the glb has emission');
    const indices = present(geometry.index, 'the glb is indexed');
    /** @type {unknown} */
    const bonesNamed = node.userData.bones;
    assert.deepEqual(
      bonesNamed,
      body.bones.map((each) => each.id),
    );
    assert(pos.count > 0);
    assert.equal(nor.count, pos.count);
    assert.equal(color.count, pos.count);
    assert.equal(bone.count, pos.count);
    assert.equal(emission.count, pos.count);
    for (const index of indices.array) assert(index < pos.count);
    const template = consumableTemplate(model);
    const figure =
      model === 'fused-mass'
        ? figureFor(
            present(generateValid(template, seed, { maxAttempts: 1 }), 'a fused mass generates'),
            template,
            scale,
          )
        : templateFigure(model, seed);
    /**
     * As written to JSON, which spells a turned -0 as 0.
     * @param {unknown} value
     * @returns {unknown}
     */
    const written = (value) => (value === undefined ? undefined : JSON.parse(JSON.stringify(value)));
    assert.deepEqual(
      body.boxes,
      written(
        figure.boxes &&
          Object.fromEntries(
            Object.entries(figure.boxes).map(([region, boxes]) => [
              region,
              boxes.map((box) => ({ ...box, center: turnPoint(box.center) })),
            ]),
          ),
      ),
    );
    assert.deepEqual(body.severableParts, figure.severableParts);
    for (const { id, voxels, hull } of body.bones) {
      assert.deepEqual(voxels, written(figure.voxelCentersByBone.get(id)?.map(turnPoint)));
      if (voxels) {
        const points = present(hull, `bone ${id} has a hull`);
        assert(points.length > 0 && points.every((p) => voxels.some((v) => v.every((x, a) => x === itemAt(p, a)))));
      }
    }
    const meshes =
      model === 'fused-mass'
        ? meshBones(figure.realized.voxels, body.bones.length, { perCell: true })
        : figure.realized.meshes;
    let vertex = 0;
    for (const [owner, mesh] of meshes)
      for (let v = 0; v < mesh.colors.length; v++, vertex++) {
        assert.equal(bone.getX(vertex), owner);
        assert.equal(bone.getY(vertex), itemAt(mesh.neighbourBone, v));
        assert(owner >= 0 && owner < body.bones.length);
        for (let a = 0; a < 3; a++) {
          assert.equal(
            itemAt(pos.array, vertex * 3 + a),
            itemAt(mesh.positions, v * 3 + a) * itemAt(TO_MODEL_FRAME, a),
          );
          assert.equal(itemAt(nor.array, vertex * 3 + a), itemAt(mesh.normals, v * 3 + a) * itemAt(TO_MODEL_FRAME, a));
        }
        const expectedEmission = crowdEmission(
          lookup(
            figure.realized.body.materials,
            materialOf(figure.realized.voxels, itemAt(mesh.colors, v)),
            'material of the body',
          ),
        );
        expectedEmission.forEach((x, a) => assert.equal(itemAt(emission.array, vertex * 2 + a), Math.fround(x)));
        sawCharged ||= emission.getY(vertex) > 0;
        sawEmission ||= emission.getX(vertex) > 0;
      }
    assert.equal(vertex, pos.count);
    const heights = Array.from({ length: pos.count }, (_, i) => pos.getY(i));
    assert(Math.abs(body.height - (Math.max(...heights) - Math.min(...heights))) <= body.voxelSize);
    const base = decodeFrame(restFrame(clips, model));
    /** @type {Pose} */
    const turned = {
      root: [0.2, -0.1, 0.3],
      rotations: { [itemAt(body.bones, 0).id]: rotZ(27), [itemAt(body.bones, 1).id]: rotX(-19) },
    };
    // A non-axis-aligned pose catches missing projected half-voxel extents and reversed bone transforms.
    for (const pose of [base, turned]) {
      const transforms = boneTransforms(body.bones, pose);
      let lowest = Infinity;
      for (let v = 0; v < pos.count; v++) {
        /** @type {Vec3} */
        const point = [pos.getX(v), pos.getY(v), pos.getZ(v)];
        const transform = valueFor(transforms, itemAt(body.bones, bone.getX(v)).id, 'transform of the bone');
        lowest = Math.min(lowest, itemAt(applyPoint(transform, point), 1));
      }
      assert(
        Math.abs(
          lowest -
            groundFit(
              body,
              pose,
              body.bones.map((b) => b.id),
            ).lowest,
        ) <= 1e-6,
      );
      if (pose === base) assert(Math.abs(lowest) <= body.voxelSize);
    }
    if (template.bodyPlan === 'humanoid') {
      assert(poseAt(clips, 'crawling/idle').frames.length > 0 && poseAt(clips, 'crawling/walk').frames.length > 1);
      assert.equal(Object.hasOwn(clips, 'standing'), template.legCut === undefined);
      assert.equal(overlayAt(clips, 'crawling/attack').kind, 'overlay');
    } else if (model === 'acid') {
      const standing = present(clips.standing, 'an acid stands');
      assert.deepEqual(Object.keys(standing).sort(), ['attack', 'death', 'hit', 'idle', 'spitDraw', 'walk']);
      for (const name of ['walk', 'attack', 'spitDraw', 'hit'])
        assert.equal(deltaAt(clips, `standing/${name}`).kind, 'jointDelta');
      assert.deepEqual(Object.keys(present(standing.death, 'an acid dies')).sort(), ['backward', 'forward']);
      // Canonical baked fall: the runtime holds no death parameters.
      assert(!Object.hasOwn(body.animation, 'death'));
    }
    if (model === 'fused-mass') {
      const cell = present(geometry.getAttribute('uv3'), 'a fused mass glb has cell indices');
      assert.equal(cell.count, pos.count);
      /** @type {Map<number, number>} */
      const filled = new Map();
      for (const entry of present(body.cells, 'a fused body states its cells').filled)
        filled.set(itemAt(entry, 0), itemAt(entry, 1));
      for (let t = 0; t < indices.count; t += 3) {
        const vertices = Array.from(indices.array.slice(t, t + 3));
        const index = cell.getX(itemAt(vertices, 0));
        assert(Number.isInteger(index));
        for (const v of vertices) {
          assert.equal(cell.getX(v), index);
          assert.equal(filled.get(index), bone.getX(v) + 1);
        }
      }
    } else assert.equal(geometry.getAttribute('uv3'), undefined);
  }
  assert(sawCharged && sawEmission);
});

/** @typedef {readonly [(t: number) => Pose, number]} Reaction a live reaction and the seconds its clip spans */
/**
 * The live posers of a creature, which its baked clips reproduce.
 * @typedef {object} LivePlan
 * @property {() => Pose} idle
 * @property {(u: number) => Pose} walk
 * @property {(t: number) => Pose} attack
 * @property {number} duration the attack's seconds
 * @property {Readonly<Record<string, Reaction>>} [reactions] by the path of their clip in the standing set
 */

test('creature pose clips reproduce their live posers at every stored cursor', async () => {
  const { decodeFrame } = await import('../actorCompose.mjs');
  const { generateValid } = await import('../packages/mobgen/src/core/generate.ts');
  const { consumableTemplate } = await import('../packages/mobgen/src/core/template.ts');
  const { figureFor } = await import('../actorFigure.mjs');
  const { dogIdlePose, dogAttackPose, quadrupedGaitPose, quadrupedStrideLength, DOG_POUNCE } = await import(
    '../packages/mobgen/src/mob/quadruped.ts'
  );
  const { insectIdlePose, insectAttackPose, insectGaitPose, insectStrideLength, INSECT_LUNGE } = await import(
    '../packages/mobgen/src/mob/insect.ts'
  );
  const { floaterIdlePose, floaterCastPose, floaterDriftPose, FLOATER_CAST } = await import(
    '../packages/mobgen/src/mob/floater.ts'
  );
  const { dragonIdlePose, dragonAttackPose, dragonStompPose, DRAGON_LUNGE } = await import(
    '../packages/mobgen/src/mob/dragon.ts'
  );
  const critter = await import('../packages/mobgen/src/mob/critter.ts');
  await Promise.all(
    ['quadrupedTemplate.ts', 'insectTemplate.ts', 'floaterTemplate.ts', 'dragonTemplate.ts', 'critterTemplate.ts'].map(
      (file) => import(`../packages/mobgen/src/mob/${file}`),
    ),
  );
  /** @type {Readonly<Record<string, (figure: Figure, row: Pick<MobRow, 'walk_speed'>) => LivePlan>>} */
  const plans = {
    dog: (figure, row) => {
      const s = {
        limp: lookup(figure.genome.params, 'limp', 'param of the dog'),
        headTilt: lookup(figure.genome.params, 'headTilt', 'param of the dog'),
        jawOpen: lookup(figure.genome.params, 'jawOpen', 'param of the dog'),
      };
      const stride = quadrupedStrideLength(figure.realized, s);
      return {
        idle: () => dogIdlePose(figure.realized, s),
        walk: (u) => quadrupedGaitPose(figure.realized, u * stride, row.walk_speed, s),
        attack: (t) => dogAttackPose(figure.realized, dogIdlePose(figure.realized, s), t),
        duration: DOG_POUNCE.duration,
      };
    },
    insect: (figure, row) => {
      const s = { mandibleOpen: lookup(figure.genome.params, 'mandibleOpen', 'param of the insect') };
      const stride = insectStrideLength(figure.realized);
      return {
        idle: () => insectIdlePose(figure.realized, 0.9),
        walk: (u) => insectGaitPose(figure.realized, u * stride, row.walk_speed, s),
        attack: (t) => insectAttackPose(figure.realized, insectIdlePose(figure.realized, 0), t),
        duration: INSECT_LUNGE.duration,
      };
    },
    floater: (figure) => ({
      idle: () => floaterIdlePose(figure.realized, figure.genome.params),
      walk: (u) => floaterDriftPose(figure.realized, figure.genome.params, u),
      attack: (t) => floaterCastPose(figure.realized, figure.genome.params, t),
      duration: FLOATER_CAST.duration,
    }),
    dragon: (figure) => ({
      idle: () => dragonIdlePose(figure.realized, figure.genome.params),
      walk: (u) => dragonStompPose(figure.realized, figure.genome.params, u),
      attack: (t) => dragonAttackPose(figure.realized, figure.genome.params, t),
      duration: DRAGON_LUNGE.duration,
    }),
    critter: (figure, row) => {
      const s = critter.critterStance(figure.genome.params),
        rest = critter.critterIdlePose(figure.realized, s),
        stride = critter.critterStrideLength(figure.realized, s);
      /**
       * @param {'L' | 'R'} side
       * @returns {Reaction}
       */
      const fall = (side) => [
        (t) => critter.critterDeathPose(figure.realized, rest, t, side),
        critter.CRITTER_DEATH_SECONDS,
      ];
      return {
        idle: () => rest,
        walk: (u) => critter.critterGaitPose(figure.realized, u * stride, row.walk_speed, s),
        attack: (t) => critter.critterAttackPose(figure.realized, rest, t),
        duration: critter.CRITTER_POUNCE.duration,
        reactions: {
          flinch: [(t) => critter.critterHitPose(figure.realized, rest, t), critter.CRITTER_FLINCH.duration],
          'death/left': fall('L'),
          'death/right': fall('R'),
        },
      };
    },
  };
  for (const [model, plan] of Object.entries(plans)) {
    const row = { walk_speed: 0.8, walk_frames: 8, attack_frames: 9 };
    const template = consumableTemplate(model);
    const generated = present(generateValid(template, 1, { maxAttempts: 1 }), `${model} generates`);
    const figure = figureFor(generated, template, 1);
    const live = plan(figure, row);
    const { body, clips } = await bakeFixture(model, row);
    assert(!Object.hasOwn(body, 'regions') && !Object.hasOwn(body, 'boxes') && !Object.hasOwn(body, 'severableParts'));
    if (model !== 'dog') assert(!Object.hasOwn(body, 'lookAt'));
    for (const [name, at] of /** @type {const} */ ([
      ['idle', live.idle],
      ['walk', live.walk],
      ['attack', live.attack],
    ])) {
      const { frames } = poseAt(clips, `standing/${name}`);
      for (const [i, frame] of frames.entries()) {
        const cursor = name === 'attack' ? (live.duration * i) / (frames.length - 1) : i / frames.length;
        closePose(decodeFrame(frame), swapFrame(at(cursor)), `${model} ${name} frame ${i}`, 1e-12);
      }
    }
    // Reactions are finite clips sampled endpoint to endpoint over their own span.
    for (const [path, [at, duration]] of Object.entries(live.reactions ?? {})) {
      const { frames } = poseAt(clips, `standing/${path}`);
      for (const [i, frame] of frames.entries())
        closePose(decodeFrame(frame), swapFrame(at((duration * i) / (frames.length - 1))), path, 1e-12);
    }
    if (model === 'critter')
      assert.deepEqual(
        Object.keys(present(present(clips.standing, 'a critter stands').death, 'a critter dies')).sort(),
        ['left', 'right'],
      );
  }
});

/** @typedef {readonly [BuiltPose, string, (cursor: number) => { readonly pose: Pose }]} TrackCase a baked clip, its name for messages and its live frame at a cursor */

/**
 * The metres a keyed clip travels over its cycle.
 * @param {ClipDef} clip
 */
const travelMetres = (clip) => present(present(clip.travel, 'the clip travels').at(-1), 'the clip keys its travel')[1];

// A track clip's baked frames are its live frames at every stored cursor; loops play in place, finite clips keep their
// travel.
/** @param {readonly TrackCase[]} cases */
async function assertTrackClipsMatchLive(cases) {
  const { decodeFrame } = await import('../actorCompose.mjs');
  for (const [clip, name, frameOf] of cases)
    for (const [i, frame] of clip.frames.entries()) {
      const live = frameOf(clip.loop ? i / clip.frames.length : i / (clip.frames.length - 1));
      const decoded = decodeFrame(frame);
      const pose = swapFrame(clip.loop ? { ...live.pose, root: [live.pose.root[0], live.pose.root[1], 0] } : live.pose);
      closeVector(decoded.root, pose.root, `${name} root at frame ${i}`, 1e-12);
      for (const [id, rotation] of Object.entries(pose.rotations))
        closeVector(
          lookup(decoded.rotations, id, `${name} rotation at frame ${i}, bone`),
          rotation,
          `${name} ${id} at frame ${i}`,
          1e-12,
        );
    }
}

test('leaper pose clips reproduce its live frames at every stored cursor, whole and maimed', async () => {
  const { generateValid } = await import('../packages/mobgen/src/core/generate.ts');
  const { consumableTemplate } = await import('../packages/mobgen/src/core/template.ts');
  const { figureFor } = await import('../actorFigure.mjs');
  const { leaperFrame } = await import('../packages/mobgen/src/mob/leaper/motion.ts');
  const row = { walk_speed: 0.6, walk_frames: 8, attack_frames: 9 };
  const template = consumableTemplate('leaper');
  const generated = present(generateValid(template, 1, { maxAttempts: 1 }), 'a leaper generates');
  const { realized } = figureFor(generated, template, 1);
  const { clips } = await bakeFixture('leaper', row);
  /** @type {readonly (readonly [string, string, LeaperOptions])[]} the clip's path, its name and who plays it */
  const cases = [
    ['standing/walk', 'stalk', {}],
    ['standing/attack', 'rake', {}],
    ['standing/pounce', 'pounce', {}],
    ['limping/walk/right', 'limp', { cuts: ['thigh.R'], mirrored: true }],
    ['dragging/walk', 'drag', { cuts: ['thigh.L', 'thigh.R'] }],
  ];
  await assertTrackClipsMatchLive(
    cases.map(([path, name, cut]) => [poseAt(clips, path), name, (u) => leaperFrame(realized, name, u, cut)]),
  );
  const pounce = poseAt(clips, 'standing/pounce');
  pounce.frames.forEach((frame, i) =>
    assert.equal(frame.charge, leaperFrame(realized, 'pounce', i / (pounce.frames.length - 1)).charge),
  );
  assert(
    present(pounce.takeoffAtSimSeconds, 'the pounce states its takeoff') <
      present(pounce.hitAtSimSeconds, 'the pounce states its strike'),
  );
});

test('walker pose clips reproduce its live frames, whole and on a stump, and state what its clips author', async () => {
  const { generateValid } = await import('../packages/mobgen/src/core/generate.ts');
  const { consumableTemplate } = await import('../packages/mobgen/src/core/template.ts');
  const { figureFor } = await import('../actorFigure.mjs');
  const { WALKER_DAMAGE, walkerClip, walkerFrame } = await import('../packages/mobgen/src/mob/walker/motion.ts');
  const template = consumableTemplate('security-walker');
  const generated = present(generateValid(template, 1, { maxAttempts: 1 }), 'a walker generates');
  const { realized } = figureFor(generated, template, 1);
  const { body, clips } = await bakeFixture('security-walker');
  /** @type {readonly (readonly [string, string, WalkerOptions])[]} the clip's path, its name and who plays it */
  const cases = [
    ['standing/idle', 'idle', {}],
    ['standing/walk', 'stomp', {}],
    ['standing/attack', 'fire', {}],
    ['standing/flinch', 'flinch', {}],
    ['limping/walk/left', 'limp', { cuts: ['foot.L'] }],
    ['limping/walk/right', 'limp', { cuts: ['foot.R'] }],
  ];
  await assertTrackClipsMatchLive(
    cases.map(([path, name, cut]) => [poseAt(clips, path), name, (u) => walkerFrame(realized, name, u, cut)]),
  );
  const fire = poseAt(clips, 'standing/attack');
  fire.frames.forEach((frame, i) =>
    assert.equal(frame.charge, walkerFrame(realized, 'fire', i / (fire.frames.length - 1)).charge),
  );
  assert.equal(poseAt(clips, 'standing/walk').strideMetres, travelMetres(walkerClip('stomp')));
  const fireClip = walkerClip('fire');
  assert.equal(fire.hitAtSimSeconds, present(fireClip.hit, 'the fire clip strikes') * fireClip.seconds);
  // The limp is a walk loop like the stomp, and the flinch a finite reaction that names the rounds that play it.
  for (const side of ['left', 'right']) {
    const limp = poseAt(clips, `limping/walk/${side}`);
    assert.equal(limp.loop, true);
    assert.equal(limp.cycles, 1);
    assert.equal(limp.strideMetres, travelMetres(walkerClip('limp')));
  }
  const flinch = poseAt(clips, 'standing/flinch');
  const flinchClip = walkerClip('flinch');
  assert.equal(flinch.loop, false);
  assert.equal(flinch.durationSimSeconds, flinchClip.seconds);
  assert.equal(flinch.peakAtSimSeconds, present(flinchClip.peak, 'the flinch peaks') * flinchClip.seconds);
  assert.deepEqual(flinch.heavyRounds, WALKER_DAMAGE.heavyRounds);
  // A game can cut each foot the limp is keyed for.
  const severable = Object.values(present(body.severableParts, 'a walker is severable')).flat();
  assert(['foot.L', 'foot.R'].every((foot) => severable.includes(foot)));
});

test("the walker's flinch plays on heavy rounds the gun pack exports", async () => {
  const { WALKER_DAMAGE } = await import('../packages/mobgen/src/mob/walker/motion.ts');
  const exported = readRecipeRows(
    JSON.parse(readFileSync(new URL('../packages/gun-authoring-tool/exports/deadvox.json', import.meta.url), 'utf8')),
  );
  const rounds = new Set(
    exported
      .filter((row) => row.kind === 'cartridge' && isObject(row.options) && row.options.component === 'round')
      .map((row) => row.id),
  );
  assert(WALKER_DAMAGE.heavyRounds.length > 0);
  for (const id of WALKER_DAMAGE.heavyRounds) assert(rounds.has(id), `${id} is an exported round`);
});

test('a keyed-rig mob row paces its walk at the speed its walk clip travels', async () => {
  const { leaperClip } = await import('../packages/mobgen/src/mob/leaper/motion.ts');
  const { walkerClip } = await import('../packages/mobgen/src/mob/walker/motion.ts');
  const root = new URL('../..', import.meta.url).pathname;
  for (const [id, clip] of /** @type {const} */ ([
    ['leaper', leaperClip('stalk')],
    ['mech_walker_mob_1', walkerClip('stomp')],
  ])) {
    const row = present(
      readMobRows(root).find((candidate) => candidate.id === id),
      `the mob rows have ${id}`,
    );
    assert(Math.abs(row.walk_speed - travelMetres(clip) / clip.seconds) < 0.01, `${id} walk_speed matches its clip`);
  }
});

// Hand-authored motion, independent of generated geometry and content tuning.
/**
 * @param {number} t
 * @returns {Pose}
 */
const motionFixture = (t) => ({
  root: [t, 2 * t, -t],
  rotations: { chest: [Math.cos(t), -Math.sin(t), 0, Math.sin(t), Math.cos(t), 0, 0, 0, 1] },
});

test('finite pose sampling stores both endpoints and holds the last frame', async () => {
  const { poseClip } = await import('../actorClips.mjs');
  const { sampleClip } = await import('../actorCompose.mjs');
  const clip = poseClip(motionFixture, { loop: false, durationSimSeconds: 2, frames: 3 });
  assert.equal(clip.kind, 'pose');
  assert.equal(clip.loop, false);
  assert.deepEqual(
    clip.frames.map((f) => f.root),
    [0, 1, 2].map((t) => motionFixture(t).root),
  );
  assert.strictEqual(sampleClip(clip, 2), clip.frames.at(-1));
  assert.strictEqual(sampleClip(clip, 4), clip.frames.at(-1));
  assert.strictEqual(sampleClip(clip, -1), clip.frames[0]);
  assert.strictEqual(sampleClip(clip, 1), clip.frames[1]);
  assert.deepEqual(sampleClip(clip, 1.5).root, motionFixture(1.5).root);
});

test('a finite clip without exactly one span key is rejected, not sampled as NaN', async () => {
  const { sampleClip } = await import('../actorCompose.mjs');
  const { poseClip } = await import('../actorClips.mjs');
  /** @type {Frame[]} */
  const frames = [
    { root: [0, 0, 0], rotations: {} },
    { root: [1, 0, 0], rotations: {} },
  ];
  /** @type {BuiltPose[]} */
  const unspanned = [
    { kind: 'pose', loop: false, frames },
    { kind: 'pose', loop: false, durationSimSeconds: 1, durationRealSeconds: 1, frames },
  ];
  for (const clip of unspanned) {
    assert.throws(() => sampleClip(clip, 0.5), RangeError);
  }
  // The writer leaves no way to bake such a clip by accident: a finite span must name its clock.
  assert.throws(() => poseClip(motionFixture, { loop: false, duration: 1, frames: 2 }), TypeError);
});

test('loop sampling returns stored frames and interpolates the last interval toward frame zero', async () => {
  const { poseClip } = await import('../actorClips.mjs');
  const { sampleClip } = await import('../actorCompose.mjs');
  const clip = poseClip(motionFixture, { loop: true, periodSimSeconds: 2, frames: 4 });
  assert.deepEqual(
    clip.frames.map((f) => f.root),
    [0, 0.5, 1, 1.5].map((t) => motionFixture(t).root),
  );
  assert.strictEqual(sampleClip(clip, 1), clip.frames[0]);
  assert.strictEqual(sampleClip(clip, -0.25), clip.frames[3]);
  assert.strictEqual(sampleClip(clip, 0.5), clip.frames[2]);
  assert.deepEqual(sampleClip(clip, 0.875).root, [0.75, 1.5, -0.75]);
  const single = poseClip(motionFixture, { loop: false, durationSimSeconds: 2, frames: 1 });
  assert.strictEqual(sampleClip(single, 100), single.frames[0]);
});

test('pose interpolation uses shortest-arc spherical quaternion interpolation and decoding preserves root translation', async () => {
  const { sampleClip, decodeFrame } = await import('../actorCompose.mjs');
  const { slerpQuat, quatToMat3 } = await import('../packages/mobgen/src/core/math.ts');
  /** @type {Quat} */
  const a = [0, 0, 0, 1];
  /** @type {Quat} */
  const b = [0, 0, -Math.sin(1.2), -Math.cos(1.2)];
  /** @type {BuiltPose} */
  const clip = {
    kind: 'pose',
    loop: false,
    durationSimSeconds: 1,
    frames: [
      { root: [0, 0, 0], rotations: { chest: a } },
      { root: [2, 4, -2], rotations: { chest: b } },
    ],
  };
  const sample = sampleClip(clip, 0.3);
  const chest = lookup(sample.rotations, 'chest', 'rotation of the sample, bone');
  assert.deepEqual(chest, slerpQuat(a, b, 0.3));
  const decoded = decodeFrame(sample);
  assert.deepEqual(decoded.root, sample.root);
  // The shared decode divides by the quaternion's squared length, so it agrees with mobgen's to rounding, not bit for bit.
  closeVector(
    lookup(decoded.rotations, 'chest', 'rotation of the decoded frame, bone'),
    quatToMat3(chest),
    'chest',
    1e-12,
  );
  const { boneTransforms } = await import('../packages/mobgen/src/core/pose.ts');
  /** @type {Bone[]} */
  const bones = [{ id: 'chest', parent: null, head: [0, 0, 0], tail: [0, 1, 0] }];
  const posed = valueFor(boneTransforms(bones, decodeFrame(sample)), 'chest', 'transform of the bone');
  assert.deepEqual(posed.t, sample.root);
});

test('opted-in actor vertices carry their own area table and shade without changing existing attributes', async () => {
  const { actorGlb } = await import('../actorBake.mjs');
  const { actorMesh, SHADE_FACTORS } = await import('../actorMesh.mjs');
  const { glbItem, glbJson, glbAccessor } = await import('../glb.mjs');
  const { materialOf, shadeOf } = await import('../packages/mobgen/src/core/voxelize.ts');
  // Deliberately unrelated material keys: only the content map gives them area meaning.
  const materials = ['outer', 'mottle', 'tuft', 'cloth', 'gore', 'cut'];
  /** @type {Voxels} */
  const voxels = {
    size: 0.1,
    origin: [0, 0, 0],
    dims: [materials.length * 4, 1, 1],
    materials,
    owner: new Uint8Array(materials.length * 4).fill(1),
    color: Uint8Array.from({ length: materials.length * 4 }, (_, i) => i),
  };
  /** @type {Record<string, MaterialDef>} */
  const materialDefs = {};
  for (const name of materials) materialDefs[name] = { color: [0.2, 0.3, 0.4], emissive: 0 };
  /** @type {Body} */
  const body = {
    bones: [{ id: 'root', parent: null, head: [0, 0, 0], tail: [0, 1, 0] }],
    features: [],
    materials: materialDefs,
  };
  /** @type {MobPaint} */
  const paint = { areas: { outer: 'skin', mottle: 'skin', tuft: 'hair' } };
  const plain = { id: 'synthetic', fused: false };
  /**
   * @param {{ id: string; fused: boolean; paint?: MobPaint; type?: string }} row
   * @param {ReadonlyMap<number, BoneMesh>} meshes
   */
  const bake = (row, meshes) => actorGlb(row.id, { body }, actorMesh(row, { body, voxels }, meshes));
  /** @param {Buffer} bytes */
  const read = (bytes) => {
    const json = glbJson(bytes);
    const primitive = glbItem(glbItem(json.meshes, 0, 'mesh').primitives, 0, 'primitive');
    /** @param {string} name */
    const accessorOf = (name) => lookup(primitive.attributes, name, 'attribute of the primitive');
    return {
      json,
      primitive,
      accessorOf,
      attribute: (/** @type {string} */ name) => glbAccessor(bytes, json, accessorOf(name)),
    };
  };
  for (const fused of [false, true]) {
    const meshes = meshBones(voxels, 1, { perCell: fused });
    const unpainted = bake({ ...plain, fused }, meshes);
    const painted = bake({ ...plain, fused, paint }, meshes);
    const before = read(unpainted);
    const after = read(painted);
    assert(!Object.hasOwn(present(glbItem(before.json.nodes, 0, 'node').extras, 'the node has extras'), 'paintAreas'));
    assert(!Object.hasOwn(before.primitive.attributes, 'TEXCOORD_4'));
    for (const name of Object.keys(before.primitive.attributes))
      assert.deepEqual(after.attribute(name), before.attribute(name), name);
    assert.deepEqual(
      glbAccessor(painted, after.json, present(after.primitive.indices, 'the painted primitive is indexed')),
      glbAccessor(unpainted, before.json, present(before.primitive.indices, 'the plain primitive is indexed')),
    );
    const accessor = glbItem(after.json.accessors, after.accessorOf('TEXCOORD_4'), 'accessor');
    assert.equal(accessor.type, 'VEC2');
    assert.equal(accessor.componentType, 5126);
    assert.equal(accessor.count, glbItem(before.json.accessors, before.accessorOf('POSITION'), 'accessor').count);
    const areas = present(glbItem(after.json.nodes, 0, 'node').extras?.paintAreas, 'the painted node names its areas');
    assert.equal(new Set(areas).size, areas.length);
    const values = after.attribute('TEXCOORD_4');
    let vertex = 0;
    /** @type {Set<number>} */
    const seenShades = new Set();
    for (const mesh of meshes.values())
      for (const byte of mesh.colors) {
        const area = paint.areas[materialOf(voxels, byte)];
        const index = itemAt(values, vertex * 2);
        assert(index === 0 || (Number.isInteger(index) && index >= 1 && index <= areas.length));
        if (area === undefined) assert.equal(index, 0);
        else {
          assert.equal(itemAt(areas, index - 1), area);
          seenShades.add(shadeOf(byte));
        }
        assert.equal(
          itemAt(values, vertex * 2 + 1),
          Math.fround(area === undefined ? 1 : itemAt(SHADE_FACTORS, shadeOf(byte))),
        );
        vertex++;
      }
    assert.equal(vertex, accessor.count);
    assert.equal(seenShades.size, SHADE_FACTORS.length);
    const loaded = await new GLTFLoader().parseAsync(
      painted.buffer.slice(painted.byteOffset, painted.byteOffset + painted.byteLength),
      '',
    );
    const loadedNode = itemAt(loaded.scene.children, 0);
    assert(loadedNode instanceof Mesh);
    /** @type {unknown} */
    const loadedAreas = loadedNode.userData.paintAreas;
    assert.deepEqual(loadedAreas, areas);
    assert.deepEqual(
      Array.from(present(loadedNode.geometry.getAttribute('texcoord_4'), 'the glb has paint').array),
      values,
    );
    // Type identity is not part of the geometry contract; indices and their table are.
    const anotherType = bake({ ...plain, fused, paint, type: 'another' }, meshes);
    assert.deepEqual(anotherType, painted);
    const changed = read(bake({ ...plain, fused, paint: { areas: { ...paint.areas, tuft: 'skin' } } }, meshes));
    assert.notDeepEqual(changed.attribute('TEXCOORD_4'), values, 'different indices cannot merge as equal geometry');
  }
});

test('body sidecars and pack indexes list only areas their geometry actually draws', async () => {
  const { mobIndexFiles } = await import('../mobs.mjs');
  const { glbItem, glbJson } = await import('../glb.mjs');
  const paint = { areas: { skin: 'skin', neverDrawn: 'hair' } };
  const painted = await bakeFixture('humanoid', { paint });
  const drawn = present(
    glbItem(glbJson(painted.glb).nodes, 0, 'node').extras?.paintAreas,
    'the painted node names its areas',
  );
  assert(drawn.length > 0);
  assert(!drawn.includes('hair'));
  assert.deepEqual(painted.body.paintable, drawn);
  assert.deepEqual(painted.indexModel.paintable, drawn);
  const plain = await bakeFixture('humanoid');
  assert(!Object.hasOwn(plain.body, 'paintable'));
  assert(!Object.hasOwn(plain.indexModel, 'paintable'));
  const entries = [painted.indexModel, { ...plain.indexModel, id: 'plain' }];
  const [, json] = itemAt(mobIndexFiles(new Map([['fixture.pack', entries]])), 0);
  /** @type {typeof entries} */
  const listed = JSON.parse(json);
  for (const entry of listed)
    assert.deepEqual(
      entry,
      entries.find(({ id }) => id === entry.id),
    );
  assert.deepEqual(
    mobIndexFiles(new Map([['fixture.pack', entries]])),
    mobIndexFiles(new Map([['fixture.pack', [...entries].reverse()]])),
  );
});

test('the files a run over mob rows names are the files it wrote, the packs’ indexes included', async () => {
  const root = mkdtempSync(join(tmpdir(), 'actor-files-'));
  try {
    const out = join(root, 'out');
    const { readSeveredParts } = await import('../severedParts.mjs');
    const plan = (await readSeveredParts())[0];
    assert.ok(plan, 'a mob row severs parts');
    const rows = readMobRows().filter(({ id }) => id === plan.source.id);
    const store = mobStore(join(root, 'cache'));
    const run = exportMobs(rows, {
      out,
      store,
      plans: new Map([[plan.source.id, plan]]),
      indexes: true,
      log: () => {},
    });
    assert.equal(run.failed, false);
    const written = readdirSync(out, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => relative(out, join(entry.parentPath, entry.name)));
    assert.deepEqual([...run.files].sort(), written.sort());
    assert.ok(written.length > rows.length, 'every row writes its files');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('a mob served from the cache writes the bytes a fresh bake does, without baking again', async () => {
  const { treeMismatches } = await import('../check-built.mjs');
  const root = mkdtempSync(join(tmpdir(), 'actor-cache-'));
  try {
    const row = itemAt(readMobRows(), 0);
    const store = mobStore(join(root, 'cache'));
    const first = present(exportMob(row, join(root, 'stored'), store).entry, 'a stored bake has an entry');
    const again = present(exportMob(row, join(root, 'served'), store).entry, 'a served bake has an entry');
    exportMob(row, join(root, 'fresh'));
    assert.deepEqual([first.reused, again.reused, again.key], [false, true, first.key]);
    assert.deepEqual(treeMismatches(join(root, 'fresh'), join(root, 'served')), []);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
