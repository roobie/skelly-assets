// Both hands far apart on a head-heavy weapon, a sledgehammer: the left at the end of the haft and the right well up
// it toward the head, which steers the head's weight, the left foot leading. The guard holds the haft slanting up
// across the body from the left hand at the belly to the right before the chest, the head raised at face height, ready
// to be lifted; the overhead lifts the head high over the right shoulder and brings it down ahead, the side swing draws
// it back to the right and sweeps it across. A heavy head winds up longer than the two-hand class's strikes and
// recovers slower.
local body = import 'body.libsonnet';
local hand = import 'models/measures/hand.libsonnet';
local wield = import 'models/measures/wield.libsonnet';
local legs = body { pelvis: [0, -10, 0], 'thigh.L': [18, 0, 4], 'thigh.R': [-8, 0, -6], 'shin.L': [12, 0, 0], 'shin.R': [14, 0, 0] };
local held(at, pitch, yaw, roll=0, right=[-0.6, -1, 0], left=[0.6, -1, 0]) = {
  at: at,
  aim: { pitch: pitch, yaw: yaw, roll: roll },
  poles: { 'hand.R': right, 'hand.L': left },
};
local guard = { body: legs { spine: [6, -10, 0] }, weapon: held([0.28, -0.3, 0.14], -60, 0, 90) };
local heavy = { shares: { windup: 26, strike: 12, follow: 22, recovery: 40 }, seconds: 1.4 };
{
  look: [0, 1.4, 4],
  weapon: {
    model: 'sledgehammer',
    lead: 'hand.R',
    // The wide grip's spacing apart, both thumbs toward the head, each where a game's fist holds it.
    hands: {
      'hand.L': { seat: 0, into: [1, 0, 0], grip: hand.fistShare, hands: 'grip' },
      'hand.R': { seat: wield.wideGrip.leadSeat, into: [1, 0, 0], grip: hand.fistShare, hands: 'grip' },
    },
  },
  stances: {
    // Carried at port across the chest, the left hand low by the left hip and the head up by the right shoulder, so
    // the walking legs swing clear below it.
    idle: { body: body { 'thigh.L': [2, 0, 4], 'thigh.R': [0, 0, -4] }, weapon: held([0.38, -0.4, 0.15], -45, -80, 180) },
    guard: guard,
  },
  // Walked as the idle stands, both hands on the haft: swung in one hand, the heavy head would hang into the body.
  walks: { idle: { arms: 'held', lean: 1 } },
  strikes: {
    overhead: heavy {
      windup: guard { body+: { spine: [-10, -5, 0] }, weapon: held([0.25, 0.15, 0.3], -130, 0, 45, [-0.3, 0.5, 0.8], [1, -0.3, 0]) },
      hit: guard { body+: { spine: [25, 0, 0] }, weapon: held([0.2, -0.25, 0.1], -15, -15, 90, [-0.3, -1, 0]) },
      follow: guard { body+: { spine: [32, 0, 0] }, weapon: held([0.2, -0.3, 0], 5, -15, 20, left=[0.4, -0.5, -0.6]) },
      // Drawn in to the belly as the head rises, so it climbs back to the guard instead of sweeping out past the hit.
      drawn: guard { body+: { spine: [16, -5, 0] }, weapon: held([0.25, -0.3, -0.02], -45, -10, 60, [-0.6, -1, -0.4], [0.4, -0.5, -0.6]) },
    },
    side: heavy {
      windup: guard { body+: { spine: [4, -45, 0] }, weapon: held([0, -0.3, 0.2], -15, -85, 110) },
      hit: guard { body+: { spine: [10, 32, 0] }, weapon: held([0.2, -0.3, 0.1], -10, -30, 90, [-0.3, -1, 0]) },
      follow: guard { body+: { spine: [12, 50, 0] }, weapon: held([0.2, -0.25, 0.05], -10, 0, 90, [-0.3, -1, 0]) },
    },
  },
}
