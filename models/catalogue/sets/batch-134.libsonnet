local h = import 'packages/thing-authoring-tool/compound.libsonnet';
local fit = import 'packages/thing-authoring-tool/worn-fit.libsonnet';
local box = h.box;
local rad(deg) = deg * std.pi / 180;

// An ellipse outline [[x, z]...], `a` across x and `b` along z, centred on z = cz.
local ellSides = 28;
local ell(a, b, cz=0, n=ellSides) = [[a * std.cos(2 * std.pi * k / n), cz + b * std.sin(2 * std.pi * k / n)] for k in std.range(0, n - 1)];

// The ellipse with its front point pushed `tip` further forward, for a pointed visor or prow.
local prow(a, b, cz, tip) = [if k == 7 then [0, cz + b + tip] else ell(a, b, cz)[k] for k in std.range(0, 27) if k != 6 && k != 8];

// The part of a convex [x, z] outline where nx * x + nz * z <= c, without repeated points.
local clip(poly, nx, nz, c) =
  local n = std.length(poly);
  local d(p) = nx * p[0] + nz * p[1] - c;
  local raw = std.flattenArrays([
    local p = poly[i];
    local q = poly[(i + 1) % n];
    (if d(p) <= 0 then [p] else [])
    + (if (d(p) < 0 && d(q) > 0) || (d(p) > 0 && d(q) < 0) then [[p[0] + (q[0] - p[0]) * d(p) / (d(p) - d(q)), p[1] + (q[1] - p[1]) * d(p) / (d(p) - d(q))]] else [])
    for i in std.range(0, n - 1)
  ]);
  local m = std.length(raw);
  [raw[i] for i in std.range(0, m - 1) if m > 0 && (std.abs(raw[i][0] - raw[(i + 1) % m][0]) > 1e-5 || std.abs(raw[i][1] - raw[(i + 1) % m][1]) > 1e-5)];

local area(poly) =
  local n = std.length(poly);
  if n < 3 then 0 else std.abs(std.sum([poly[i][0] * poly[(i + 1) % n][1] - poly[(i + 1) % n][0] * poly[i][1] for i in std.range(0, n - 1)])) / 2;

// A convex [x, z] outline standing on y from y0 to y1, or nothing when the outline is empty.
local slab(id, slot, poly, y0, y1) = if area(poly) > 2e-6 then [h.prism(id, slot, 'y', [[p[1], p[0]] for p in poly], y0, y1)] else [];

// Heights from y0 to y1 in n even steps.
local steps(y0, y1, n) = [y0 + (y1 - y0) * i / n for i in std.range(0, n - 1)];
// Heights up a dome from y0, `ht` high, in n steps even in angle, so the slabs thin where the dome turns in.
local domeSteps(y0, ht, n) = [y0 + ht * std.sin(rad(90 * i / n)) for i in std.range(0, n)];
// How far a dome of height `ht` rising from y0 has drawn in at height y, as a share of its rim.
local domeScale(y0, ht, y) = std.sqrt(std.max(0, 1 - std.pow((y - y0) / ht, 2)));

// A helmet shell stacked from elliptical slabs at heights `ys`, front on +z. `f(y)` gives [a, b, cz] for the slab
// about height y; `cuts(y)` gives the slab's cuts, sorted along x and not overlapping. Within a cut's x0..x1 the
// shell gives way to `fill` (nothing when null) between z0 and z1, and to `below` behind z0. Prisms must be convex,
// so each slab is split at the cuts. Slot: `slot`, plus the cuts' own.
local shell(prefix, ys, f, cuts=function(y) [], slot='shell') = std.flattenArrays([
  local y0 = ys[i];
  local y1 = ys[i + 1];
  local e = f((y0 + y1) / 2);
  local poly = ell(e[0], e[1], e[2]);
  local cs = cuts((y0 + y1) / 2);
  local edges = [-1] + std.flattenArrays([[c.x0, c.x1] for c in cs]) + [1];
  std.flattenArrays([
    slab('%s-%d-%d' % [prefix, i, j], slot, clip(clip(poly, -1, 0, -edges[2 * j]), 1, 0, edges[2 * j + 1]), y0, y1)
    for j in std.range(0, std.length(cs))
  ]) + std.flattenArrays([
    local c = cs[j];
    local band = clip(clip(poly, -1, 0, -c.x0), 1, 0, c.x1);
    slab('%s-%d-b%d' % [prefix, i, j], c.below, clip(band, 0, 1, c.z0), y0, y1)
    + (if c.fill == null then [] else slab('%s-%d-f%d' % [prefix, i, j], c.fill, clip(clip(band, 0, -1, -c.z0), 0, 1, c.z1), y0, y1))
    + slab('%s-%d-a%d' % [prefix, i, j], slot, clip(band, 0, -1, -c.z1), y0, y1)
    for j in std.range(0, std.length(cs) - 1)
  ])
  for i in std.range(0, std.length(ys) - 2)
]);
// A face opening from x0 to x1, back to z = zr. The opening is filled flush with the dark inside, because the iso
// tile looks at the face side-on and a recess hides behind its own edges there.
local face(x0, x1, zr, inside='inside') = { x0: x0, x1: x1, z0: zr, z1: 1, fill: inside, below: inside };
// A band of the shell from x0 to x1 and z0 to z1 that is `fill` instead, or open when null.
local patch(x0, x1, z0, z1, fill, slot='shell') = { x0: x0, x1: x1, z0: z0, z1: z1, fill: fill, below: slot };

// The grain the worn helmets are drawn at.
local grain = 0.004;
// The shell `s` (its `ys`, `f` and `cuts`) drawn at a head piece's stretch `st` (`fit.stretch`): its heights stretched,
// and its slabs' ellipses and cuts wider in plan by its breadth.
local stretched(s, st) = s {
  ys: [st.y(y) for y in s.ys],
  f(v): [st.r(e) for e in s.f(st.unY(v))],
  cuts(v): [c { x0: st.r(c.x0), x1: st.r(c.x1), z0: st.r(c.z0), z1: st.r(c.z1) } for c in std.get(s, 'cuts', function(y) [])(st.unY(v))],
};
// The plan a solid shell `s` holds the head in, as `fit.headStretch` takes it: its outside, from its foot to its top.
// Below its foot it holds none of the head, as under a cap's rim, or, for a shell `closed` round the whole head, its
// foot must reach under the chin (`fit.profilePlan`). Each slab is drawn at the ellipse of its middle height and as a
// polygon inside that ellipse, so the plan at a height is its slab's ellipse shrunk to the polygon's edges.
local shellPlan(s) =
  local n = std.length(s.ys);
  local inset = std.cos(std.pi / ellSides);
  function(y)
    if y < s.ys[0] then (if std.get(s, 'closed', false) then fit.roundPlan(0) else null)
    else if y > s.ys[n - 1] then fit.roundPlan(0)
    else
      local j = [i for i in std.range(0, n - 2) if y <= s.ys[i + 1]][0];
      local e = s.f((s.ys[j] + s.ys[j + 1]) / 2);
      fit.ellipsePlan(inset * e[0], inset * e[1], e[2]);
// The stretch the shell `s` is drawn at to hold the head, seated with its height `seat.y` at the head's `seat.at`.
local fitShell(s, seat) = fit.headStretch(seat, function(st) shellPlan(stretched(s, st)), [s.ys[0], s.ys[std.length(s.ys) - 1]], grain);
// A helmet whose shell `s`, its slabs named from `part`, is drawn as `fitShell` stretches it, with the details
// `details(f)` draws at that stretch f.
local worn(id, mass, s, seat, part, details, finish) =
  local f = fitShell(s, seat), drawn = stretched(s, f);
  h.compound(id, mass, shell(part, drawn.ys, drawn.f, drawn.cuts) + details(f), finish)
  + { anchors: f.anchorAt(id), voxelGrain: grain };
// An ellipse outline and its pointed variant (`ell`, `prow`) drawn at stretch f.
local ellAt(f, a, b, cz) = ell(f.r(a), f.r(b), f.r(cz));
local prowAt(f, a, b, cz, tip) = prow(f.r(a), f.r(b), f.r(cz), tip);

// A skull: straight walls `a` by `b` to y1, then a dome `ht` high.
local skull(a, b, cz, y1, ht) = function(y) if y < y1 then [a, b, cz] else local s = domeScale(y1, ht, y); [a * s, b * s, cz];

// A raised keel `out` proud of a dome front to back, `w` thick: the dome rises `ht` from yBase over half-length b.
local keel(id, slot, b, cz, yBase, ht, out, w, a0=12, a1=168, n=12) =
  h.prism(id, slot, 'x', [
    [yBase + (ht + out) * std.sin(rad(a0 + (a1 - a0) * i / n)), cz + (b + out) * std.cos(rad(a0 + (a1 - a0) * i / n))]
    for i in std.range(0, n)
  ], -w / 2, w / 2);
// A keel (`keel`) over a dome as stretch f draws it, standing `out` proud and `w` thick as authored.
local keelAt(f, id, slot, b, cz, yBase, ht, out, w) = keel(id, slot, f.r(b), f.r(cz), f.y(yBase), f.y(yBase + ht) - f.y(yBase), out, w);

// A strap `w` wide lying on y from y0 to y1 between [xa, za] and [xb, zb].
local strip(id, slot, pa, pb, w, y0, y1) =
  local dx = pb[0] - pa[0], dz = pb[1] - pa[1], len = std.sqrt(dx * dx + dz * dz), nx = -dz / len * w / 2, nz = dx / len * w / 2;
  slab(id, slot, [[pa[0] + nx, pa[1] + nz], [pb[0] + nx, pb[1] + nz], [pb[0] - nx, pb[1] - nz], [pa[0] - nx, pa[1] - nz]], y0, y1);



// A half-oval peak reaching forward from radius `r` on the crown to `reach` at the front, `half` wide.
local bill(id, slot, r, reach, half, y0, y1, n=8) =
  slab(id, slot, [
    [half * std.cos(rad(180 * i / n)), r * 0.2 + (reach - r * 0.2) * std.sin(rad(180 * i / n))]
    for i in std.range(0, n)
  ], y0, y1);

// Rivet heads round an ellipse a by b about cz at height y, at the given angles (0 points to +z).
local rivetRow(prefix, slot, a, b, cz, y, angles, r=0.004) = [
  local t = rad(angles[i]);
  h.cylinder('%s-%d' % [prefix, i], slot, 'y', r, y - r, y + r, [(a + 0.001) * std.sin(t), cz + (b + 0.001) * std.cos(t)])
  for i in std.range(0, std.length(angles) - 1)
];

// The y-height of a dome's face over (x, z): walls a by b to y1, dome ht high.
local domeY(a, b, cz, y1, ht, x, z) = y1 + ht * std.sqrt(std.max(0, 1 - std.pow(x / a, 2) - std.pow((z - cz) / b, 2)));

// ---- Shapes ----

local barbute = {
  closed: true,
  f: skull(0.1, 0.122, -0.004, 0.175, 0.115),
  ys: steps(0, 0.175, 14) + domeSteps(0.175, 0.115, 10),
  cuts(y): if y < 0.115 then local w = 0.026 + 0.01 * y / 0.115; [face(-w, w, 0.06)]
  else if y < 0.165 then local w = 0.036 + 0.04 * (y - 0.115) / 0.05; [face(-w, w, 0.06)]
  else [],
};

local closeHelm = {
  closed: true,
  f(y): if y < 0.03 then [0.106, 0.124, 0]
  else if y < 0.13 then [0.098, 0.124, 0.006]
  else skull(0.098, 0.118, 0, 0.185, 0.115)(y),
  ys: steps(0, 0.03, 2) + steps(0.03, 0.13, 8) + steps(0.13, 0.185, 5) + domeSteps(0.185, 0.115, 10),
  cuts(y): if y > 0.135 && y < 0.185 then [face(-0.072, 0.072, 0.03)] else [],
};

local sparring = {
  f: skull(0.104, 0.118, 0, 0.14, 0.09),
  ys: steps(0, 0.14, 12) + domeSteps(0.14, 0.09, 8),
  cuts(y): if y > 0.045 && y < 0.165 then [face(-0.074, 0.074, -0.01)] else [],
};

local ach = {
  f: skull(0.114, 0.138, 0, 0.05, 0.118),
  ys: steps(0, 0.05, 4) + domeSteps(0.05, 0.118, 10),
  cuts(y): if y < 0.03 then [face(-0.085, 0.085, 0.07)] else [],
};

local flak = {
  f(y): if y < 0.012 then [0.124, 0.139, 0] else skull(0.108 + 0.006 * std.max(0, 1 - (y - 0.012) / 0.048), 0.123 + 0.006 * std.max(0, 1 - (y - 0.012) / 0.048), 0, 0.06, 0.112)(y),
  ys: [0, 0.006] + steps(0.012, 0.06, 4) + domeSteps(0.06, 0.112, 10),
};

local eagle = {
  f: skull(0.11, 0.13, 0, 0.17, 0.1),
  ys: steps(0, 0.17, 14) + domeSteps(0.17, 0.1, 9),
  cuts(y): if y > 0.05 && y < 0.165 then [face(-0.072, 0.072, 0.02)] else [],
};

local batting = {
  f: skull(0.102, 0.122, 0, 0.12, 0.092),
  ys: steps(0, 0.12, 10) + domeSteps(0.12, 0.092, 9),
  cuts(y): if y < 0.03 then [patch(-0.068, 0.068, -1, 1, null, 'shell')]
  else if y < 0.085 then [face(-0.072, 0.072, 0.03)]
  else [],
};

local bike = {
  local vents = [[-0.062, -0.046], [-0.024, -0.01], [0.01, 0.024], [0.046, 0.062]],
  f(y): if y < 0.03 then [0.1, 0.13, -0.008] else skull(0.1, 0.13, -0.008, 0.03, 0.12)(y),
  ys: steps(0, 0.03, 3) + domeSteps(0.03, 0.12, 12),
  cuts(y): if y > 0.07 then [patch(v[0], v[1], -0.1, 0.09, 'inside') for v in vents] else [],
};

local bronzeHelm = {
  local holes = [[-0.042, -0.032], [-0.018, -0.008], [0.008, 0.018], [0.032, 0.042]],
  closed: true,
  f(y): if y < 0.014 then [0.106, 0.128, -0.004] else skull(0.1, 0.122, -0.004, 0.17, 0.11)(y),
  ys: [0] + steps(0.014, 0.17, 13) + domeSteps(0.17, 0.11, 10),
  cuts(y): if y > 0.145 && y < 0.165 then [face(-0.086, 0.086, 0.03)]
  else if y > 0.07 && y < 0.082 then [face(c[0], c[1], 0.06) for c in holes]
  else [],
};

local corinthian = {
  closed: true,
  f(y): if y < 0.14 then [0.1, 0.132, -0.004] else skull(0.1, 0.126, -0.004, 0.18, 0.105)(y),
  ys: steps(0, 0.14, 12) + steps(0.14, 0.18, 4) + domeSteps(0.18, 0.105, 10),
  cuts(y): if y > 0.13 && y < 0.172 then [face(-0.084, -0.013, 0.03), face(0.013, 0.084, 0.03)]
  else if y < 0.13 then local w = 0.018 + 0.014 * (1 - y / 0.13); [face(-w, w, 0.06)]
  else [],
};

local chitin(open) = {
  local mouth = [[-0.032, -0.024], [-0.014, -0.006], [0.006, 0.014], [0.024, 0.032]],
  closed: !open,
  f: skull(0.105, 0.126, 0, 0.17, 0.11),
  ys: steps(0, 0.17, 14) + domeSteps(0.17, 0.11, 10),
  cuts(y): if open then (if y > 0.04 && y < 0.168 then [face(-0.064, 0.064, 0.0)] else [])
  else if y > 0.13 && y < 0.168 then [face(-0.07, -0.018, 0.04), face(0.018, 0.07, 0.04)]
  else if y > 0.045 && y < 0.09 then [face(m[0], m[1], 0.07) for m in mouth]
  else [],
};
// Worn, a chitin helmet's eye holes, or the open one's face opening where they would be, lie over the eyes.
local chitinSeat = { y: 0.149, at: 'eyes' };
// A chitin helmet's raised seams at stretch f: two low rings, run forward to `front`, a ring round the brow, and a
// ridge over the crown.
local chitinSeams(front) = function(f)
  std.flattenArrays([
    local seam = f.band([0.02 + i * 0.05, 0.028 + i * 0.05]);
    slab('seam-%d' % i, 'seam', clip(ellAt(f, 0.111, 0.132, 0), 0, 1, f.r(front)), seam[0], seam[1])
    for i in [0, 1]
  ])
  + local brow = f.band([0.172, 0.18]); slab('seam-brow', 'seam', ellAt(f, 0.111, 0.132, 0), brow[0], brow[1])
  + [keelAt(f, 'keel', 'seam', 0.126, 0, 0.17, 0.11, 0.008, 0.012)];

local football = {
  closed: true,
  f: skull(0.116, 0.14, -0.012, 0.13, 0.105),
  ys: steps(0, 0.13, 11) + domeSteps(0.13, 0.105, 10),
  cuts(y): if y < 0.165 then [face(-0.076, 0.076, 0.02)]
  else if y > 0.175 then [patch(-0.012, 0.012, -1, 1, 'stripe')]
  else [],
};

local galea = {
  f: skull(0.1, 0.116, -0.006, 0.15, 0.1),
  ys: steps(0.08, 0.15, 6) + domeSteps(0.15, 0.1, 10),
};

[
  // A barbute standing upright, front on +z, 325 mm tall, 255 mm across and 310 mm front to back: a close steel skull
  // reaching down to the neck, with a Y-shaped opening for the eyes, nose and mouth, a low keel and a row of liner
  // rivets.
  worn('barbute', 2.5, barbute, { y: 0.14, at: 'eyes' }, 'skull', function(f)
         [keelAt(f, 'keel', 'shell', 0.122, -0.004, 0.175, 0.115, 0.006, 0.006)]
         + rivetRow('rivet', 'rivet', f.r(0.1), f.r(0.122), f.r(-0.004), f.y(0.16), [-150, -120, -90, -60, 60, 90, 120, 150, 180]),
       { shell: 'steel-grey', inside: 'cloth-black', rivet: 'steel-bright' }) + { title: 'Barbute' }
  + { taxonomy: { category: 'armour', tags: { material: ['metal'], setting: ['medieval'], slot: ['head'] } } },

  // A light close helm with its visor raised, standing upright, front on +z, 345 mm tall and 335 mm front to back: a
  // rounded skull with a keel, a jutting bevor over the chin, a short gorget flare at the neck and the pointed visor
  // swung up over the brow on a pivot each side, leaving the face open.
  worn('high_carbon_steel_light_close_helm_visor_up', 3.5, closeHelm, { y: 0.16, at: 'eyes' }, 'skull', function(f)
         local visor = f.band([0.188, 0.232]), visorMid = visor[0] + 0.022, slitZ = [f.r(0.11), f.r(0.13)];
         [keelAt(f, 'keel', 'shell', 0.118, 0, 0.185, 0.115, 0.01, 0.006)]
         + slab('visor-low', 'visor', clip(prowAt(f, 0.104, 0.136, 0, 0.018), 0, -1, 0), visor[0], visorMid)
         + slab('visor-high', 'visor', clip(prowAt(f, 0.092, 0.124, 0, 0.014), 0, -1, 0), visorMid, visor[1])
         + [box('slit-%d' % i, 'inside', [f.r(-0.06), visor[0] + 0.014 + i * 0.012, slitZ[0]], [f.r(-0.008), visor[0] + 0.018 + i * 0.012, slitZ[1]]) for i in [0, 1]]
         + [box('slit-r%d' % i, 'inside', [f.r(0.008), visor[0] + 0.014 + i * 0.012, slitZ[0]], [f.r(0.06), visor[0] + 0.018 + i * 0.012, slitZ[1]]) for i in [0, 1]]
         + [h.cylinder('pivot', 'rivet', 'x', 0.01, f.r(-0.108), f.r(0.108), [f.y(0.198), 0])]
         + rivetRow('rivet', 'rivet', f.r(0.098), f.r(0.124), f.r(0.006), f.y(0.11), [-120, -60, 60, 120]),
       { shell: 'steel-blued', visor: 'steel-blued', inside: 'cloth-black', rivet: 'steel-bright' }) + { title: 'High-carbon steel light close helm, visor up' }
  + { taxonomy: { category: 'armour', tags: { material: ['metal'], setting: ['medieval'], slot: ['head'] } } },

  // Sparring headgear standing upright, front on +z, 230 mm tall: a padded leather hood with a wide face opening, a
  // chin bar, a brow roll, a ringed ear pad each side and laces up the back.
  h.compound('sparring_headgear', 0.55,
             shell('hood', sparring.ys, sparring.f, sparring.cuts, 'pad')
             + slab('brow', 'trim', clip(ell(0.11, 0.126, 0), 0, -1, -0.06), 0.165, 0.185)
             + slab('chin', 'trim', clip(ell(0.11, 0.126, 0), 0, -1, -0.06), 0.0, 0.045)
             + std.flattenArrays([
               [
                 local from = if s > 0 then 0.098 else -0.11;
                 h.hollowCylinder('ear-pad-%d' % s, 'trim', 'x', 0.016, 0.034, from, from + 0.012, [0.095, -0.005]),
                 local from = if s > 0 then 0.098 else -0.106;
                 h.cylinder('ear-hole-%d' % s, 'inside', 'x', 0.016, from, from + 0.008, [0.095, -0.005]),
               ]
               for s in [-1, 1]
             ])
             + [box('lace-%d' % i, 'trim', [-0.02, 0.05 + i * 0.022, -0.124], [0.02, 0.056 + i * 0.022, -0.114]) for i in std.range(0, 4)]
             + [box('lace-gap', 'inside', [-0.004, 0.05, -0.122], [0.004, 0.15, -0.115])],
             { pad: 'leather-red', trim: 'vinyl-black', inside: 'cloth-black' }) + { title: 'Sparring headgear' }
  + { voxelGrain: 0.004 } + { taxonomy: { category: 'armour', keywords: ['martial-arts'], tags: { material: ['leather'], setting: ['modern'], slot: ['head'] } } },

  // A combat helmet as worn, front on +z, 280 mm front to back and 170 mm tall over its rim: a tan composite shell cut
  // high at the brow, an accessory rail along each side, a night-vision shroud at the front, and a chinstrap down
  // either side fastened under the chin by its cup. The rim's front sits at the hairline.
  worn('combat_helmet', 1.4, ach, { y: 0.03, at: 'brow' }, 'shell', function(f)
         local rail = f.band([0.05, 0.064]), shroud = f.band([0.088, 0.118]), plate = f.band([0.094, 0.112]);
         // The chinstrap is drawn as worn, about the head the seat puts under the shell: down from the shell's sides,
         // clear of the ears, and across under the chin, clear of it by the slack the drawing needs.
         local side = std.max(f.r(0.104), fit.headroom(0).earReach + fit.headSlack(grain)), strapW = 0.012;
         local cupTop = f.underChin, cupBottom = cupTop - 0.012, strapZ = [-0.014, 0.01];
         [
           box('rail-%d' % s, 'rail', [if s > 0 then f.r(0.104) else f.r(-0.12), rail[0], f.r(-0.05)], [if s > 0 then f.r(0.12) else f.r(-0.104), rail[1], f.r(0.04)])
           for s in [-1, 1]
         ]
         + [
           box('shroud', 'rail', [-0.022, shroud[0], f.r(0.112)], [0.022, shroud[1], f.r(0.112) + 0.018]),
           box('shroud-plate', 'rail', [-0.012, plate[0], f.r(0.112) + 0.018], [0.012, plate[1], f.r(0.112) + 0.022]),
         ]
         + [
           box('strap-%d' % s, 'strap', [if s > 0 then side else -side - strapW, cupTop - 0.004, strapZ[0]], [if s > 0 then side + strapW else -side, f.y(0.05), strapZ[1]])
           for s in [-1, 1]
         ]
         + [
           box('chin-strap', 'strap', [-side - strapW, cupTop - 0.004, strapZ[0]], [side + strapW, cupTop, strapZ[1]]),
           box('cup', 'strap', [-0.04, cupBottom, strapZ[1]], [0.04, cupTop, strapZ[1] + 0.05]),
         ],
       { shell: 'polymer-fde', inside: 'cloth-black', rail: 'polymer-black', strap: 'nylon-coyote' }) + { title: 'Combat helmet' }
  + { taxonomy: { category: 'armour', keywords: ['military'], tags: { material: ['plastic'], setting: ['modern'], slot: ['head'] } } },

  // A steel flak helmet standing on its rim, front on +z, 280 mm front to back and 175 mm tall: a round pot with a
  // flared, rolled rim and a leather chinstrap lying out in front with its buckle.
  h.compound('flak_helmet', 1.2,
             shell('pot', flak.ys, flak.f)
             + std.flattenArrays([
               [box('bail-%d' % s, 'strap', [if s > 0 then 0.112 else -0.122, 0.0, -0.012], [if s > 0 then 0.122 else -0.112, 0.05, 0.012])]
               + strip('strap-%d' % s, 'strap', [s * 0.118, 0.0], [s * 0.03, 0.16], 0.02, 0, 0.003)
               for s in [-1, 1]
             ])
             + [box('strap-front', 'strap', [-0.034, 0, 0.15], [0.034, 0.003, 0.17]), box('buckle', 'buckle', [-0.014, 0, 0.146], [0.006, 0.006, 0.174])],
             { shell: 'paint-olive', strap: 'leather-brown', buckle: 'brass-dull' }) + { title: 'Flak helmet' }
  + { voxelGrain: 0.004 } + { taxonomy: { category: 'armour', keywords: ['military'], tags: { material: ['metal'], setting: ['modern'], slot: ['head'] } } },

  // An eagle helmet standing upright, front on +z, 370 mm tall and 465 mm long: a carved wooden head whose open beak is
  // the face opening, the hooked upper beak jutting over the brow and the lower beak under the chin, an eye on each
  // side, painted feather bands round the head and a fan of plumes rising at the back.
  worn('eagle_helmet', 2.5, eagle, { y: 0.165, at: 'brow' }, 'head', function(f)
         // The beaks are the head's own face, drawn with it; the plumes keep their size where they rise from it.
         local face(pts) = [[f.y(p[0]), f.r(p[1])] for p in pts];
         local plumeRoot = [0.23, -0.06], plumeAt = [f.y(plumeRoot[0]) - plumeRoot[0], f.r(plumeRoot[1]) - plumeRoot[1]];
         local eye = [f.y(0.205), f.r(0.075)];
         std.flattenArrays([
           local band = f.band([0.02 + i * 0.06, 0.032 + i * 0.06]);
           slab('band-%d' % i, 'band', clip(ellAt(f, 0.116, 0.136, 0), 0, 1, f.r(0.03)), band[0], band[1])
           for i in [0, 1, 2]
         ])
         + [
           h.prism('beak-top', 'beak', 'x', face([[0.235, 0.08], [0.215, 0.19], [0.175, 0.232], [0.15, 0.218], [0.165, 0.08]]), f.r(-0.032), f.r(0.032)),
           h.prism('beak-top-l', 'beak', 'x', face([[0.228, 0.08], [0.205, 0.16], [0.165, 0.16], [0.165, 0.08]]), f.r(-0.058), f.r(-0.032)),
           h.prism('beak-top-r', 'beak', 'x', face([[0.228, 0.08], [0.205, 0.16], [0.165, 0.16], [0.165, 0.08]]), f.r(0.032), f.r(0.058)),
           h.prism('beak-low', 'beak', 'x', face([[0.05, 0.08], [0.046, 0.17], [0.03, 0.195], [0.0, 0.16], [0.0, 0.08]]), f.r(-0.045), f.r(0.045)),
         ]
         + std.flattenArrays([
           [
             local outer = s * f.r(0.094);
             h.cylinder('eye-%d' % s, 'eye', 'x', 0.017, std.min(outer, outer - s * 0.016), std.max(outer, outer - s * 0.016), eye),
             local outer = s * f.r(0.094) + s * 0.004;
             h.cylinder('pupil-%d' % s, 'inside', 'x', 0.008, std.min(outer, outer - s * 0.006), std.max(outer, outer - s * 0.006), eye),
           ]
           for s in [-1, 1]
         ])
         + [
           h.prism('plume-%d' % i, if i % 2 == 0 then 'plume' else 'plume-b', 'x', [
             [p[0] + plumeAt[0], p[1] + plumeAt[1]]
             for p in [plumeRoot, [0.23 + 0.13 * std.cos(rad(25 * (i - 2) + 70)) * 0.4 + 0.02, -0.07 - 0.03], [0.23 + 0.13, -0.13 - 0.02 * i], [0.24 + 0.12, -0.11 - 0.02 * i]]
           ], -0.004 + 0.022 * (i - 2), 0.004 + 0.022 * (i - 2))
           for i in std.range(0, 4)
         ],
       { shell: 'wood-walnut', band: 'paint-cream', inside: 'cloth-black', beak: 'paint-crane-yellow', eye: 'paint-white', plume: 'cloth-green', 'plume-b': 'cloth-red' }) + { title: 'Eagle helmet' }
  + { taxonomy: { category: 'armour', tags: { material: ['wood'], slot: ['head'] } } },

  // A batting helmet standing on its ear flaps, front on +z, 255 mm front to back and 210 mm tall: a glossy shell over
  // a padded liner, an ear flap down each side with its ear hole, a short peak and vent holes in the crown.
  h.compound('batting_helmet', 0.57,
             shell('shell', batting.ys, batting.f, batting.cuts)
             + bill('peak', 'shell', 0.1, 0.19, 0.084, 0.081, 0.094)
             + std.flattenArrays([
               [
                 local from = if s > 0 then 0.094 else -0.104;
                 h.cylinder('ear-%d' % s, 'inside', 'x', 0.014, from, from + 0.01, [0.06, -0.012])
               ]
               for s in [-1, 1]
             ])
             + [
               h.cylinder('vent-%d' % i, 'inside', 'y', 0.007, domeY(0.102, 0.122, 0, 0.12, 0.092, v[0], v[1]) - 0.006, domeY(0.102, 0.122, 0, 0.12, 0.092, v[0], v[1]) + 0.001, [v[0], v[1]])
               for i in std.range(0, 3)
               for v in [[[-0.03, 0.04], [0.03, 0.04], [-0.04, -0.05], [0.04, -0.05]][i]]
             ],
             { shell: 'plastic-blue', inside: 'cloth-black' }) + { title: 'Batting helmet' }
  + { voxelGrain: 0.004 } + { taxonomy: { category: 'armour', tags: { material: ['plastic'], setting: ['modern'], slot: ['head'] } } },

  // A bike helmet standing on its rim, front on +z, 260 mm front to back and 155 mm tall: a long rounded shell with
  // four dark vent channels front to back, a white foam band round the rim, a short visor and straps lying out to a buckle.
  h.compound('bike_helmet', 0.2,
             shell('shell', bike.ys, bike.f, bike.cuts)
             + slab('foam', 'foam', ell(0.102, 0.132, -0.008), 0.0, 0.026)
             + bill('visor', 'shell', 0.1, 0.165, 0.075, 0.05, 0.056)
             + std.flattenArrays([
               strip('strap-%d' % s, 'strap', [s * 0.098, -0.02], [s * 0.02, 0.15], 0.016, 0, 0.003)
               for s in [-1, 1]
             ])
             + [box('buckle', 'buckle', [-0.02, 0, 0.145], [0.02, 0.008, 0.162])],
             { shell: 'plastic-red', inside: 'plastic-black', foam: 'plastic-white', strap: 'webbing-black', buckle: 'plastic-matte-black' }) + { title: 'Bike helmet' }
  + { voxelGrain: 0.004 } + { taxonomy: { category: 'armour', tags: { material: ['plastic'], setting: ['modern'], slot: ['head'] } } },

  // A closed bronze helmet standing upright, front on +z, 350 mm tall and 320 mm front to back: one rounded shell to
  // the neck with a thickened rim, a single eye slit, a row of breathing holes and a keel over the crown.
  worn('bronze_helmet', 2.2, bronzeHelm, { y: 0.155, at: 'eyes' }, 'shell', function(f)
         [keelAt(f, 'keel', 'shell', 0.122, -0.004, 0.17, 0.11, 0.014, 0.01)],
       { shell: 'bronze', inside: 'cloth-black' }) + { title: 'Bronze helmet' }
  + { taxonomy: { category: 'armour', tags: { material: ['metal'], setting: ['ancient'], slot: ['head'] } } },

  // A chitin helmet standing upright, front on +z, 345 mm tall: a full shell of overlapping insect plates with raised
  // seams, two eye holes and a slotted mouth grille, and a ridge over the crown.
  worn('chitin_helmet', 1.8, chitin(false), chitinSeat, 'shell', chitinSeams(0.08),
       { shell: 'chitin-brown', seam: 'leather-chestnut', inside: 'cloth-black' }) + { title: 'Chitin helmet' }
  + { taxonomy: { category: 'armour', tags: { material: ['bone'], slot: ['head'] } } },

  // A light chitin helmet standing upright, front on +z, 330 mm tall: the chitin shell with the face left open from
  // brow to chin, raised seams and a ridge over the crown.
  worn('light_chitin_helmet', 1.4, chitin(true), chitinSeat, 'shell', chitinSeams(0),
       { shell: 'chitin-brown', seam: 'leather-chestnut', inside: 'cloth-black' }) + { title: 'Light chitin helmet' }
  + { taxonomy: { category: 'armour', tags: { material: ['bone'], slot: ['head'] } } },

  // A conical helm standing on its neck guard, front on +z, 340 mm tall and 236 mm across: a tall iron cone rising to a
  // spike over a fur brim, with a skirt of laced iron lames round the back and sides.
  h.compound('conical_helm', 2.3, [
    h.turned('bowl', 'iron', 'y', [[0, 0], [0, 0.1], [0.05, 0.098], [0.11, 0.074], [0.16, 0.036], [0.18, 0.016], [0.2, 0.01], [0.215, 0.004], [0.24, 0]], [0, 0.1, 0]),
    h.cylinder('knop', 'trim', 'y', 0.014, 0.28, 0.296),
    h.hollowCylinder('fur', 'fur', 'y', 0.094, 0.116, 0.085, 0.13),
  ]
  + h.crescent('lames', 'iron', 0.094, 0.106, 40, 320, 18, 0, 0.09)
  + [
    h.cylinder('lace-%d' % i, 'trim', 'y', 0.003, 0.004, 0.088, [0.107 * std.sin(rad(50 + 20 * i)), 0.107 * std.cos(rad(50 + 20 * i))])
    for i in std.range(0, 13)
  ]
  + [
    h.cylinder('tuft-%d' % i, 'fur', 'y', 0.008, 0.086, 0.13, [0.115 * std.sin(2 * std.pi * i / 22), 0.115 * std.cos(2 * std.pi * i / 22)])
    for i in std.range(0, 21)
  ], { iron: 'steel-grey', trim: 'leather-brown', fur: 'fur-brown' }) + { title: 'Conical helm' }
  + { voxelGrain: 0.004 } + { taxonomy: { category: 'armour', tags: { material: ['metal'], setting: ['medieval'], slot: ['head'] } } },

  // A Corinthian helm standing upright, front on +z, 315 mm tall and 340 mm front to back: one bronze shell to the
  // neck, flaring at the nape, with almond eye holes either side of a nose guard and a narrow gap between the cheek
  // guards down to the chin.
  worn('corinthian_helm', 1.9, corinthian, { y: 0.151, at: 'eyes' }, 'shell', function(f)
         local brow = f.band([0.172, 0.182]);
         slab('nape', 'shell', clip(ellAt(f, 0.112, 0.15, -0.004), 0, 1, f.r(-0.04)), f.y(0), f.y(0.03))
         + slab('brow', 'shell', clip(ellAt(f, 0.106, 0.134, -0.004), 0, -1, f.r(-0.02)), brow[0], brow[1]),
       { shell: 'bronze', inside: 'cloth-black' }) + { title: 'Corinthian helm' }
  + { taxonomy: { category: 'armour', tags: { material: ['metal'], setting: ['ancient'], slot: ['head'] } } },

  // A football helmet standing on its rim, front on +z, 340 mm front to back and 330 mm tall: a glossy shell with a
  // centre stripe, an ear hole each side, a smoked visor across the eyes and a barred face mask.
  worn('football_helmet', 1.5, football, { y: 0.136, at: 'eyes' }, 'shell', function(f)
         // The mask's bars and posts stand round the face at the radius the shell is drawn at.
         local maskR = f.r(0.13), posts = [f.y(0.025), f.y(0.105)], visor = f.band([0.112, 0.16]);
         std.flattenArrays([
           [
             local from = if s > 0 then f.r(0.118) - 0.01 else -f.r(0.118);
             h.cylinder('ear-%d' % s, 'inside', 'x', 0.012, from, from + 0.01, [f.y(0.075), f.r(-0.02)])
           ]
           for s in [-1, 1]
         ])
         + std.flattenArrays([
           local bar = f.band([y, y + 0.009]);
           h.crescent('bar-%d' % i, 'mask', maskR, maskR + 0.008, -40, 40, 8, bar[0], bar[1])
           for i in [0, 1, 2]
           for y in [[0.025, 0.06, 0.096][i]]
         ])
         + [h.cylinder('post-%d' % i, 'mask', 'y', 0.0045, posts[0], posts[1], [(maskR + 0.004) * std.sin(rad(a)), (maskR + 0.004) * std.cos(rad(a))]) for i in [0, 1, 2] for a in [[-40, 0, 40][i]]]
         + [box('visor', 'visor', [f.r(-0.074), visor[0], f.r(0.088)], [f.r(0.074), visor[1], f.r(0.088) + 0.006])],
       { shell: 'plastic-red', stripe: 'plastic-white', inside: 'cloth-black', mask: 'plastic-grey', visor: 'lens-smoke' }) + { title: 'Football helmet' }
  + { taxonomy: { category: 'armour', tags: { material: ['plastic'], setting: ['modern'], slot: ['head', 'face'] } } },

  // A galea standing on its cheek guards, front on +z, 250 mm tall and 330 mm long: an iron bowl with a brow
  // reinforce, a broad neck guard sloping out at the back, a hinged cheek guard hanging each side with brass bosses
  // and a crest knob on top.
  h.compound('galea', 2.2,
             shell('bowl', galea.ys, galea.f)
             + slab('neck-guard', 'shell', clip(ell(0.124, 0.19, -0.03), 0, 1, -0.07), 0.076, 0.086)
             + slab('brow', 'shell', clip(ell(0.108, 0.126, -0.006), 0, -1, -0.03), 0.118, 0.13)
             + std.flattenArrays([
               [
                 h.prism('cheek-%d' % s, 'shell', 'x', [[0.092, -0.03], [0.092, 0.07], [0.04, 0.082], [0.0, 0.05], [0.0, -0.012]], if s > 0 then 0.096 else -0.1, if s > 0 then 0.1 else -0.096),
                 local from = if s > 0 then 0.099 else -0.104;
                 h.cylinder('boss-%d' % s, 'trim', 'x', 0.008, from, from + 0.005, [0.05, 0.03]),
                 local from = if s > 0 then 0.099 else -0.104;
                 h.cylinder('hinge-%d' % s, 'trim', 'x', 0.006, from, from + 0.005, [0.088, 0.02]),
               ]
               for s in [-1, 1]
             ])
             + [
               h.cylinder('knob', 'trim', 'y', 0.012, 0.245, 0.262, [0, -0.006]),
               box('crest-holder', 'trim', [-0.006, 0.255, -0.03], [0.006, 0.27, 0.02]),
             ],
             { shell: 'steel-grey', trim: 'brass-dull' }) + { title: 'Galea' }
  + { voxelGrain: 0.004 } + { taxonomy: { category: 'armour', tags: { material: ['metal'], setting: ['ancient'], slot: ['head'] } } },
]
