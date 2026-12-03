local h = import 'packages/thing-authoring-tool/compound.libsonnet';
// A closed ring turned about y from y0 to y1 between radii r0 and r1, ending on its first point so the hole stays open.
// A closed ring turned about x, its axis at (y, z).
// A rolled bedding bundle along x: the body tapers into gathered ends, each ending in a rope and a flat loop on the floor.
local gatheredEnds(slot, rope, x, r, y) = std.flattenArrays([
  local s = if side > 0 then 1 else -1;
  local x0 = s * x;
  [
    if s > 0 then h.turned('gather-%d' % side, slot, 'x', [[0, 0], [0, r], [0.05, 0.010], [0.05, 0]], [x0, y, 0])
    else h.turned('gather-%d' % side, slot, 'x', [[0, 0], [0, 0.010], [0.05, r], [0.05, 0]], [x0 - 0.05, y, 0]),
    h.cylinder('rope-%d' % side, rope, 'x', 0.006, if s > 0 then x0 + 0.05 else x0 - 0.09, if s > 0 then x0 + 0.09 else x0 - 0.05, [y, 0]),
  ] + h.strapLoop('loop-%d' % side, rope, 0.03, 0.022, 0.010, 0.008, y - 0.004, s * (x + 0.13), 0)
  for side in [1, -1]
]);
[
  // One roll of two-ply tissue, 110 mm across and 100 mm tall on a 42 mm card core, standing on end with its loose sheet hanging.
  h.compound('toilet_paper', 0.1, [
    h.hollowCylinder('roll', 'paper', 'y', 0.022, 0.055, 0, 0.100),
    h.hollowCylinder('core', 'core', 'y', 0.020, 0.022, 0, 0.100),
    h.box('tail', 'paper', [-0.045, 0.020, 0.054], [0.040, 0.098, 0.057]),
    h.box('perforation', 'perforation', [-0.045, 0.058, 0.057], [0.040, 0.060, 0.058]),
  ], { paper: 'paper-white', core: 'paperboard-tan', perforation: 'cloth-cream' }) + { title: 'Toilet paper' } + { voxelGrain: 0.002 } + h.inHand('toilet_paper', 'roll') + { taxonomy: { category: 'household', tags: { material: ['paper'], place: ['bathroom'], setting: ['modern'] }, keywords: ['hygiene'] } },
  // A battery toothbrush, 230 mm long: a 29 mm thick handle with a power button, a slim neck and a round brush head.
  h.compound('electric_toothbrush', 0.089, [
    h.turned('body', 'body', 'x', [[0, 0], [0, 0.013], [0.006, 0.0145], [0.150, 0.0135], [0.172, 0.006], [0.172, 0]], [0, 0.0145, 0]),
    h.hollowCylinder('band', 'band', 'x', 0, 0.0148, 0.004, 0.016, [0.0145, 0]),
    h.box('button', 'button', [0.095, 0.026, -0.005], [0.112, 0.0302, 0.005]),
    h.box('light', 'band', [0.075, 0.026, -0.002], [0.082, 0.0290, 0.002]),
    h.cylinder('neck', 'body', 'x', 0.0045, 0.170, 0.214, [0.0145, 0]),
    h.cylinder('head', 'body', 'y', 0.0075, 0.010, 0.0185, [0, 0.218]),
    h.cylinder('bristles', 'bristles', 'y', 0.0062, 0.0185, 0.029, [0, 0.218]),
  ], { body: 'plastic-gloss-white', band: 'plastic-blue', button: 'plastic-blue', bristles: 'plastic-clear-blue' }) + { title: 'Electric toothbrush' } + h.gripOn('electric_toothbrush', 'body') + {
    voxelGrain: 0.002,
  } + { taxonomy: { category: 'household', tags: { material: ['plastic'], place: ['bathroom'], setting: ['modern'] }, keywords: ['hygiene'] } },
  // A manual toothbrush, 180 mm long: a flat handle with a rubber thumb pad, a thin neck and a tufted head.
  h.compound('toothbrush', 0.02, [
    h.box('handle', 'handle', [0, 0, -0.0065], [0.110, 0.010, 0.0065]),
    h.box('handle-end', 'handle', [-0.004, 0.002, -0.005], [0, 0.008, 0.005]),
    h.box('grip', 'grip', [0.060, 0.010, -0.004], [0.095, 0.012, 0.004]),
    h.box('neck', 'handle', [0.110, 0.003, -0.003], [0.150, 0.008, 0.003]),
    h.box('head', 'handle', [0.150, 0.002, -0.0055], [0.180, 0.007, 0.0055]),
    h.box('bristles', 'bristles', [0.153, 0.007, -0.0048], [0.178, 0.018, 0.0048]),
    h.box('bristles-tip', 'tip', [0.153, 0.018, -0.0048], [0.162, 0.020, 0.0048]),
  ], { handle: 'plastic-blue', grip: 'rubber-white', bristles: 'plastic-gloss-white', tip: 'plastic-clear-blue' }) + { title: 'Toothbrush' } + h.gripOn('toothbrush', 'handle') + {
    voxelGrain: 0.002,
  } + { taxonomy: { category: 'household', tags: { material: ['plastic'], place: ['bathroom'], setting: ['modern'] }, keywords: ['hygiene'] } },
  // A cotton canvas hammock rolled for carrying: a 320 mm roll 90 mm across, tied twice, gathered at each end into a rope loop.
  h.compound('hammock', 0.82, [
    h.cylinder('roll', 'cloth', 'x', 0.045, -0.160, 0.160, [0.045, 0]),
    h.hollowCylinder('stripe-a', 'stripe', 'x', 0, 0.0455, -0.110, -0.080, [0.045, 0]),
    h.hollowCylinder('stripe-b', 'stripe', 'x', 0, 0.0455, 0.080, 0.110, [0.045, 0]),
    h.hollowCylinder('tie-a', 'rope', 'x', 0, 0.048, -0.040, -0.030, [0.045, 0]),
    h.hollowCylinder('tie-b', 'rope', 'x', 0, 0.048, 0.030, 0.040, [0.045, 0]),
  ] + gatheredEnds('cloth', 'rope', 0.160, 0.045, 0.045), { cloth: 'cloth-canvas', stripe: 'cloth-orange', rope: 'cord-cotton' }) + { title: 'Hammock' } + { voxelGrain: 0.004 } + { taxonomy: { category: 'furniture', tags: { material: ['fabric'], state: ['folded'] }, keywords: ['camping'] } },
  // A cord net hammock bundled for carrying: 360 mm of gathered netting 70 mm across, tied twice, ending in rope loops.
  h.compound('hammock_net', 0.4, [
    local c = h.hexPack(0.011, [3, 2, 1])[i];
    h.cylinder('net-%d' % i, 'net', 'x', 0.011, -0.180, 0.180, [c.y, 0]) + { origin: [-0.180, c.y, c.z] }
    for i in std.range(0, 5)
  ] + [
    h.hollowCylinder('tie-a', 'rope', 'x', 0, 0.036, -0.060, -0.050, [0.036, 0]),
    h.hollowCylinder('tie-b', 'rope', 'x', 0, 0.036, 0.050, 0.060, [0.036, 0]),
  ] + gatheredEnds('net', 'rope', 0.180, 0.030, 0.036), { net: 'cord-cotton', rope: 'jute' }) + { title: 'Hammock net' } + { voxelGrain: 0.004 } + { taxonomy: { category: 'furniture', tags: { material: ['fabric'], state: ['folded'] }, keywords: ['camping'] } },
  // A small pewter serving bowl, 110 mm across and 45 mm deep on a low foot ring.
  h.compound('pewter_bowl', 0.3, [
    h.turned('bowl', 'bowl', 'y', [[0, 0], [0, 0.030], [0.005, 0.030], [0.009, 0.040], [0.025, 0.051], [0.043, 0.055], [0.045, 0.055], [0.045, 0.052], [0.026, 0.048], [0.012, 0.037], [0.008, 0.025], [0.008, 0]]),
    h.hollowCylinder('rim', 'rim', 'y', 0.052, 0.0565, 0.042, 0.045),
  ], { bowl: 'alu-bare', rim: 'steel-grey' }) + { title: 'Pewter bowl' } + { voxelGrain: 0.002 } + h.inHand('pewter_bowl', 'bowl') + { taxonomy: { category: 'household', tags: { material: ['metal'] } } },
  // A clear plastic food tub with a snap-on lid, 190 by 140 mm and 72 mm tall, a latch tab at each end.
  h.compound('plastic_food_tub', 0.1, [
    h.box('base', 'tub', [-0.085, 0, -0.060], [0.085, 0.010, 0.060]),
    h.box('tub', 'tub', [-0.090, 0.010, -0.065], [0.090, 0.060, 0.065]),
    h.box('lid', 'lid', [-0.095, 0.060, -0.070], [0.095, 0.068, 0.070]),
    h.box('lid-top', 'lid', [-0.085, 0.068, -0.060], [0.085, 0.072, 0.060]),
    h.box('tab-a', 'lid', [-0.100, 0.045, -0.025], [-0.095, 0.068, 0.025]),
    h.box('tab-b', 'lid', [0.095, 0.045, -0.025], [0.100, 0.068, 0.025]),
  ], { tub: 'plastic-frosted', lid: 'plastic-blue' }) + { title: 'Plastic food tub' } + { voxelGrain: 0.004 } + { taxonomy: { category: 'containers', tags: { material: ['plastic'], setting: ['modern'] } } },
  // A glazed ceramic casserole, 200 mm across the pot and 220 mm over its lug handles, 95 mm deep under a domed lid.
  h.compound('casserole', 2.7, [
    h.turned('pot', 'pot', 'y', [[0, 0], [0, 0.085], [0.008, 0.095], [0.090, 0.100], [0.095, 0.100], [0.095, 0]]),
    h.hollowCylinder('rim', 'rim', 'y', 0.090, 0.101, 0.090, 0.097),
    h.dome('lid', 'lid', 0.094, 0.028, 0.006, 'y', [0, 0.095, 0]),
    h.cylinder('lid-fill', 'lid', 'y', 0.090, 0.095, 0.099),
    h.cylinder('knob-stem', 'knob', 'y', 0.010, 0.120, 0.128),
    h.cylinder('knob', 'knob', 'y', 0.018, 0.128, 0.138),
    h.box('lug-a', 'pot', [-0.112, 0.074, -0.030], [-0.095, 0.086, 0.030]),
    h.box('lug-b', 'pot', [0.095, 0.074, -0.030], [0.112, 0.086, 0.030]),
  ], { pot: 'paint-oxblood', rim: 'ceramic-white', lid: 'paint-oxblood', knob: 'ceramic-white' }) + { title: 'Casserole dish' } + { voxelGrain: 0.004 } + { taxonomy: { category: 'household', tags: { material: ['ceramic'], place: ['kitchen'] }, keywords: ['cooking'] } },
]
