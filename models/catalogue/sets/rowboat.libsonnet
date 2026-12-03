local h = import 'packages/thing-authoring-tool/compound.libsonnet';
local paintable = import 'packages/thing-authoring-tool/paintable.libsonnet';
local v = h.vec;
// A clinker-built rowboat with its stem on +z and its keel on the ground. The hull is lofted from stations along z:
// each section's lands, where one strake overlaps the next, blend from a round midship section to a V at the bow, and
// every strake leans in by its own thickness so the strake above it laps over it outside, which is what makes the hull
// read clinker-built rather than smooth. Side s = 1 is port, on +x.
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
  thwarts: [{ z: -1.0, width: 0.26 }, { z: 0.0, width: 0.22 }, { z: 0.95, width: 0.2 }],
  thwartTop: 0.4,
  rowlockZ: -0.3,  // aft of the rowing thwart, where the oar pivots
  oar: { length: 2.3, blade: 0.55, bladeWidth: 0.14, x: 0.22, from: -1.2 },
};
local ends = std.length(hull.midship) - 1;
local strakes = std.range(0, ends - 1);
local lerp(a, b, t) = a + (b - a) * t;
local u(z) = (2 * z - hull.stern - hull.bow) / (hull.bow - hull.stern);
local fore(z) = std.max(0, u(z));
local aft(z) = std.max(0, -u(z));
local halfBeam(z) =
  if u(z) >= 0 then lerp(hull.keelHalf, hull.halfBeam, std.pow(1 - std.pow(fore(z), 2), 0.7))
  else lerp(hull.transomHalfBeam, hull.halfBeam, std.pow(1 - std.pow(aft(z), 2), 0.6));
local rabbet(z) = hull.keelTop + hull.rocker.bow * std.pow(fore(z), 3) + hull.rocker.stern * std.pow(aft(z), 2);
local sheer(z) = hull.sheer.mid + (hull.sheer.bow - hull.sheer.mid) * std.pow(fore(z), 2) + (hull.sheer.stern - hull.sheer.mid) * std.pow(aft(z), 2);
local rake(z) = hull.rake.bow * std.pow(fore(z), 4) - hull.rake.stern * std.pow(aft(z), 4);
local shape(z, j) = local t = std.pow(fore(z), 1.5); [lerp(hull.midship[j][k], hull.entrance[j][k], t) for k in [0, 1]];
local tag(s) = if s > 0 then 'p' else 's';
// Land j of station z on side s (+1 or -1), on the inside face of the strake above it.
local land(z, j, s) =
  local f = shape(z, j);
  [s * lerp(hull.keelHalf, halfBeam(z), f[0]), lerp(rabbet(z), sheer(z), f[1]), z + rake(z) * f[1]];
local zs = [lerp(hull.stern, hull.bow, i / hull.stations) for i in std.range(0, hull.stations)];
// The outward normal of strake j's section at station z, square to the run from its lower land to its upper.
local outward(z, j, s) =
  local a = land(z, j, s), b = land(z, j + 1, s);
  v.unit([s * (b[1] - a[1]), -s * (b[0] - a[0]), 0]);
// The inner half-width of the hull at height y, on the plank's inside: where the thwarts and floor meet it.
local innerHalf(z, y) =
  local d = (y - rabbet(z)) / (sheer(z) - rabbet(z));
  local j = std.foldl(function(found, k) if shape(z, k)[1] <= d then k else found, strakes, 0);
  local a = shape(z, j), b = shape(z, j + 1);
  local t = std.clamp((d - a[1]) / (b[1] - a[1]), 0, 1);
  lerp(hull.keelHalf, halfBeam(z), lerp(a[0], b[0], t)) - hull.plank;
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
  local lower(z) = land(z, j, s);
  local upper(z) = v.sub(land(z, j + 1, s), v.mul(outward(z, j, s), hull.plank));
  local a = zs[i], b = zs[i + 1];
  local lap = if j == 0 then 0 else hull.lap;
  local id = 'strake-%d-%s%d' % [j, tag(s), i];
  local out = [s, -1, 0];
  [
    plate(id + '-low', 'body', [lower(a), lower(b), upper(a)], hull.plank, out, [lap, 0, 0], [[lower(b), upper(b)]]),
    plate(id + '-high', 'body', [lower(b), upper(b), upper(a)], hull.plank, out),
  ];
local planking = std.flattenArrays([strake(j, i, s) for s in [1, -1] for j in strakes for i in std.range(0, hull.stations - 1)]);
local stemHead = land(hull.bow, ends, 1);
// The keel runs on its rabbet line and turns up into the stem, whose after face takes the strake ends.
local backbone = h.bend('keel', 'frame', [[rabbet(z) - hull.keelDepth / 2, z] for z in zs]
                                         + [[land(hull.bow, j, 1)[1], land(hull.bow, j, 1)[2] + 0.03] for j in std.range(1, ends)]
                                         + [[stemHead[1] + 0.05, stemHead[2] + 0.04]],
                        hull.keelDepth, -hull.keelHalf - 0.005, hull.keelHalf + 0.005, 'x');
local skegFrom = -0.85;
local skeg = h.prism('skeg', 'frame', 'x', [
  [rabbet(skegFrom) - hull.keelDepth, skegFrom],
  [rabbet(hull.stern) - hull.keelDepth, hull.stern],
  [0.03, hull.stern],
], -hull.keelHalf, hull.keelHalf);
local transom = plate('transom', 'body',
                      [land(hull.stern, j, 1) for j in std.range(0, ends)]
                      + [land(hull.stern, j, -1) for j in std.reverse(std.range(0, ends))],
                      0.03, [0, 0, 1]);
// Steam-bent frames inside the planking at the stations clear of the ends, from keel to sheer.
local frames = std.flattenArrays([
  h.bentBar('frame-%s%d' % [tag(s), i], 'frame',
            [v.sub(land(zs[i], j, s), v.mul(outward(zs[i], std.min(j, ends - 1), s), 2 * hull.plank + 0.018)) for j in std.range(0, ends)],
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
  along('gunwale-' + tag(s), 'frame',
        [v.add(land(z, ends, s), [-s * hull.plank / 2, -0.01, 0]) for z in zs], 0.055, 0.04, [0, 1, 0])
  for s in [1, -1]
]);
local riserY = fit.thwartTop - 0.05;
local risers = std.flattenArrays([
  along('riser-' + tag(s), 'frame',
        [[s * (innerHalf(z, riserY) - 0.01), riserY, z] for z in zs[2:hull.stations - 1]], 0.06, 0.02, [s, 0, 0])
  for s in [1, -1]
]);
local thwarts = [
  local half = std.min(innerHalf(t.z - t.width / 2, fit.thwartTop - 0.03), innerHalf(t.z + t.width / 2, fit.thwartTop - 0.03));
  h.box('thwart-%d' % k, 'seat', [-half, fit.thwartTop - 0.03, t.z - t.width / 2], [half, fit.thwartTop, t.z + t.width / 2])
  for k in std.range(0, std.length(fit.thwarts) - 1)
  for t in [fit.thwarts[k]]
];
// Loose bottom boards along the middle of the hull, each as long as the hull is wide enough to take it.
local floorboards = [
  local x = (k - (fit.floor.slats - 1) / 2) * (fit.floor.width + fit.floor.gap);
  local reach = std.abs(x) + fit.floor.width / 2 + fit.floor.inset;
  local fits = [z for z in zs if innerHalf(z, fit.floor.top - 0.02) >= reach];
  h.box('floorboard-%d' % k, 'seat', [x - fit.floor.width / 2, fit.floor.top - 0.02, fits[0]], [x + fit.floor.width / 2, fit.floor.top, fits[std.length(fits) - 1]])
  for k in std.range(0, fit.floor.slats - 1)
];
local breasthookAt = hull.bow - 0.35;
local breasthook = h.prism('breasthook', 'frame', 'y', [
  [breasthookAt, -innerHalf(breasthookAt, sheer(breasthookAt) - 0.02)],
  [breasthookAt, innerHalf(breasthookAt, sheer(breasthookAt) - 0.02)],
  [stemHead[2], 0],
], sheer(breasthookAt) - 0.04, sheer(breasthookAt));
local rowlock(s) =
  local z = fit.rowlockZ, y = sheer(z) + 0.02, x = s * (halfBeam(z) - hull.plank);
  [
    h.box('rowlock-socket-' + tag(s), 'metal', [x - 0.02, y - 0.01, z - 0.04], [x + 0.02, y + 0.005, z + 0.04]),
    h.disc('rowlock-stem-' + tag(s), 'metal', 0.011, y, y + 0.025, x, z),
    h.box('rowlock-crotch-' + tag(s), 'metal', [x - 0.01, y + 0.025, z - 0.035], [x + 0.01, y + 0.035, z + 0.035]),
    h.box('rowlock-horn-a-' + tag(s), 'metal', [x - 0.01, y + 0.035, z - 0.035], [x + 0.01, y + 0.085, z - 0.025]),
    h.box('rowlock-horn-b-' + tag(s), 'metal', [x - 0.01, y + 0.035, z + 0.025], [x + 0.01, y + 0.085, z + 0.035]),
  ];
// An oar lying on the thwarts with its blade forward: one turned shaft from grip to neck, its leather where it rides
// the rowlock, and a flat blade.
local oar(s) =
  local o = fit.oar, y = fit.thwartTop + 0.026, x = s * o.x, neck = o.from + o.length - o.blade;
  [
    h.turned('oar-shaft-' + tag(s), 'oar', 'z',
             [[0, 0], [0, 0.016], [0.13, 0.016], [0.15, 0.025], [0.85, 0.025], [o.length - o.blade, 0.018], [o.length - o.blade + 0.05, 0]],
             [x, y, o.from]),
    h.turned('oar-leather-' + tag(s), 'leather', 'z', [[0, 0.024], [0, 0.029], [0.2, 0.029], [0.2, 0.024], [0, 0.024]], [x, y, o.from + 0.45]),
    h.prism('oar-blade-' + tag(s), 'oar', 'y',
            [[neck, x - 0.02], [neck, x + 0.02], [neck + 0.2, x + o.bladeWidth / 2], [neck + o.blade, x + o.bladeWidth / 2 - 0.01],
             [neck + o.blade, x - o.bladeWidth / 2 + 0.01], [neck + 0.2, x - o.bladeWidth / 2]],
            y - 0.007, y + 0.007),
  ];
// A ring bolt through the stem below its head carries the painter, led over the stem head and coiled on the bow thwart.
local ring = { y: stemHead[1] - 0.08, z: stemHead[2] + 0.1 };
local coil = { y: fit.thwartTop, z: fit.thwarts[2].z };
local painter = [
  h.turned('painter-bolt', 'metal', 'z', [[0, 0], [0, 0.008], [ring.z - 0.035 - stemHead[2], 0.008], [ring.z - 0.035 - stemHead[2], 0]], [0, ring.y, stemHead[2]]),
  h.turned('painter-ring', 'metal', 'x', [[0, 0.028], [0, 0.04], [0.012, 0.04], [0.012, 0.028], [0, 0.028]], [-0.006, ring.y - 0.04, ring.z]),
  h.turned('painter-coil-low', 'rope', 'y', [[0, 0.06], [0, 0.1], [0.02, 0.1], [0.02, 0.06], [0, 0.06]], [0, coil.y, coil.z]),
  h.turned('painter-coil-high', 'rope', 'y', [[0, 0.055], [0, 0.09], [0.02, 0.09], [0.02, 0.055], [0, 0.055]], [0, coil.y + 0.02, coil.z]),
] + h.pipe('painter', 'rope', [
  [ring.y - 0.075, ring.z],
  [stemHead[1] + 0.06, ring.z + 0.03],
  [stemHead[1] + 0.1, stemHead[2] - 0.05],
  [coil.y + 0.04, coil.z + 0.12],
], 0.009, 0, 'x');
local boat = h.compound('rowboat', 110,
                        planking + backbone + [skeg, transom, breasthook] + frames + gunwales + risers + thwarts + floorboards
                        + rowlock(1) + rowlock(-1) + oar(1) + oar(-1) + painter, {
    body: 'wood-oak', frame: 'wood-walnut', seat: 'wood-pine', metal: 'bronze',
    oar: 'wood-birch', leather: 'leather-tan', rope: 'straw-rope',
});
[
  paintable.compound(boat, ['body']) + {
    title: 'Clinker rowboat',
    anchors: { painter: { part: 'rowboat', solid: 'painter-ring', fraction: [0.5, 0, 0.5] } },
    taxonomy: { category: 'boats', tags: { material: ['wood'] } },
  },
]
