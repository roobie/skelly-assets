local h = import 'packages/thing-authoring-tool/compound.libsonnet';
local paintable = import 'packages/thing-authoring-tool/paintable.libsonnet';
local v = h.vec;
// A clinker-built rowboat laid out along x, as a vehicle's measures are, with its stem at +x and its keel on the ground. The hull is lofted from
// stations: each section's lands, where one strake overlaps the next, blend from a round midship section to a
// V at the bow, and every strake leans in by its own thickness so the strake above it laps over it outside, which is
// what makes the hull read clinker-built rather than smooth.
local hull = {
  stern: -1.75,  // keel's after end, at the transom foot
  bow: 1.65,  // keel's forward end, at the stem foot
  stations: 16,
  halfBeam: 0.72,  // at the sheer, the widest station
  transomHalfBeam: 0.5,
  keelHalf: 0.03,  // where the garboards land on the keel
  keelDepth: 0.08,
  keelTop: 0.08,  // the rabbet amidships
  rocker: { bow: 0.22, stern: 0.14 },  // how far the rabbet rises toward each end
  sheer: { mid: 0.6, bow: 0.8, stern: 0.68 },
  rake: { bow: 0.22, stern: 0.12 },  // how far the stem leans forward and the transom aft at the sheer
  plank: 0.02,  // a little over a real plank's, so its lap spans two voxels and shows
  lap: 0.03,
  // Lands as [share of the half-beam, share of the depth] from the keel rabbet to the sheer.
  midship: [[0, 0], [0.42, 0.07], [0.7, 0.22], [0.87, 0.42], [0.96, 0.68], [1, 1]],
  entrance: [[0, 0], [0.15, 0.17], [0.32, 0.36], [0.52, 0.56], [0.75, 0.77], [1, 1]],
};
local fit = {
  floor: { top: 0.16, slats: 5, width: 0.09, gap: 0.025, inset: 0.03 },
  thwarts: [{ x: -1.0, width: 0.26 }, { x: 0.0, width: 0.22 }, { x: 0.95, width: 0.2 }],
  thwartTop: 0.4,
  rowlockX: -0.3,  // aft of the rowing thwart, where the oar pivots
  oar: { length: 2.3, blade: 0.55, bladeWidth: 0.14, z: 0.22, from: -1.2 },
};
local ends = std.length(hull.midship) - 1;
local strakes = std.range(0, ends - 1);
local lerp(a, b, t) = a + (b - a) * t;
local u(x) = (2 * x - hull.stern - hull.bow) / (hull.bow - hull.stern);
local fore(x) = std.max(0, u(x));
local aft(x) = std.max(0, -u(x));
local halfBeam(x) =
  if u(x) >= 0 then lerp(hull.keelHalf, hull.halfBeam, std.pow(1 - std.pow(fore(x), 2), 0.7))
  else lerp(hull.transomHalfBeam, hull.halfBeam, std.pow(1 - std.pow(aft(x), 2), 0.6));
local rabbet(x) = hull.keelTop + hull.rocker.bow * std.pow(fore(x), 3) + hull.rocker.stern * std.pow(aft(x), 2);
local sheer(x) = hull.sheer.mid + (hull.sheer.bow - hull.sheer.mid) * std.pow(fore(x), 2) + (hull.sheer.stern - hull.sheer.mid) * std.pow(aft(x), 2);
local rake(x) = hull.rake.bow * std.pow(fore(x), 4) - hull.rake.stern * std.pow(aft(x), 4);
local shape(x, j) = local t = std.pow(fore(x), 1.5); [lerp(hull.midship[j][k], hull.entrance[j][k], t) for k in [0, 1]];
// Land j of station x on side s (+1 or -1), on the inside face of the strake above it.
local land(x, j, s) =
  local f = shape(x, j);
  [x + rake(x) * f[1], lerp(rabbet(x), sheer(x), f[1]), s * lerp(hull.keelHalf, halfBeam(x), f[0])];
local xs = [lerp(hull.stern, hull.bow, i / hull.stations) for i in std.range(0, hull.stations)];
// The outward normal of strake j's section at station x, square to the run from its lower land to its upper.
local outward(x, j, s) =
  local a = land(x, j, s), b = land(x, j + 1, s);
  v.unit([0, -s * (b[2] - a[2]), s * (b[1] - a[1])]);
// The inner half-width of the hull at height y, on the plank's inside: where the thwarts and floor meet it.
local innerHalf(x, y) =
  local d = (y - rabbet(x)) / (sheer(x) - rabbet(x));
  local j = std.foldl(function(found, k) if shape(x, k)[1] <= d then k else found, strakes, 0);
  local a = shape(x, j), b = shape(x, j + 1);
  local t = std.clamp((d - a[1]) / (b[1] - a[1]), 0, 1);
  lerp(hull.keelHalf, halfBeam(x), lerp(a[0], b[0], t)) - hull.plank;
// A flat convex plate on the points `pts`, `t` thick on the side `dir` points to. `grow` widens it past each edge from
// pts[k] to pts[k+1] by that much in its own plane, for the lap of a strake over the one below, and each line [p, q] of
// `stops` cuts away what the growth would carry past it.
local plate(id, slot, pts, t, dir, grow=null, stops=[]) =
  local n0 = v.unit(v.cross(v.sub(pts[1], pts[0]), v.sub(pts[2], pts[0])));
  local n = if v.dot(n0, dir) < 0 then v.mul(n0, -1) else n0;
  local c = v.mul(std.foldl(v.add, pts, [0, 0, 0]), 1 / std.length(pts));
  local m = std.length(pts);
  local grows = if grow == null then [0 for p in pts] else grow;
  local side(a, b, by) =
    local e0 = v.unit(v.cross(n, v.sub(b, a)));
    local e = if v.dot(e0, v.sub(c, a)) > 0 then v.mul(e0, -1) else e0;
    { normal: e, offset: v.dot(e, a) + by };
  local edge(k) = side(pts[k], pts[(k + 1) % m], grows[k]);
  local corners = pts + [v.add(p, v.mul(n, t)) for p in pts];
  local margin = std.maxArray(grows) + 0.001;
  h.clipped(id, slot,
            [std.minArray([p[k] for p in corners]) - margin for k in [0, 1, 2]],
            [std.maxArray([p[k] for p in corners]) + margin for k in [0, 1, 2]],
            [{ normal: v.mul(n, -1), offset: -v.dot(n, pts[0]) }, { normal: n, offset: v.dot(n, pts[0]) + t }]
            + [edge(k) for k in std.range(0, m - 1)]
            + [side(stop[0], stop[1], 0) for stop in stops]);
// Strake j between stations i and i+1 as two plates. Its upper land leans in by the plank's thickness, so its outer
// face meets the next strake's inner face there; every strake but the garboard laps down over the one below.
local strake(j, i, s) =
  local lower(x) = land(x, j, s);
  local upper(x) = v.sub(land(x, j + 1, s), v.mul(outward(x, j, s), hull.plank));
  local a = xs[i], b = xs[i + 1];
  local lap = if j == 0 then 0 else hull.lap;
  local id = 'strake-%d-%s%d' % [j, if s > 0 then 'p' else 's', i];
  local out = [0, -1, s];
  [
    plate(id + '-low', 'body', [lower(a), lower(b), upper(a)], hull.plank, out, [lap, 0, 0], [[lower(b), upper(b)]]),
    plate(id + '-high', 'body', [lower(b), upper(b), upper(a)], hull.plank, out),
  ];
local planking = std.flattenArrays([strake(j, i, s) for s in [1, -1] for j in strakes for i in std.range(0, hull.stations - 1)]);
local stemHead = land(hull.bow, ends, 1);
// The keel runs on its rabbet line and turns up into the stem, whose after face takes the strake ends.
local backbone = h.bend('keel', 'frame', [[x, rabbet(x) - hull.keelDepth / 2] for x in xs]
                                         + [[land(hull.bow, j, 1)[0] + 0.03, land(hull.bow, j, 1)[1]] for j in std.range(1, ends)]
                                         + [[stemHead[0] + 0.04, stemHead[1] + 0.05]],
                        hull.keelDepth, -hull.keelHalf - 0.005, hull.keelHalf + 0.005);
local skegFrom = -0.85;
local skeg = h.prism('skeg', 'frame', 'z', [
  [skegFrom, rabbet(skegFrom) - hull.keelDepth],
  [hull.stern, rabbet(hull.stern) - hull.keelDepth],
  [hull.stern, 0.03],
], -hull.keelHalf, hull.keelHalf);
local transom = plate('transom', 'body',
                      [land(hull.stern, j, 1) for j in std.range(0, ends)]
                      + [land(hull.stern, j, -1) for j in std.reverse(std.range(0, ends))],
                      0.03, [1, 0, 0]);
// Steam-bent frames inside the planking at the stations clear of the ends, from keel to sheer.
local frames = std.flattenArrays([
  h.bentBar('frame-%s%d' % [if s > 0 then 'p' else 's', i], 'frame',
            [v.sub(land(xs[i], j, s), v.mul(outward(xs[i], std.min(j, ends - 1), s), 2 * hull.plank + 0.018)) for j in std.range(0, ends)],
            0.022, 0.032)
  for s in [1, -1]
  for i in std.range(2, hull.stations - 3)
]);
// The gunwale caps the sheerstrake, a run of bars along the sheer.
local along(prefix, slot, pts, width, thickness, normal) = [
  h.slantBar('%s-%d' % [prefix, k], slot,
             if k > 0 then v.sub(pts[k], v.mul(v.unit(v.sub(pts[k + 1], pts[k])), width / 2)) else pts[k],
             if k + 2 < std.length(pts) then v.add(pts[k + 1], v.mul(v.unit(v.sub(pts[k + 1], pts[k])), width / 2)) else pts[k + 1],
             width, thickness, normal)
  for k in std.range(0, std.length(pts) - 2)
];
local gunwales = std.flattenArrays([
  along('gunwale-%s' % (if s > 0 then 'p' else 's'), 'frame',
        [v.add(land(x, ends, s), [0, -0.01, -s * hull.plank / 2]) for x in xs], 0.055, 0.04, [0, 1, 0])
  for s in [1, -1]
]);
local riserY = fit.thwartTop - 0.05;
local risers = std.flattenArrays([
  along('riser-%s' % (if s > 0 then 'p' else 's'), 'frame',
        [[x, riserY, s * (innerHalf(x, riserY) - 0.01)] for x in xs[2:hull.stations - 1]], 0.06, 0.02, [0, 0, s])
  for s in [1, -1]
]);
local thwarts = [
  local half = std.min(innerHalf(t.x - t.width / 2, fit.thwartTop - 0.03), innerHalf(t.x + t.width / 2, fit.thwartTop - 0.03));
  h.box('thwart-%d' % k, 'seat', [t.x - t.width / 2, fit.thwartTop - 0.03, -half], [t.x + t.width / 2, fit.thwartTop, half])
  for k in std.range(0, std.length(fit.thwarts) - 1)
  for t in [fit.thwarts[k]]
];
// Loose bottom boards along the middle of the hull, each as long as the hull is wide enough to take it.
local floorboards = [
  local z = (k - (fit.floor.slats - 1) / 2) * (fit.floor.width + fit.floor.gap);
  local reach = std.abs(z) + fit.floor.width / 2 + fit.floor.inset;
  local fits = [x for x in xs if innerHalf(x, fit.floor.top - 0.02) >= reach];
  h.box('floorboard-%d' % k, 'seat', [fits[0], fit.floor.top - 0.02, z - fit.floor.width / 2], [fits[std.length(fits) - 1], fit.floor.top, z + fit.floor.width / 2])
  for k in std.range(0, fit.floor.slats - 1)
];
local breasthookAt = hull.bow - 0.35;
local breasthook = h.prism('breasthook', 'frame', 'y', [
  [innerHalf(breasthookAt, sheer(breasthookAt) - 0.02), breasthookAt],
  [-innerHalf(breasthookAt, sheer(breasthookAt) - 0.02), breasthookAt],
  [0, stemHead[0]],
], sheer(breasthookAt) - 0.04, sheer(breasthookAt));
local rowlock(s) =
  local x = fit.rowlockX, y = sheer(x) + 0.02, z = s * (halfBeam(x) - hull.plank);
  local tag = if s > 0 then 'p' else 's';
  [
    h.box('rowlock-socket-' + tag, 'metal', [x - 0.04, y - 0.01, z - 0.02], [x + 0.04, y + 0.005, z + 0.02]),
    h.disc('rowlock-stem-' + tag, 'metal', 0.011, y, y + 0.025, x, z),
    h.box('rowlock-crotch-' + tag, 'metal', [x - 0.035, y + 0.025, z - 0.01], [x + 0.035, y + 0.035, z + 0.01]),
    h.box('rowlock-horn-a-' + tag, 'metal', [x - 0.035, y + 0.035, z - 0.01], [x - 0.025, y + 0.085, z + 0.01]),
    h.box('rowlock-horn-b-' + tag, 'metal', [x + 0.025, y + 0.035, z - 0.01], [x + 0.035, y + 0.085, z + 0.01]),
  ];
// An oar lying on the thwarts with its blade forward: one turned shaft from grip to neck, its leather where it rides
// the rowlock, and a flat blade.
local oar(s) =
  local o = fit.oar, y = fit.thwartTop + 0.026, z = s * o.z, neck = o.from + o.length - o.blade;
  local tag = if s > 0 then 'p' else 's';
  [
    h.turned('oar-shaft-' + tag, 'oar', 'x',
             [[0, 0], [0, 0.016], [0.13, 0.016], [0.15, 0.025], [0.85, 0.025], [o.length - o.blade, 0.018], [o.length - o.blade + 0.05, 0]],
             [o.from, y, z]),
    h.tube('oar-leather-' + tag, 'leather', 0.024, 0.029, o.from + 0.45, o.from + 0.65, y, z),
    h.prism('oar-blade-' + tag, 'oar', 'y',
            [[z - 0.02, neck], [z + 0.02, neck], [z + o.bladeWidth / 2, neck + 0.2], [z + o.bladeWidth / 2 - 0.01, neck + o.blade],
             [z - o.bladeWidth / 2 + 0.01, neck + o.blade], [z - o.bladeWidth / 2, neck + 0.2]],
            y - 0.007, y + 0.007),
  ];
// A ring bolt through the stem below its head carries the painter, led over the stem head and coiled on the bow thwart.
local ringAt = [stemHead[0] + 0.1, stemHead[1] - 0.08];
local coilAt = [fit.thwarts[2].x, fit.thwartTop];
local painter = [
  h.rod('painter-bolt', 'metal', 0.008, stemHead[0], ringAt[0] - 0.035, ringAt[1]),
  h.turned('painter-ring', 'metal', 'z', [[0, 0.028], [0, 0.04], [0.012, 0.04], [0.012, 0.028], [0, 0.028]], [ringAt[0], ringAt[1] - 0.04, -0.006]),
  h.turned('painter-coil-low', 'rope', 'y', [[0, 0.06], [0, 0.1], [0.02, 0.1], [0.02, 0.06], [0, 0.06]], [coilAt[0], coilAt[1], 0]),
  h.turned('painter-coil-high', 'rope', 'y', [[0, 0.055], [0, 0.09], [0.02, 0.09], [0.02, 0.055], [0, 0.055]], [coilAt[0], coilAt[1] + 0.02, 0]),
] + h.pipe('painter', 'rope', [
  [ringAt[0], ringAt[1] - 0.075],
  [ringAt[0] + 0.03, stemHead[1] + 0.06],
  [stemHead[0] - 0.05, stemHead[1] + 0.1],
  [coilAt[0] + 0.12, coilAt[1] + 0.04],
], 0.009);
local boat = h.compound('rowboat', 110,
                        planking + backbone + [skeg, transom, breasthook] + frames + gunwales + risers + thwarts + floorboards
                        + rowlock(1) + rowlock(-1) + oar(1) + oar(-1) + painter, {
    body: 'wood-oak', frame: 'wood-walnut', seat: 'wood-pine', metal: 'bronze',
    oar: 'wood-birch', leather: 'leather-tan', rope: 'straw-rope',
});
[
  paintable.compound(boat, ['body']) + {
    title: 'Clinker rowboat',
    forward: '+x',
    anchors: { painter: { part: 'rowboat', solid: 'painter-ring', fraction: [0.5, 0, 0.5] } },
    taxonomy: { category: 'boats', tags: { material: ['wood'] } },
  },
]
