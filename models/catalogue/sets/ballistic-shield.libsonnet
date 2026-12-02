local h = import 'packages/thing-authoring-tool/compound.libsonnet';
local paintable = import 'packages/thing-authoring-tool/paintable.libsonnet';
// A ballistic entry shield lying face up, its top edge toward -z: a flat black armour panel 910 mm tall, 510 mm wide
// and 14 mm thick with rounded corners and rubber edging, a 254 by 100 mm armoured glass viewport near the top in a
// raised frame, and an ID patch below it. The thick glass stands out of the back in a housing, and the upright grip,
// arm pad and slack arm strap on the back hold the panel off the floor it lies on. Its mass is the panel's aramid and
// polyethylene laminate with the viewport glass, frame and fittings.
local s = { half: 0.255, end: 0.455, round: 0.025, t: 0.014, back: 0.06 };
// The viewport's half-width and the distance of its top and bottom edges from the middle along z.
local win = { half: 0.127, top: -0.37, foot: -0.27, glass: 0.026, frame: 0.015 };
local face = s.back + s.t;
// A rounded corner of the panel as three points on a quarter circle, in the order a convex outline passes them.
local corner(c) =
  local cx = c[0] * (s.half - s.round), cz = c[1] * (s.end - s.round);
  [
    [cx + c[0] * s.round * std.cos(a), cz + c[1] * s.round * std.sin(a)]
    for a in (if c[0] * c[1] > 0 then [0, std.pi / 4, std.pi / 2] else [std.pi / 2, std.pi / 4, 0])
  ];
local outline = corner([1, -1]) + corner([1, 1]) + corner([-1, 1]) + corner([-1, -1]);
// A slab of the panel over an [x, z] outline. Prisms must be convex, so the panel is cut round the viewport into a
// band above it, the body below it and a strip either side.
local slab(id, pts) = h.prism(id, 'plate', 'y', [[p[1], p[0]] for p in pts], s.back, face);
local hand = 0.07, arm = -0.12;
local pieces = [
  slab('panel-top', corner([1, -1]) + [[s.half, win.top], [-s.half, win.top]] + corner([-1, -1])),
  slab('panel-body', [[s.half, win.foot]] + corner([1, 1]) + corner([-1, 1]) + [[-s.half, win.foot]]),
  slab('panel-left', [[-s.half, win.top], [-win.half, win.top], [-win.half, win.foot], [-s.half, win.foot]]),
  slab('panel-right', [[win.half, win.top], [s.half, win.top], [s.half, win.foot], [win.half, win.foot]]),
  h.box('viewport', 'glass', [-win.half, s.back - win.glass, win.top], [win.half, face, win.foot]),
  h.box('patch', 'insignia', [-0.15, face, -0.18], [0.15, face + 0.002, -0.1]),
] + h.plateRim('edging', 'trim', outline, s.back, s.t, 1e6, 0.012, 0.002, step=0.1) + [
  // The frame stands round the viewport on the face, and its housing round the glass on the back.
  h.box('frame-%s-%s' % [side.name, layer.name], 'frame', [side.x[0], layer.y[0], side.z[0]], [side.x[1], layer.y[1], side.z[1]])
  for side in [
    { name: 'top', x: [-win.half - win.frame, win.half + win.frame], z: [win.top - win.frame, win.top] },
    { name: 'foot', x: [-win.half - win.frame, win.half + win.frame], z: [win.foot, win.foot + win.frame] },
    { name: 'left', x: [-win.half - win.frame, -win.half], z: [win.top, win.foot] },
    { name: 'right', x: [win.half, win.half + win.frame], z: [win.top, win.foot] },
  ]
  for layer in [{ name: 'face', y: [face, face + 0.005] }, { name: 'back', y: [s.back - win.glass, s.back] }]
] + [
  h.turned('handle', 'handle', 'z', [[0, 0], [0, 0.016], [0.12, 0.016], [0.12, 0]], [hand, 0.022, -0.06]),
] + [
  h.box('handle-post-%d' % i, 'fitting', [hand - 0.014, 0.01, z - 0.0075], [hand + 0.014, s.back, z + 0.0075])
  for i in [0, 1]
  for z in [[-0.0675, 0.0675][i]]
] + [
  h.box('arm-pad', 'pad', [-0.2, s.back - 0.02, -0.045], [-0.04, s.back, 0.045]),
  // The strap hangs slack from the panel either side of the pad and lies across the floor under it.
  h.box('strap', 'strap', [arm - 0.025, 0, -0.08], [arm + 0.025, 0.004, 0.08]),
  h.box('strap-buckle', 'fitting', [arm - 0.03, 0.004, 0.04], [arm + 0.03, 0.01, 0.06]),
] + [
  h.box('strap-end-%d' % i, 'strap', [arm - 0.025, 0, z], [arm + 0.025, s.back, z + 0.004])
  for i in [0, 1]
  for z in [[-0.084, 0.08][i]]
];
local shield = h.compound('ballistic_shield', 9.0, pieces, {
  plate: 'plastic-matte-black', trim: 'rubber-black', glass: 'glass-clear', frame: 'alu-anodized-black',
  insignia: 'cloth-white', handle: 'rubber-black', fitting: 'steel-spall-black', pad: 'neoprene-black',
  strap: 'webbing-black',
});
[
  paintable.compound(shield, ['plate', 'insignia']) + {
    title: 'Ballistic shield',
    // Held by its grip, face ahead and top up: the turn carries the face (+y) forward and the top (-z) up.
    handling: { part: 'ballistic_shield', solid: 'handle', fraction: [0.5, 0.5, 0.5], turn: [90, 0, 0], hold: 'forward', roll: 0 },
    voxelGrain: 0.004,
    taxonomy: { category: 'armour', keywords: ['police'], tags: { weapon: ['shield'], material: ['plastic', 'glass', 'metal'], setting: ['modern'] } },
  },
]
