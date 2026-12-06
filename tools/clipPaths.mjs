// Clip paths are a contract consumers name, and a game lists a group's choices (`standing/move/<name>`,
// `standing/attack/<name>`, `standing/flinch/light`). A humanoid template files its clips at one path for every row
// (`standing/walk`), so a row that names its clips (`clip_paths` in models/mobs.json) has the bake move each clip to its
// path: one mapping per row, and the shared humanoid baking stays as the other rows read it. The clip leaves its old
// path, since a path that is both a clip and a group has no JSON shape.
/** @import { Clips } from './actorFrame.mjs' */
import { clipEntries, isClipNode, nodeAt } from '../site/clipFrames.mjs';

/** @typedef {Record<string, unknown>} Node */

/**
 * @param {unknown} value
 * @returns {value is Node}
 */
const isGroupOrClip = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);

// A path's keys. A key is a name of the clips file's own: an empty one (a doubled or trailing `/`) names nothing, and
// `__proto__` would be written to the group's prototype, not to the group.
/**
 * @param {unknown} path
 * @param {string} where
 */
function keysOf(path, where) {
  if (typeof path !== 'string') throw new Error(`clip_paths: ${where} is moved to ${JSON.stringify(path)}, no path`);
  const keys = path.split('/');
  if (keys.some((key) => key === '' || key === '__proto__'))
    throw new Error(`clip_paths: ${JSON.stringify(path)} has a key that names no clip or group`);
  return keys;
}

/**
 * Moves each clip of `paths` to its new path, all at once: every clip is taken from the path the template filed it
 * at, so the order of the mapping's keys changes nothing and a path one clip leaves is free for another. Refuses a
 * mapping with no clip to move, one whose new path is no path, is taken or runs through a clip, and one that takes a
 * clip out of its stance, the path's first key: an overlay or a joint delta is drawn over its stance's idle (tools/
 * actorRigClips.mjs, `stanceBase`), so under another stance the rigged animation would no longer be the clip. A group
 * a move leaves empty goes with it.
 * @template {Clips} Baked
 * @param {Baked} clips
 * @param {Readonly<Record<string, string>>} [paths] old path to new path, each of keys joined by `/`
 * @returns {Baked}
 */
export function moveClips(clips, paths = {}) {
  const moved = /** @type {Node} */ (structuredClone(clips));
  const moves = Object.entries(paths).map(([from, to]) => {
    const old = keysOf(from, from);
    const path = keysOf(to, from);
    if (old[0] !== path[0])
      throw new Error(`clip_paths: ${from} would leave its stance for ${to}, and is drawn over the idle of its own`);
    const clip = nodeAt(moved, old);
    if (!clip || !isClipNode(clip)) throw new Error(`clip_paths: ${from} is no clip to move`);
    return { to, old, path, clip };
  });
  for (const { old } of moves) {
    const home = /** @type {Node} */ (nodeAt(moved, old.slice(0, -1)));
    delete home[/** @type {string} */ (old.at(-1))];
  }
  for (const { to, path, clip } of moves) {
    /** @type {Node} */
    let group = moved;
    for (const key of path.slice(0, -1)) {
      if (!Object.hasOwn(group, key)) group[key] = {};
      const next = group[key];
      if (!isGroupOrClip(next) || isClipNode(next)) throw new Error(`clip_paths: ${to} runs through the clip ${key}`);
      group = next;
    }
    const leaf = /** @type {string} */ (path.at(-1));
    if (Object.hasOwn(group, leaf)) throw new Error(`clip_paths: ${to} is taken`);
    group[leaf] = clip;
  }
  // The groups the moves emptied, deepest first, so a group left holding only an empty group goes too.
  for (const { old } of moves)
    for (let depth = old.length - 1; depth > 0; depth--) {
      const group = nodeAt(moved, old.slice(0, depth));
      if (!group || isClipNode(group) || Object.keys(group).length > 0) break;
      const parent = /** @type {Node} */ (nodeAt(moved, old.slice(0, depth - 1)));
      delete parent[/** @type {string} */ (old[depth - 1])];
    }
  return /** @type {Baked} */ (moved);
}

/**
 * The clips a clips tree holds inside another clip, at any depth, as `<clip's path> holds a clip at <path in it>`. A
 * path is a clip or a group and never both: a reader that plays the outer clip would hide the inner one from a reader
 * that lists the tree. A clip's lists are its own data, its frames and motions, and hold no clip.
 * @param {Readonly<Record<string, unknown>>} clips
 * @returns {string[]}
 */
export function nestedClips(clips) {
  /**
   * @param {Readonly<Record<string, unknown>>} node
   * @param {readonly string[]} within
   * @returns {string[]}
   */
  const under = (node, within) =>
    Object.entries(node).flatMap(([key, child]) => {
      if (!isGroupOrClip(child)) return [];
      const path = [...within, key];
      return isClipNode(child) ? [path.join('/')] : under(child, path);
    });
  return [...clipEntries(clips)].flatMap(([path, clip]) =>
    under(clip, []).map((inner) => `${path.join('/')} holds a clip at ${inner}`),
  );
}
