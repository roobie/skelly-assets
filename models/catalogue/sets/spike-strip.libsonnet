local h = import 'packages/thing-authoring-tool/compound.libsonnet';
local paintable = import 'packages/thing-authoring-tool/paintable.libsonnet';
// A police tyre-deflation strip laid across a lane: seven moulded segments hinged end to end into a 2.4 m run, each
// carrying two staggered rows of hollow steel spikes in plastic holders, and a pull cord at one end to lay it. The
// segments slope to the road on every side so a tyre rolls up onto the spikes rather than striking a kerb. Its odd count
// puts a segment, not a hinge, at the middle, where the support datum sits.
local count = 7, length = 0.32, gap = 0.03, pitch = length + gap;
local pad = 0.003, top = 0.03, halfWidth = 0.035;
local centre(i) = (i - (count - 1) / 2) * pitch;
// Spike positions along a segment, one row either side of its ridge, staggered so no two meet a tread together.
local rows = [[0.007, [-0.105, -0.015, 0.075]], [-0.007, [-0.075, 0.015, 0.105]]];
local spike(id, x, z) = [
  h.disc(id + '-holder', 'holder', 0.0048, top - 0.002, top + 0.004, x, z),
  h.turned(id, 'spike', 'y', [[0, 0], [0, 0.003], [0.042, 0.003], [0.050, 0.0018], [0.050, 0]], [x, top - 0.008, z]),
  h.disc(id + '-bore', 'bore', 0.0012, top + 0.041, top + 0.0425, x, z),
];
local segment(i) =
  local x = centre(i);
  [
    h.box('pad-%d' % i, 'pad', [x - length / 2 + 0.008, 0, -halfWidth + 0.006], [x + length / 2 - 0.008, pad, halfWidth - 0.006]),
    h.taperedBlock('segment-%d' % i, 'body', [x - length / 2, pad, -halfWidth], [x + length / 2, top, halfWidth], 0.01, [0.012, 0.018, 0.018], 0.003),
  ] + std.flattenArrays([spike('spike-%d-%d-%d' % [i, r, k], x + rows[r][1][k], rows[r][0]) for r in [0, 1] for k in [0, 1, 2]]);
// Each hinge: a steel plate low on either flank bridging the gap, and the pin they turn on.
local hinge(i) =
  local x = centre(i) + pitch / 2;
  [
    h.box('link-%d-near' % i, 'link', [x - 0.03, 0.004, halfWidth - 0.008], [x + 0.03, 0.013, halfWidth - 0.004]),
    h.box('link-%d-far' % i, 'link', [x - 0.03, 0.004, -halfWidth + 0.004], [x + 0.03, 0.013, -halfWidth + 0.008]),
  ] + [h.turned('pin-%d' % i, 'link', 'z', [[0, 0], [0, 0.0045], [2 * halfWidth, 0.0045], [2 * halfWidth, 0]], [x, 0.0085, -halfWidth])];
local end = centre(0) - length / 2;
local pieces = std.flattenArrays([segment(i) for i in std.range(0, count - 1)])
               + std.flattenArrays([hinge(i) for i in std.range(0, count - 2)])
               + h.pipe('cord', 'cord', [[end + 0.01, 0.004], [end - 0.16, 0.004]], 0.004)
               + h.strapLoop('handle', 'handle', 0.05, 0.022, 0.012, 0.008, 0, end - 0.16 - 0.022 - 0.025);
local strip = h.compound('spike_strip', 4.2, pieces, {
  body: 'plastic-yellow', pad: 'rubber-black', holder: 'plastic-black', spike: 'steel-bright', bore: 'void-black',
  link: 'steel-grey', cord: 'nylon-black', handle: 'plastic-black',
});
[
  paintable.compound(strip, ['body']) + {
    title: 'Spike strip',
    anchors: { support: { part: 'spike_strip', solid: 'pad-%d' % ((count - 1) / 2), fraction: [0.5, 0, 0.5] } },
    voxelGrain: 0.002,
    taxonomy: { category: 'weapons', tags: { weapon: ['trap'], material: ['plastic', 'metal'], setting: ['modern'] }, keywords: ['police'] },
  },
]
