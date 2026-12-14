// What a car's wheel arches and greenhouse share across its rows. `s.tumble` is how far the side glass, pillars and roof
// lean in from waist to roof; `s.archChamfer` is the cut off each top corner of a wheel arch. Prisms extrude straight
// along z, so legacy leaning pieces use one band per voxel of lean. `s.continuousCabin` instead clips a prism
// with sloping planes, keeping the authored lean continuous in both the mesh and its voxelized copy.
local k = import 'kit.libsonnet';
local grain = 0.03125;
local near(a, b) = std.abs(a - b) < 1e-6;
local clipY(poly, y, above) =
  local n = std.length(poly);
  local inside(p) = if above then p[1] >= y else p[1] <= y;
  std.flattenArrays([
    local a = poly[i];
    local b = poly[(i + 1) % n];
    (if inside(a) then [a] else [])
    + (if inside(a) != inside(b) then [[a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]), y]] else [])
    for i in std.range(0, n - 1)
  ]);
// Export refuses a repeated or collinear point, and a clip through a vertex makes both.
local tidy(poly) =
  local n = std.length(poly);
  local apart = [
    poly[i]
    for i in std.range(0, n - 1)
    if !(near(poly[i][0], poly[(i + 1) % n][0]) && near(poly[i][1], poly[(i + 1) % n][1]))
  ];
  local m = std.length(apart);
  local bends(i) =
    local p = apart[(i + m - 1) % m];
    local q = apart[(i + 1) % m];
    std.abs((apart[i][0] - p[0]) * (q[1] - apart[i][1]) - (apart[i][1] - p[1]) * (q[0] - apart[i][0])) > 1e-7;
  [apart[i] for i in std.range(0, m - 1) if bends(i)];
function(s) {
  local outer = self,
  grain: grain,
  tumble: std.get(s, 'tumble', 0.125),
  local steps = std.max(1, std.round(outer.tumble / grain)),
  local rise = s.roof - s.waist,
  local lineY(i) = s.waist + rise * i / steps,
  local insetOf(i) = outer.tumble * (i + 1) / steps,
  inset(y): insetOf(std.max(0, std.min(steps - 1, std.floor((y - s.waist) / rise * steps)))),
  // The height band `i` starts at, where a leaning piece steps in by one voxel.
  bandFoot(i): lineY(i),
  // The topmost band's id, for an anchor at the head of a leaning piece.
  top(id): id + '_' + (steps - 1),
  // The part of `profile` in each band; `range` gives its z span from that band's lean. The lowest band keeps whatever
  // lies below the waist and the highest whatever lies above the roof. `gap` stops each band short of the next one's
  // foot, so a moving piece clears the stepped piece that overhangs it there.
  band(id, slot, profile, range, gap=0):
    local slice(i) =
      local low = if i == 0 then profile else clipY(profile, lineY(i), true);
      tidy(if i == steps - 1 then low else clipY(low, lineY(i + 1) - gap, false));
    [
      k.prism(id + '_' + i, slot, slice(i), range(insetOf(i)))
      for i in std.range(0, steps - 1)
      if std.length(slice(i)) >= 3
    ],
  // A straight lean bounded by two planes, not a staircase. The profile bounds x/y; the planes bound z. As with `band`,
  // whatever lies below the waist keeps the waist's span and whatever lies above the roof keeps the roof's.
  continuous(id, slot, profile, range):
    local low = std.foldl(std.min, [p[1] for p in profile], profile[0][1]);
    local high = std.foldl(std.max, [p[1] for p in profile], profile[0][1]);
    assert high > low : id + ' has a flat profile, which leaves its lean no height to slope over';
    local at(y) = range(outer.tumble * (std.clamp(y, s.waist, s.roof) - s.waist) / rise);
    local foot = std.max(low, s.waist);
    local head = std.min(high, s.roof);
    local within(from, to) = tidy(clipY(clipY(profile, from, true), to, false));
    local upright(suffix, from, to, y) =
      local part = within(from, to);
      if std.length(part) >= 3 then [k.prism(id + suffix, slot, part, at(y))] else [];
    local a = at(foot);
    local b = at(head);
    local slope = [(b[i] - a[i]) / (head - foot) for i in [0, 1]];
    local leaning = if low >= s.waist && high <= s.roof then profile else within(foot, head);
    (if low < s.waist then upright('_foot', low, s.waist, s.waist) else [])
    + (if head > foot && std.length(leaning) >= 3 then [k.clipped(k.prism(id, slot, leaning, [std.min(a[0], b[0]), std.max(a[1], b[1])]), [
      { normal: [0, slope[0], -1], offset: slope[0] * foot - a[0] },
      { normal: [0, -slope[1], 1], offset: a[1] - slope[1] * foot },
    ])] else [])
    + (if high > s.roof then upright('_head', s.roof, high, s.roof) else []),
  // Whether this car's cabin leans continuously or in bands.
  continuousCabin: std.get(s, 'continuousCabin', false),
  local lean(id, slot, profile, range) =
    if outer.continuousCabin then outer.continuous(id, slot, profile, range) else outer.band(id, slot, profile, range),
  // Near side's z span at the waist, moved in whole.
  side(id, slot, profile, z): lean(id, slot, profile, function(inset) [z[0] - inset, z[1] - inset]),
  // Across the centre line, `half` at the waist.
  across(id, slot, profile, half): lean(id, slot, profile, function(inset) [inset - half, half - inset]),
  // `s.sideInsets` lists the bands of height, [from, to], over which the body's side stands a voxel in from `s.side`, so
  // a side creased along its length steps at each crease. `sideAt` is the side's outer face at height `y`.
  local bands = std.get(s, 'sideInsets', []),
  sideAt(y): if std.any([band[0] < y && y < band[1] for band in bands]) then s.side - grain else s.side,
  // Of `pieces`, near-side pieces, this cuts each box or straight z prism whose outer face is the side at the bands'
  // edges and sets it in over them, and leaves the rest as they are. A piece thinner than the step is gone where it
  // would be set in.
  stepped(pieces):
    local faced(p) = if p.kind == 'box' then p.max[2] == s.side
      else p.kind == 'prism' && p.axis == 'z' && !std.objectHas(p, 'clip') && p.end == s.side;
    local heights(p) = if p.kind == 'box' then [p.min[1], p.max[1]] else
      local ys = [q[1] for q in p.profile];
      [std.foldl(std.min, ys, ys[0]), std.foldl(std.max, ys, ys[0])];
    local face(span) = outer.sideAt((span[0] + span[1]) / 2);
    local cut(p, id, span) =
      if face(span) <= (if p.kind == 'box' then p.min[2] else p.start) then []
      else if p.kind == 'box' then [p + { id: id, min: [p.min[0], span[0], p.min[2]], max: [p.max[0], span[1], face(span)] }]
      else
        local profile = tidy(clipY(clipY(p.profile, span[0], true), span[1], false));
        if std.length(profile) >= 3 then [p + { id: id, profile: profile, end: face(span) }] else [];
    local split(p) =
      local y = heights(p);
      local edges = std.set([y[0], y[1]] + [edge for band in bands for edge in band if edge > y[0] && edge < y[1]]);
      local spans = [[edges[i], edges[i + 1]] for i in std.range(0, std.length(edges) - 2)];
      if std.length(spans) > 1 then std.flattenArrays([cut(p, p.id + '_' + i, spans[i]) for i in std.range(0, std.length(spans) - 1)])
      else if face(y) < s.side then cut(p, p.id, y)
      else [p];
    std.flattenArrays([if faced(p) then split(p) else [p] for p in pieces]),

  // The transmission tunnel is a hollow hump over the gearbox and shafts, so a car with an inline gearbox gives
  // `s.tunnel` the space its driveline needs inside it: a half width, a top and how far back it runs. Its outer
  // measures set the body's tunnel and the console that stands on it, where the gear lever sits.
  tunnel:
    local lift = std.get(s, 'lift', 0);
    local space = std.get(s, 'tunnel', {});
    local wall = 0.04;
    {
      wall: wall,
      half: std.get(space, 'half', 0.08) + wall,
      top: std.get(space, 'top', 0.41 + lift) + wall,
      back: std.get(space, 'back', s.rearFloorFront + 0.35),
      consoleTop: self.top + 0.1,
    },

  // The bonnet's top at `x` along the car, its front face's line and its thickness. The top falls `s.hoodFall` for each
  // metre forward of `s.hoodBreak`, so a bonnet held up by an engine under it can fall only ahead of the engine.
  hood(x): s.hoodBack - std.max(0, x - std.get(s, 'hoodBreak', s.aPost)) * s.hoodFall,
  nose: s.front - 0.075,
  bonnetThick: 0.0625,
  // The bonnet hinges on its top rear edge, above its nose, so its nose swings forward as it lifts, its lower front edge
  // furthest. What stands ahead of the nose up to `top`, below the pins, must stand this far clear of it: how far that
  // edge has passed the nose by the time it rises to `top`.
  bonnetSweep(top):
    local pins = [s.aPost, outer.hood(s.aPost)];
    local reach = outer.nose - pins[0];
    local drop = pins[1] - (outer.hood(outer.nose) - outer.bonnetThick);
    assert top < pins[1] : 'the bonnet sweep is measured below its pins';
    std.max(0, std.sqrt(reach * reach + drop * drop - std.pow(pins[1] - top, 2)) - reach),

  chamfer: std.get(s, 'archChamfer', std.round(s.arch * 0.5 / grain) * grain),
  local c = outer.chamfer,
  // `s.archRound` rounds each top corner of a wheel arch to a quarter circle of the chamfer's leg instead of cutting it
  // straight, for an arch with a round top. `corner` gives the arch opening's edge across the corner at `x0`, the aft
  // end of the arch (`dir` 1) or the fore end (`dir` -1), from its side to its top, in order.
  local archRound = std.get(s, 'archRound', false),
  // Enough points that each straight piece of the round spans about two voxels.
  local roundSteps = std.max(2, std.ceil(std.pi / 2 * c / (2 * grain))),
  local corner(x0, dir, top) =
    if !archRound then [[x0, top - c], [x0 + dir * c, top]]
    else [
      local a = std.pi / 2 * i / roundSteps;
      [x0 + dir * (c - c * std.cos(a)), top - c + c * std.sin(a)]
      for i in std.range(0, roundSteps)
    ],
  // The body that fills a top corner of an arch over its opening: one piece, or a fan of them about the corner's point
  // when the corner is round, since each piece must be convex.
  local cornerFill(id, slot, x0, dir, top, z) =
    local edge = corner(x0, dir, top);
    local n = std.length(edge);
    local fill(a, b) = if dir > 0 then [a, b, [x0, top]] else [a, [x0, top], b];
    if n == 2 then [k.prism(id, slot, fill(edge[0], edge[1]), z)]
    else [k.prism(id + '_' + i, slot, fill(edge[i], edge[i + 1]), z) for i in std.range(0, n - 2)],
  aftCorner(id, slot, axle, z, top=s.archTop): cornerFill(id, slot, axle - s.arch, 1, top, z),
  foreCorner(id, slot, axle, z, top=s.archTop): cornerFill(id, slot, axle + s.arch, -1, top, z),
  // The arch's inner roof and wall, cut to the same shape as the opening, so no square hole shows behind the panel.
  // `thick` is measured up from the opening. A null `zWall` leaves the wall to the caller; a `gap` [x0, x1] under the
  // flat of the roof splits the wall round something passing through it.
  liner(id, slot, axle, low, zRoof, zWall, thick=0.0625, top=s.archTop, gap=null):
    local x0 = axle - s.arch;
    local x1 = axle + s.arch;
    local up(p) = [p[0], p[1] + thick];
    // The roof over a corner: the opening's edge there, lifted by `thick`, in one band or one per straight piece.
    local roofOver(suffix, edge) =
      local n = std.length(edge);
      local band(a, b) = if a[0] < b[0] then [a, b, up(b), up(a)] else [b, a, up(a), up(b)];
      if n == 2 then [k.prism(id + suffix, slot, band(edge[0], edge[1]), zRoof)]
      else [k.prism(id + suffix + '_' + i, slot, band(edge[i], edge[i + 1]), zRoof) for i in std.range(0, n - 2)];
    local aft = corner(x0, 1, top);
    local fore = corner(x1, -1, top);
    [
      k.box(id + '_top', slot, [x0 + c, top, zRoof[0]], [x1 - c, top + thick, zRoof[1]]),
    ] + roofOver('_top_aft', aft) + roofOver('_top_fore', fore) + (
      // A wall standing higher than the corners' feet is cut level at `low`.
      local base = std.min(low, top - c + thick);
      local wall(suffix, profile) = k.prism(id + suffix, slot, tidy(clipY(profile, low, true)), zWall);
      if zWall == null then []
      else if gap == null then [
        wall('_wall', [[x0, base], [x1, base]] + [up(p) for p in fore] + [up(p) for p in std.reverse(aft)]),
      ]
      else
        assert x0 + c < gap[0] && gap[0] < gap[1] && gap[1] < x1 - c : id + ' wall gap must lie under the flat of the roof';
        [
          wall('_wall_aft', [[x0, base], [gap[0], base], [gap[0], top + thick]] + [up(p) for p in std.reverse(aft)]),
          wall('_wall_fore', [[gap[1], base], [x1, base]] + [up(p) for p in fore] + [[gap[1], top + thick]]),
        ]
    ),
  // A moulded lip round the opening, `out` past it and `over` into it, from `low` up.
  flare(id, slot, axle, low, z, out, over, half=0.03):
    local halves = outer.flareHalves(id, slot, axle, low, z, out, over, half=half);
    halves.aft + halves.fore,
  // The lip in two, cut across its top at `shut`, for an arch whose fore edge lies on a door: the `fore` half rides it.
  flareHalves(id, slot, axle, low, z, out, over, shut=null, half=0.03):
    local x0 = axle - s.arch;
    local x1 = axle + s.arch;
    local top = s.archTop;
    local cut = if shut == null then x1 - c else std.clamp(shut, x0 + c, x1 - c);
    {
      aft: (if cut > x0 + c then [k.box(id + '_top', slot, [x0 + c, top - half, z[0]], [cut, top + half, z[1]])] else []) + [
        k.prism(id + '_aft_slant', slot, [[x0 - out, top - c], [x0 + over, top - c], [x0 + c, top - half], [x0 + c, top + half]], z),
        k.box(id + '_back', slot, [x0 - out, low, z[0]], [x0 + over, top - c, z[1]]),
      ],
      fore: (if cut < x1 - c then [k.box(id + '_top_fore', slot, [cut, top - half, z[0]], [x1 - c, top + half, z[1]])] else []) + [
        k.prism(id + '_fore_slant', slot, [[x1 - over, top - c], [x1 + out, top - c], [x1 - c, top + half], [x1 - c, top - half]], z),
        k.box(id + '_fore', slot, [x1 - over, low, z[0]], [x1 + out, top - c, z[1]]),
      ],
    },
}
