local h = import 'packages/thing-authoring-tool/compound.libsonnet';
local paintable = import 'packages/thing-authoring-tool/paintable.libsonnet';
// A flash-bang reads by the large holes through its steel sleeve, which tell it from the solid frag and smoke cans: the
// sleeve is drawn as staves between bands so the holes are real openings onto the lighter inner canister.
local radius = 0.022, wall = 0.005, holeRows = [0.014, 0.086], bands = [[0.032, 0.041], [0.059, 0.068]], staves = 6, staveDegrees = 26;
local stave(i) =
  local mid = i * 360 / staves, half = staveDegrees / 2;
  local at(r, deg) = local a = deg * std.pi / 180; [r * std.sin(a), r * std.cos(a)];
  h.prism('stave-%d' % i, 'body', 'y', [at(radius - wall, mid - half), at(radius, mid - half), at(radius, mid + half), at(radius - wall, mid + half)], holeRows[0], holeRows[1]);
local round = { sides: null };
local pieces = [
  h.disc('base', 'body', radius, 0, holeRows[0]) + round,
  h.disc('charge', 'charge', radius - wall + 0.0005, holeRows[0], holeRows[1]) + round,
  h.disc('collar', 'body', radius, holeRows[1], 0.100) + round,
  h.turned('shoulder', 'body', 'y', [[0, 0], [0, radius], [0.004, radius], [0.008, 0.012], [0.008, 0]], [0, 0.100, 0]) + round,
  h.disc('fuze', 'fuze', 0.0105, 0.106, 0.121) + round,
  h.turned('pin', 'metal', 'z', [[0, 0], [0, 0.0015], [0.023, 0.0015], [0.023, 0]], [0.004, 0.114, -0.004]),
  h.turned('pull-ring', 'metal', 'x', [[0, 0.008], [0, 0.0105], [0.0025, 0.0105], [0.0025, 0.008], [0, 0.008]], [0.003, 0.114, 0.0265]) + round,
] + [h.disc('band-%d' % i, 'body', radius, bands[i][0], bands[i][1]) + round for i in [0, 1]]
+ [stave(i) for i in std.range(0, staves - 1)]
// The spoon runs from over the fuze down the sleeve on +x, where a stave stands under it.
+ h.bentBar('spoon', 'spoon', [[-0.008, 0.122, 0], [0.010, 0.122, 0], [0.0185, 0.112, 0], [0.0235, 0.100, 0], [0.0235, 0.030, 0]], 0.002, 0.012);
local grenade = h.compound('stun_grenade', 0.24, pieces, {
  body: 'paint-graphite', charge: 'alu-bare', fuze: 'steel-grey', spoon: 'steel-grey', metal: 'steel-bright',
});
[
  paintable.compound(grenade, ['body']) + h.inHand('stun_grenade', 'charge') + {
    title: 'Stun grenade',
    voxelGrain: 0.002,
    taxonomy: { category: 'weapons', tags: { weapon: ['explosive'], material: ['metal'], setting: ['modern'] } },
  },
]
