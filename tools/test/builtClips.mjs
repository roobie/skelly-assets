// @ts-check
// Reading a baked clips file by path, where an absent entry or one of another kind fails by name. A module of its own
// that a test imports once the Jsonnet sources are installed, since it reaches the bake's code.
/** @import { BuiltClips, BuiltLeaf, BuiltSet, ClipTreeOf } from '../plainClips.mjs' */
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
