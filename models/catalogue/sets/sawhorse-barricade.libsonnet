local h = import 'packages/thing-authoring-tool/compound.libsonnet';
local paintable = import 'packages/thing-authoring-tool/paintable.libsonnet';
// A police sawhorse barricade 1.8 m long and 16 kg, standing with its rail along x: a board 200 mm tall topping out at
// 1.02 m, faced both sides with reflective sheeting in alternating orange and white stripes at 45 degrees, carried in a
// hinge bracket at each end on two folding galvanised legs that splay to a 600 mm footprint, a spreader bar between
// them and a rubber foot under each. The stripes run the board's whole depth so each reads on both faces at any grain.
local length = 1.8, y0 = 0.82, y1 = 1.02, half = 0.015;
local legX = 0.75, hinge = 0.8, spread = 0.3, brace = 0.32;
local stripe = 0.14, rise = y1 - y0;
// Stripe k as an [x, y] parallelogram leaning toward +x, cut to the board's ends; none is left empty.
local stripes = [
  local a = -length / 2 - rise + k * stripe;
  local cut = h.clipX(h.clipX([[a, y0], [a + stripe, y0], [a + stripe + rise, y1], [a + rise, y1]], -length / 2, true), length / 2, false);
  h.prism('stripe-%d' % k, if k % 2 == 0 then 'stripe' else 'sheeting', 'z', cut, -half, half)
  for k in std.range(0, std.ceil((length + rise) / stripe) - 1)
];
// Where a leg running from the hinge down to its foot stands off the rail's middle at height y.
local legZ(y) = 0.025 + (hinge - y) / hinge * (spread - 0.025);
local end(id, x) = [
  h.box(id + '-cheek-front', 'steel', [x - 0.035, 0.78, half], [x + 0.035, 0.9, half + 0.008]),
  h.box(id + '-cheek-back', 'steel', [x - 0.035, 0.78, -half - 0.008], [x + 0.035, 0.9, -half]),
  h.box(id + '-hinge', 'steel', [x - 0.035, 0.775, -0.03], [x + 0.035, y0, 0.03]),
  h.box(id + '-spreader', 'steel', [x - 0.012, brace - 0.01, -legZ(brace)], [x + 0.012, brace + 0.01, legZ(brace)]),
] + std.flattenArrays([
  [
    h.slantBar('%s-leg-%s' % [id, side.id], 'steel', [x, hinge, side.s * 0.025], [x, 0.012, side.s * spread], 0.04, 0.02, [0, 0, 1]),
    h.box('%s-foot-%s' % [id, side.id], 'foot', [x - 0.03, 0, side.s * spread - 0.035], [x + 0.03, 0.012, side.s * spread + 0.035]),
  ]
  for side in [{ id: 'front', s: 1 }, { id: 'back', s: -1 }]
]);
local barricade = h.compound('sawhorse_barricade', 16, stripes + end('left', -legX) + end('right', legX), {
  stripe: 'reflective-orange', sheeting: 'reflective-white', steel: 'steel-galvanised', foot: 'rubber-black',
});
[
  paintable.compound(barricade, ['stripe']) + {
    title: 'Sawhorse barricade',
    anchors: { support: { part: 'sawhorse_barricade', at: [0, 0, 0] } },
    voxelGrain: 0.004,
    taxonomy: { category: 'structures', keywords: ['police'], tags: { material: ['plastic', 'metal'], setting: ['modern'] } },
  },
]
