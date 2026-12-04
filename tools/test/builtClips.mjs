// @ts-check
// Reading a baked clips file by path, where an absent entry or one of another kind fails by name. A module of its own
// that a test imports once the Jsonnet sources are installed, since it reaches the bake's code.
/** @import { BuiltClips, BuiltDelta, BuiltLeaf, BuiltOverlay, BuiltPose, BuiltSet, ClipTreeOf, IdleMotion } from '../plainClips.mjs' */
import assert from 'node:assert/strict';
import { lookup } from '../../site/lookup.mjs';
import { isClipOf } from '../plainClips.mjs';

/**
 * The clip at `path`.
 * @param {BuiltClips} clips
 * @param {string} path keys joined by `/`
 * @returns {BuiltLeaf}
 */
export function leafAt(clips, path) {
  /** @type {ClipTreeOf<BuiltLeaf>} */
  let node = clips;
  for (const key of path.split('/')) {
    assert.ok(!isClipOf(node), `${path} runs through a clip before ${key}`);
    node = lookup(node, key, `entry of ${path} in the clips file,`);
  }
  assert.ok(isClipOf(node), `${path} is no clip`);
  return node;
}

/**
 * @param {BuiltLeaf} clip
 * @returns {clip is BuiltPose}
 */
const isPose = (clip) => clip.kind === 'pose';

/**
 * @param {BuiltLeaf} clip
 * @returns {clip is BuiltOverlay}
 */
export const isOverlay = (clip) => clip.kind === 'overlay';

/**
 * @param {BuiltLeaf} clip
 * @returns {clip is BuiltDelta}
 */
const isJointDelta = (clip) => clip.kind === 'jointDelta';

/**
 * @param {BuiltLeaf} clip
 * @returns {clip is IdleMotion}
 */
const isIdleMotion = (clip) => clip.kind === undefined;

/**
 * The reader of the clips of one kind: the clip at a path of a clips file, which must be of that kind.
 * @template {BuiltLeaf} Leaf
 * @param {(clip: BuiltLeaf) => clip is Leaf} isKind
 * @param {string} kind
 */
const readerOf = (isKind, kind) => {
  /**
   * @param {BuiltClips} clips
   * @param {string} path keys joined by `/`
   * @returns {Leaf}
   */
  return (clips, path) => {
    const clip = leafAt(clips, path);
    assert.ok(isKind(clip), `${path} is no ${kind}`);
    return clip;
  };
};

export const poseAt = readerOf(isPose, 'pose clip');
export const overlayAt = readerOf(isOverlay, 'overlay clip');
export const deltaAt = readerOf(isJointDelta, 'joint delta clip');
export const motionAt = readerOf(isIdleMotion, 'idle motion');

/**
 * The clips file with the clip at `path` replaced, the file itself left as it was.
 * @param {BuiltSet} set
 * @param {string} path keys joined by `/`
 * @param {BuiltLeaf} clip
 * @returns {BuiltSet}
 */
export function replacedIn(set, path, clip) {
  const [key, ...rest] = path.split('/');
  assert.ok(key !== undefined, 'a clip has a path');
  if (rest.length === 0) return { ...set, [key]: clip };
  const group = lookup(set, key, 'group of clips');
  assert.ok(!isClipOf(group), `${key} is a clip, not a group of them`);
  return { ...set, [key]: replacedIn(group, rest.join('/'), clip) };
}
