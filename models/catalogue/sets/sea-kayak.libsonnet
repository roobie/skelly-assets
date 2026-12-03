local h = import 'packages/thing-authoring-tool/compound.libsonnet';
local paintable = import 'packages/thing-authoring-tool/paintable.libsonnet';
local v = h.vec;
// A single-seat touring sea kayak 5.2 m long and 0.55 m in the beam, laid out along z with its bow at +z and its port
// side at +x: a closed deck over a long, slender hull with rocker and an upswept bow, one cockpit, three hatches, deck
// bungees and a rudder stowed on the aft deck, as a kayak lies on a beach. Its lines are tables of [z, value] read
// between their points, so a longer, beamier or flatter boat is a content edit.
local m = {
  station: 0.1,
  // Half beam at the deck seam, widest a little aft of the middle as a touring hull is.
  halfBeam: [[-2.6, 0.012], [-2.35, 0.07], [-1.9, 0.16], [-1.2, 0.24], [-0.4, 0.275], [0.1, 0.273], [0.8, 0.25], [1.5, 0.19], [2.0, 0.125], [2.35, 0.06], [2.6, 0.012]],
  // Height of the keel: flat under the paddler, rising to the ends, steeply at the bow.
  keel: [[-2.6, 0.2], [-2.45, 0.11], [-2.2, 0.055], [-1.8, 0.02], [-1.2, 0.003], [-0.3, 0], [0.7, 0.003], [1.4, 0.02], [1.9, 0.055], [2.25, 0.12], [2.45, 0.22], [2.6, 0.34]],
  // Height of the seam where deck meets hull, sweeping up to the bow.
  sheer: [[-2.6, 0.31], [-2.2, 0.27], [-1.5, 0.24], [-0.5, 0.225], [0.5, 0.23], [1.5, 0.26], [2.1, 0.31], [2.45, 0.37], [2.6, 0.41]],
  // How far the deck's ridge stands above the seam: high over the knees, lower behind the paddler.
  crown: [[-2.6, 0.015], [-2.2, 0.04], [-1.4, 0.07], [-0.6, 0.075], [0.3, 0.11], [0.8, 0.125], [1.6, 0.09], [2.2, 0.045], [2.6, 0.015]],
  cockpit: { centre: -0.15, halfLength: 0.45, halfWidth: 0.21, floor: 0.035, coaming: 0.035, rise: 0.03 },
  hatches: [{ id: 'bow-hatch', z: 1.3, r: 0.13 }, { id: 'day-hatch', z: -0.9, r: 0.09 }, { id: 'stern-hatch', z: -1.45, r: 0.15 }],
  // Bungee runs across the deck as [z at port, z at starboard]: two straight and a cross before the cockpit, two aft.
  bungees: [[0.55, 0.55], [0.8, 0.8], [0.58, 0.95], [0.95, 0.58], [-1.85, -1.85], [-2.05, -2.05]],
};
local at(table, z) =
  local n = std.length(table);
  local i = std.max(0, std.min(n - 2, std.length([p for p in table if p[0] <= z]) - 1));
  local a = table[i], b = table[i + 1];
  a[1] + (b[1] - a[1]) * (z - a[0]) / (b[0] - a[0]);
local stern = m.halfBeam[0][0], bow = m.halfBeam[std.length(m.halfBeam) - 1][0];
local zs = [stern + m.station * i for i in std.range(0, std.round((bow - stern) / m.station))];
local station(z) = { z: z, b: at(m.halfBeam, z), k: at(m.keel, z), s: at(m.sheer, z), c: at(m.crown, z) };
// The deck's height across the beam, as shares of the half beam out from the ridge and shares of the crown above the
// seam; the hull's sides, as shares of the half beam and of the depth from keel to seam.
local deckShape = [[0, 1], [0.35, 0.9], [0.7, 0.55], [1, 0]];
local hullShape = [[0, 0], [0.4, 0.07], [0.78, 0.3], [0.97, 0.65], [1, 1]];
// A section's [x, y] outline from its half on +x, which starts on the middle line, and that half's mirror image.
local mirrored(half) = half + [[-p[0], p[1]] for p in std.reverse(half[1:])];
local deck(st) = mirrored([[st.b * p[0], st.s + st.c * p[1]] for p in deckShape]);
local hull(st) = mirrored([[st.b * p[0], st.k + (st.s - st.k) * p[1]] for p in hullShape]);
local seam(st) = [[st.b + 0.005, st.s - 0.012], [st.b + 0.005, st.s + 0.012], [-st.b - 0.005, st.s + 0.012], [-st.b - 0.005, st.s - 0.012]];
local deckY(z, x) =
  local st = station(z), f = std.min(1, std.abs(x) / st.b);
  st.s + st.c * at(deckShape, f);
// A piece lofted between two sections of the same number of points at z0 and z1. Each side is the plane through the
// middles of its edge at both ends, along their mean direction, so neighbouring pieces meet at a shared section.
local loft(id, slot, z0, z1, a, b, extra=[]) =
  local n = std.length(a);
  local pa = [[p[0], p[1], z0] for p in a], pb = [[p[0], p[1], z1] for p in b];
  local centre = v.mul(std.foldl(v.add, pa + pb, [0, 0, 0]), 1 / (2 * n));
  local side(j) =
    local k = (j + 1) % n;
    local ma = v.mul(v.add(pa[j], pa[k]), 0.5), mb = v.mul(v.add(pb[j], pb[k]), 0.5);
    local normal = v.cross(v.add(v.sub(pa[k], pa[j]), v.sub(pb[k], pb[j])), v.sub(mb, ma));
    local flip = if v.dot(normal, centre) > v.dot(normal, ma) then -1 else 1;
    { normal: v.mul(normal, flip), offset: flip * v.dot(normal, ma) };
  local all = pa + pb;
  h.clipped(id, slot, [std.minArray([p[i] for p in all]) for i in [0, 1, 2]], [std.maxArray([p[i] for p in all]) for i in [0, 1, 2]],
            [side(j) for j in std.range(0, n - 1)] + extra);
// The cockpit's opening, an oval in plan: its half width at z, nought beyond its ends.
local ck = m.cockpit;
local opening(z) = local u = (z - ck.centre) / ck.halfLength; if std.abs(u) >= 1 then 0 else ck.halfWidth * std.sqrt(1 - u * u);
local inCockpit(z0, z1) = z0 >= ck.centre - ck.halfLength - 1e-9 && z1 <= ck.centre + ck.halfLength + 1e-9;
// Keeps the side `sign` of the line x = sign * w running from w0 at z0 to w1 at z1, outward when `outward`.
local beside(z0, z1, w0, w1, sign, outward=true) =
  local g = (w1 - w0) / (z1 - z0), o = if outward then 1 else -1;
  { normal: [-o * sign, 0, o * g], offset: o * (g * z0 - w0) };
// Keeps below the line y = y0 + (y1 - y0) (z - z0) / (z1 - z0).
local under(z0, z1, y0, y1) = local g = (y1 - y0) / (z1 - z0); { normal: [0, 1, -g], offset: y0 - g * z0 };
local sides = [['port', 1], ['starboard', -1]];
// One length of hull, deck and seam between stations; over the cockpit the deck and the hull's top are cut back to
// the opening and the hull kept below the cockpit floor between them.
local length(i) =
  local z0 = zs[i], z1 = zs[i + 1], a = station(z0), b = station(z1);
  // The deck is the paint area `body`.
  local pieces = [{ id: 'hull', slot: 'hull', section: hull }, { id: 'deck', slot: 'body', section: deck }, { id: 'seam', slot: 'seam', section: seam }];
  if inCockpit(z0, z1) then
    [loft('floor-%d' % i, 'hull', z0, z1, hull(a), hull(b), [under(z0, z1, a.k + ck.floor, b.k + ck.floor)])]
    + [
      loft('%s-%s-%d' % [p.id, s[0], i], p.slot, z0, z1, p.section(a), p.section(b), [beside(z0, z1, opening(z0), opening(z1), s[1])])
      for p in pieces
      for s in sides
    ]
  else [loft('%s-%d' % [p.id, i], p.slot, z0, z1, p.section(a), p.section(b)) for p in pieces];
// The coaming: a flat lip round the opening, tilted to stand `rise` above the deck's ridge at either end, with a cap at
// either end.
local coaming =
  local ends = [ck.centre - ck.halfLength, ck.centre + ck.halfLength];
  local back = deckY(ends[0], 0) + ck.rise, front = deckY(ends[1], 0) + ck.rise;
  local top(z) = back + (front - back) * (z - ends[0]) / (ends[1] - ends[0]);
  local outer(z) = local u = (z - ck.centre) / (ck.halfLength + ck.coaming); (ck.halfWidth + ck.coaming) * std.sqrt(std.max(0, 1 - u * u));
  local lip(id, z0, z1, extra) =
    h.clipped(id, 'coaming', [-ck.halfWidth - ck.coaming, at(m.sheer, z0) - 0.03, z0], [ck.halfWidth + ck.coaming, std.max(top(z0), top(z1)), z1],
              [under(z0, z1, top(z0), top(z1))] + extra);
  [
    lip('coaming-%s-%d' % [s[0], i], zs[i], zs[i + 1], [
      beside(zs[i], zs[i + 1], opening(zs[i]), opening(zs[i + 1]), s[1]),
      beside(zs[i], zs[i + 1], outer(zs[i]), outer(zs[i + 1]), s[1], false),
    ])
    for i in std.range(0, std.length(zs) - 2)
    if inCockpit(zs[i], zs[i + 1])
    for s in sides
  ] + [
    local z0 = if e[1] > 0 then e[0] else e[0] - ck.coaming, z1 = if e[1] > 0 then e[0] + ck.coaming else e[0];
    lip('coaming-%s' % e[2], z0, z1, [beside(z0, z1, outer(z0), outer(z1), s[1], false) for s in sides])
    for e in [[ends[0], -1, 'aft'], [ends[1], 1, 'fore']]
  ];
// A domed rubber hatch cover seated on the crowned deck, its rim just proud where the deck falls away beneath it.
local hatch(p) =
  local drop = deckY(p.z, 0) - deckY(p.z, p.r);
  h.turned(p.id, 'hatch', 'y', [[0, 0], [0, p.r], [drop + 0.012, p.r], [drop + 0.024, p.r * 0.75], [drop + 0.03, 0]], [0, deckY(p.z, p.r) - 0.004, p.z]);
// A shock cord across the deck from z0 on the port edge to z1 on the starboard, following the crown, between two
// deck fittings.
local bungee(i, run) =
  local z0 = run[0], z1 = run[1], steps = 8;
  local point(t) = local z = z0 + (z1 - z0) * t, x = (1 - 2 * t) * 0.88 * at(m.halfBeam, z); [x, deckY(z, x) + 0.003, z];
  h.bentBar('bungee-%d' % i, 'bungee', [point(j / steps) for j in std.range(0, steps)], 0.012, 0.012)
  + [
    local p = point(t);
    h.box('fitting-%d-%d' % [i, t], 'fitting', [p[0] - 0.015, p[1] - 0.012, p[2] - 0.02], [p[0] + 0.015, p[1] + 0.01, p[2] + 0.02])
    for t in [0, 1]
  ];
local floorY = at(m.keel, ck.centre) + ck.floor;
local seat = [
  // Narrower than the hull at the floor, so it stays inside the bottom's curve.
  h.box('seat-pan', 'seat', [-0.12, floorY, -0.5], [0.12, floorY + 0.04, -0.12]),
  h.slantBar('backband', 'seat', [0, floorY + 0.05, -0.5], [0, floorY + 0.2, -0.55], 0.2, 0.025, [0, 0, 1]),
];
// The rudder flipped up out of the water, its blade lying fore and aft in a cradle on the aft deck.
local rudderY = deckY(stern + 0.1, 0) + 0.015;
local rudder = [
  h.box('rudder-stock', 'rudder', [-0.02, at(m.sheer, stern) - 0.03, stern - 0.03], [0.02, rudderY + 0.06, stern + 0.05]),
  h.prism('rudder-blade', 'rudder', 'x', [[rudderY, stern + 0.03], [rudderY + 0.005, stern + 0.42], [rudderY + 0.04, stern + 0.42], [rudderY + 0.095, stern + 0.3], [rudderY + 0.1, stern + 0.03]], -0.006, 0.006),
  h.box('rudder-cradle', 'fitting', [-0.025, deckY(stern + 0.41, 0) - 0.01, stern + 0.38], [0.025, rudderY + 0.01, stern + 0.44]),
];
// Carrying toggles at the bow and stern, lying across the deck.
local toggle(id, z) = h.cylinder(id, 'toggle', 'x', 0.012, -0.065, 0.065, [deckY(z, 0) + 0.008, z]);
local kayak = h.compound('sea_kayak', 23, std.flattenArrays([length(i) for i in std.range(0, std.length(zs) - 2)])
  + coaming + seat + rudder
  + [hatch(p) for p in m.hatches]
  + std.flattenArrays([bungee(i, m.bungees[i]) for i in std.range(0, std.length(m.bungees) - 1)])
  + [toggle('bow-toggle', bow - 0.15), toggle('stern-toggle', stern + 0.2)], {
  body: 'paint-red', hull: 'paint-white', seam: 'plastic-charcoal', coaming: 'plastic-black', hatch: 'rubber-black',
  bungee: 'webbing-black', fitting: 'plastic-black', seat: 'plastic-charcoal', rudder: 'alu-bare', toggle: 'plastic-black',
});
// A two-piece touring paddle 2.2 m long, its blades unfeathered and asymmetric, the longer edge on the same side at
// both ends, lying flat along z. The blade's outline is [z, x] from the middle of the shaft out to the tip.
local blade = [[0.62, 0.016], [0.72, 0.045], [0.88, 0.07], [1.04, 0.066], [1.095, 0.035], [1.1, 0], [1.09, -0.04], [1.04, -0.085], [0.92, -0.095], [0.78, -0.06], [0.62, -0.016]];
local shaftY = 0.015;
local paddle = h.compound('kayak_paddle', 0.95, [
  h.cylinder('shaft', 'shaft', 'z', shaftY, -0.68, 0.68, [0, shaftY]),
  h.cylinder('ferrule', 'ferrule', 'z', shaftY + 0.0015, -0.04, 0.04, [0, shaftY]),
] + [
  h.prism('blade-%s' % e[0], 'body', 'y', [[e[1] * p[0], e[1] * p[1]] for p in blade], shaftY - 0.006, shaftY + 0.006)
  for e in [['a', 1], ['b', -1]]
] + [
  h.cylinder('drip-ring-%s' % e[0], 'ferrule', 'z', 0.04, e[1] * 0.52 - 0.004, e[1] * 0.52 + 0.004, [0, shaftY])
  for e in [['a', 1], ['b', -1]]
], { body: 'plastic-white', shaft: 'plastic-black', ferrule: 'plastic-charcoal' });
[
  paintable.compound(kayak, ['body']) + {
    title: 'Sea kayak',
    anchors: { seat: { part: 'sea_kayak', solid: 'seat-pan', fraction: [0.5, 1, 0.5] } },
    taxonomy: { category: 'boats', tags: { material: ['plastic'], setting: ['modern'] } },
  },
  paintable.compound(paddle, ['body']) + h.gripOn('kayak_paddle', 'shaft') + {
    title: 'Kayak paddle',
    voxelGrain: 0.004,
    taxonomy: { category: 'boats', tags: { material: ['plastic'], setting: ['modern'] } },
  },
]
