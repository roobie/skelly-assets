/** @import { Transform, Vec3 } from '../packages/construct/src/foundation/math.ts' */
/** @import { BuiltBone, Eye } from '../dollRig.mjs' */
/** @import { SkeletonFile } from '../ual-skeleton.mjs' */
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import {
  add,
  applyPoint,
  dot,
  IDENTITY_M,
  length,
  mulMV,
  normalize,
  quatToMat3,
  scale,
  sub,
  transformOf,
  transpose,
} from '../../site/kinematics.mjs';
import { lookup } from '../../site/lookup.mjs';
import { restMeshes } from '../dollRig.mjs';
import { exportDollRigs, treeMeshes } from '../dollRigExport.mjs';
import { pointAt } from '../dress.mjs';
import { glbJson, writeGlb } from '../glb.mjs';
import { boneIn } from '../keyFrames.mjs';
import { perAxis } from '../packages/construct/src/foundation/math.ts';
import { boneTransforms } from '../packages/mobgen/src/core/pose.ts';
import { modelGrain } from '../shapeProbe.mjs';
import { GLB } from '../ual-skeleton.mjs';
import { boneMoves, ualClips } from '../ualClip.mjs';
import { dollTree, repo } from './doll-tree.mjs';
import { itemAt } from './itemAt.mjs';

// Every doll, since the rig export writes each doll's rig.
const { doll, rig, built, manifest } = dollTree({ doll: 'ual', everyDoll: true });
// The mannequin's node tree as a game holds it at one key of a clip, or at rest with none.
const { nodes: posedNodes } = ualClips(repo);
// The clips and keys the mannequin is played at, and with them rest.
const CLIPS = ['Walk_Loop', 'Idle_Loop'];
const KEYS = [0, 7, 19];
/** @type {[string | null, number][]} */
const PLAYS = [[null, 0]];
for (const clip of CLIPS) for (const key of KEYS) PLAYS.push([clip, key]);

// A point of a bone's part, in the part's own model frame, where a game seats it: under the bone's node by the
// bone's bind alone.
/**
 * @param {ReadonlyMap<string, Transform>} nodes
 * @param {BuiltBone} bone
 * @param {Vec3} q
 * @returns {Vec3}
 */
const seated = (nodes, bone, q) => {
  const { rotation, translation, scale } = bone.bind.rest;
  return applyPoint(
    transformOf(nodes, bone.id),
    add(mulMV(quatToMat3(rotation), [q[0] * scale[0], q[1] * scale[1], q[2] * scale[2]]), translation),
  );
};
// A point of the doll frame in a bone's part's own model frame, undoing where the doll places the part copy.
/**
 * @param {BuiltBone} bone
 * @param {Vec3} p
 * @returns {Vec3}
 */
const inPart = (bone, p) => {
  const copies = doll.parts.get(bone.bind.part);
  assert.ok(copies, `the doll has no part ${bone.bind.part}`);
  const copy = copies.find(({ side }) => side === bone.bind.side);
  assert.ok(copy, `the doll has no ${bone.bind.side} copy of ${bone.bind.part}`);
  const unturned = mulMV(copy.turn ? transpose(quatToMat3(copy.turn)) : IDENTITY_M, sub(p, copy.at));
  return copy.mirror ? [-unturned[0], unturned[1], unturned[2]] : unturned;
};

test("the UAL mannequin's rest seats every part where the doll stands it", () => {
  const nodes = posedNodes(null, 0);
  for (const bone of rig.bones) {
    const miss = Math.hypot(...sub(seated(nodes, bone, [0, 0, 0]), bone.head));
    assert.ok(miss < 1e-4, `${bone.id} rests ${miss} m off its head`);
  }
});

// The Head node rests turned off the model's axes, so the authored eye taken as is under it would stand off where the
// doll looks from: the eye the rig file carries, under the mannequin's own node, is the authored eye at rest, which
// lies between the bust's drawn eyes, behind them where the eyeballs' centres lie.
test("the exported eye, under the mannequin's Head node at rest, lies between the bust's eyes", () => {
  const { eye } = rig;
  assert.ok(eye, 'the UAL doll has an eye');
  const { files, dolls } = exportDollRigs(built, manifest, repo);
  const file = itemAt(
    files,
    dolls.findIndex(({ id }) => id === 'ual'),
  );
  /** @type {{ eye?: Eye }} */
  const written = JSON.parse(readFileSync(join(built, file), 'utf8'));
  assert.ok(written.eye, `${file} carries an eye`);
  assert.equal(written.eye.bone, eye.bone);
  const bone = boneIn(rig, eye.bone);
  const node = transformOf(posedNodes(null, 0), bone.id);
  const seat = applyPoint(node, written.eye.at);
  const authored = add(bone.head, eye.at);
  const miss = length(sub(seat, authored));
  assert.ok(miss < 1e-4, `the exported eye lies ${miss} m off the authored one`);
  const unconverted = length(sub(applyPoint(node, eye.at), authored));
  assert.ok(unconverted > 1e-3, `the Head node rests too near unturned to tell the frames apart: ${unconverted} m`);
  const left = lookup(doll.anchors, 'eye_left', 'anchor');
  const right = lookup(doll.anchors, 'eye_right', 'anchor');
  const off = sub(seat, scale(add(left, right), 1 / 2));
  const across = Math.abs(dot(off, normalize(sub(left, right))));
  assert.ok(across < 1e-3, `the eye lies ${across} m off the eyes' midpoint toward one of them`);
  assert.ok(off[2] < 0 && length(off) < length(sub(left, right)) / 2, `the eye lies [${off}] off the eyes' midpoint`);
});

// Each joint carried twice, by the part above it (the point of its flesh the joint was at) and by the part below (its
// own origin), lands in one place however the clip turns the two nodes.
for (const clip of CLIPS) {
  test(`every part stays seated at its joint as ${clip} plays`, () => {
    for (const key of KEYS) {
      const nodes = posedNodes(clip, key);
      for (const bone of rig.bones) {
        if (bone.parent === null) continue;
        const parent = boneIn(rig, bone.parent);
        const above = seated(nodes, parent, inPart(parent, bone.head));
        const below = seated(nodes, bone, [0, 0, 0]);
        const miss = Math.hypot(...sub(above, below));
        assert.ok(miss < 1e-4, `${clip} key ${key}: ${bone.id} lies ${miss} m off its joint on ${parent.id}`);
      }
    }
  });
}

// A leaf part's origin is checked above, which a part turned about it keeps; a digit's tip, the middle of its flesh's
// far face, lands on the skeleton's leaf beyond it, the point the clip carries the bone's end to. The flesh is drawn
// hanging down its part's y, so the far face is the one of least y. It is voxelised at its model's grain, which moves
// each coordinate of the face's middle up to half a grain off the tip as drawn, and a leaning digit's last upright step
// (avatarLimbs.ts, `digit`) stops a little short of its tail: within a grain in all, where a digit turned off its bone
// by a grain at its tip misses. Head is no leaf here: the mannequin's skeleton ends at its head's joint, with no leaf
// beyond to land on. The ball's leaf ends the toes short of the shoe's toe, which is flesh set by hand (`toeReach`,
// models/dolls/ual/measures.libsonnet), so the toes land on no leaf either.
/** @type {SkeletonFile} */
const { bones: skeleton } = JSON.parse(readFileSync(join(repo, 'models/dolls/ual/skeleton.json'), 'utf8'));
const rest = restMeshes(rig, doll.sites, treeMeshes(built, manifest));
/** @param {BuiltBone} bone */
const tip = (bone) => {
  const body = rest.body.find((own) => own.bone === bone.id);
  assert.ok(body, `the rest doll draws no body for ${bone.id}`);
  const { positions } = body.mesh;
  const flesh = Array.from({ length: positions.length / 3 }, (_, i) => inPart(bone, pointAt(positions, 3 * i)));
  const foot = Math.min(...flesh.map(([, y]) => y));
  const face = flesh.filter(([, y]) => y - foot < 1e-6);
  return perAxis((axis) => {
    const along = face.map((p) => p[axis]);
    return (Math.min(...along) + Math.max(...along)) / 2;
  });
};
/** @param {BuiltBone} bone */
const grainOf = (bone) => {
  const { model } = itemAt(doll.sites, bone.bind.site);
  const entry = manifest.models.find(({ id }) => id === model);
  assert.ok(entry, `the built tree holds no ${model}`);
  return modelGrain(glbJson(readFileSync(join(built, entry.pack, entry.path))));
};
const leaves = Object.entries(skeleton)
  .filter(([name]) => name.includes('_leaf'))
  .flatMap(([name, { parent }]) => {
    const bone = rig.bones.find(({ id }) => id === parent);
    return bone?.digit ? [{ name, bone, tip: tip(bone), grain: grainOf(bone) }] : [];
  });

test("every digit's tip lands on the skeleton leaf beyond it, at rest and as the clips play", () => {
  assert.equal(leaves.length, 10, 'each hand ends four fingers and a thumb at a skeleton leaf');
  for (const [clip, key] of PLAYS) {
    const nodes = posedNodes(clip, key);
    for (const { name, bone, tip, grain } of leaves) {
      const miss = Math.hypot(...sub(seated(nodes, bone, tip), transformOf(nodes, name).t));
      assert.ok(miss < grain, `${clip ?? 'rest'} key ${key}: ${bone.id} ends ${miss} m off ${name}`);
    }
  }
});

// A bone's move from rest carries a point of the doll at rest where the bone's bind seats it under the posed node, and
// at rest every bone stays where it is.
test("each bone's move from rest carries its part where the posed node seats it", () => {
  const still = boneMoves(rig, posedNodes(null, 0));
  const unposed = boneTransforms(rig.bones, { root: [0, 0, 0], rotations: {} });
  for (const bone of rig.bones) {
    const miss = Math.hypot(
      ...sub(applyPoint(transformOf(still, bone.id), bone.tail), applyPoint(transformOf(unposed, bone.id), bone.tail)),
    );
    assert.ok(miss < 1e-4, `${bone.id} moves ${miss} m at rest`);
  }
  const nodes = posedNodes('Sprint_Loop', 5);
  const moves = boneMoves(rig, nodes);
  for (const bone of rig.bones) {
    const q = inPart(bone, bone.tail);
    const miss = Math.hypot(...sub(applyPoint(transformOf(moves, bone.id), bone.tail), seated(nodes, bone, q)));
    assert.ok(miss < 2e-4, `${bone.id}'s tail lies ${miss} m off where its node seats it`);
  }
});

test('a mannequin with an unnamed node is refused', () => {
  const root = mkdtempSync(join(tmpdir(), 'ual-clip-'));
  try {
    mkdirSync(dirname(join(root, GLB)), { recursive: true });
    writeFileSync(join(root, GLB), writeGlb({ nodes: [{}], scenes: [{ nodes: [0] }] }, []));
    assert.throws(() => ualClips(root).nodes(null, 0), { message: 'node 0 has no name' });
  } finally {
    rmSync(root, { recursive: true });
  }
});
