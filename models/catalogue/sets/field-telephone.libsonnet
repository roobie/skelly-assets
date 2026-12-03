local h = import 'packages/thing-authoring-tool/compound.libsonnet';
local paintable = import 'packages/thing-authoring-tool/paintable.libsonnet';
// A military field telephone in a moulded plastic case, 250 mm wide, 110 mm deep and 220 mm tall to the top of its
// handset, controls on its +z front. The handset rides a cradle on top, the hand crank that rings the far end folds
// down on the right (-x) and the two line terminals stand on top behind the handset, so it reads as a field telephone
// wired into a line rather than a radio, which carries an aerial instead.
local top = 0.180, centre = 0.005;
local terminal(id, x, cap) = [
  h.disc(id + '-base', cap, 0.008, top, top + 0.005, x, -0.038),
  h.disc(id + '-post', 'brass', 0.003, top + 0.005, top + 0.017, x, -0.038),
  h.disc(id + '-nut', 'brass', 0.006, top + 0.012, top + 0.017, x, -0.038),
];
local cup(id, x) = h.turned(id, 'handset', 'y', [[0, 0], [0, 0.020], [0.004, 0.027], [0.019, 0.027], [0.023, 0.020], [0.023, 0]], [x, top + 0.001, centre]);
local pieces = [
  h.taperedBlock('case', 'body', [-0.125, 0, -0.055], [0.125, top, 0.055], 0.008, [0.002, 0.002, 0.002], 0.005),
  // The front: battery door, data plate and the two control knobs.
  h.box('battery-door', 'panel', [-0.105, 0.022, 0.054], [-0.010, 0.082, 0.0575]),
  h.box('door-latch', 'metal', [-0.064, 0.074, 0.0575], [-0.050, 0.080, 0.060]),
  h.box('data-plate', 'plate', [-0.100, 0.100, 0.054], [-0.020, 0.145, 0.0565]),
  h.turned('selector', 'knob', 'z', [[0, 0], [0, 0.014], [0.010, 0.013], [0.010, 0]], [0.060, 0.118, 0.054]),
  h.box('selector-pointer', 'metal', [0.0585, 0.118, 0.064], [0.0615, 0.130, 0.066]),
  h.turned('ringer', 'knob', 'z', [[0, 0], [0, 0.011], [0.009, 0.010], [0.009, 0]], [0.060, 0.062, 0.054]),
  h.box('ringer-pointer', 'metal', [0.0585, 0.062, 0.063], [0.0615, 0.071, 0.065]),
  // The ringing generator's crank, folded down on the right side.
  h.turned('crank-hub', 'metal', 'x', [[0, 0], [0, 0.018], [0.010, 0.016], [0.010, 0]], [-0.135, 0.105, 0]),
  h.box('crank-arm', 'metal', [-0.142, 0.040, -0.007], [-0.134, 0.108, 0.007]),
  h.turned('crank-knob', 'knob', 'x', [[0, 0], [0, 0.008], [0.022, 0.008], [0.022, 0]], [-0.164, 0.046, 0]),
  // The handset's cradle: a saddle under each end of its handle, cheeks either side.
] + std.flattenArrays([
  [
    h.box('cradle-%d' % i, 'cradle', [x - 0.010, top, -0.017], [x + 0.010, 0.200, 0.027]),
    h.box('cradle-%d-back' % i, 'cradle', [x - 0.010, 0.200, -0.017], [x + 0.010, 0.212, -0.011]),
    h.box('cradle-%d-front' % i, 'cradle', [x - 0.010, 0.200, 0.021], [x + 0.010, 0.212, 0.027]),
  ]
  for i in [0, 1]
  for x in [[-0.060, 0.060][i]]
]) + [
  cup('earpiece', -0.100),
  cup('mouthpiece', 0.100),
  h.box('press-to-talk', 'switch', [-0.022, 0.204, centre + 0.016], [0.022, 0.214, centre + 0.020]),
] + h.bend('handle', 'handset', [[-0.100, 0.200], [-0.068, 0.210], [0.068, 0.210], [0.100, 0.200]], 0.020, centre - 0.016, centre + 0.016)
+ h.pipe('cord', 'cord', [[0.112, 0.198], [0.138, 0.186], [0.142, 0.150], [0.124, 0.130]], 0.0035, centre)
+ terminal('line-1', -0.025, 'terminal-red') + terminal('line-2', 0.010, 'terminal-black')
// The carrying strap hangs slack: from a loop on each side down to the lower back edge and across the back face.
+ std.flattenArrays([
  [
    h.box('strap-loop-%d' % i, 'metal', [std.min(s * 0.125, s * 0.130), 0.140, -0.045], [std.max(s * 0.125, s * 0.130), 0.160, -0.025]),
    h.slantBar('strap-side-%d' % i, 'strap', [s * 0.1315, 0.150, -0.035], [s * 0.1315, 0.043, -0.057], 0.030, 0.003, [1, 0, 0]),
  ]
  for i in [0, 1]
  for s in [[1, -1][i]]
]) + [
  h.box('strap-run', 'strap', [-0.133, 0.028, -0.059], [0.133, 0.058, -0.056]),
];
local telephone = h.compound('field_telephone', 4.3, pieces, {
  body: 'polymer-od-green', panel: 'polymer-black', plate: 'paint-cream', knob: 'plastic-black', metal: 'steel-parkerized',
  cradle: 'polymer-black', handset: 'polymer-black', switch: 'rubber-black', cord: 'rubber-black', brass: 'brass',
  'terminal-red': 'plastic-red', 'terminal-black': 'plastic-black', strap: 'webbing-olive-dark',
});
[
  paintable.compound(telephone, ['body']) + {
    title: 'Field telephone',
    anchors: { support: { part: 'field_telephone', solid: 'case', fraction: [0.5, 0, 0.5] } },
    voxelGrain: 0.002,
    taxonomy: { category: 'electrical', keywords: ['military'], tags: { material: ['plastic', 'metal'], setting: ['modern'] } },
  },
]
