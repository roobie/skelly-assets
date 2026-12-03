local h = import 'packages/thing-authoring-tool/compound.libsonnet';
local paintable = import 'packages/thing-authoring-tool/paintable.libsonnet';
local v = h.vec;
// A 4.2 m rubber raiding craft: one round tube collar, U-shaped in plan, whose two sides sweep in and up to meet at a
// pointed bow, over a flat floor, with a rigid transom carrying a small tiller outboard. The bow is at +z; the hull's
// flat bottom rests on y = 0. The outboard is tilted up as a beached or stored boat carries it, so no part of the boat
// reaches below its bottom.
local s = {
  // The collar's centreline: its sides `span` out from the keel at height `y`, round in section, `radius` thick.
  span: 0.635, y: 0.25, radius: 0.23,
  // The sides run straight from the stern cones to `bowStart`, then turn in on an arc through `bowTurn` degrees to
  // meet at the bow, rising `bowRise` and thinning to `bowRadius` on the way, in `arcStations` runs: few enough that
  // the last is long enough to hold the bow's sharp mitre.
  bowStart: 0.51, bowTurn: 50, bowRise: 0.34, bowRadius: 0.18, arcStations: 7,
  // The cones the tubes end in behind the transom: from `coneBase` to their tip at `stern`, thinning to `coneRadius`.
  stern: -2.1, coneBase: -1.95, coneRadius: 0.15, coneLift: 0.05,
  // The transom's aft face, its thickness and top; the outboard's clamp hangs on its top.
  transom: -1.8, transomThickness: 0.045, transomTop: 0.45,
  // The hull bottom is `bottom` thick and meets the tubes `bottomInset` in from their centreline; it rises into the bow
  // from `forefoot`. The floorboards lie on it up to `floorEnd`, `floorInset` in from the centreline.
  bottom: 0.08, bottomInset: 0.15, forefoot: 0.5, floor: 0.025, floorInset: 0.2, floorEnd: 0.55, floorPanels: 4, floorGap: 0.02,
  strakeRadius: 0.035, lineRadius: 0.009, patchRadius: 0.022,
  // Where along the collar, in metres from the stern cones' bases, each grab line is made fast.
  linePatches: [0.3, 0.85, 1.4, 1.95, 2.5, 3.05],
  // Degrees up from the outboard's running trim.
  tilt: 70,
};
local arcRadius = s.span / (1 - std.cos(s.bowTurn * std.pi / 180));
local straight = s.bowStart - s.coneBase;
local length = straight + arcRadius * s.bowTurn * std.pi / 180;
// The port tube's centreline `u` metres forward of its cone's base: its centre [x, y, z], its radius, and its outward
// normal in plan as [x, z]. The starboard tube mirrors it in x.
local at(u) =
  if u <= straight then { c: [s.span, s.y, s.coneBase + u], r: s.radius, out: [1, 0] }
  else
    local turn = (u - straight) / arcRadius, t = (u - straight) / (length - straight);
    {
      c: [s.span - arcRadius * (1 - std.cos(turn)), s.y + s.bowRise * t * t, s.bowStart + arcRadius * std.sin(turn)],
      r: s.radius - (s.radius - s.bowRadius) * t,
      out: [std.cos(turn), std.sin(turn)],
    };
local starboard(p) = [-p[0], p[1], p[2]];
local stations = [at(0)] + [at(straight + (length - straight) * k / s.arcStations) for k in std.range(0, s.arcStations)];
local tip = stations[std.length(stations) - 1];
local cone = { c: [s.span, s.y + s.coneLift, s.stern], r: s.coneRadius };
// The whole collar as one chain from the port cone's tip round the bow to the starboard one's, so the bow is a mitred
// joint where the two sides meet at an angle and stands pointed.
local collar(f) =
  local port = [f(cone)] + [f(p) for p in stations];
  port + [starboard(q) for q in std.reverse(port[0:std.length(port) - 1])];
local radii(f) = local port = [f(cone)] + [f(p) for p in stations]; port + std.reverse(port[0:std.length(port) - 1]);
// A point on the port tube's skin at station `p`, `angle` degrees out from its top, standing `proud` off it.
local onSkin(p, angle, proud) =
  local a = angle * std.pi / 180, d = p.r + proud;
  [p.c[0] + d * std.sin(a) * p.out[0], p.c[1] + d * std.cos(a), p.c[2] + d * std.sin(a) * p.out[1]];
// The strake runs round the bow over the point where the two tubes' skins cross the keel line.
local strakeAt = 100;
local nose =
  local a = strakeAt * std.pi / 180, d = tip.r + s.strakeRadius * 0.5;
  [0, tip.c[1] + d * std.cos(a), tip.c[2] + d * std.sin(a) / std.sin(s.bowTurn * std.pi / 180)];
local strakePort = [onSkin(p, strakeAt, s.strakeRadius * 0.5) for p in [at(0.15)] + stations[1:]];
// The bottom's plan: the collar's centreline drawn in to where the hull fabric meets the tubes, [z, x] about y.
local plan(inset) =
  local k = (s.span - inset) / s.span;
  local port = [[p.c[2], p.c[0] * k] for p in [{ c: [s.span, 0, s.transom] }] + stations[1:]];
  port + [[q[0], -q[1]] for q in std.reverse(port[0:std.length(port) - 1])];
// The keel line rising from the forefoot to under the bow, as a plane keeping what lies above it.
local rise = (tip.c[1] - tip.r * 0.5) / (tip.c[2] - s.forefoot);
local aboveKeel = { normal: [0, -1, rise], offset: rise * s.forefoot };
local hull = [
  h.prism('bottom', 'body', 'y', plan(s.bottomInset), 0, s.bottom) + { clip: [aboveKeel] },
  h.prism('forefoot', 'body', 'y', plan(s.bottomInset), 0, tip.c[1]) + {
    clip: [aboveKeel, { normal: [0, 1, -rise], offset: s.bottom - rise * s.forefoot }, { normal: [0, 0, -1], offset: -s.forefoot }],
  },
] + h.sweptTube('collar', 'body', collar(function(p) p.c), radii(function(p) p.r))
+ h.sweptTube('strake', 'strake', strakePort + [nose] + [starboard(q) for q in std.reverse(strakePort)], s.strakeRadius);
local panel = (s.floorEnd - s.transom - s.floorGap * (s.floorPanels - 1)) / s.floorPanels;
local floor = [
  local z0 = s.transom + i * (panel + s.floorGap);
  h.prism('floor-%d' % i, 'floor', 'y', plan(s.floorInset), s.bottom, s.bottom + s.floor) + {
    clip: [{ normal: [0, 0, -1], offset: -z0 }, { normal: [0, 0, 1], offset: z0 + panel }],
  }
  for i in std.range(0, s.floorPanels - 1)
];
local transom = [
  h.box('transom', 'transom', [-s.span, 0, s.transom], [s.span, s.transomTop, s.transom + s.transomThickness]),
];
// Each side's grab line sags between patches glued high on the tube's outer side.
local grabLine(side) =
  local patches = [at(u) for u in s.linePatches];
  local sags = [at((s.linePatches[i] + s.linePatches[i + 1]) / 2) for i in std.range(0, std.length(patches) - 2)];
  local points = std.flattenArrays([[onSkin(patches[i], 55, s.lineRadius)] + (if i < std.length(sags) then [onSkin(sags[i], 72, s.lineRadius)] else []) for i in std.range(0, std.length(patches) - 1)]);
  local mirror(q) = if side == 'port' then q else starboard(q);
  h.sweptTube('line-' + side, 'line', [mirror(q) for q in points], s.lineRadius, 6)
  + std.flattenArrays([
    local p = patches[i], ahead = [-p.out[1], 0, p.out[0]];
    local centre = onSkin(p, 55, 0);
    h.sweptTube('patch-%s-%d' % [side, i], 'fitting', [mirror(v.sub(centre, v.mul(ahead, 0.035))), mirror(v.add(centre, v.mul(ahead, 0.035)))], s.patchRadius, 8)
    for i in std.range(0, std.length(patches) - 1)
  ]);
// A 25 hp short-shaft tiller outboard, authored running with its tilt pivot at the origin and its leg down, then
// tilted up about that pivot. The clamp stays on the transom.
local pivot = [0, s.transomTop, s.transom];
local tilt = s.tilt * std.pi / 180;
local tilted(q) = v.add(pivot, [q[0], q[1] * std.cos(tilt) - q[2] * std.sin(tilt), q[1] * std.sin(tilt) + q[2] * std.cos(tilt)]);
// A box from `min` to `max` in the running motor's frame, tilted with it: a bar along its height.
local motorBox(id, slot, min, max) =
  local c = [(min[i] + max[i]) / 2 for i in [0, 1, 2]], half = (max[1] - min[1]) / 2;
  h.slantBar(id, slot, tilted([c[0], c[1] - half, c[2]]), tilted([c[0], c[1] + half, c[2]]), max[0] - min[0], max[2] - min[2], v.sub(tilted([0, 0, 1]), tilted([0, 0, 0])));
local outboard = [
  h.box('clamp', 'leg', [-0.1, s.transomTop - 0.16, s.transom - 0.03], [0.1, s.transomTop + 0.03, s.transom + s.transomThickness + 0.03]),
  motorBox('swivel', 'leg', [-0.06, -0.14, -0.1], [0.06, 0.07, -0.03]),
  motorBox('midsection', 'leg', [-0.055, -0.4, -0.2], [0.055, 0.06, -0.08]),
  motorBox('lower-cowl', 'cowl', [-0.15, 0.04, -0.42], [0.15, 0.16, -0.05]),
  motorBox('cowl', 'cowl', [-0.165, 0.16, -0.44], [0.165, 0.4, -0.06]),
  motorBox('cowl-top', 'cowl', [-0.13, 0.4, -0.41], [0.13, 0.44, -0.09]),
  motorBox('plate', 'leg', [-0.12, -0.42, -0.36], [0.12, -0.4, -0.05]),
  motorBox('gearcase', 'leg', [-0.045, -0.52, -0.3], [0.045, -0.42, -0.06]),
  motorBox('skeg', 'leg', [-0.01, -0.62, -0.22], [0.01, -0.52, -0.1]),
  motorBox('hub', 'prop', [-0.03, -0.5, -0.36], [0.03, -0.44, -0.3]),
  motorBox('blades', 'prop', [-0.12, -0.59, -0.35], [0.12, -0.35, -0.32]),
  h.slantBar('tiller', 'tiller', tilted([0, 0.12, -0.04]), tilted([0, 0.26, 0.36]), 0.04, 0.04, v.sub(tilted([1, 0, 0]), tilted([0, 0, 0]))),
];
local tank = [h.box('tank', 'tank', [0.12, s.bottom + s.floor, -1.7], [0.42, s.bottom + s.floor + 0.3, -1.2])];
local boat = h.compound('inflatable_boat', 155, hull + floor + transom + grabLine('port') + grabLine('starboard') + outboard + tank, {
  body: 'rubber-grey', strake: 'rubber-offblack', fitting: 'rubber-offblack', line: 'cord-olive', floor: 'alu-bare',
  transom: 'rubber-offblack', cowl: 'paint-charcoal', leg: 'steel-grey', prop: 'alu-bare', tiller: 'plastic-black', tank: 'plastic-black',
});
[
  paintable.compound(boat, ['body']) + {
    title: 'Inflatable boat',
    anchors: { support: { part: 'inflatable_boat', solid: 'bottom', fraction: [0.5, 0, 0.5] } },
    taxonomy: { category: 'boats', tags: { material: ['rubber'], setting: ['modern'], 'vehicle-role': ['military', 'emergency'] } },
  },
]
