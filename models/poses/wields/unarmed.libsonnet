// Bare fists, in an orthodox stance: the left foot and shoulder forward, the right fist before the chin and the left
// out ahead of it, elbows down over the ribs, both fists up guarding the face and ready to strike. The jab is the
// lead hand's straight punch, quick and short; the hook is the rear hand's, thrown round by the trunk turning through,
// the elbow up level with the fist. Each fist turns palm down as it lands, so its knuckles meet the target. The target
// stands ahead of the figure, not of its bladed chest, so the jab's keys sit across the chest's frame to drive the fist
// straight ahead from the guard, and the hook lands well ahead of its elbow, so the fist leads into the target and the
// blow is no elbow strike.
local body = import 'body.libsonnet';
local legs = body { pelvis: [0, -15, 0], 'thigh.L': [18, 0, 4], 'thigh.R': [-8, 0, -6], 'shin.L': [12, 0, 0], 'shin.R': [14, 0, 0] };
local fist(at, pole, twist=0) = { at: at, pole: pole, twist: twist };
local guard = {
  body: legs { spine: [6, -20, 0] },
  free: { 'hand.R': fist([0.2, 0.06, 0.32], [-0.3, -1, 0]), 'hand.L': fist([0.08, 0.08, 0.38], [0.3, -1, 0]) },
};
// The lead fist drawn in before the face while the rear hand hooks, guarding the face the turning trunk swings it from.
local tucked = fist([-0.14, 0.06, 0.36], [0.3, -1, 0]);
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
  },
}
