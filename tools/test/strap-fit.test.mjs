/** @import { BoxesMesh, PointBounds } from './boxes.mjs' */
/** @import { Vec3 } from '../packages/construct/src/foundation/math.ts' */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { anchorFindings, formFile, frameFindings, strapFindings, treeStrapFindings } from '../strap-fit.mjs';
import { boxes } from './boxes.mjs';

// A box head 40 mm wide and 50 mm deep, and a strap drawn on a 2 mm grain with a two-voxel wall round a plan of the
// same size, its inner faces standing `gap` off that plan on each side, centred `shift` along z in the gear frame.
const GRAIN = 0.002;
const WALL = 2 * GRAIN;
/** @type {[x: number, z: number]} */
const HALF = [0.02, 0.025];
/** @param {{ gap?: number; back?: number; left?: number; shift?: number }} [offsets] */
const strapRound = ({ gap = GRAIN, back = gap, left = gap, shift = 0 } = {}) => {
  const [x, z] = HALF;
  /**
   * @param {number} minX
   * @param {number} maxX
   * @param {number} minZ
   * @param {number} maxZ
   * @returns {PointBounds}
   */
  const box = (minX, maxX, minZ, maxZ) => [
    [minX, -0.004, minZ + shift],
    [maxX, 0.004, maxZ + shift],
  ];
  return boxes(
    box(x + left, x + left + WALL, -z - back - WALL, z + gap + WALL),
    box(-x - gap - WALL, -x - gap, -z - back - WALL, z + gap + WALL),
    box(-x - gap, x + left, z + gap, z + gap + WALL),
    box(-x - gap, x + left, -z - back - WALL, -z - back),
  );
};
/**
 * @param {number} y
 * @param {number} z
 */
const headAt = (y, z) =>
  boxes([
    [-HALF[0], y - 0.03, z - HALF[1]],
    [HALF[0], y + 0.01, z + HALF[1]],
  ]);
const level = { frame: { height: 0, turn: 0 }, worn: { at: 0, turn: 0 } };
/**
 * @param {BoxesMesh} strap
 * @param {BoxesMesh} [head]
 */
const findings = (strap, head = headAt(0, 0), place = level) =>
  strapFindings({ head, strap, grain: GRAIN, ...place, model: 'gear' });

test('a strap a voxel off the head, its corners a diagonal off, fits where the head frame and the worn place seat it', () => {
  const place = { frame: { height: 0.75, turn: 90 }, worn: { at: 0.25, turn: 90 } };
  assert.deepEqual(findings(strapRound({ shift: -0.01 }), headAt(1, 0.01), place), []);
  assert.notDeepEqual(findings(strapRound({ shift: -0.01 }), headAt(1, -0.01), place), []);
});

test('a strap standing further than a voxel diagonal off the head is reported', () => {
  const [only, ...rest] = findings(strapRound({ back: 2 * GRAIN }));
  assert.deepEqual(rest, []);
  assert.ok(only, 'the strap is reported');
  assert.match(only, /^gear: \d+ of \d+ samples of the strap's inner face stand further off the head/);
});

test('a strap whose inner face lies inside the head is reported', () => {
  const [only, ...rest] = findings(strapRound({ left: -GRAIN }));
  assert.deepEqual(rest, []);
  assert.ok(only, 'the strap is reported');
  assert.match(only, /^gear: \d+ of \d+ samples of the strap's inner face lie inside the head/);
});

// Strap anchors on the box head's left side, the inner anchor `gap` off it and the outer a wall further out, in the
// gear frame; a half turn about y in all carries the gear frame's -x onto the head's +x.
/**
 * @param {{ gap?: number; inner?: number; outer?: number }} [offsets]
 * @returns {Record<string, Vec3>}
 */
const leftAnchors = ({ gap = GRAIN, inner = -(HALF[0] + gap), outer = inner - WALL } = {}) => ({
  strap_left_inner: [inner, 0, 0],
  strap_left_outer: [outer, 0, 0],
});
const turned = { frame: { height: 0.75, turn: 90 }, worn: { at: 0.25, turn: 90 } };
/** @param {Record<string, Vec3>} anchors */
const anchorsFit = (anchors) => anchorFindings({ head: headAt(1, 0), anchors, ...turned, model: 'gear' });

test('strap anchors fit where the head lies within the strap thickness inward of the inner anchor', () => {
  assert.deepEqual(anchorsFit(leftAnchors()), []);
  const [only, ...rest] = anchorsFit(leftAnchors({ gap: 3 * GRAIN }));
  assert.deepEqual(rest, []);
  assert.ok(only, 'the anchors are reported');
  assert.match(only, /^gear: looking in from its left strap's inner anchor .*, the head lies 6\.0 mm off/);
});

test('strap anchors naming the outer face as the inner one are reported', () => {
  const swapped = leftAnchors({ inner: -(HALF[0] + GRAIN + WALL), outer: -(HALF[0] + GRAIN) });
  const [first] = anchorsFit(swapped);
  assert.ok(first, 'the anchors are reported');
  assert.match(first, /^gear: looking in from its left strap's inner anchor .*, the head is missed/);
});

test("the bust's head frame anchor is held to the frame the head gear is fitted in", () => {
  const frame = { height: 0.75, turn: 180 };
  assert.deepEqual(frameFindings({ headFrame: [1e-16, 0.75, 0], frame }), []);
  assert.deepEqual(frameFindings({ headFrame: [0, 0.76, 0], frame }), [
    'player_bust: its head_frame anchor (0.000, 0.760, 0.000) is not where the head gear is fitted, ' +
      '(0.000, 0.750, 0.000) (models/head-band.libsonnet, frame)',
  ]);
  assert.equal(frameFindings({ headFrame: [0, 0.75, 0.004], frame }).length, 1);
  assert.deepEqual(frameFindings({ headFrame: undefined, frame }), ['player_bust: no head_frame anchor']);
});

test('an empty table of band-fitted models is a finding, not a pass', () => {
  assert.deepEqual(treeStrapFindings('', { models: [] }, undefined, {}), [
    'models/head-band.libsonnet wears no band-fitted model',
  ]);
});

test("a model is read in voxels from its own path, and smooth from its copy's, which a mob has not", () => {
  const entry = {
    id: 'gear',
    pack: 'fixture.a',
    path: 'assets/models/gear.glb',
    smooth: { pack: 'fixture.a.smooth', path: 'assets/models/gear.glb' },
  };
  assert.equal(formFile(entry, 'voxel'), 'fixture.a/assets/models/gear.glb');
  assert.equal(formFile(entry, 'smooth'), 'fixture.a.smooth/assets/models/gear.glb');
  assert.throws(() => formFile({ ...entry, smooth: undefined }, 'smooth'), /gear has no smooth copy/);
});
