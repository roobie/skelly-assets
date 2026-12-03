local h = import 'packages/thing-authoring-tool/compound.libsonnet';
local paintable = import 'packages/thing-authoring-tool/paintable.libsonnet';
// A small cabin workboat of the Nordic kind, its bow on +z and its port side on +x: a deep-V planing hull with a raked
// stem and a flared bow, a wheelhouse forward over the raised foredeck, and an open aft deck worked from a net reel,
// with an outboard on the transom. Its keel's lowest point stands on y = 0, so the outboard's leg reaches below it as it
// does afloat.
// The hull's stations from the transom to the stem head: the keel's height, and the chine and the sheer as [half beam,
// height]. The keel rises and the chine closes in toward the stem while the sheer stays wide, which is the bow's flare.
local stations = [
  { z: -3.2, keel: 0.02, chine: [0.98, 0.34], sheer: [1.12, 1.15] },
  { z: -2.0, keel: 0.0, chine: [1.02, 0.33], sheer: [1.19, 1.16] },
  { z: -0.6, keel: 0.0, chine: [1.0, 0.33], sheer: [1.2, 1.19] },
  { z: 0.4, keel: 0.02, chine: [0.94, 0.36], sheer: [1.18, 1.24] },
  { z: 1.2, keel: 0.06, chine: [0.84, 0.42], sheer: [1.12, 1.3] },
  { z: 2.0, keel: 0.16, chine: [0.66, 0.54], sheer: [0.98, 1.38] },
  { z: 2.6, keel: 0.34, chine: [0.44, 0.68], sheer: [0.76, 1.45] },
  { z: 3.0, keel: 0.62, chine: [0.24, 0.86], sheer: [0.5, 1.5] },
  { z: 3.3, keel: 1.0, chine: [0.08, 1.12], sheer: [0.2, 1.54] },
  { z: 3.42, keel: 1.4, chine: [0.02, 1.45], sheer: [0.04, 1.56] },
];
local s = {
  transom: stations[0].z,
  sole: 0.62,  // The aft deck and the wheelhouse floor, above the waterline so the deck drains overboard.
  waterline: 0.42,
  bootTop: 0.5,
  bulwark: 0.06,
  deck: 0.03,
  notch: [0.36, 0.72],  // The transom's cut-out for the outboard: its half width and the height its clamp sits on.
  house: { aft: -0.65, front: 1.2, half: 0.82, wall: 0.05, sill: 1.4, header: 2.22, roof: 2.42, rake: 0.16 },
  reel: { z: -2.3, axle: 1.12, half: 0.45, flange: 0.4, net: 0.28 },
  railHeight: 0.45,
};
local hs = s.house;
// The topside's half beam at height y, on the straight line from chine to sheer.
local side(st, y) = st.chine[0] + (st.sheer[0] - st.chine[0]) * (y - st.chine[1]) / (st.sheer[1] - st.chine[1]);
// A station's value `f` at any z, straight between stations.
local along(f, z) =
  local i = std.length([st for st in stations[1:] if st.z < z]);
  local a = stations[i], b = stations[i + 1], t = (z - a.z) / (b.z - a.z);
  f(a) + (f(b) - f(a)) * t;
local sheerHalf(z) = along(function(st) st.sheer[0], z);
local sheerY(z) = along(function(st) st.sheer[1], z);
local aft = [st for st in stations if st.z <= hs.front];
local fore = [st for st in stations if st.z >= hs.front];
// A solid lofted along z through the stations of `list`, each section an [x, y] outline `section` gives for it.
local lofted(prefix, slot, list, section) = h.loft(prefix, slot, [{ at: st.z, section: section(st) } for st in list]);
// The hull's V section from the keel up to `top`.
local vee(st, top) = [[0, st.keel], [-st.chine[0], st.chine[1]], [-side(st, top), top], [side(st, top), top], [st.chine[0], st.chine[1]]];
// One side's strip of the topside between heights y0 and y1, `proud` outside it and `inset` inside it.
local strip(st, sign, y0, y1, proud, inset) =
  [[sign * (side(st, y0) - inset), y0], [sign * (side(st, y0) + proud), y0], [sign * (side(st, y1) + proud), y1], [sign * (side(st, y1) - inset), y1]];
// A cylinder along z from `z0` to `z1`, its axis at (x, y).
local shaft(id, slot, radius, z0, z1, y, x=0) = h.turned(id, slot, 'z', [[0, 0], [0, radius], [z1 - z0, radius], [z1 - z0, 0]], [x, y, z0]);
// The pieces between heights y0 and y1, in `slot`, each named for it so the bands of one piece stay apart.
local band(pieces, slot, y0, y1) = [p { id: '%s-%s' % [p.id, slot], slot: slot } for p in h.cut(h.cut(pieces, 'y', y0, 1), 'y', y1, -1)];
local sides = [['port', 1], ['starboard', -1]];

// Each body painted in bands: antifouling below the waterline, the boot stripe, and the topside up to `top`.
local painted(body, top) = band(body, 'bottom', -1, s.waterline) + band(body, 'stripe', s.waterline, s.bootTop) + band(body, 'paint', s.bootTop, top);
local aftBody = lofted('aft-body', 'paint', aft, function(st) vee(st, s.sole));
local hull = painted(aftBody, s.sole - s.deck)
             + band(aftBody, 'deck', s.sole - s.deck, s.sole)
             + painted(lofted('fore-body', 'paint', fore, function(st) vee(st, st.sheer[1])), 9)
             + lofted('foredeck', 'deck', fore, function(st) [[st.sheer[0] - 0.02, st.sheer[1]], [-st.sheer[0] + 0.02, st.sheer[1]], [-st.sheer[0] + 0.02, st.sheer[1] + s.deck], [st.sheer[0] - 0.02, st.sheer[1] + s.deck]])
             + std.flattenArrays([
               lofted('bulwark-' + sd[0], 'paint', aft, function(st) strip(st, sd[1], s.sole, st.sheer[1], 0, s.bulwark))
               + lofted('cap-' + sd[0], 'cap', [st for st in stations if st.z <= 3.0], function(st) [
                 [sd[1] * (st.sheer[0] - s.bulwark - 0.01), st.sheer[1]],
                 [sd[1] * (st.sheer[0] + 0.015), st.sheer[1]],
                 [sd[1] * (st.sheer[0] + 0.015), st.sheer[1] + 0.04],
                 [sd[1] * (st.sheer[0] - s.bulwark - 0.01), st.sheer[1] + 0.04],
               ])
               + lofted('strake-' + sd[0], 'fender', stations[:std.length(stations) - 1], function(st) strip(st, sd[1], st.sheer[1] - 0.13, st.sheer[1] - 0.04, 0.045, 0))
               for sd in sides
             ])
             // The transom above the deck, either side of the outboard's cut-out and under it.
             + [
               local st = stations[0], x(y) = sd[1] * (side(st, y) - s.bulwark), n = sd[1] * s.notch[0];
               h.prism('transom-' + sd[0], 'paint', 'z', [[n, s.sole], [x(s.sole), s.sole], [x(st.sheer[1]), st.sheer[1]], [n, st.sheer[1]]], s.transom, s.transom + s.bulwark)
               for sd in sides
             ]
             + [h.box('transom-sill', 'paint', [-s.notch[0], s.sole, s.transom], [s.notch[0], s.notch[1], s.transom + s.bulwark])];

// The wheelhouse: its front leans forward toward the roof, as a workboat's does to shed spray and glare.
local rakeAt(y) = hs.front + hs.rake * (y - hs.sill) / (hs.roof - hs.sill);
// A piece of the windscreen from height y0 to y1 and across x0..x1, from d0 to d1 aft of its outer face.
local screen(id, slot, y0, y1, x0, x1, d0=0, d1=hs.wall) =
  h.prism(id, slot, 'x', [[y0, rakeAt(y0) - d1], [y0, rakeAt(y0) - d0], [y1, rakeAt(y1) - d0], [y1, rakeAt(y1) - d1]], x0, x1);
local windows = [[hs.aft + 0.1, 0.22], [0.32, hs.front - 0.1]];
local panes = [[-hs.half + 0.1, -0.3], [-0.24, 0.24], [0.3, hs.half - 0.1]];
local house = std.flattenArrays([
  local sign = sd[1], x = if sign > 0 then [hs.half - hs.wall, hs.half] else [-hs.half, -hs.half + hs.wall];
  local glass = [(x[0] + x[1]) / 2 - 0.008, (x[0] + x[1]) / 2 + 0.008];
  [
    h.box('house-side-%s-low' % sd[0], 'paint', [x[0], s.sole, hs.aft], [x[1], hs.sill, hs.front - hs.wall]),
    h.box('house-side-%s-aft-post' % sd[0], 'paint', [x[0], hs.sill, hs.aft], [x[1], hs.header, windows[0][0]]),
    h.box('house-side-%s-mid-post' % sd[0], 'paint', [x[0], hs.sill, windows[0][1]], [x[1], hs.header, windows[1][0]]),
    h.prism('house-side-%s-front-post' % sd[0], 'paint', 'x', [[hs.sill, windows[1][1]], [hs.sill, rakeAt(hs.sill)], [hs.header, rakeAt(hs.header)], [hs.header, windows[1][1]]], x[0], x[1]),
    h.prism('house-side-%s-header' % sd[0], 'paint', 'x', [[hs.header, hs.aft], [hs.header, rakeAt(hs.header)], [hs.roof, rakeAt(hs.roof)], [hs.roof, hs.aft]], x[0], x[1]),
    // Navigation lights on the wheelhouse sides: red to port, green to starboard.
    h.box('sidelight-' + sd[0], sd[0], [if sign > 0 then hs.half else -hs.half - 0.05, 2.25, 1.0], [if sign > 0 then hs.half + 0.05 else -hs.half, 2.35, 1.12]),
  ] + [
    h.box('house-side-%s-glass-%d' % [sd[0], i], 'glass', [glass[0], hs.sill, windows[i][0]], [glass[1], hs.header, windows[i][1]])
    for i in [0, 1]
  ]
  for sd in sides
]) + [
  h.box('house-front-low', 'paint', [-hs.half, s.sole, hs.front - hs.wall], [hs.half, hs.sill, hs.front]),
  screen('screen-header', 'paint', hs.header, hs.roof, -hs.half, hs.half),
  screen('screen-post-port', 'paint', hs.sill, hs.header, panes[2][1], hs.half),
  screen('screen-post-starboard', 'paint', hs.sill, hs.header, -hs.half, panes[0][0]),
  screen('screen-mullion-port', 'paint', hs.sill, hs.header, panes[1][1], panes[2][0]),
  screen('screen-mullion-starboard', 'paint', hs.sill, hs.header, panes[0][1], panes[1][0]),
] + [
  screen('screen-glass-%d' % i, 'glass', hs.sill, hs.header, panes[i][0], panes[i][1], 0.015, 0.03)
  for i in [0, 1, 2]
] + (
  // The aft bulkhead: a window to port and the doorway to starboard, open onto the wheelhouse.
  local z = [hs.aft, hs.aft + hs.wall], win = [0.1, 0.65], door = [-0.75, -0.15], sill = 1.45, head = 2.1;
  [
    h.box('aft-wall-port', 'paint', [win[1], s.sole, z[0]], [hs.half, hs.roof, z[1]]),
    h.box('aft-wall-under-window', 'paint', [win[0], s.sole, z[0]], [win[1], sill, z[1]]),
    h.box('aft-wall-over-window', 'paint', [win[0], head, z[0]], [win[1], hs.roof, z[1]]),
    h.box('aft-wall-glass', 'glass', [win[0], sill, z[0] + 0.017], [win[1], head, z[1] - 0.017]),
    h.box('aft-wall-middle', 'paint', [door[1], s.sole, z[0]], [win[0], hs.roof, z[1]]),
    h.box('aft-wall-over-door', 'paint', [door[0], head, z[0]], [door[1], hs.roof, z[1]]),
    h.box('aft-wall-starboard', 'paint', [-hs.half, s.sole, z[0]], [door[0], hs.roof, z[1]]),
  ]
) + [
  h.taperedBlock('roof', 'roof_paint', [-hs.half - 0.08, hs.roof, hs.aft - 0.1], [hs.half + 0.08, hs.roof + 0.08, rakeAt(hs.roof) + 0.12], 0.12, [0.02, 0.02, 0.02], 0.03),
  // The helm to starboard: a console under the screen, its wheel facing aft, and a pedestal seat.
  h.box('console', 'trim', [-hs.half + hs.wall, s.sole, hs.front - 0.4], [-0.12, 1.3, hs.front - hs.wall]),
  h.turned('wheel', 'trim', 'z', [[0, 0.15], [0, 0.19], [0.03, 0.19], [0.03, 0.15], [0, 0.15]], [-0.45, 1.22, hs.front - 0.48]),
  shaft('wheel-hub', 'trim', 0.03, hs.front - 0.48, hs.front - 0.4, 1.22, -0.45),
  h.disc('seat-pedestal', 'steel', 0.05, s.sole, 1.05, -0.45, 0.25),
  h.taperedBlock('seat', 'seat', [-0.65, 1.05, 0.05], [-0.25, 1.15, 0.45], 0.05, [0.01, 0.01, 0.01], 0.02),
  h.box('seat-back', 'seat', [-0.65, 1.15, 0.05], [-0.25, 1.55, 0.12]),
];

// On the roof: grab rails along its edges, the mast with its lights, and the radar dome.
local mastZ = hs.aft + 0.35, mastTop = hs.roof + 1.05;
local roofTop = hs.roof + 0.08;
local fittings = std.flattenArrays([
  h.bentBar('roof-rail-' + sd[0], 'steel', [
    [sd[1] * (hs.half - 0.06), roofTop, hs.aft + 0.05],
    [sd[1] * (hs.half - 0.06), roofTop + 0.12, hs.aft + 0.12],
    [sd[1] * (hs.half - 0.06), roofTop + 0.12, rakeAt(hs.roof) - 0.12],
    [sd[1] * (hs.half - 0.06), roofTop, rakeAt(hs.roof) - 0.05],
  ], 0.035, 0.035)
  for sd in sides
]) + [
  h.disc('mast', 'steel', 0.04, roofTop, mastTop, 0, mastZ),
  // The steaming light, on a bracket on the mast's fore side, shines ahead under the all-round light.
  h.box('steaming-light-bracket', 'steel', [-0.03, mastTop - 0.42, mastZ], [0.03, mastTop - 0.38, mastZ + 0.12]),
  h.box('steaming-light', 'lamp', [-0.05, mastTop - 0.38, mastZ + 0.06], [0.05, mastTop - 0.28, mastZ + 0.14]),
  h.disc('masthead-light', 'lamp', 0.06, mastTop, mastTop + 0.12, 0, mastZ),
  h.disc('radar-base', 'trim', 0.12, roofTop, roofTop + 0.04, 0, 0.75),
  h.turned('radar-dome', 'radome', 'y', [[0, 0], [0, 0.29], [0.12, 0.28], [0.2, 0.22], [0.25, 0.12], [0.26, 0]], [0, roofTop + 0.04, 0.75]),
];

// The bow rail on stanchions round the foredeck, from beside the wheelhouse to a point over the stem.
local railZs = [1.45, 2.2, 2.9];
local railPoint(z, sign) = [sign * (sheerHalf(z) - 0.07), sheerY(z) + s.railHeight, z];
local bowRail = h.bentBar('bow-rail', 'steel',
                          [railPoint(z, 1) for z in railZs] + [[0, sheerY(3.28) + s.railHeight, 3.28]] + [railPoint(z, -1) for z in std.reverse(railZs)],
                          0.04, 0.04)
                + [
                  local p = railPoint(z, sd[1]);
                  h.disc('stanchion-%s-%d' % [sd[0], std.round(z * 100)], 'steel', 0.02, sheerY(z) + s.deck, p[1], p[0], p[2])
                  for sd in sides
                  for z in railZs
                ]
                + [h.disc('stanchion-bow', 'steel', 0.02, sheerY(3.28) + s.deck, sheerY(3.28) + s.railHeight, 0, 3.28)];

// The aft deck's gear: a net reel across the beam on two stands, driven at its starboard end, and rod holders on the
// quarters.
local r = s.reel;
local deckGear = [
  h.turned('net', 'net', 'x', [[0, 0], [0, r.net], [2 * r.half, r.net], [2 * r.half, 0]], [-r.half, r.axle, r.z]),
] + std.flattenArrays([
  // The flange and, outboard of it, the stand: their inner faces' distances from the middle.
  local flange = [r.half, r.half + 0.04], stand = [r.half + 0.04, r.half + 0.1];
  local across(range) = if sd[1] > 0 then range else [-range[1], -range[0]];
  [
    h.turned('reel-flange-' + sd[0], 'reel', 'x', [[0, 0], [0, r.flange], [0.04, r.flange], [0.04, 0]], [across(flange)[0], r.axle, r.z]),
    h.prism('reel-stand-' + sd[0], 'reel', 'x', [[s.sole, r.z - 0.35], [s.sole, r.z + 0.35], [r.axle + 0.06, r.z + 0.06], [r.axle + 0.06, r.z - 0.06]], across(stand)[0], across(stand)[1]),
  ]
  for sd in sides
]) + [
  h.turned('reel-motor', 'motor', 'x', [[0, 0], [0, 0.1], [0.16, 0.1], [0.16, 0]], [-r.half - 0.26, r.axle, r.z]),
] + [
  local z = -2.95, x = sd[1] * (sheerHalf(z) - 0.03), y = sheerY(z);
  h.slantBar('rod-holder-' + sd[0], 'steel', [x, y - 0.12, z + 0.05], [x + sd[1] * 0.06, y + 0.2, z - 0.07], 0.05, 0.05, [1, 0, 0])
  for sd in sides
];

// A 115 hp-class outboard clamped on the transom's cut-out, its leg down so the anti-ventilation plate runs level
// with the keel.
local t = s.transom;
local outboard = [
  h.box('outboard-clamp', 'leg', [-0.12, s.notch[1] - 0.22, t - 0.12], [0.12, s.notch[1] + 0.06, t]),
  h.box('outboard-midsection', 'cowl', [-0.12, 0.35, t - 0.42], [0.12, 0.82, t - 0.12]),
  h.taperedBlock('outboard-cowl', 'cowl', [-0.23, 0.82, t - 0.8], [0.23, 1.42, t - 0.08], 0.12, [0.04, 0.06, 0.03], 0.06),
  h.box('outboard-leg', 'leg', [-0.06, 0.02, t - 0.4], [0.06, 0.35, t - 0.18]),
  h.box('outboard-plate', 'leg', [-0.18, 0.02, t - 0.52], [0.18, 0.05, t - 0.16]),
  h.box('outboard-strut', 'leg', [-0.05, -0.14, t - 0.42], [0.05, 0.02, t - 0.22]),
  shaft('outboard-gearcase', 'leg', 0.075, t - 0.54, t - 0.16, -0.14),
  h.box('outboard-skeg', 'leg', [-0.025, -0.42, t - 0.4], [0.025, -0.14, t - 0.26]),
  shaft('propeller-hub', 'propeller', 0.05, t - 0.64, t - 0.54, -0.14),
] + [
  local a = 2 * std.pi * i / 3, c = std.cos(a), sn = std.sin(a);
  local p(rad, w) = [-rad * sn - w * c, -0.14 + rad * c - w * sn];
  h.prism('propeller-blade-%d' % i, 'propeller', 'z', [p(0.04, -0.045), p(0.19, -0.04), p(0.19, 0.04), p(0.04, 0.045)], t - 0.63, t - 0.57)
  for i in [0, 1, 2]
];

local boat = h.compound('cabin_fishing_boat', 1800, hull + house + fittings + bowRail + deckGear + outboard, {
  paint: 'paint-white', roof_paint: 'paint-white', stripe: 'paint-drum-blue', bottom: 'paint-oxblood',
  deck: 'plastic-grey', cap: 'wood-oak', fender: 'rubber-black', glass: 'glass-clear', trim: 'plastic-black',
  seat: 'vinyl-black', steel: 'steel-stainless', lamp: 'plastic-frosted', port: 'plastic-clear-red',
  starboard: 'glass-lens-green', radome: 'plastic-white', reel: 'steel-galvanised', net: 'nylon-ranger-green',
  motor: 'paint-charcoal', cowl: 'paint-charcoal', leg: 'paint-graphite', propeller: 'steel-stainless',
});
[
  paintable.compound(boat, ['paint', 'roof_paint', 'stripe']) + {
    title: 'Cabin fishing boat',
    // The aft deck's middle, where a crew stands to work the reel, and the helm seat's top.
    anchors: {
      deck: { part: 'cabin_fishing_boat', solid: 'aft-body-1-deck', fraction: [0.5, 1, 0.5] },
      helm: { part: 'cabin_fishing_boat', solid: 'seat', fraction: [0.5, 1, 0.5] },
    },
    // Sized as the vehicles are, so it sits among them, and a trailer's boat, at their grain.
    voxelClass: 'vehicle',
    taxonomy: { category: 'boats', tags: { material: ['plastic'], setting: ['modern'] } },
  },
]
