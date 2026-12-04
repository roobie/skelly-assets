local h = import 'packages/thing-authoring-tool/compound.libsonnet';
// A modern knife bayonet, 315 mm long: a 172 mm clip-point blade, edge down, on a 120 mm black grip, point at +x as the
// knives lie. The muzzle ring stands above the crossguard, 20 mm over the lug slot along the pommel's top, as a rifle's
// muzzle stands over its bayonet lug; both are anchors, so a consumer can seat it on a rifle.
local spine = 0.01;
local edgeLine = -0.016;
local edgeBottom = -0.024;
local halfThick = 0.003;
// The edge bevel narrows from the blade's full thickness at the grind line to a 1 mm edge.
local bevel = (halfThick - 0.0005) / (edgeLine - edgeBottom);
local tip = [0.172, -0.002];
local blade = [
  h.prism('blade', 'blade', 'z', [[0, edgeLine], [0.1537, edgeLine], [0.165, -0.01], tip, [0.152, 0.004], [0.128, spine], [0, spine]], -halfThick, halfThick),
  h.prism('edge', 'edge', 'z', [[0, edgeBottom], [0.12, edgeBottom], [0.148, -0.019], [0.1537, edgeLine], [0, edgeLine]], -halfThick, halfThick) + {
    clip: [{ normal: [0, -bevel, s], offset: 0.0005 - bevel * edgeBottom } for s in [1, -1]],
  },
];
local ringAxis = 0.033;
local guard = [
  h.box('guard', 'metal', [-0.006, -0.03, -0.007], [0, 0.021, 0.007]),
  h.box('quillon', 'metal', [0, -0.03, -0.006], [0.004, -0.025, 0.006]),
  h.hollowCylinder('muzzle-ring', 'metal', 'x', 0.0113, 0.0148, -0.01, 0.002, [ringAxis, 0]),
];
// A chamfered grip section [y, z] about the handle's axis, `grow` larger all round.
local section(grow) =
  local hh = 0.0155 + grow, hw = 0.0125 + grow, c = 0.005, y = -0.003;
  [[y - hh, -hw + c], [y - hh, hw - c], [y - hh + c, hw], [y + hh - c, hw], [y + hh, hw - c], [y + hh, -hw + c], [y + hh - c, -hw], [y - hh + c, -hw]];
local handle = [
  h.prism('handle', 'grip', 'x', section(0), -0.125, -0.006),
  h.prism('ferrule', 'grip', 'x', section(0.0015), -0.014, -0.006),
] + [
  h.prism('ridge-%d' % i, 'grip', 'x', section(0.0012), -0.112 + i * 0.016, -0.108 + i * 0.016)
  for i in std.range(0, 5)
];
local pommel = [
  h.taperedBlock('pommel', 'metal', [-0.14, -0.019, -0.0125], [-0.125, 0.0125, 0.0125], 0.003, [0, 0, 0], 0.002),
  h.box('lug-rail-l', 'metal', [-0.14, 0.0125, -0.0095], [-0.118, 0.019, -0.0035]),
  h.box('lug-rail-r', 'metal', [-0.14, 0.0125, 0.0035], [-0.118, 0.019, 0.0095]),
  h.cylinder('latch', 'latch', 'z', 0.004, 0.0125, 0.0155, [-0.1325, -0.003]),
];
[
  h.compound('bayonet', 0.4, blade + guard + handle + pommel, {
    blade: 'steel-parkerized', edge: 'steel-bright', metal: 'steel-parkerized', grip: 'polymer-black', latch: 'steel-grey',
  }) + { title: 'Bayonet' } + { forward: '+x' } + h.gripOn('bayonet', 'handle') + {
    // Held point ahead with the edge down, as the other blades are; gripOn's raised hold and quarter roll suit a tool.
    handling+: { hold: 'forward', roll: 0, wield: 'onehand' },
    anchors: {
      strike: { part: 'bayonet', solid: 'blade', fraction: [1, (tip[1] - edgeLine) / (spine - edgeLine), 0.5] },
      edge: { part: 'bayonet', solid: 'edge', fraction: [0.5, 0, 0.5] },
      muzzle_ring: { part: 'bayonet', solid: 'muzzle-ring', fraction: [0.5, 0.5, 0.5] },
      // The floor of the lug slot at its open back end, between the rails.
      lug_slot: { part: 'bayonet', solid: 'pommel', fraction: [0, 1, 0.5] },
    },
    voxelGrain: 0.002,
    taxonomy: { category: 'weapons', keywords: ['military'], tags: { weapon: ['blade'], material: ['metal', 'plastic'], setting: ['modern'] } },
  },
]
