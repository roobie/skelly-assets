/** @import { Clips, KindedClip } from '../actorFrame.mjs' */
/** @import { Clip } from '../../site/clipFrames.mjs' */
import assert from 'node:assert/strict';
import test from 'node:test';
import { clipEntries, nodeAt } from '../../site/clipFrames.mjs';
import { moveClips, nestedClips } from '../clipPaths.mjs';

// A clip carries a field no kind needs, so a move that rebuilds a clip from the fields it knows is caught.
/**
 * @param {'pose' | 'overlay'} kind
 * @returns {KindedClip & Pick<Clip, 'loop'>}
 */
const clip = (kind) =>
  kind === 'pose'
    ? { kind, loop: false, frames: [{ root: [0, 0, 0], rotations: {} }] }
    : { kind, loop: false, frames: [{ angles: {} }] };
/** @returns {Clips} */
const clips = () => ({ standing: { idle: clip('pose'), walk: clip('pose'), attack: clip('overlay') } });
/** @param {Clips} tree */
const paths = (tree) => [...clipEntries(tree)].map(([path]) => path.join('/')).sort();

test('a clip moves to its new path and is no longer at the old one', () => {
  const moved = moveClips(clips(), { 'standing/walk': 'standing/move/trudge' });
  assert.deepEqual(paths(moved), ['standing/attack', 'standing/idle', 'standing/move/trudge']);
  assert.deepEqual(nodeAt(moved, ['standing', 'move', 'trudge']), clip('pose'));
});

test('a clip moves under the path it was at, which is then a group', () => {
  const moved = moveClips(clips(), { 'standing/attack': 'standing/attack/lunge-grab' });
  assert.deepEqual(paths(moved), ['standing/attack/lunge-grab', 'standing/idle', 'standing/walk']);
});

test('moving leaves the clips it is given as they were', () => {
  const given = clips();
  moveClips(given, { 'standing/walk': 'standing/move/trudge' });
  assert.deepEqual(given, clips());
});

test('a mapping that moves nothing leaves the clips as they were', () => {
  assert.deepEqual(moveClips(clips()), clips());
});

test('a move is refused where there is no clip, where the path is taken, or where it runs through a clip', () => {
  assert.throws(() => moveClips(clips(), { 'standing/run': 'standing/move/run' }), /standing\/run is no clip/);
  assert.throws(() => moveClips(clips(), { 'standing/move': 'standing/x' }), /standing\/move is no clip/);
  assert.throws(() => moveClips(clips(), { 'standing/walk': 'standing/idle' }), /standing\/idle is taken/);
  assert.throws(() => moveClips(clips(), { 'standing/walk': 'standing/idle/walk' }), /runs through the clip idle/);
});

test('a mapping moves every clip from where the template filed it, whatever the order of its keys', () => {
  for (const mapping of [
    { 'standing/walk': 'standing/attack', 'standing/attack': 'standing/walk' },
    { 'standing/attack': 'standing/walk', 'standing/walk': 'standing/attack' },
  ]) {
    const moved = moveClips(clips(), mapping);
    assert.deepEqual(paths(moved), ['standing/attack', 'standing/idle', 'standing/walk']);
    assert.deepEqual(nodeAt(moved, ['standing', 'walk']), clip('overlay'));
    assert.deepEqual(nodeAt(moved, ['standing', 'attack']), clip('pose'));
  }
  // A path one clip leaves is free for another, in either order of the keys.
  for (const mapping of [
    { 'standing/walk': 'standing/move/trudge', 'standing/attack': 'standing/walk' },
    { 'standing/attack': 'standing/walk', 'standing/walk': 'standing/move/trudge' },
  ]) {
    const moved = moveClips(clips(), mapping);
    assert.deepEqual(paths(moved), ['standing/idle', 'standing/move/trudge', 'standing/walk']);
    assert.deepEqual(nodeAt(moved, ['standing', 'walk']), clip('overlay'));
  }
});

test('a clip is refused another stance, whose idle it was not drawn over', () => {
  assert.throws(
    () => moveClips(clips(), { 'standing/attack': 'crawling/attack' }),
    /standing\/attack would leave its stance for crawling\/attack/,
  );
});

test('a group a move leaves empty goes with it, and one that still holds a clip stays', () => {
  /** @returns {Clips} */
  const grouped = () => ({
    standing: { idle: clip('pose'), move: { gait: { trudge: clip('pose') }, run: clip('pose') } },
  });
  const one = moveClips(grouped(), { 'standing/move/gait/trudge': 'standing/walk' });
  assert.deepEqual(nodeAt(one, ['standing', 'move']), { run: clip('pose') });
  const both = moveClips(grouped(), {
    'standing/move/gait/trudge': 'standing/walk',
    'standing/move/run': 'standing/run',
  });
  assert.deepEqual(Object.keys(/** @type {object} */ (nodeAt(both, ['standing']))).sort(), ['idle', 'run', 'walk']);
  // A clip moved back under the group it left keeps the group.
  const back = moveClips(grouped(), { 'standing/move/gait/trudge': 'standing/move/gait/plod' });
  assert.deepEqual(paths(back), ['standing/idle', 'standing/move/gait/plod', 'standing/move/run']);
});

test('a new path that is no path of keys is refused', () => {
  const to = (/** @type {unknown} */ target) => () =>
    moveClips(clips(), /** @type {Record<string, string>} */ ({ 'standing/walk': target }));
  assert.throws(to(7), /standing\/walk is moved to 7, no path/);
  assert.throws(to(null), /standing\/walk is moved to null, no path/);
  assert.throws(to('standing/move/'), /"standing\/move\/" has a key that names no clip or group/);
  assert.throws(to('standing//trudge'), /has a key that names no clip or group/);
  assert.throws(to('standing/__proto__/trudge'), /has a key that names no clip or group/);
});

test("a key that an object inherits is a group or a clip's name like any other", () => {
  const moved = moveClips(clips(), {
    'standing/walk': 'standing/constructor/toString',
    'standing/attack': 'standing/hasOwnProperty',
  });
  assert.deepEqual(paths(moved), ['standing/constructor/toString', 'standing/hasOwnProperty', 'standing/idle']);
  assert.deepEqual(JSON.parse(JSON.stringify(moved)), moved);
});

test('a clip held under a clip is found at any depth, and a tree of clips in groups holds none', () => {
  assert.deepEqual(nestedClips(clips()), []);
  assert.deepEqual(nestedClips({ standing: { move: { gait: { trudge: clip('pose') } } } }), []);
  const direct = { standing: { walk: { ...clip('pose'), fast: clip('pose') } } };
  assert.deepEqual(nestedClips(direct), ['standing/walk holds a clip at fast']);
  const deep = { standing: { walk: { ...clip('pose'), variants: { speeds: { fast: clip('overlay') } } } } };
  assert.deepEqual(nestedClips(deep), ['standing/walk holds a clip at variants/speeds/fast']);
  // A motion clip's base is its own data: an object under a clip that is no clip.
  assert.deepEqual(nestedClips({ standing: { idle: { slack: { base: { root: [0, 0, 0] }, motion: [] } } } }), []);
});
