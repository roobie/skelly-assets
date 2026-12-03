local h = import 'packages/thing-authoring-tool/compound.libsonnet';
local paintable = import 'packages/thing-authoring-tool/paintable.libsonnet';
local poses = import 'models/measures/handling.libsonnet';
// One filled sandbag lying along x as it is laid in a wall, 18 kg of dry sand in a woven bag: a slumped pillow 480 mm
// long, 270 mm at its widest and 127 mm high, flat where it rests and domed on top, which packs the sand to about
// 1550 kg/m3. Its tied end at +x holds the unfilled third of the bag, folded under so the bag sits on it and the course
// above lies on a closed end, so that end is lower, narrower and blunter than the sewn end at -x.
local length = 0.48, width = 0.27, height = 0.127, sewnEnd = -0.3, foldedEnd = sewnEnd + length;
// How much the bag gives up toward the folded end, as a share of the middle: it narrows by `narrowing` across the whole
// length and drops by `drop` of its height at the very end, so that end sits lower and slimmer than the sewn one.
local narrowing = 0.06, drop = 0.12;
// How far the bag's section stands at `u` along it, -1 at the sewn end to 1 at the folded end, as a share of its
// middle: a superellipse of power `sewn` toward one end and `folded` toward the other, the higher the blunter.
local towardEnd(u, sewn, folded) = local p = if u < 0 then sewn else folded; std.pow(1 - std.pow(std.abs(u), p), 1 / p);
// Sections bunched toward the ends, where the bag rounds fastest.
local stations = 16, around = 24;
local ends = [-std.cos(std.pi * i / stations) for i in std.range(0, stations)];
local taper(u) = (1 - narrowing * (u + 1)) * towardEnd(u, 3, 4);
// The taper pulls the widest section in from the sewn end's full width, so `width` is scaled to be the widest drawn.
local halfWidth(u) = width / 2 * taper(u) / std.maxArray([taper(e) for e in ends]);
local rise(u) = height * (1 - drop * std.max(u, 0)) * towardEnd(u, 2.2, 4);
// The section round a turn `t`, as [across, up] shares of its half width and rise: a rounded crown over sides bulging
// widest at `bulge` of the rise, and a belly that would round under it but lies flattened on the ground.
local bulge = 0.3, belly = 0.45, roundness = 2.5;
local section(t) =
  local c = std.cos(t), s = std.sin(t), e = 2 / roundness;
  [
    std.sign(c) * std.pow(std.abs(c), e),
    if s >= 0 then bulge + (1 - bulge) * std.pow(s, e) else std.max(0, bulge - belly * std.pow(-s, e)),
  ];
local surface = [
  local u = ends[i], q = section(2 * std.pi * k / around);
  [sewnEnd + (u + 1) / 2 * length, q[1] * rise(u), q[0] * halfWidth(u)]
  for i in std.range(0, stations)
  for k in std.range(0, around - 1)
];
// The folded cloth's rounded edge, showing under the folded end: `fold` of doubled cloth `flap` either side of the
// middle, running `reach` back under the bag, square for `squareEdge` past the end before it rounds off, its corners
// tucked in by `cornerTuck`.
local flap = 0.1, fold = 0.02, reach = 0.08, squareEdge = 0.012, cornerTuck = 0.03;
// Facets of the bag's hull, enough to read as stuffed rather than cut.
local hullRings = 9, hullSegments = 20;
local pieces = [
  h.hull('bag', 'cloth', surface, hullRings, hullSegments),
  h.prism('fold', 'cloth', 'z', [
    [foldedEnd - reach, 0],
    [foldedEnd + squareEdge, 0],
    [foldedEnd + fold, fold / 2],
    [foldedEnd + squareEdge, fold],
    [foldedEnd - reach, fold],
  ], -flap, flap) + { clip: [{ normal: [1, 0, s], offset: foldedEnd + flap - cornerTuck } for s in [1, -1]] },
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
