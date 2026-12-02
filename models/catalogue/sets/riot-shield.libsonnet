local h = import 'packages/thing-authoring-tool/compound.libsonnet';
local paintable = import 'packages/thing-authoring-tool/paintable.libsonnet';
// A clear riot shield lying face up, its top edge toward -z: a 4 mm polycarbonate sheet 910 mm tall and 610 mm wide
// with rounded corners, curved across its width so the middle stands 66 mm proud of the edges, edged in rubber. The
// handle and arm strap sit in the hollow of the back, where the curve leaves room for them, so it rests on its edges.
// The forearm lies across the back through the strap and against the pad, the hand closing on the upright handle.
// Its mass is the sheet's polycarbonate with the edging and the handle, pad and strap.
local s = { half: 0.305, end: 0.455, round: 0.035, t: 0.004, r: 0.7 };
local outline = std.flattenArrays([
  // Each corner is rounded by three points on a quarter circle, so the outline stays convex.
  local cx = c[0] * (s.half - s.round), cz = c[1] * (s.end - s.round);
  [
    [cx + c[0] * s.round * std.cos(a), cz + c[1] * s.round * std.sin(a)]
    for a in (if c[0] * c[1] > 0 then [0, std.pi / 4, std.pi / 2] else [std.pi / 2, std.pi / 4, 0])
  ]
  for c in [[1, -1], [1, 1], [-1, 1], [-1, -1]]
]);
// The height of the sheet's underside above the floor at x, where a fitting on the back meets it.
local under(x) = (s.half * s.half - x * x) / (2 * s.r);
local hand = 0.085, arm = -0.12;
// The pad runs along the forearm, its face cut along the chord of the curve so it meets the sheet across its length.
local pad = { x0: -0.2, x1: -0.05, thick: 0.016 };
local slope = (under(pad.x1) - under(pad.x0)) / (pad.x1 - pad.x0);
local padTop = under(pad.x0) + 0.002 - slope * pad.x0;
local pieces = h.smoothPlate('sheet', 'sheet', outline, 0, s.t, s.r, 16)
  + h.plateRim('edging', 'trim', outline, 0, s.t, s.r, 0.012, 0.002, step=0.025)
  + [
    h.turned('handle', 'handle', 'z', [[0, 0], [0, 0.014], [0.12, 0.014], [0.12, 0]], [hand, 0.022, -0.06]),
  ] + [
    h.box('handle-post-%d' % i, 'fitting', [hand - 0.013, 0.01, z - 0.0075], [hand + 0.013, under(hand) + 0.002, z + 0.0075])
    for i in [0, 1]
    for z in [[-0.0675, 0.0675][i]]
  ] + [
    h.clipped('arm-pad', 'pad', [pad.x0, 0, -0.04], [pad.x1, under(pad.x1) + 0.002, 0.04], [
      { normal: [-slope, 1, 0], offset: padTop },
      { normal: [slope, -1, 0], offset: pad.thick - padTop },
    ]),
    // The strap hangs slack from the sheet either side of the pad and lies across the floor under it.
    h.box('strap', 'strap', [arm - 0.025, 0, -0.075], [arm + 0.025, 0.004, 0.075]),
    h.box('strap-buckle', 'fitting', [arm - 0.03, 0.004, 0.035], [arm + 0.03, 0.01, 0.055]),
  ] + [
    h.box('strap-end-%d' % i, 'strap', [arm - 0.025, 0, z], [arm + 0.025, under(arm) + 0.002, z + 0.004])
    for i in [0, 1]
    for z in [[-0.079, 0.075][i]]
  ];
local shield = h.compound('riot_shield', 3.1, pieces, {
  sheet: 'plastic-clear', trim: 'rubber-black', handle: 'rubber-black', fitting: 'plastic-black', pad: 'neoprene-black',
  strap: 'webbing-black',
});
[
  paintable.compound(shield, ['trim']) + {
    title: 'Riot shield',
    // Held by its handle, face ahead and top up: the turn carries the face (+y) forward and the top (-z) up.
    handling: { part: 'riot_shield', solid: 'handle', fraction: [0.5, 0.5, 0.5], turn: [90, 0, 0], hold: 'forward', roll: 0 },
    voxelGrain: 0.004,
    taxonomy: { category: 'armour', keywords: ['police'], tags: { weapon: ['shield'], material: ['plastic', 'rubber'], setting: ['modern'] } },
  },
]
