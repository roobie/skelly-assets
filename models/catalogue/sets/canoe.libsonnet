local h = import 'packages/thing-authoring-tool/compound.libsonnet';
local paintable = import 'packages/thing-authoring-tool/paintable.libsonnet';
local v = h.vec;
// A 16 ft open Canadian canoe, authored along x with its bow at +x, keel on y = 0. The measures are the hull's, so a
// modder reshapes the boat here and the loft below follows.
local spec = {
  length: 4.88,
  halfBeam: 0.44,  // at the gunwales amidships
  sheer: [0.34, 0.58],  // gunwale height amidships and at the stems
  sheerRise: 3,  // how late the sheer sweeps up toward the stems
  plan: 2.2,  // the fullness of the gunwale line in plan
  rocker: 0.03,
  forefoot: 0.78,  // the share of the half length where the keel starts curving up into the stem
  stemFoot: 0.06,  // how far below the sheer the keel meets the stem
  section: [2.8, 1.3],  // superellipse exponent of the cross section amidships (round bilge) and at the stems (vee)
  wall: 0.012,
  stations: 28,
  facets: 7,
  gunwale: { width: 0.045, depth: 0.026 },
  // The stem band's width and thickness: centred on the keel line, it stays within the wall inside and stands out of
  // it as the cutwater.
  stemWidth: 0.02,
  deck: 0.82,  // the share of the half length where each end's deck starts
  seats: [
    { id: 'bow-seat', x: 1.42, drop: 0.09, depth: 0.24 },
    { id: 'stern-seat', x: -1.84, drop: 0.09, depth: 0.26 },
  ],
  yoke: { width: 0.07, drop: 0.04, pad: 0.13 },
};
local half = spec.length / 2;
local t(i) = std.sin(std.pi * (i / spec.stations - 0.5));
local sheerAt(t) = spec.sheer[0] + (spec.sheer[1] - spec.sheer[0]) * std.pow(std.abs(t), spec.sheerRise);
local beamAt(t) = spec.halfBeam * (1 - std.pow(std.abs(t), spec.plan));
local keelAt(t) =
  local rise = std.max(0, (std.abs(t) - spec.forefoot) / (1 - spec.forefoot));
  spec.rocker * t * t + (spec.sheer[1] - spec.stemFoot - spec.rocker) * rise * rise;
local exponentAt(t) = spec.section[1] + (spec.section[0] - spec.section[1]) * (1 - t * t);
// A station's section: keel, depth to the sheer, half beam and the superellipse exponent its outline follows.
local station(t) = { x: t * half, keel: keelAt(t), depth: sheerAt(t) - keelAt(t), beam: beamAt(t), m: exponentAt(t) };
// Point j of a station's outline on side `side` (+1 port, -1 starboard), from the keel (j = 0) to the sheer.
local point(s, j, side) =
  local a = std.pi / 2 * j / spec.facets, m = s.m;
  local c = std.max(0, std.cos(a)), n = std.max(0, std.sin(a));
  [s.x, s.keel + s.depth * (1 - std.pow(c, 2 / m)), side * s.beam * std.pow(n, 2 / m)];
// The outside's half beam at height y, from the outline's equation |z/b|^m + |(depth - y')/depth|^m = 1.
local beamAtHeight(s, y) = s.beam * std.pow(1 - std.pow(std.max(0, (s.depth - (y - s.keel)) / s.depth), s.m), 1 / s.m);
local stationAtX(x) = station(x / half);
local planeAt(normal, p) = { normal: normal, offset: v.dot(normal, p) };
local flipped(plane) = { normal: v.mul(plane.normal, -1), offset: -plane.offset };
// The plane through the seam between stations i and i + 1 at outline point j that the facets either side share: the
// centreline at the keel, a plane square to the surface along the run, and at the sheer a plane level across the boat.
local seam(i, j, side) =
  local s0 = station(t(i)), s1 = station(t(i + 1));
  local p = point(s0, j, side), along = v.sub(point(s1, j, side), p);
  if j == 0 then planeAt([0, 0, 1], p)
  else if j == spec.facets then planeAt(v.cross(along, [0, 0, 1]), p)
  else
    local across = v.add(v.sub(point(s0, j + 1, side), point(s0, j - 1, side)), v.sub(point(s1, j + 1, side), point(s1, j - 1, side)));
    planeAt(v.cross(along, v.cross(along, across)), p);
// The plane kept on the side of `inside`.
local facing(plane, inside) = if v.dot(plane.normal, inside) <= plane.offset then plane else flipped(plane);
// One facet of the skin between two stations and two outline points, `wall` thick inward of its corners. Its corners
// are not quite coplanar, so the outer face takes the outermost corner and the facet stays closed against its
// neighbours, which cut it along the same seam and station planes.
local facet(i, j, side) =
  local s0 = station(t(i)), s1 = station(t(i + 1));
  local corners = [point(s0, j, side), point(s0, j + 1, side), point(s1, j, side), point(s1, j + 1, side)];
  local centre = v.mul(std.foldl(v.add, corners, [0, 0, 0]), 0.25);
  local raw = v.unit(v.cross(v.sub(v.add(corners[2], corners[3]), v.add(corners[0], corners[1])), v.sub(v.add(corners[1], corners[3]), v.add(corners[0], corners[2]))));
  local inside = [centre[0], (s0.keel + s1.keel) / 2 + spec.sheer[0], 0];
  local out = if v.dot(raw, v.sub(inside, centre)) < 0 then raw else v.mul(raw, -1);
  local reach = [v.dot(out, c) for c in corners];
  local inner = [v.sub(c, v.mul(out, spec.wall * 2)) for c in corners];
  local all = corners + inner;
  local pad = spec.wall;
  local midUpper = v.mul(v.add(corners[1], corners[3]), 0.5), midLower = v.mul(v.add(corners[0], corners[2]), 0.5);
  h.clipped('hull-%s-%d-%d' % [if side > 0 then 'port' else 'starboard', i, j], 'body',
            [std.minArray([c[k] for c in all]) - pad for k in [0, 1, 2]],
            [std.maxArray([c[k] for c in all]) + pad for k in [0, 1, 2]], [
              { normal: [-1, 0, 0], offset: -s0.x },
              { normal: [1, 0, 0], offset: s1.x },
              { normal: out, offset: std.maxArray(reach) },
              { normal: v.mul(out, -1), offset: spec.wall - std.minArray(reach) },
              facing(seam(i, j, side), midUpper),
              facing(seam(i, j + 1, side), midLower),
            ]);
local sides = [1, -1];
local hull = [
  facet(i, j, side)
  for side in sides
  for i in std.range(0, spec.stations - 1)
  for j in std.range(0, spec.facets - 1)
];
// The gunwale capping the sheer edge, one straight run per station pair, overrunning each joint so the runs close.
local sheerPoint(i, side) = local s = station(t(i)); [s.x, s.keel + s.depth - spec.gunwale.depth / 2 + 0.006, side * s.beam];
local gunwales = [
  local p = sheerPoint(i, side), q = sheerPoint(i + 1, side), d = v.mul(v.unit(v.sub(q, p)), spec.gunwale.width / 2);
  h.slantBar('gunwale-%s-%d' % [if side > 0 then 'port' else 'starboard', i], 'wood',
             v.sub(p, d), v.add(q, d), spec.gunwale.width, spec.gunwale.depth, [0, 1, 0])
  for side in sides
  for i in std.range(0, spec.stations - 1)
];
// Each end's stem: a bar up the curve of the forefoot, standing proud of the sheer at the tip.
local stem(end) =
  local first = std.ceil(spec.stations * (0.5 + std.asin(spec.forefoot) / std.pi)) - 1;
  local ids = if end > 0 then std.range(first, spec.stations) else std.range(0, spec.stations - first);
  local pts = [local s = station(t(i)); [s.x, s.keel] for i in ids];
  local ordered = if end > 0 then pts else std.reverse(pts);
  local tip = ordered[std.length(ordered) - 1];
  h.bend('stem-%s' % (if end > 0 then 'bow' else 'stern'), 'wood',
         ordered[0:std.length(ordered) - 1] + [[tip[0] - end * 0.01, tip[1]], [tip[0] - end * 0.02, spec.sheer[1] + 0.035]],
         spec.stemWidth, -spec.stemWidth / 2, spec.stemWidth / 2);
// A deck between the gunwales from where the deck starts to the stem, its top following the sheer.
local deck(end) =
  local s = station(end * spec.deck), tip = station(end);
  local top0 = s.keel + s.depth + 0.004, top1 = tip.keel + tip.depth + 0.004;
  local lo = std.min(s.x, tip.x), hi = std.max(s.x, tip.x);
  local slope = (top1 - top0) / (tip.x - s.x);
  local side(z) = planeAt(v.cross([tip.x - s.x, 0, -z], [0, 1, 0]), [s.x, 0, z]);
  h.clipped('deck-%s' % (if end > 0 then 'bow' else 'stern'), 'wood', [lo, top0 - 0.03, -s.beam], [hi, std.max(top0, top1), s.beam], [
    facing(planeAt([-slope, 1, 0], [s.x, top0, 0]), [s.x, top0 - 0.01, 0]),
    facing(planeAt([-slope, 1, 0], [s.x, top0 - 0.016, 0]), [s.x, top0, 0]),
    facing(side(s.beam), [(s.x + tip.x) / 2, 0, 0]),
    facing(side(-s.beam), [(s.x + tip.x) / 2, 0, 0]),
  ]);
// A cane seat in a hardwood frame hung below the gunwales by a slanted hanger at each corner.
local seat(o) =
  local s = stationAtX(o.x), y = s.keel + s.depth - o.drop, frame = 0.04, rail = 0.022;
  local w = std.min(beamAtHeight(stationAtX(o.x - o.depth / 2), y), beamAtHeight(stationAtX(o.x + o.depth / 2), y)) - spec.wall - 0.01;
  local x0 = o.x - o.depth / 2, x1 = o.x + o.depth / 2;
  [
    h.box(o.id + '-front', 'wood', [x1 - frame, y - rail, -w], [x1, y, w]),
    h.box(o.id + '-back', 'wood', [x0, y - rail, -w], [x0 + frame, y, w]),
    h.box(o.id + '-cane', 'cane', [x0 + frame, y - rail * 0.6, -w + frame], [x1 - frame, y - rail * 0.3, w - frame]),
  ] + [
    h.box('%s-side-%d' % [o.id, side], 'wood', [x0 + frame, y - rail, if side > 0 then w - frame else -w], [x1 - frame, y, if side > 0 then w else -w + frame])
    for side in sides
  ] + [
    local g = stationAtX(x);
    h.slantBar('%s-hanger-%d-%s' % [o.id, side, if x > o.x then 'fore' else 'aft'], 'wood',
               [x, y, side * (w - 0.025)], [x, g.keel + g.depth - spec.gunwale.depth + 0.006, side * (g.beam - 0.012)], 0.02, 0.02, [1, 0, 0])
    for side in sides
    for x in [x0 + frame / 2, x1 - frame / 2]
  ];
// The centre yoke under the gunwales, with a pad either side of the middle for the shoulders when portaging.
local yoke =
  local s = station(0), y = s.keel + s.depth - spec.gunwale.depth + 0.006, w = s.beam - 0.01, c = spec.yoke;
  [h.box('yoke', 'wood', [-c.width / 2, y - c.drop, -w], [c.width / 2, y, w])] + [
    local z = [side * 0.06, side * (0.06 + c.pad)];
    h.box('yoke-pad-%d' % side, 'wood', [-c.width, y - c.drop - 0.014, std.min(z[0], z[1])], [c.width, y - c.drop, std.max(z[0], z[1])])
    for side in sides
  ];
local canoe = h.compound('canoe', 32,
                         hull + gunwales + stem(1) + stem(-1) + [deck(1), deck(-1)]
                         + std.flattenArrays([seat(o) for o in spec.seats]) + yoke, {
                           body: 'paint-red', wood: 'wood-oak', cane: 'straw-wicker',
                         });
// A 1.45 m single-bladed paddle laid along x, its blade the working end at +x and its T grip at -x.
local paddle = {
  length: 1.45,
  shaft: 0.016,  // radius
  throat: 0.86,  // where the shaft meets the blade, measured from the grip end
  blade: { width: 0.2, thick: 0.012 },
  grip: { width: 0.11, height: 0.035, depth: 0.03 },
};
local paddleRow =
  local x0 = -paddle.length / 2, x1 = paddle.length / 2, xt = x0 + paddle.throat, b = paddle.blade, g = paddle.grip;
  local hw = b.width / 2, run = x1 - xt;
  h.compound('canoe_paddle', 0.9, [
    h.box('grip', 'wood', [x0, -g.height / 2, -g.width / 2], [x0 + g.depth, g.height / 2, g.width / 2]),
    h.rod('shaft', 'wood', paddle.shaft, x0 + g.depth, xt + 0.06, 0),
    // The outline as [z, x] across y: a throat flaring to the full width, straight sides and a rounded tip.
    h.prism('blade', 'wood', 'y', [
      [-paddle.shaft, xt], [paddle.shaft, xt], [hw, xt + run * 0.3], [hw, xt + run * 0.82],
      [hw * 0.7, xt + run * 0.95], [0, x1], [-hw * 0.7, xt + run * 0.95], [-hw, xt + run * 0.82], [-hw, xt + run * 0.3],
    ], -b.thick / 2, b.thick / 2),
  ], { wood: 'wood-birch' });
[
  paintable.compound(canoe, ['body']) + {
    title: 'Canoe',
    forward: '+x',
    voxelGrain: 0.006,
    taxonomy: { category: 'boats', tags: { material: ['plastic', 'wood'], setting: ['modern'] } },
  },
  paddleRow + { title: 'Canoe paddle', voxelGrain: 0.004 } + h.gripOn('canoe_paddle', 'shaft')
  + { taxonomy: { category: 'boats', tags: { material: ['wood'], setting: ['modern'] } } },
]
