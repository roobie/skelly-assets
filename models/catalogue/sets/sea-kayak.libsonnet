local h = import 'packages/thing-authoring-tool/compound.libsonnet';
local paintable = import 'packages/thing-authoring-tool/paintable.libsonnet';
local v = h.vec;
// A single-seat touring sea kayak 5.2 m long and 0.55 m in the beam, laid out along x with its bow at +x: a closed
// deck over a long, slender hull with rocker and an upswept bow, one cockpit, three hatches, deck bungees and a rudder
// stowed on the aft deck, as a kayak lies on a beach. Its lines are tables of [x, value] read between their points,
// so a longer, beamier or flatter boat is a content edit.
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
  hatches: [{ id: 'bow-hatch', x: 1.3, r: 0.13 }, { id: 'day-hatch', x: -0.9, r: 0.09 }, { id: 'stern-hatch', x: -1.45, r: 0.15 }],
  // Bungee runs across the deck as [x at -z, x at +z]: two straight and a cross before the cockpit, two aft.
  bungees: [[0.55, 0.55], [0.8, 0.8], [0.58, 0.95], [0.95, 0.58], [-1.85, -1.85], [-2.05, -2.05]],
};
local at(table, x) =
  local n = std.length(table);
  local i = std.max(0, std.min(n - 2, std.length([p for p in table if p[0] <= x]) - 1));
  local a = table[i], b = table[i + 1];
  a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]);
local stern = m.halfBeam[0][0], bow = m.halfBeam[std.length(m.halfBeam) - 1][0];
local xs = [stern + m.station * i for i in std.range(0, std.round((bow - stern) / m.station))];
local station(x) = { x: x, b: at(m.halfBeam, x), k: at(m.keel, x), s: at(m.sheer, x), c: at(m.crown, x) };
// The deck's height across the beam, as shares of the half beam out from the ridge and shares of the crown above the
// seam; the hull's sides, as shares of the half beam and of the depth from keel to seam.
local deckShape = [[0, 1], [0.35, 0.9], [0.7, 0.55], [1, 0]];
local hullShape = [[0, 0], [0.4, 0.07], [0.78, 0.3], [0.97, 0.65], [1, 1]];
// A section's [y, z] outline from its half on +z, which starts on the middle line, and that half's mirror image.
local mirrored(half) = half + [[p[0], -p[1]] for p in std.reverse(half[1:])];
local deck(st) = mirrored([[st.s + st.c * p[1], st.b * p[0]] for p in deckShape]);
local hull(st) = mirrored([[st.k + (st.s - st.k) * p[1], st.b * p[0]] for p in hullShape]);
local seam(st) = [[st.s - 0.012, st.b + 0.005], [st.s + 0.012, st.b + 0.005], [st.s + 0.012, -st.b - 0.005], [st.s - 0.012, -st.b - 0.005]];
local deckY(x, z) =
  local st = station(x), f = std.min(1, std.abs(z) / st.b);
  st.s + st.c * at(deckShape, f);
// A piece lofted between two sections of the same number of points at x0 and x1. Each side is the plane through the
// middles of its edge at both ends, along their mean direction, so neighbouring pieces meet at a shared section.
local loft(id, slot, x0, x1, a, b, extra=[]) =
  local n = std.length(a);
  local pa = [[x0, p[0], p[1]] for p in a], pb = [[x1, p[0], p[1]] for p in b];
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
// The cockpit's opening, an oval in plan: its half width at x, nought beyond its ends.
local ck = m.cockpit;
local opening(x) = local u = (x - ck.centre) / ck.halfLength; if std.abs(u) >= 1 then 0 else ck.halfWidth * std.sqrt(1 - u * u);
local inCockpit(x0, x1) = x0 >= ck.centre - ck.halfLength - 1e-9 && x1 <= ck.centre + ck.halfLength + 1e-9;
// Keeps the side `sign` of the line z = sign * w running from w0 at x0 to w1 at x1, outward when `outward`.
local beside(x0, x1, w0, w1, sign, outward=true) =
  local g = (w1 - w0) / (x1 - x0), o = if outward then 1 else -1;
  { normal: [o * g, 0, -o * sign], offset: o * (g * x0 - w0) };
// Keeps below the line y = y0 + (y1 - y0) (x - x0) / (x1 - x0).
local under(x0, x1, y0, y1) = local g = (y1 - y0) / (x1 - x0); { normal: [-g, 1, 0], offset: y0 - g * x0 };
local sides = [['port', 1], ['starboard', -1]];
// One length of hull, deck and seam between stations; over the cockpit the deck and the hull's top are cut back to
// the opening and the hull kept below the cockpit floor between them.
local length(i) =
  local x0 = xs[i], x1 = xs[i + 1], a = station(x0), b = station(x1);
  // The deck is the paint area `body`.
  local pieces = [{ id: 'hull', slot: 'hull', section: hull }, { id: 'deck', slot: 'body', section: deck }, { id: 'seam', slot: 'seam', section: seam }];
  if inCockpit(x0, x1) then
    [loft('floor-%d' % i, 'hull', x0, x1, hull(a), hull(b), [under(x0, x1, a.k + ck.floor, b.k + ck.floor)])]
    + [
      loft('%s-%s-%d' % [p.id, s[0], i], p.slot, x0, x1, p.section(a), p.section(b), [beside(x0, x1, opening(x0), opening(x1), s[1])])
      for p in pieces
      for s in sides
    ]
  else [loft('%s-%d' % [p.id, i], p.slot, x0, x1, p.section(a), p.section(b)) for p in pieces];
// The coaming: a flat lip round the opening, tilted to stand `rise` above the deck's ridge at either end, with a cap at
// either end.
local coaming =
  local ends = [ck.centre - ck.halfLength, ck.centre + ck.halfLength];
  local back = deckY(ends[0], 0) + ck.rise, front = deckY(ends[1], 0) + ck.rise;
  local top(x) = back + (front - back) * (x - ends[0]) / (ends[1] - ends[0]);
  local outer(x) = local u = (x - ck.centre) / (ck.halfLength + ck.coaming); (ck.halfWidth + ck.coaming) * std.sqrt(std.max(0, 1 - u * u));
  local lip(id, x0, x1, extra) =
    h.clipped(id, 'coaming', [x0, at(m.sheer, x0) - 0.03, -ck.halfWidth - ck.coaming], [x1, std.max(top(x0), top(x1)), ck.halfWidth + ck.coaming],
              [under(x0, x1, top(x0), top(x1))] + extra);
  [
    lip('coaming-%s-%d' % [s[0], i], xs[i], xs[i + 1], [
      beside(xs[i], xs[i + 1], opening(xs[i]), opening(xs[i + 1]), s[1]),
      beside(xs[i], xs[i + 1], outer(xs[i]), outer(xs[i + 1]), s[1], false),
    ])
    for i in std.range(0, std.length(xs) - 2)
    if inCockpit(xs[i], xs[i + 1])
    for s in sides
  ] + [
    local x0 = if e[1] > 0 then e[0] else e[0] - ck.coaming, x1 = if e[1] > 0 then e[0] + ck.coaming else e[0];
    lip('coaming-%s' % e[2], x0, x1, [beside(x0, x1, outer(x0), outer(x1), s[1], false) for s in sides])
    for e in [[ends[0], -1, 'aft'], [ends[1], 1, 'fore']]
  ];
// A domed rubber hatch cover seated on the crowned deck, its rim just proud where the deck falls away beneath it.
local hatch(p) =
  local drop = deckY(p.x, 0) - deckY(p.x, p.r);
  h.turned(p.id, 'hatch', 'y', [[0, 0], [0, p.r], [drop + 0.012, p.r], [drop + 0.024, p.r * 0.75], [drop + 0.03, 0]], [p.x, deckY(p.x, p.r) - 0.004, 0]);
// A shock cord across the deck from x0 on the port edge to x1 on the starboard, following the crown, between two
// deck fittings.
local bungee(i, run) =
  local x0 = run[0], x1 = run[1], steps = 8;
  local point(t) = local x = x0 + (x1 - x0) * t, z = (2 * t - 1) * 0.88 * at(m.halfBeam, x); [x, deckY(x, z) + 0.003, z];
  h.bentBar('bungee-%d' % i, 'bungee', [point(j / steps) for j in std.range(0, steps)], 0.012, 0.012)
  + [
    local p = point(t);
    h.box('fitting-%d-%d' % [i, t], 'fitting', [p[0] - 0.02, p[1] - 0.012, p[2] - 0.015], [p[0] + 0.02, p[1] + 0.01, p[2] + 0.015])
    for t in [0, 1]
  ];
local floorY = at(m.keel, ck.centre) + ck.floor;
local seat = [
  // Narrower than the hull at the floor, so it stays inside the bottom's curve.
  h.box('seat-pan', 'seat', [-0.5, floorY, -0.12], [-0.12, floorY + 0.04, 0.12]),
  h.slantBar('backband', 'seat', [-0.5, floorY + 0.05, 0], [-0.55, floorY + 0.2, 0], 0.2, 0.025, [1, 0, 0]),
];
// The rudder flipped up out of the water, its blade lying fore and aft in a cradle on the aft deck.
local rudderY = deckY(stern + 0.1, 0) + 0.015;
local rudder = [
  h.box('rudder-stock', 'rudder', [stern - 0.03, at(m.sheer, stern) - 0.03, -0.02], [stern + 0.05, rudderY + 0.06, 0.02]),
  h.prism('rudder-blade', 'rudder', 'z', [[stern + 0.03, rudderY], [stern + 0.42, rudderY + 0.005], [stern + 0.42, rudderY + 0.04], [stern + 0.3, rudderY + 0.095], [stern + 0.03, rudderY + 0.1]], -0.006, 0.006),
  h.box('rudder-cradle', 'fitting', [stern + 0.38, deckY(stern + 0.41, 0) - 0.01, -0.025], [stern + 0.44, rudderY + 0.01, 0.025]),
];
// Carrying toggles at the bow and stern, lying across the deck.
local toggle(id, x) = h.turned(id, 'toggle', 'z', [[0, 0], [0, 0.012], [0.13, 0.012], [0.13, 0]], [x, deckY(x, 0) + 0.008, -0.065]);
local kayak = h.compound('sea_kayak', 23, std.flattenArrays([length(i) for i in std.range(0, std.length(xs) - 2)])
  + coaming + seat + rudder
  + [hatch(p) for p in m.hatches]
  + std.flattenArrays([bungee(i, m.bungees[i]) for i in std.range(0, std.length(m.bungees) - 1)])
  + [toggle('bow-toggle', bow - 0.15), toggle('stern-toggle', stern + 0.2)], {
  body: 'paint-red', hull: 'paint-white', seam: 'plastic-charcoal', coaming: 'plastic-black', hatch: 'rubber-black',
  bungee: 'webbing-black', fitting: 'plastic-black', seat: 'plastic-charcoal', rudder: 'alu-bare', toggle: 'plastic-black',
});
// A two-piece touring paddle 2.2 m long, its blades unfeathered and asymmetric, the longer edge on the same side at
// both ends, lying flat along x.
local blade = [[0.62, -0.016], [0.72, -0.045], [0.88, -0.07], [1.04, -0.066], [1.095, -0.035], [1.1, 0], [1.09, 0.04], [1.04, 0.085], [0.92, 0.095], [0.78, 0.06], [0.62, 0.016]];
local shaftY = 0.015;
local paddle = h.compound('kayak_paddle', 0.95, [
  h.rod('shaft', 'shaft', shaftY, -0.68, 0.68, shaftY),
  h.rod('ferrule', 'ferrule', shaftY + 0.0015, -0.04, 0.04, shaftY),
] + [
  h.prism('blade-%s' % e[0], 'body', 'y', [[e[1] * p[1], e[1] * p[0]] for p in blade], shaftY - 0.006, shaftY + 0.006)
  for e in [['a', 1], ['b', -1]]
] + [
  h.turned('drip-ring-%s' % e[0], 'ferrule', 'x', [[0, 0], [0, 0.04], [0.008, 0.04], [0.008, 0]], [e[1] * 0.52 - 0.004, shaftY, 0])
  for e in [['a', 1], ['b', -1]]
], { body: 'plastic-white', shaft: 'plastic-black', ferrule: 'plastic-charcoal' });
[
  paintable.compound(kayak, ['body']) + {
    title: 'Sea kayak',
    forward: '+x',
    anchors: { seat: { part: 'sea_kayak', solid: 'seat-pan', fraction: [0.5, 1, 0.5] } },
    taxonomy: { category: 'boats', tags: { material: ['plastic'], setting: ['modern'] } },
  },
  paintable.compound(paddle, ['body']) + h.gripOn('kayak_paddle', 'shaft') + {
    title: 'Kayak paddle',
    voxelGrain: 0.004,
    taxonomy: { category: 'boats', tags: { material: ['plastic'], setting: ['modern'] } },
  },
]
