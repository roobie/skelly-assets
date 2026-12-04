// @ts-check
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
/** @import { Object3D } from 'three' */
/** @import { Sidecar } from '../wields.mjs' */
import { Box3, Matrix4, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { gunMovers, heldItem, partOfNode } from '../../site/heldMotion.mjs';
import { lookup } from '../../site/lookup.mjs';
import { perAxis } from '../packages/construct/src/foundation/math.ts';
import { dollTree, heldThings, repo } from './doll-tree.mjs';

// The pose page moves a held gun's parts by the motions its sidecar gives them, found through the nodes the glTF
// loader hands back, whose names it has rewritten: a part must still find its motion there. An action part must slide
// its whole stroke, its slide's direction times its travel, by the clock, as the press check's hand on the handle
// follows it; a part moving outside the action, such as the port cover, turns its hinge's angle by the clock.
/** @param {NonNullable<Sidecar['gun']>} gun */
const partStrokes = ({ action }) => {
  assert.ok(action?.parts, 'the gun has an action that names its parts');
  return new Map(
    Object.values(action.parts).map(({ node, motion }) => {
      const slide = motion.stages.find((stage) => stage.kind === 'slide');
      assert.ok(slide, `${node} slides`);
      const { direction, travel } = slide;
      return [partOfNode(node), perAxis((axis) => direction[axis] * travel)];
    }),
  );
};
const { built, manifest, thingOf } = dollTree({ held: true });
const { pressCheck } = heldThings();
const model = pressCheck.rifle;
/** @type {Readonly<Record<string, number>>} */
const moved = JSON.parse(readFileSync(join(repo, 'models/poses/press-4-retracted.json'), 'utf8')).moved[model];

test('a moved pose slides each action part along its stroke and stands each other part at its clock', async () => {
  const entry = manifest.models.find(({ id }) => id === model);
  assert.ok(entry, `the built tree holds ${model}`);
  const bytes = readFileSync(join(built, entry.pack, entry.path));
  const { scene } = await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer, '');
  const { gun } = thingOf(model);
  assert.ok(gun, `the sidecar of ${model} holds a gun`);
  const movers = gunMovers(gun);
  const { obj, move } = heldItem({ scene, movers }, model);
  const strokes = partStrokes(gun);
  /** @param {string} part */
  const nodeOf = (part) => {
    /** @type {Object3D[]} */
    const found = [];
    obj.traverse((node) => {
      if (node.userData.part === part) found.push(node);
    });
    const node = found.at(-1);
    assert.ok(node, `${model} holds a ${part} node`);
    return node;
  };
  // A part's own point, its mesh's centre, where the part now holds it: a hinge may turn about the part's origin,
  // which then stays put while the rest of the part swings.
  const centres = Object.fromEntries(
    Object.keys(moved).map((part) => {
      const node = nodeOf(part);
      node.updateMatrixWorld(true);
      const box = new Box3().setFromObject(node);
      return [part, box.getCenter(new Vector3()).applyMatrix4(node.matrixWorld.clone().invert())];
    }),
  );
  /** @param {string} part */
  const pointOf = (part) => {
    const node = nodeOf(part);
    return lookup(centres, part, 'centre')
      .clone()
      .applyMatrix4(new Matrix4().compose(node.position, node.quaternion, node.scale));
  };
  // Turned by hand about the sidecar's own hinge, so the check does not lean on the motion package it checks.
  /**
   * @param {string} part
   * @param {number} clock
   */
  const hinged = (part, clock) => {
    const mover = movers.find(({ node }) => partOfNode(node) === part);
    assert.ok(mover, `${model} gives a motion for ${part}`);
    const { stages } = mover.motion;
    assert.deepEqual(
      stages.map(({ kind }) => kind),
      ['hinge'],
      `${part} turns on one hinge`,
    );
    const [stage] = stages;
    assert.ok(stage?.kind === 'hinge', `${part}'s one stage is a hinge`); // narrows the stage for its axis and angle
    const { axis, angle } = stage;
    const pivot = new Vector3(...axis.from);
    const along = new Vector3(...axis.to).sub(pivot).normalize();
    return lookup(rest, part, 'rest point')
      .clone()
      .sub(pivot)
      .applyAxisAngle(along, (angle * clock * Math.PI) / 180)
      .add(pivot);
  };
  const rest = Object.fromEntries(Object.keys(moved).map((part) => [part, pointOf(part)]));
  assert.ok(
    Object.keys(moved).some((part) => strokes.has(part)),
    'the pose moves an action part',
  );
  move(moved);
  for (const [part, clock] of Object.entries(moved)) {
    const stroke = strokes.get(part);
    const at = lookup(rest, part, 'rest point');
    const want = stroke ? at.clone().add(new Vector3(...stroke).multiplyScalar(clock)) : hinged(part, clock);
    assert.ok(want.distanceTo(at) > 1e-3, `${part} moves`);
    assert.ok(
      pointOf(part).distanceTo(want) < 1e-6,
      `${part} stands at ${pointOf(part).toArray()}, wanted ${want.toArray()}`,
    );
  }
  move();
  for (const [part, at] of Object.entries(rest)) assert.ok(pointOf(part).distanceTo(at) < 1e-9, `${part} rests`);
});
