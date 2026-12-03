local h = import 'packages/thing-authoring-tool/compound.libsonnet';
local paintable = import 'packages/thing-authoring-tool/paintable.libsonnet';
local poses = import 'models/measures/handling.libsonnet';
// One filled sandbag lying along x as it is laid in a wall, 18 kg of sand in a woven bag: a slumped pillow 600 mm long,
// 350 mm wide and 150 mm high, flat where it rests and domed on top. Its tied end at +x holds the unfilled third of
// the bag, folded under so the bag sits on it and the course above lies on a closed end, so that end is lower,
// narrower and blunter than the sewn end at -x.
local length = 0.58, width = 0.35, height = 0.15, sewnEnd = -0.3, foldedEnd = sewnEnd + length;
// How far the bag's section stands at `u` along it, -1 at the sewn end to 1 at the folded end, as a share of its
// middle: a superellipse of power `sewn` toward one end and `folded` toward the other, the higher the blunter.
local towardEnd(u, sewn, folded) = local p = if u < 0 then sewn else folded; std.pow(1 - std.pow(std.abs(u), p), 1 / p);
local halfWidth(u) = width / 2 * (1 - 0.06 * (u + 1)) * towardEnd(u, 3, 4);
local rise(u) = height * (1 - 0.12 * std.max(u, 0)) * towardEnd(u, 2.2, 4);
// The section round a turn `t`, as [across, up] shares of its half width and rise: a rounded crown over sides bulging
// widest at `bulge` of the rise, and a belly that would round under it but lies flattened on the ground.
local bulge = 0.3, belly = 0.45, roundness = 2.5;
local section(t) =
  local c = std.cos(t), s = std.sin(t), e = 2 / roundness;
  [
    std.sign(c) * std.pow(std.abs(c), e),
    if s >= 0 then bulge + (1 - bulge) * std.pow(s, e) else std.max(0, bulge - belly * std.pow(-s, e)),
  ];
// Sections bunched toward the ends, where the bag rounds fastest.
local stations = 16, around = 24;
local surface = [
  local u = -std.cos(std.pi * i / stations), q = section(2 * std.pi * k / around);
  [sewnEnd + (u + 1) / 2 * length, q[1] * rise(u), q[0] * halfWidth(u)]
  for i in std.range(0, stations)
  for k in std.range(0, around - 1)
];
// The folded cloth's rounded edge, showing under the folded end: 20 mm of doubled cloth 240 mm across, its corners
// tucked in.
local flap = 0.12, fold = 0.02;
local pieces = [
  h.hull('bag', 'cloth', surface, 9, 20),
  h.prism('fold', 'cloth', 'z', [
    [foldedEnd - 0.08, 0],
    [foldedEnd + 0.012, 0],
    [foldedEnd + fold, fold / 2],
    [foldedEnd + 0.012, fold],
    [foldedEnd - 0.08, fold],
  ], -flap, flap) + { clip: [{ normal: [1, 0, s], offset: foldedEnd + flap - 0.03 } for s in [1, -1]] },
];
local bag = h.compound('sandbag', 18, pieces, { cloth: 'jute' });
[
  paintable.compound(bag, ['cloth']) + {
    title: 'Sandbag',
    handling: poses.material + { part: 'sandbag', solid: 'bag' },
    anchors: { support: { part: 'sandbag', solid: 'bag', fraction: [0.5, 0, 0.5] } },
    voxelGrain: 0.004,
    taxonomy: { category: 'structures', keywords: ['military'], tags: { material: ['fabric'], setting: ['modern'] } },
  },
]
