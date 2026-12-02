local h = import 'packages/thing-authoring-tool/compound.libsonnet';
local paintable = import 'packages/thing-authoring-tool/paintable.libsonnet';
// A small cabin workboat of the Nordic kind, laid out along x with its bow at +x as a vehicle's measures are: a deep-V
// planing hull with a raked stem and a flared bow, a wheelhouse forward over the raised foredeck, and an open aft deck
// worked from a net reel, with an outboard on the transom. Its keel's lowest point stands on y = 0, so the outboard's
// leg reaches below it as it does afloat.
// The hull's stations from the transom to the stem head: the keel's height, and the chine and the sheer as [half beam,
// height]. The keel rises and the chine closes in toward the stem while the sheer stays wide, which is the bow's flare.
local stations = [
  { x: -3.2, keel: 0.02, chine: [0.98, 0.34], sheer: [1.12, 1.15] },
  { x: -2.0, keel: 0.0, chine: [1.02, 0.33], sheer: [1.19, 1.16] },
  { x: -0.6, keel: 0.0, chine: [1.0, 0.33], sheer: [1.2, 1.19] },
  { x: 0.4, keel: 0.02, chine: [0.94, 0.36], sheer: [1.18, 1.24] },
  { x: 1.2, keel: 0.06, chine: [0.84, 0.42], sheer: [1.12, 1.3] },
  { x: 2.0, keel: 0.16, chine: [0.66, 0.54], sheer: [0.98, 1.38] },
  { x: 2.6, keel: 0.34, chine: [0.44, 0.68], sheer: [0.76, 1.45] },
  { x: 3.0, keel: 0.62, chine: [0.24, 0.86], sheer: [0.5, 1.5] },
  { x: 3.3, keel: 1.0, chine: [0.08, 1.12], sheer: [0.2, 1.54] },
  { x: 3.42, keel: 1.4, chine: [0.02, 1.45], sheer: [0.04, 1.56] },
];
local s = {
  transom: stations[0].x,
  sole: 0.62,  // The aft deck and the wheelhouse floor, above the waterline so the deck drains overboard.
  waterline: 0.42,
  bootTop: 0.5,
  bulwark: 0.06,
  deck: 0.03,
  notch: [0.36, 0.72],  // The transom's cut-out for the outboard: its half width and the height its clamp sits on.
  house: { aft: -0.65, front: 1.2, half: 0.82, wall: 0.05, sill: 1.4, header: 2.22, roof: 2.42, rake: 0.16 },
  reel: { x: -2.3, axle: 1.12, half: 0.45, flange: 0.4, net: 0.28 },
  railHeight: 0.45,
};
local hs = s.house;
// The topside's half beam at height y, on the straight line from chine to sheer.
local side(st, y) = st.chine[0] + (st.sheer[0] - st.chine[0]) * (y - st.chine[1]) / (st.sheer[1] - st.chine[1]);
// A station's value `f` at any x, straight between stations.
local along(f, x) =
  local i = std.length([st for st in stations[1:] if st.x < x]);
  local a = stations[i], b = stations[i + 1], t = (x - a.x) / (b.x - a.x);
  f(a) + (f(b) - f(a)) * t;
local sheerHalf(x) = along(function(st) st.sheer[0], x);
local sheerY(x) = along(function(st) st.sheer[1], x);
local aft = [st for st in stations if st.x <= hs.front];
local fore = [st for st in stations if st.x >= hs.front];
// A solid lofted along x through the stations of `list`, each section an [y, z] outline `section` gives for it.
local lofted(prefix, slot, list, section) = h.loft(prefix, slot, [{ at: st.x, section: section(st) } for st in list], 'x');
// The hull's V section from the keel up to `top`.
local vee(st, top) = [[st.keel, 0], [st.chine[1], st.chine[0]], [top, side(st, top)], [top, -side(st, top)], [st.chine[1], -st.chine[0]]];
// One side's strip of the topside between heights y0 and y1, `proud` outside it and `inset` inside it.
local strip(st, sign, y0, y1, proud, inset) =
  [[y0, sign * (side(st, y0) - inset)], [y0, sign * (side(st, y0) + proud)], [y1, sign * (side(st, y1) + proud)], [y1, sign * (side(st, y1) - inset)]];
// The pieces between heights y0 and y1, in `slot`, each named for it so the bands of one piece stay apart.
local band(pieces, slot, y0, y1) = [p { id: '%s-%s' % [p.id, slot], slot: slot } for p in h.cut(h.cut(pieces, 'y', y0, 1), 'y', y1, -1)];
local sides = [['port', -1], ['starboard', 1]];

// Each body painted in bands: antifouling below the waterline, the boot stripe, and the topside up to `top`.
local painted(body, top) = band(body, 'bottom', -1, s.waterline) + band(body, 'stripe', s.waterline, s.bootTop) + band(body, 'paint', s.bootTop, top);
local aftBody = lofted('aft-body', 'paint', aft, function(st) vee(st, s.sole));
local hull = painted(aftBody, s.sole - s.deck)
             + band(aftBody, 'deck', s.sole - s.deck, s.sole)
             + painted(lofted('fore-body', 'paint', fore, function(st) vee(st, st.sheer[1])), 9)
             + lofted('foredeck', 'deck', fore, function(st) [[st.sheer[1], -st.sheer[0] + 0.02], [st.sheer[1], st.sheer[0] - 0.02], [st.sheer[1] + s.deck, st.sheer[0] - 0.02], [st.sheer[1] + s.deck, -st.sheer[0] + 0.02]])
             + std.flattenArrays([
               lofted('bulwark-' + sd[0], 'paint', aft, function(st) strip(st, sd[1], s.sole, st.sheer[1], 0, s.bulwark))
               + lofted('cap-' + sd[0], 'cap', [st for st in stations if st.x <= 3.0], function(st) [
                 [st.sheer[1], sd[1] * (st.sheer[0] - s.bulwark - 0.01)],
                 [st.sheer[1], sd[1] * (st.sheer[0] + 0.015)],
                 [st.sheer[1] + 0.04, sd[1] * (st.sheer[0] + 0.015)],
                 [st.sheer[1] + 0.04, sd[1] * (st.sheer[0] - s.bulwark - 0.01)],
               ])
               + lofted('strake-' + sd[0], 'fender', stations[:std.length(stations) - 1], function(st) strip(st, sd[1], st.sheer[1] - 0.13, st.sheer[1] - 0.04, 0.045, 0))
               for sd in sides
             ])
             // The transom above the deck, either side of the outboard's cut-out and under it.
             + [
               local st = stations[0], z(y) = sd[1] * (side(st, y) - s.bulwark), n = sd[1] * s.notch[0];
               h.prism('transom-' + sd[0], 'paint', 'x', [[s.sole, n], [s.sole, z(s.sole)], [st.sheer[1], z(st.sheer[1])], [st.sheer[1], n]], s.transom, s.transom + s.bulwark)
               for sd in sides
             ]
             + [h.box('transom-sill', 'paint', [s.transom, s.sole, -s.notch[0]], [s.transom + s.bulwark, s.notch[1], s.notch[0]])];

// The wheelhouse: its front leans forward toward the roof, as a workboat's does to shed spray and glare.
local rakeAt(y) = hs.front + hs.rake * (y - hs.sill) / (hs.roof - hs.sill);
// A piece of the windscreen from height y0 to y1 and across z0..z1, from d0 to d1 aft of its outer face.
local screen(id, slot, y0, y1, z0, z1, d0=0, d1=hs.wall) =
  h.prism(id, slot, 'z', [[rakeAt(y0) - d1, y0], [rakeAt(y0) - d0, y0], [rakeAt(y1) - d0, y1], [rakeAt(y1) - d1, y1]], z0, z1);
local windows = [[hs.aft + 0.1, 0.22], [0.32, hs.front - 0.1]];
local panes = [[-hs.half + 0.1, -0.3], [-0.24, 0.24], [0.3, hs.half - 0.1]];
local house = std.flattenArrays([
  local sign = sd[1], z = if sign > 0 then [hs.half - hs.wall, hs.half] else [-hs.half, -hs.half + hs.wall];
  local glass = [(z[0] + z[1]) / 2 - 0.008, (z[0] + z[1]) / 2 + 0.008];
  [
    h.box('house-side-%s-low' % sd[0], 'paint', [hs.aft, s.sole, z[0]], [hs.front - hs.wall, hs.sill, z[1]]),
    h.box('house-side-%s-aft-post' % sd[0], 'paint', [hs.aft, hs.sill, z[0]], [windows[0][0], hs.header, z[1]]),
    h.box('house-side-%s-mid-post' % sd[0], 'paint', [windows[0][1], hs.sill, z[0]], [windows[1][0], hs.header, z[1]]),
    h.prism('house-side-%s-front-post' % sd[0], 'paint', 'z', [[windows[1][1], hs.sill], [rakeAt(hs.sill), hs.sill], [rakeAt(hs.header), hs.header], [windows[1][1], hs.header]], z[0], z[1]),
    h.prism('house-side-%s-header' % sd[0], 'paint', 'z', [[hs.aft, hs.header], [rakeAt(hs.header), hs.header], [rakeAt(hs.roof), hs.roof], [hs.aft, hs.roof]], z[0], z[1]),
    // Navigation lights on the wheelhouse sides: red to port, green to starboard.
    h.box('sidelight-' + sd[0], sd[0], [1.0, 2.25, if sign > 0 then hs.half else -hs.half - 0.05], [1.12, 2.35, if sign > 0 then hs.half + 0.05 else -hs.half]),
  ] + [
    h.box('house-side-%s-glass-%d' % [sd[0], i], 'glass', [windows[i][0], hs.sill, glass[0]], [windows[i][1], hs.header, glass[1]])
    for i in [0, 1]
  ]
  for sd in sides
]) + [
  h.box('house-front-low', 'paint', [hs.front - hs.wall, s.sole, -hs.half], [hs.front, hs.sill, hs.half]),
  screen('screen-header', 'paint', hs.header, hs.roof, -hs.half, hs.half),
  screen('screen-post-port', 'paint', hs.sill, hs.header, -hs.half, panes[0][0]),
  screen('screen-post-starboard', 'paint', hs.sill, hs.header, panes[2][1], hs.half),
  screen('screen-mullion-port', 'paint', hs.sill, hs.header, panes[0][1], panes[1][0]),
  screen('screen-mullion-starboard', 'paint', hs.sill, hs.header, panes[1][1], panes[2][0]),
] + [
  screen('screen-glass-%d' % i, 'glass', hs.sill, hs.header, panes[i][0], panes[i][1], 0.015, 0.03)
  for i in [0, 1, 2]
] + (
  // The aft bulkhead: a window to port and the doorway to starboard, open onto the wheelhouse.
  local x = [hs.aft, hs.aft + hs.wall], win = [-0.65, -0.1], door = [0.15, 0.75], sill = 1.45, head = 2.1;
  [
    h.box('aft-wall-port', 'paint', [x[0], s.sole, -hs.half], [x[1], hs.roof, win[0]]),
    h.box('aft-wall-under-window', 'paint', [x[0], s.sole, win[0]], [x[1], sill, win[1]]),
    h.box('aft-wall-over-window', 'paint', [x[0], head, win[0]], [x[1], hs.roof, win[1]]),
    h.box('aft-wall-glass', 'glass', [x[0] + 0.017, sill, win[0]], [x[1] - 0.017, head, win[1]]),
    h.box('aft-wall-middle', 'paint', [x[0], s.sole, win[1]], [x[1], hs.roof, door[0]]),
    h.box('aft-wall-over-door', 'paint', [x[0], head, door[0]], [x[1], hs.roof, door[1]]),
    h.box('aft-wall-starboard', 'paint', [x[0], s.sole, door[1]], [x[1], hs.roof, hs.half]),
  ]
) + [
  h.taperedBlock('roof', 'roof_paint', [hs.aft - 0.1, hs.roof, -hs.half - 0.08], [rakeAt(hs.roof) + 0.12, hs.roof + 0.08, hs.half + 0.08], 0.12, [0.02, 0.02, 0.02], 0.03),
  // The helm to starboard: a console under the screen, its wheel facing aft, and a pedestal seat.
  h.box('console', 'trim', [hs.front - 0.4, s.sole, 0.12], [hs.front - hs.wall, 1.3, hs.half - hs.wall]),
  h.turned('wheel', 'trim', 'x', [[0, 0.15], [0, 0.19], [0.03, 0.19], [0.03, 0.15], [0, 0.15]], [hs.front - 0.48, 1.22, 0.45]),
  h.rod('wheel-hub', 'trim', 0.03, hs.front - 0.48, hs.front - 0.4, 1.22, 0.45),
  h.disc('seat-pedestal', 'steel', 0.05, s.sole, 1.05, 0.25, 0.45),
  h.taperedBlock('seat', 'seat', [0.05, 1.05, 0.25], [0.45, 1.15, 0.65], 0.05, [0.01, 0.01, 0.01], 0.02),
  h.box('seat-back', 'seat', [0.05, 1.15, 0.25], [0.12, 1.55, 0.65]),
];

// On the roof: grab rails along its edges, the mast with its lights, and the radar dome.
local mastX = hs.aft + 0.35, mastTop = hs.roof + 1.05;
local roofTop = hs.roof + 0.08;
local fittings = std.flattenArrays([
  h.bentBar('roof-rail-' + sd[0], 'steel', [
    [hs.aft + 0.05, roofTop, sd[1] * (hs.half - 0.06)],
    [hs.aft + 0.12, roofTop + 0.12, sd[1] * (hs.half - 0.06)],
    [rakeAt(hs.roof) - 0.12, roofTop + 0.12, sd[1] * (hs.half - 0.06)],
    [rakeAt(hs.roof) - 0.05, roofTop, sd[1] * (hs.half - 0.06)],
  ], 0.035, 0.035)
  for sd in sides
]) + [
  h.disc('mast', 'steel', 0.04, roofTop, mastTop, mastX, 0),
  // The steaming light, on a bracket on the mast's fore side, shines ahead under the all-round light.
  h.box('steaming-light-bracket', 'steel', [mastX, mastTop - 0.42, -0.03], [mastX + 0.12, mastTop - 0.38, 0.03]),
  h.box('steaming-light', 'lamp', [mastX + 0.06, mastTop - 0.38, -0.05], [mastX + 0.14, mastTop - 0.28, 0.05]),
  h.disc('masthead-light', 'lamp', 0.06, mastTop, mastTop + 0.12, mastX, 0),
  h.disc('radar-base', 'trim', 0.12, roofTop, roofTop + 0.04, 0.75, 0),
  h.turned('radar-dome', 'radome', 'y', [[0, 0], [0, 0.29], [0.12, 0.28], [0.2, 0.22], [0.25, 0.12], [0.26, 0]], [0.75, roofTop + 0.04, 0]),
];

// The bow rail on stanchions round the foredeck, from beside the wheelhouse to a point over the stem.
local railXs = [1.45, 2.2, 2.9];
local railPoint(x, sign) = [x, sheerY(x) + s.railHeight, sign * (sheerHalf(x) - 0.07)];
local bowRail = h.bentBar('bow-rail', 'steel',
                          [railPoint(x, -1) for x in railXs] + [[3.28, sheerY(3.28) + s.railHeight, 0]] + [railPoint(x, 1) for x in std.reverse(railXs)],
                          0.04, 0.04)
                + [
                  local p = railPoint(x, sd[1]);
                  h.disc('stanchion-%s-%d' % [sd[0], std.round(x * 100)], 'steel', 0.02, sheerY(x) + s.deck, p[1], p[0], p[2])
                  for sd in sides
                  for x in railXs
                ]
                + [h.disc('stanchion-bow', 'steel', 0.02, sheerY(3.28) + s.deck, sheerY(3.28) + s.railHeight, 3.28, 0)];

// The aft deck's gear: a net reel across the beam on two stands, driven at one end, and rod holders on the quarters.
local r = s.reel;
local deckGear = [
  h.turned('net', 'net', 'z', [[0, 0], [0, r.net], [2 * r.half, r.net], [2 * r.half, 0]], [r.x, r.axle, -r.half]),
] + std.flattenArrays([
  // The flange and, outboard of it, the stand: their inner faces' distances from the middle.
  local flange = [r.half, r.half + 0.04], stand = [r.half + 0.04, r.half + 0.1];
  local across(range) = if sd[1] > 0 then range else [-range[1], -range[0]];
  [
    h.turned('reel-flange-' + sd[0], 'reel', 'z', [[0, 0], [0, r.flange], [0.04, r.flange], [0.04, 0]], [r.x, r.axle, across(flange)[0]]),
    h.prism('reel-stand-' + sd[0], 'reel', 'z', [[r.x - 0.35, s.sole], [r.x + 0.35, s.sole], [r.x + 0.06, r.axle + 0.06], [r.x - 0.06, r.axle + 0.06]], across(stand)[0], across(stand)[1]),
  ]
  for sd in sides
]) + [
  h.turned('reel-motor', 'motor', 'z', [[0, 0], [0, 0.1], [0.16, 0.1], [0.16, 0]], [r.x, r.axle, r.half + 0.1]),
] + [
  local x = -2.95, z = sd[1] * (sheerHalf(x) - 0.03), y = sheerY(x);
  h.slantBar('rod-holder-' + sd[0], 'steel', [x + 0.05, y - 0.12, z], [x - 0.07, y + 0.2, z + sd[1] * 0.06], 0.05, 0.05, [0, 0, 1])
  for sd in sides
];

// A 115 hp-class outboard clamped on the transom's cut-out, its leg down so the anti-ventilation plate runs level
// with the keel.
local t = s.transom;
local outboard = [
  h.box('outboard-clamp', 'leg', [t - 0.12, s.notch[1] - 0.22, -0.12], [t, s.notch[1] + 0.06, 0.12]),
  h.box('outboard-midsection', 'cowl', [t - 0.42, 0.35, -0.12], [t - 0.12, 0.82, 0.12]),
  h.taperedBlock('outboard-cowl', 'cowl', [t - 0.8, 0.82, -0.23], [t - 0.08, 1.42, 0.23], 0.12, [0.04, 0.06, 0.03], 0.06),
  h.box('outboard-leg', 'leg', [t - 0.4, 0.02, -0.06], [t - 0.18, 0.35, 0.06]),
  h.box('outboard-plate', 'leg', [t - 0.52, 0.02, -0.18], [t - 0.16, 0.05, 0.18]),
  h.box('outboard-strut', 'leg', [t - 0.42, -0.14, -0.05], [t - 0.22, 0.02, 0.05]),
  h.rod('outboard-gearcase', 'leg', 0.075, t - 0.54, t - 0.16, -0.14),
  h.box('outboard-skeg', 'leg', [t - 0.4, -0.42, -0.025], [t - 0.26, -0.14, 0.025]),
  h.rod('propeller-hub', 'propeller', 0.05, t - 0.64, t - 0.54, -0.14),
] + [
  local a = 2 * std.pi * i / 3, c = std.cos(a), sn = std.sin(a);
  local p(rad, w) = [-0.14 + rad * c - w * sn, rad * sn + w * c];
  h.prism('propeller-blade-%d' % i, 'propeller', 'x', [p(0.04, -0.045), p(0.19, -0.04), p(0.19, 0.04), p(0.04, 0.045)], t - 0.63, t - 0.57)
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
    forward: '+x',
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
