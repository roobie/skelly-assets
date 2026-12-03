local h = import 'packages/thing-authoring-tool/compound.libsonnet';
local paintable = import 'packages/thing-authoring-tool/paintable.libsonnet';
// A disposable 66 mm light anti-armour launcher carried closed: 670 mm over its end caps, the size of the common
// telescoping tube, with its sights raised so the tube reads as a weapon and not a round container. It is laid out
// along x with the muzzle at +x, the end it is pointed with.
local length = 0.67, capLength = 0.035, capRadius = 0.04, tubeRadius = 0.035;
local axisY = capRadius, top = axisY + tubeRadius, x0 = -length / 2, x1 = length / 2;
// A collar of `width` round the tube at `x`.
// An open sight frame standing `height` above the tube at `x`: two posts and a top bar round its sighting gap.
local sightFrame(prefix, x, height, halfWidth) = [
  h.box(prefix + '-foot', 'sight', [x - 0.012, top - 0.003, -halfWidth], [x + 0.012, top + 0.004, halfWidth]),
  h.box(prefix + '-post-left', 'sight', [x - 0.003, top + 0.004, halfWidth - 0.005], [x + 0.003, top + height, halfWidth]),
  h.box(prefix + '-post-right', 'sight', [x - 0.003, top + 0.004, -halfWidth], [x + 0.003, top + height, -halfWidth + 0.005]),
  h.box(prefix + '-bar', 'sight', [x - 0.003, top + height - 0.005, -halfWidth], [x + 0.003, top + height, halfWidth]),
];
local pieces = [
  h.cylinder('tube', 'body', 'x', tubeRadius, x0 + capLength, x1 - capLength, [axisY, 0]),
  h.turned('cap-rear', 'cap', 'x', [[0, 0], [0, capRadius - 0.004], [0.004, capRadius], [capLength, capRadius], [capLength, 0]], [x0, axisY, 0]),
  h.turned('cap-front', 'cap', 'x', [[0, 0], [0, capRadius], [capLength - 0.004, capRadius], [capLength, capRadius - 0.004], [capLength, 0]], [x1 - capLength, axisY, 0]),
  h.cylinder('band-rear', 'band', 'x', tubeRadius + 0.002, (x0 + capLength + 0.02) - 0.016 / 2, (x0 + capLength + 0.02) + 0.016 / 2, [axisY, 0]),
  h.cylinder('band-front', 'band', 'x', tubeRadius + 0.002, (x1 - capLength - 0.02) - 0.016 / 2, (x1 - capLength - 0.02) + 0.016 / 2, [axisY, 0]),
  h.cylinder('marking', 'marking', 'x', tubeRadius + 0.001, 0.12 - 0.014 / 2, 0.12 + 0.014 / 2, [axisY, 0]),
  // The firing mechanism's housing toward the rear, with its arming handle on the left and the trigger bar running
  // forward from it along the top.
  h.taperedBlock('housing', 'housing', [-0.15, top - 0.008, -0.02], [-0.04, top + 0.026, 0.02], 0.006, [0.003, 0.003, 0.003], 0.004),
  h.box('arming-handle', 'housing', [-0.13, top + 0.004, 0.02], [-0.09, top + 0.014, 0.028]),
  h.box('trigger-bar', 'trigger', [-0.04, top + 0.006, -0.008], [0.06, top + 0.018, 0.008]),
  h.box('trigger-mount', 'housing', [0.05, top - 0.004, -0.01], [0.07, top + 0.012, 0.01]),
]
+ sightFrame('rear-sight', -0.18, 0.042, 0.014)
+ sightFrame('front-sight', x1 - capLength - 0.05, 0.05, 0.02);
local launcher = h.compound('rocket_launcher', 2.3, pieces, {
  body: 'paint-olive', cap: 'polymer-black', band: 'polymer-black', marking: 'paint-signal-yellow',
  housing: 'plastic-matte-black', trigger: 'rubber-black', sight: 'steel-parkerized',
});
[
  paintable.compound(launcher, ['body']) + h.gripOn('rocket_launcher', 'tube') + {
    // Aimed from the shoulder, not swung, so it holds pointed ahead and unrolled with its sights up; the forward hand
    // takes the tube under the trigger bar.
    handling+: { fraction: [0.45, 0.5, 0.5], hold: 'forward', roll: 0 },
    title: 'Disposable rocket launcher',
    voxelGrain: 0.002,
    taxonomy: { category: 'weapons', tags: { weapon: ['explosive'], material: ['plastic', 'metal'], setting: ['modern'] }, keywords: ['military'] },
  },
]
