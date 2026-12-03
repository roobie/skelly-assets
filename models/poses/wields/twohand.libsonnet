// Both hands on a balanced club or long blade, choked down together, the left by the end of the handle and the right
// above it, the left foot leading. The guard is a batter's ready stance: the stacked hands before the base of the
// throat and the weapon drawn back up behind the right shoulder, since a swing gathers its power from behind. The
// overhead comes down from over the head, the side swing cuts across from the right, the thrust drives the end straight
// out. Heavy strikes wind up longer than one hand's.
local body = import 'body.libsonnet';
local bust = import 'models/measures/bust.libsonnet';
local hand = import 'models/measures/hand.libsonnet';
local wield = import 'models/measures/wield.libsonnet';
// The base of the throat, where the clavicles meet the breastbone, from the right shoulder joint in the chest's frame,
// as a key's `at` is read; the chest carries both, so a guard placed from it stays before the throat as the body turns.
// The throat is on the midline, so from the right shoulder, at -x, it lies the left shoulder's x across.
local throat = local j = bust.joints; [j.shoulder[0], j.clavicle[1] - j.shoulder[1], j.clavicle[2] - j.shoulder[2]];
local legs = body { pelvis: [0, -10, 0], 'thigh.L': [18, 0, 4], 'thigh.R': [-8, 0, -6], 'shin.L': [12, 0, 0], 'shin.R': [14, 0, 0] };
local held(at, pitch, yaw, roll=0, right=[-0.6, -1, 0], left=[0.6, -1, 0]) = {
  at: at,
  aim: { pitch: pitch, yaw: yaw, roll: roll },
  poles: { 'hand.R': right, 'hand.L': left },
};
// How far before the base of the throat the guard holds the trailing hand, the lead stacked on it: close enough that
// the elbows stay bent to start a swing, clear enough that the hands do not crowd the chin.
local guardAhead = 0.13;
local guardAt = [throat[0], throat[1], throat[2] + guardAhead];
local guard = { body: legs { spine: [6, -10, 0] }, weapon: held(guardAt, -130, 30, 90, left=[0.3, -1, -0.3]) };
local heavy = { shares: { windup: 22, strike: 13, follow: 25, recovery: 40 }, seconds: 1.1 };
{
  look: [0, 1.4, 4],
  weapon: {
    model: 'baseball_bat',
    lead: 'hand.R',
    // A hand's width apart, both thumbs toward the working end, each where a game's fist holds it.
    hands: {
      'hand.L': { seat: 0, into: [1, 0, 0], grip: hand.fistShare, hands: 'grip' },
      'hand.R': { seat: wield.twoHand.leadSeat, into: [1, 0, 0], grip: hand.fistShare, hands: 'grip' },
    },
  },
  stances: {
    // The weapon shouldered, so the walking hips swing clear of it: resting on the right shoulder by the neck, its end
    // up behind it, both hands on the handle in front of the chest.
    idle: { body: body { 'thigh.L': [2, 0, 4], 'thigh.R': [0, 0, -4] }, weapon: held([0.06, -0.06, 0.26], -155, 0, 80) },
    guard: guard,
  },
  // Walked as the idle stands, both hands on the weapon: swung in one hand, a two-hand weapon hangs into the body. It
  // leans with the body, which keeps the left hand within reach of the handle's end in the crouch walk.
  walks: { idle: { arms: 'held', lean: 1 } },
  strikes: {
    overhead: heavy {
      windup: guard { body+: { spine: [-10, -5, 0] }, weapon: held([0.2, 0.2, 0], -170, 0, 106, [-0.3, 0.49, 0.82], [0.72, 0.36, 0.6]) },
      // Through the hit and follow, as through the thrust's, the handle rolls toward the thumbs, and at the hit the end
      // rides a little high, with the left elbow out and back: the left hand, at the handle's end, then closes on it
      // without bending past its wrist. At the follow the right elbow tucks back, so the hand reaches the low handle.
      hit: guard { body+: { spine: [18, 0, 0] }, weapon: held([0.22, -0.2, 0.4], -25, 0, 80, [-0.6, -1, 0], [0.4, -0.5, -0.6]) },
      follow: guard { body+: { spine: [28, 0, 0] }, weapon: held([0.22, -0.4, 0.22], 10, 0, 74, [-0.6, -1, -0.3], [0.4, -0.5, -0.6]) },
    },
    side: heavy {
      windup: guard { body+: { spine: [4, -40, 0] }, weapon: held([0.07, -0.08, 0.11], -70, -140, -54, [-0.91, -0.6, 0.2], [0.3, -1, 0]) },
      // The left elbow drops back through the hit and lifts forward through the follow, so the left wrist, at the
      // handle's end, keeps square to the handle as it sweeps across.
      hit: guard { body+: { spine: [10, 0, 0] }, weapon: held([0.22, -0.15, 0.39], -25, 5, 110, left=[0.6, -1, -0.25]) },
      follow: guard { body+: { spine: [12, 50, 0] }, weapon: held([0.43, -0.06, 0.22], 0, 112, -12, [-0.3, -1, 0], [-0.2, -0.98, 0.6]) },
    },
    thrust: {
      shares: { windup: 16, strike: 12, follow: 22, recovery: 50 },
      seconds: 0.9,
      windup: guard { body+: { spine: [4, -15, 0] }, weapon: held([0.15, -0.3, 0.05], -10, 5, 80, left=[0.1, -1, 0]) },
      hit: guard { body+: { spine: [12, 5, 0] }, weapon: held([0.2, -0.15, 0.41], -25, 5, 80, [-0.6, -1, 0], [0.4, -0.5, -0.6]) },
      follow: guard { body+: { spine: [12, 0, 0] }, weapon: held([0.22, -0.18, 0.39], -16, 5, 86, [-0.6, -1, 0], [0.1, -1, 0]) },
    },
  },
}
