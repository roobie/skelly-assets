local h = import 'packages/thing-authoring-tool/compound.libsonnet';
local paintable = import 'packages/thing-authoring-tool/paintable.libsonnet';
local poses = import 'models/measures/handling.libsonnet';
// Military 7x50 porro-prism binoculars, 190 mm across, 180 mm long and 66 mm tall, objectives ahead on +z. The 50 mm
// objectives sit wider apart than the eyepieces, so the offset between them across each prism housing is what reads
// as porro binoculars rather than a roof-prism pair or night vision goggles. Each eyepiece focuses on its own ring, as
// on service glasses, so there is no centre focus wheel on the hinge.
local axis = 0.033;
local ring(id, slot, r0, r1, z0, z1, x) = h.turned(id, slot, 'z', [[0, r0], [0, r1], [z1 - z0, r1], [z1 - z0, r0], [0, r0]], [x, axis, z0]);
local side(s) =
  local n = if s > 0 then 'l' else 'r';
  local objective = s * 0.060, eyepiece = s * 0.032;
  [
    h.taperedBlock('housing-' + n, 'body', [std.min(s * 0.014, s * 0.090), axis - 0.030, -0.045], [std.max(s * 0.014, s * 0.090), axis + 0.030, 0.012], 0.012, [0.003, 0.004, 0.004], 0.006),
    h.turned('objective-' + n, 'body', 'z', [[0, 0], [0, 0.031], [0.075, 0.031], [0.075, 0]], [objective, axis, 0.005]),
    ring('shade-' + n, 'body', 0.026, 0.033, 0.080, 0.090, objective),
    ring('grip-band-' + n, 'body', 0.030, 0.0325, 0.030, 0.042, objective),
    h.turned('objective-glass-' + n, 'objective', 'z', [[0, 0], [0, 0.026], [0.003, 0.026], [0.003, 0]], [objective, axis, 0.078]),
    h.turned('eyepiece-' + n, 'eyepiece', 'z', [[0, 0], [0, 0.016], [0.030, 0.016], [0.030, 0]], [eyepiece, axis, -0.075]),
    ring('dioptre-' + n, 'dioptre', 0.015, 0.0195, -0.068, -0.056, eyepiece),
    h.box('dioptre-mark-' + n, 'mark', [eyepiece - 0.001, axis + 0.0193, -0.066], [eyepiece + 0.001, axis + 0.0200, -0.058]),
    ring('eyecup-' + n, 'eyecup', 0.011, 0.019, -0.092, -0.075, eyepiece),
    h.turned('ocular-' + n, 'ocular', 'z', [[0, 0], [0, 0.011], [0.002, 0.011], [0.002, 0]], [eyepiece, axis, -0.077]),
    h.box('strap-lug-' + n, 'hinge', [std.min(s * 0.088, s * 0.096), axis + 0.012, -0.036], [std.max(s * 0.088, s * 0.096), axis + 0.020, -0.022]),
  ]
  // Each half's knuckles, interleaved with the other's along the hinge pin.
  + [
    h.box('knuckle-%s-%d' % [n, i], 'body', [std.min(0, s * 0.016), axis - 0.011, z[0]], [std.max(0, s * 0.016), axis + 0.011, z[1]])
    for i in [0, 1]
    for z in [if s > 0 then [[-0.042, -0.026], [-0.006, 0.010]][i] else [[-0.026, -0.006], [0.010, 0.020]][i]]
  ];
local pieces = side(1) + side(-1) + [
  h.turned('hinge', 'hinge', 'z', [[0, 0], [0, 0.012], [0.066, 0.012], [0.066, 0]], [0, axis, -0.044]),
  h.turned('hinge-cap', 'hinge', 'z', [[0, 0], [0, 0.008], [0.006, 0.008], [0.008, 0.005], [0.008, 0]], [0, axis, 0.022]),
];
local binoculars = h.compound('binoculars', 1.1, pieces, {
  body: 'rubber-olive', objective: 'glass-lens-amber', eyepiece: 'alu-anodized-black', dioptre: 'plastic-matte-black',
  mark: 'paint-white', eyecup: 'rubber-black', ocular: 'lens-smoke', hinge: 'steel-parkerized',
});
[
  paintable.compound(binoculars, ['body']) + {
    title: 'Binoculars',
    // Raised to the eyes with both hands on the housings, either side of the hinge, objectives ahead.
    handling: poses.equipment + { part: 'binoculars', solid: 'hinge' },
    voxelGrain: 0.002,
    taxonomy: { category: 'tools', keywords: ['military'], tags: { material: ['rubber', 'glass', 'metal'], setting: ['modern'] } },
  },
]
