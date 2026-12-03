// @ts-check
// Clip paths are a contract consumers name, and a game lists a group's choices (`standing/move/<name>`,
// `standing/attack/<name>`, `standing/flinch/light`). A humanoid template files its clips at one path for every row
// (`standing/walk`), so a row that names its clips (`clip_paths` in models/mobs.json) has the bake move each clip to its
// path: one mapping per row, and the shared humanoid baking stays as the other rows read it. The clip leaves its old
// path, since a path that is both a clip and a group has no JSON shape.
/** @import { Clips } from './actorFrame.mjs' */
import { isClipNode } from '../site/clipFrames.mjs';

/** @typedef {Record<string, unknown>} Node */

/**
 * @param {Node} tree
 * @param {readonly string[]} path
 * @returns {Node | undefined} the node at `path` of `tree`, or undefined where the path leaves it
 */
function nodeAt(tree, path) {
  /** @type {Node | undefined} */
  let node = tree;
  for (const key of path) {
    /** @type {unknown} */
    const child = node && !isClipNode(node) ? node[key] : undefined;
    node = typeof child === 'object' && child !== null ? /** @type {Node} */ (child) : undefined;
  }
  return node;
}

/**
 * Moves each clip of `paths` to its new path. Refuses a mapping with no clip to move, or whose new path is taken or
 * runs through a clip.
 * @template {Clips} Baked
 * @param {Baked} clips
 * @param {Readonly<Record<string, string>>} [paths] old path to new path, each of keys joined by `/`
 * @returns {Baked}
 */
export function moveClips(clips, paths = {}) {
  const moved = /** @type {Node} */ (structuredClone(clips));
  for (const [from, to] of Object.entries(paths)) {
    const old = from.split('/');
    const clip = nodeAt(moved, old);
    const home = nodeAt(moved, old.slice(0, -1));
    if (!clip || !home || !isClipNode(clip)) throw new Error(`clip_paths: ${from} is no clip to move`);
    delete home[/** @type {string} */ (old.at(-1))];
    const path = to.split('/');
    /** @type {Node} */
    let group = moved;
    for (const key of path.slice(0, -1)) {
      group[key] ??= {};
      const next = /** @type {Node} */ (group[key]);
      if (isClipNode(next)) throw new Error(`clip_paths: ${to} runs through the clip ${key}`);
      group = next;
    }
    const leaf = /** @type {string} */ (path.at(-1));
    if (leaf in group) throw new Error(`clip_paths: ${to} is taken`);
    group[leaf] = clip;
  }
  return /** @type {Baked} */ (moved);
}
