// Bare fists, in an orthodox stance: the left foot and shoulder forward, the right fist before the chin and the left
// out ahead of it, elbows down over the ribs, both fists up guarding the face and ready to strike. The jab is the
// lead hand's straight punch, quick and short; the hook is the rear hand's, thrown round by the trunk turning through,
// the elbow up level with the fist. Each fist turns palm down as it lands, so its knuckles meet the target. The target
// stands ahead of the figure, not of its bladed chest, so the jab's keys sit across the chest's frame to drive the fist
// straight ahead from the guard, and the hook lands well ahead of its elbow, so the fist leads into the target and the
// blow is no elbow strike.
//
// The rear hand also builds and breaks blocks. Both work the block ahead at waist height, below where the guard holds
// the fists and ahead of its lead knee, so no part of the body enters it before, during or after: placing sets the
// fist's underside on its top as the block appears there, slowing to rest rather than striking it, and digging raises
// the fist above the shoulder and hammers it straight down onto the top, the trunk leaning into the blow; a fist swung
// down from beside the head would chop across the body instead. Both keep the legs as the guard stands them, so a game
// plays them over its walk, and the lead fist drops to the chest, out of the way of the eyes and of the working hand.
local body = import 'body.libsonnet';
local legs = body { pelvis: [0, -15, 0], 'thigh.L': [18, 0, 4], 'thigh.R': [-8, 0, -6], 'shin.L': [12, 0, 0], 'shin.R': [14, 0, 0] };
local fist(at, pole, twist=0) = { at: at, pole: pole, twist: twist };
local guard = {
  body: legs { spine: [6, -20, 0] },
  free: { 'hand.R': fist([0.2, 0.06, 0.32], [-0.3, -1, 0]), 'hand.L': fist([0.08, 0.08, 0.38], [0.3, -1, 0]) },
};
// The lead fist drawn in before the face while the rear hand hooks, guarding the face the turning trunk swings it from.
local tucked = fist([-0.14, 0.06, 0.36], [0.3, -1, 0]);
// The lead fist dropped to the chest while the rear hand places or digs. It drops over each strike's slower phase,
// place's reach and dig's wind-up, so it never moves faster than the working hand.
local low = fist([-0.06, -0.08, 0.26], [0.3, -1, 0]);
// A block is a voxel of mork's world (`VOXEL_METRES`, in its core/src/world/coords.rs).
local voxel = 0.5;
// The block a strike sets or breaks at its hit, in metres from the figure's feet: the one ahead of the voxel the figure
// stands in the middle of, at waist height. `landing` is how the fist meets its top: coming to `rest` on it, or as a
// `blow` driven down onto it.
local block(landing) = { min: [-voxel / 2, voxel, voxel / 2], max: [voxel / 2, 2 * voxel, 3 * voxel / 2], landing: landing };
{
  look: [0, 1.4, 4],
  free: { 'hand.R': { hands: 'fist' }, 'hand.L': { hands: 'fist' } },
  stances: {
    // Standing easy, the hands hanging loosely closed by the thighs.
    idle: {
      body: body { 'thigh.L': [2, 0, 4], 'thigh.R': [0, 0, -4] },
      free: { 'hand.R': fist([0.03, -0.5, 0.06], [0, 0, -1]), 'hand.L': fist([-0.03, -0.5, 0.06], [0, 0, -1]) },
    },
    guard: guard,
  },
  walks: { idle: { arms: 'swing' } },
  strikes: {
    jab: {
      shares: { windup: 20, strike: 25, follow: 17, recovery: 38 },
      seconds: 0.45,
      windup: guard { body+: { spine: [8, -24, 0] }, free+: { 'hand.L': fist([0.04, 0.06, 0.32], [0.3, -1, 0]) } },
      hit: guard { body+: { spine: [8, -35, 0] }, free+: { 'hand.L': fist([0.32, 0.12, 0.4], [0.3, -1, 0], -60) } },
      follow: guard { body+: { spine: [8, -32, 0] }, free+: { 'hand.L': fist([0.2, 0.12, 0.39], [0.3, -1, 0], -40) } },
    },
    hook: {
      shares: { windup: 20, strike: 25, follow: 17, recovery: 38 },
      seconds: 0.6,
      windup: guard { body+: { spine: [8, -32, 0] }, free+: { 'hand.R': fist([0.06, 0.06, 0.24], [-0.6, -1, 0]), 'hand.L': tucked } },
      hit: guard { body+: { spine: [8, 40, 0] }, free+: { 'hand.R': fist([0, 0.1, 0.43], [-1, 0.3, 0], -60), 'hand.L': tucked } },
      follow: guard { body+: { spine: [8, 45, 0] }, free+: { 'hand.R': fist([0.1, 0.09, 0.42], [-1, 0.2, 0], -50), 'hand.L': tucked } },
    },
    // The hit keys of place and dig are tuned so the fist's underside meets the block's top at the hit, which shifts
    // with the trunk's lean and the arm's lengths; tools/test/doll-held.test.mjs checks the contact after any change.
    place: {
      shares: { windup: 15, strike: 35, follow: 10, recovery: 40 },
      easing: { strike: 'minimum-jerk', follow: 'minimum-jerk' },
      seconds: 0.8,
      block: block('rest'),
      windup: guard { body+: { spine: [8, -20, 0] }, free+: { 'hand.R': fist([0.16, -0.04, 0.26], [-0.4, -1, 0], -20) } },
      hit: guard { body+: { spine: [26, 12, 0] }, free+: { 'hand.R': fist([0.128, -0.121, 0.443], [-0.4, -1, 0], -70), 'hand.L': low } },
      follow: guard { body+: { spine: [24, 10, 0] }, free+: { 'hand.R': fist([0.13, -0.13, 0.419], [-0.4, -1, 0], -60), 'hand.L': low } },
    },
    dig: {
      shares: { windup: 38, strike: 12, follow: 10, recovery: 40 },
      seconds: 0.8,
      block: block('blow'),
      windup: guard { body+: { spine: [0, -10, 0] }, free+: { 'hand.R': fist([0.05, 0.32, 0.25], [0, -1, 0]), 'hand.L': low } },
      hit: guard { body+: { spine: [30, 16, 0] }, free+: { 'hand.R': fist([0.108, -0.11, 0.429], [-0.4, -1, 0]), 'hand.L': low } },
      follow: guard { body+: { spine: [28, 14, 0] }, free+: { 'hand.R': fist([0.111, -0.106, 0.386], [-0.4, -1, 0]), 'hand.L': low } },
    },
  },
}
