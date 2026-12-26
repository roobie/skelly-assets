// Helpers for vehicle part rows, in the vehicle frame, frame.libsonnet.
local params(values) = { [key]: std.toString(values[key]) for key in std.objectFields(values) };
// The `paint` slot is the body colour a fitting's finish repaints, so it is the part's paintable slot wherever a piece
// draws it with the slot's material. Trim, glass, tyres and chrome take other slots and keep their authored finish.
local paintable(dimensions, finish) =
  local pieces = std.get(dimensions, 'pieces', []);
  if std.objectHas(finish, 'paint') && std.any([std.get(p, 'slot') == 'paint' && !std.objectHas(p, 'material') for p in pieces])
  then { paintable: ['paint'] } else {};
// Where a part that moves one way stops at the end of its travel, named for what it does there, since a game reads a
// part with an `open` stop as one a player opens: a door or a lid opens, a pedal is pressed and a needle stands at full
// scale. A motion with more places to stop on its clock would name them here; docs/decisions/0015-motion-as-content.md.
local endStops = {
  open: [{ name: 'rest', clock: 0 }, { name: 'open', clock: 1 }],
  pressed: [{ name: 'rest', clock: 0 }, { name: 'pressed', clock: 1 }],
  // `INDICATION_STOPS` in tools/packages/motion/src/indication.ts, which the build holds a part that shows a value to.
  full_scale: [{ name: 'rest', clock: 0 }, { name: 'full_scale', clock: 1 }],
};
// A part that turns rests between two locks, and its clock reaches the first a third of the way along and the opposite
// one at its end. The build holds these to `TURN_STOPS` in tools/packages/motion/src/motion.ts, since they are where the
// turn's own clock goes rather than a choice; docs/decisions/0026-turn-motion.md.
local turnStops = [{ name: 'rest', clock: 0 }, { name: 'first_lock', clock: 1 / 3 }, { name: 'second_lock', clock: 1 }];
// A part that moves turns on the pins its motion names, so a hinge anchor would be a second, unchecked claim about
// where it turns; docs/decisions/0015-motion-as-content.md. `massKg` is a figure, or what `weigh` gives for the
// part's own pieces, whose masses the part then carries. `stop` names where a motion that is no turn ends, one of
// `endStops`; `indicates` is what a needle's motion shows, which ends at full scale
// (docs/decisions/0029-indicated-value.md).
local part(id, family, massKg, dimensions, finish, anchors, exportMass='parts', motion=null, stop=null, indicates=null) =
  assert !std.objectHas(anchors, 'hinge_a') && !std.objectHas(anchors, 'hinge_b')
         : id + ' carries a hinge_a or hinge_b anchor; a moving part turns on its motion\'s pins instead';
  local turns = motion != null && std.any([stage.kind == 'turn' for stage in motion]);
  assert !turns || std.length(motion) == 1 : id + ' turns, so its turn is its motion\'s only stage';
  assert stop == null || (motion != null && !turns && std.objectHas(endStops, stop))
         : id + ' ends a motion that is no turn at one of ' + std.join(' ', std.objectFields(endStops));
  assert (indicates != null) == (stop == 'full_scale')
         : id + ' moves to full_scale exactly when it shows a value, since a needle with no value to show is no needle';
  local weighed = std.isObject(massKg);
  assert !weighed || std.set([p.id for p in dimensions.pieces]) == std.objectFields(massKg.pieceMassKg)
         : id + ' is weighed by other pieces than it draws';
  {
    id: id,
    exportMass: exportMass,
    parts: [
      { id: 'body', family: family, massKg: if weighed then massKg.massKg else massKg, params: params(dimensions), finish: finish, ports: [] }
      + paintable(dimensions, finish) + (if weighed then { pieceMassKg: massKg.pieceMassKg } else {}),
    ],
    connections: [],
    anchors: { [name]: { part: 'body', solid: anchors[name][0], fraction: anchors[name][1] } for name in std.objectFields(anchors) },
  }
  + (if motion == null then {} else { motion: { part: 'body', stages: motion, stops: if turns then turnStops else endStops[if stop == null then 'open' else stop] } })
  + (if indicates == null then {} else { indicates: indicates });
local towards = ['up', 'down', 'fore', 'rear', 'near', 'far'];
local vehicleGrain = (import '../voxel-grains.libsonnet').classes.vehicle.grain;
// The voxeliser's seam, in voxels (`SEAM_VOXELS` in tools/packages/thing-export/src/voxelize.ts), so a face the kit
// places against the lattice lands where the voxeliser draws it; tools/test/vehicle-kit.test.mjs holds the two together.
local seamVoxels = 1e-3;
// A z prism's profile is (x, y), an x prism's (y, z), a y prism's (z, x); a turned profile is (axial, radial) and closes on itself.
local box(id, slot, min, max) = { id: id, kind: 'box', slot: slot, min: min, max: max };
local prism(id, slot, profile, z) = { id: id, kind: 'prism', slot: slot, axis: 'z', profile: profile, start: z[0], end: z[1] };
local xPrism(id, slot, profile, x) = { id: id, kind: 'prism', slot: slot, axis: 'x', profile: profile, start: x[0], end: x[1] };
local yPrism(id, slot, profile, y) = { id: id, kind: 'prism', slot: slot, axis: 'y', profile: profile, start: y[0], end: y[1] };
local turned(id, slot, axis, profile, origin=[0, 0, 0]) = { id: id, kind: 'turned', slot: slot, axis: axis, profile: profile, origin: origin };
local disc(radius, from, to) = [[from, 0], [from, radius], [to, radius], [to, 0], [from, 0]];
local annulus(inner, outer, from, to) = [[from, inner], [from, outer], [to, outer], [to, inner], [from, inner]];
// A tyre's turned section, its shoulders rounded off by `taper` of its width.
local tyreProfile(width, rim, outer, taper) = [[-width / 2, rim], [-width / 2, outer - width * taper], [-width * 0.42, outer], [width * 0.42, outer], [width / 2, outer - width * taper], [width / 2, rim], [-width / 2, rim]];
// An off-road tyre's bar lugs about z, from its body at `base` out to `outer`: each a slab on one shoulder, alternating
// sides, crossing the crown a little so the tread reads as one.
local shoulderLugs(width, base, outer, count) = [
  local a = 2 * std.pi * i / count;
  local d = 0.045 / outer;
  local at(r, t) = [r * std.cos(t), r * std.sin(t)];
  prism('lug_' + i, 'tyre', [at(base, a - d), at(outer, a - d), at(outer, a + d), at(base, a + d)], if i % 2 == 0 then [-0.01, width / 2] else [-width / 2, 0.01])
  for i in std.range(0, count - 1)
];
local rad(degrees) = degrees * std.pi / 180;
local vec = (import '../../tools/packages/thing-authoring-tool/compound.libsonnet').vec;
local add = vec.add, sub = vec.sub, dot = vec.dot, cross = vec.cross;
local beyond(cut) = { normal: [-x for x in cut.normal], offset: -cut.offset };
local inset(cut, depth) = cut { offset: cut.offset - depth * std.sqrt(dot(cut.normal, cut.normal)) };
// The plane through three (x, y, z) points, as a normal and its offset; which side it faces is left to the caller.
local planeThrough(a, b, c) =
  local n = cross(sub(b, a), sub(c, a));
  { normal: n, offset: dot(n, a) };
// A cut reflected across the centre plane, onto the far side.
local farCut(cut) = cut { normal: [cut.normal[0], cut.normal[1], -cut.normal[2]] };
// Convex trapezoids around a centre, since a prism must be convex. Angles run counter-clockwise from +x.
local arc(id, slot, cx, cy, inner, outer, from, to, steps, z) = [
  local a0 = rad(from + (to - from) * i / steps);
  local a1 = rad(from + (to - from) * (i + 1) / steps);
  prism(id + '_' + i, slot, [
    [cx + inner * std.cos(a0), cy + inner * std.sin(a0)],
    [cx + outer * std.cos(a0), cy + outer * std.sin(a0)],
    [cx + outer * std.cos(a1), cy + outer * std.sin(a1)],
    [cx + inner * std.cos(a1), cy + inner * std.sin(a1)],
  ], z)
  for i in std.range(0, steps - 1)
];
local across(a, b, half) =
  local dx = b[0] - a[0];
  local dy = b[1] - a[1];
  local length = std.sqrt(dx * dx + dy * dy);
  [-dy / length * half, dx / length * half];
// A bar between two (x, y) points, tapering from `thick` at a to `thickB` at b.
local bar(id, slot, a, b, thick, z, thickB=null) =
  local na = across(a, b, thick / 2);
  local nb = across(a, b, (if thickB == null then thick else thickB) / 2);
  prism(id, slot, [[a[0] - na[0], a[1] - na[1]], [b[0] - nb[0], b[1] - nb[1]], [b[0] + nb[0], b[1] + nb[1]], [a[0] + na[0], a[1] + na[1]]], z);
// A convex polygon without repeated or collinear corners, which a prism's profile must not have; empty when no area is left.
local tidy(polygon) =
  local n = std.length(polygon);
  local apart(p, q) = std.abs(p[0] - q[0]) + std.abs(p[1] - q[1]) > 1e-9;
  local distinct = [polygon[i] for i in std.range(0, n - 1) if apart(polygon[i], polygon[(i + 1) % n])];
  local m = std.length(distinct);
  local turns(a, b, c) = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]) > 1e-12;
  local corners = [distinct[i] for i in std.range(0, m - 1) if turns(distinct[(i + m - 1) % m], distinct[i], distinct[(i + 1) % m])];
  if std.length(corners) < 3 then [] else corners;
// A convex polygon cut to the side of a line where dot(normal, point) <= offset.
local keep(polygon, normal, offset) =
  local n = std.length(polygon);
  local side(p) = offset - normal[0] * p[0] - normal[1] * p[1];
  tidy(std.flattenArrays([
    local p = polygon[i];
    local q = polygon[(i + 1) % n];
    local a = side(p);
    local b = side(q);
    (if a >= 0 then [p] else [])
    + (if a * b < 0 then [[p[0] + (q[0] - p[0]) * a / (a - b), p[1] + (q[1] - p[1]) * a / (a - b)]] else [])
    for i in std.range(0, n - 1)
  ]));
local keepAll(polygon, lines) = std.foldl(function(p, l) keep(p, l[0], l[1]), lines, polygon);
// A level plate as a y prism's plan, (z, x) points counter-clockwise, its heights and the cuts bounding it, so a box or
// a z prism can be redrawn as y prisms: a z prism's sides become cuts, each facing out of its counter-clockwise profile.
local slabOf(piece) =
  if piece.kind == 'box' then {
    outline: [[piece.min[2], piece.min[0]], [piece.max[2], piece.min[0]], [piece.max[2], piece.max[0]], [piece.min[2], piece.max[0]]],
    y: [piece.min[1], piece.max[1]],
    cuts: [],
  }
  else if piece.kind == 'prism' && piece.axis == 'y' then { outline: piece.profile, y: [piece.start, piece.end], cuts: std.get(piece, 'clip', []) }
  else if piece.kind == 'prism' && piece.axis == 'z' then
    local p = piece.profile;
    local n = std.length(p);
    local xs = [q[0] for q in p];
    local x = [std.foldl(std.min, xs, xs[0]), std.foldl(std.max, xs, xs[0])];
    local ys = [q[1] for q in p];
    {
      outline: [[piece.start, x[0]], [piece.end, x[0]], [piece.end, x[1]], [piece.start, x[1]]],
      y: [std.foldl(std.min, ys, ys[0]), std.foldl(std.max, ys, ys[0])],
      cuts: [
        local a = p[i];
        local d = [p[(i + 1) % n][0] - a[0], p[(i + 1) % n][1] - a[1]];
        { normal: [d[1], -d[0], 0], offset: d[1] * a[0] - d[0] * a[1] }
        for i in std.range(0, n - 1)
      ] + std.get(piece, 'clip', []),
    }
  else error piece.id + ' is not a box, a y prism or a z prism, so it cannot be holed';
local near(piece) = piece + { id: piece.id + '_near' };
local far(piece) = piece + { id: piece.id + '_far' } + (
  if std.objectHas(piece, 'clip') then { clip: [farCut(c) for c in piece.clip] } else {}
) + (
  if piece.kind == 'box' then { min: [piece.min[0], piece.min[1], -piece.max[2]], max: [piece.max[0], piece.max[1], -piece.min[2]] }
  else if piece.kind == 'prism' && piece.axis == 'z' then { start: -piece.end, end: -piece.start }
  else if piece.kind == 'prism' && piece.axis == 'x' then { profile: std.reverse([[p[0], -p[1]] for p in piece.profile]) }
  else if piece.kind == 'prism' then { profile: std.reverse([[-p[0], p[1]] for p in piece.profile]) }
  else { origin: [piece.origin[0], piece.origin[1], -piece.origin[2]] } + (
    if piece.axis == 'z' then { profile: std.reverse([[-p[0], p[1]] for p in piece.profile]) } else {}
  )
);
// A piece's volume and its least thickness, its clips aside: a leaning pane or pillar clipped out of its prism keeps
// the prism's face, which is what a sheet weighs by, though a pane clipped narrower toward one edge, or a narrow
// member, comes out larger than it is. A profile's thickness is exact for a strip of even width; for a tapering one, such
// as a triangle filling a rounded corner, it is the mean width, so the face it gives runs along the profile's longest
// edge whichever way the sheet truly runs.
// A prism's profile is as thick as its area over its longest edge, which is exact for a strip. A turned piece's volume is
// its profile's area swept about the axis at the profile's centroid (Pappus).
// A box's or a prism's `long` is its longest extent, and `round` the area of its faces but its two smallest, which for a
// long member are its ends: the sheet a closed section drawn as that solid is pressed from. Both hold for a member drawn
// as a box, or as a prism strip of even width whose longest profile edge or extrusion runs its length; a squat or
// tapering prism has no one length to take, and a turned piece has neither.
local measure(piece) =
  local edges(profile) = [[profile[i], profile[(i + 1) % std.length(profile)]] for i in std.range(0, std.length(profile) - 1)];
  local edgeLength(e) = std.sqrt(std.pow(e[1][0] - e[0][0], 2) + std.pow(e[1][1] - e[0][1], 2));
  local cross2(e) = e[0][0] * e[1][1] - e[1][0] * e[0][1];
  local area(profile) = std.abs(std.foldl(function(sum, e) sum + cross2(e), edges(profile), 0)) / 2;
  local longest(profile) = std.foldl(std.max, [edgeLength(e) for e in edges(profile)], 0);
  local closed(faces, long) = {
    local sorted = std.sort(faces),
    long: long,
    round: std.foldl(function(sum, face) sum + face, sorted, 0) - sorted[0] - sorted[1],
  };
  if piece.kind == 'box' then
    local sides = [piece.max[a] - piece.min[a] for a in [0, 1, 2]];
    { volume: sides[0] * sides[1] * sides[2], thick: std.foldl(std.min, sides, sides[0]) }
    + closed([sides[(a + 1) % 3] * sides[(a + 2) % 3] for a in [0, 1, 2] for twice in [0, 1]], std.foldl(std.max, sides, 0))
  else if piece.kind == 'prism' then
    local length = piece.end - piece.start;
    { volume: area(piece.profile) * length, thick: std.min(length, area(piece.profile) / longest(piece.profile)) }
    + closed([area(piece.profile), area(piece.profile)] + [edgeLength(e) * length for e in edges(piece.profile)], std.max(length, longest(piece.profile)))
  else if piece.kind == 'turned' then
    local axial = [p[0] for p in piece.profile];
    local radial = [p[1] for p in piece.profile];
    {
      volume: 2 * std.pi * std.abs(std.foldl(function(sum, e) sum + (e[0][1] + e[1][1]) * cross2(e), edges(piece.profile), 0)) / 6,
      thick: std.min(std.foldl(std.max, axial, axial[0]) - std.foldl(std.min, axial, axial[0]), 2 * std.foldl(std.max, radial, 0)),
    }
  else error piece.id + ' is a ' + piece.kind + ', which has no measure to weigh it by';
// The box a piece fills, `min` and `max` in its part's frame, its clips aside.
local bounds(piece) =
  local lo(values) = std.foldl(std.min, values, values[0]);
  local hi(values) = std.foldl(std.max, values, values[0]);
  if piece.kind == 'box' then { min: piece.min, max: piece.max }
  else if piece.kind == 'prism' then
    // The frame axes a profile's two coordinates and the prism's length run along.
    local axes = { z: [0, 1, 2], x: [1, 2, 0], y: [2, 0, 1] }[piece.axis];
    local span(a) =
      if a == axes[2] then [piece.start, piece.end]
      else local i = if a == axes[0] then 0 else 1; [lo([p[i] for p in piece.profile]), hi([p[i] for p in piece.profile])];
    { min: [span(a)[0] for a in [0, 1, 2]], max: [span(a)[1] for a in [0, 1, 2]] }
  else if piece.kind == 'turned' then
    local along = { x: 0, y: 1, z: 2 }[piece.axis];
    local axial = [p[0] for p in piece.profile];
    local radius = hi([p[1] for p in piece.profile]);
    local span(a) = if a == along then [lo(axial), hi(axial)] else [-radius, radius];
    { min: [piece.origin[a] + span(a)[0] for a in [0, 1, 2]], max: [piece.origin[a] + span(a)[1] for a in [0, 1, 2]] }
  else error piece.id + ' is a ' + piece.kind + ', which has no bounds';
{
  part: part,
  bounds: bounds,
  measure: measure,
  box: box,
  prism: prism,
  xPrism: xPrism,
  yPrism: yPrism,
  turned: turned,
  disc: disc,
  annulus: annulus,
  tyreProfile: tyreProfile,
  shoulderLugs: shoulderLugs,
  rad: rad,
  arc: arc,
  bar: bar,
  // A round instrument `name` of radius `r` centred at (y, z) on a board whose face is at x `face`: a bezel ring
  // `inset` wide round a face, and `needles`, each [name, angle], pivoting at the centre and reaching `reach` of the
  // face's radius. Angles are in radians round from the dial's top toward +z. `marks`, { angles, reach, grain }, draws a
  // scale whose every mark is the one cell of the lattice of `grain` its point falls in, so it draws as a clean square
  // at any angle where a slanted bar would break into steps. The marks have a slot of their own so a consumer can
  // recolour the scale apart from the needles.
  dial(name, face, y, z, r, inset, needles, reach=0.8, marks=null):
    local radius = r - inset;
    [
      turned('bezel_' + name, 'bezel', 'x', annulus(radius, r, face - 0.008, face), [0, y, z]),
      turned('face_' + name, 'dial', 'x', disc(radius, face - 0.004, face), [0, y, z]),
    ] + [
      self.needle(needle[0], face, y, z, radius, needle[1], reach)
      for needle in needles
    ] + (
      if marks == null then [] else [
        local out = marks.reach * radius;
        local cell(p) = std.floor(p / marks.grain) * marks.grain;
        local at = [cell(y + out * std.cos(marks.angles[i])), cell(z + out * std.sin(marks.angles[i]))];
        box('mark_' + name + '_' + i, 'mark', [face - 0.008, at[0], at[1]], [face - 0.004, at[0] + marks.grain, at[1] + marks.grain])
        for i in std.range(0, std.length(marks.angles) - 1)
      ]
    ),
  // A dial's needle `name`, pivoting at (y, z) over a face of radius `radius` whose front is at x `face`, at `angle`
  // as `dial` measures it and reaching `reach` of the radius. A needle that moves is its own part, drawn by this at its
  // rest over a dial drawn with no needle of its own.
  needle(name, face, y, z, radius, angle, reach=0.8):
    local half = 0.004;
    local at = [std.cos(angle), std.sin(angle)];
    local tip = reach * radius;
    xPrism('needle_' + name, 'needle', [
      [y + half * at[1], z - half * at[0]],
      [y + tip * at[0] + half * at[1], z + tip * at[1] - half * at[0]],
      [y + tip * at[0] - half * at[1], z + tip * at[1] + half * at[0]],
      [y - half * at[1], z + half * at[0]],
    ], [face - 0.008, face - 0.004]),
  // The plane through three (x, y, z) points as a cut that keeps the side holding `inside`, so an armour plate is
  // authored by its corners rather than by a normal worked out by hand.
  plate(a, b, c, inside):
    local plane = planeThrough(a, b, c);
    local side = dot(plane.normal, inside) - plane.offset;
    assert side != 0 : 'a plate must not pass through the point it keeps';
    if side > 0 then { normal: [-x for x in plane.normal], offset: -plane.offset } else plane,
  farCut: farCut,
  // A plate's cut moved `depth` m inward, and the cut keeping the far side of a plane.
  inset: inset,
  beyond: beyond,
  // The cuts bounding a skin `depth` m thick behind a plate, so a hollow hull's armour is a wall, not a solid block.
  skin(cut, depth): [cut, beyond(inset(cut, depth))],
  // The cut that bevels the edge where two cuts' planes meet, `leg` m back from the edge across each face, so a joint
  // between plates is a flat chamfer rather than a sharp corner.
  chamfer(a, b, leg):
    local unit(n) = [x / std.sqrt(dot(n, n)) for x in n];
    local na = unit(a.normal);
    local nb = unit(b.normal);
    {
      normal: add(na, nb),
      offset: a.offset / std.sqrt(dot(a.normal, a.normal)) + b.offset / std.sqrt(dot(b.normal, b.normal))
              - leg * std.sqrt(1 - std.pow(dot(na, nb), 2)),
    },
  // A prism cut by the planes `plates` lists, each from `plate`: a convex solid whose faces need not lie along an axis.
  clipped(piece, plates):
    assert piece.kind == 'prism' : piece.id + ' is not a prism, so it cannot be cut';
    piece { clip: plates },
  // A solid's material for `weigh` where `piece` is a solid of `volume` cut by planes (`clipped`) out of a prism drawn
  // round it rather than as a sheet: `measure` weighs a cut piece as its uncut prism, so the material's density is
  // spread over that prism by the share of it the solid fills.
  filling(material, piece, volume):
    assert std.objectFields(material) == ['kgPerM3'] : piece.id + ' is not weighed as a plain solid, so its fill cannot be shared';
    assert std.objectHas(piece, 'clip') : piece.id + ' is not cut, so it weighs as drawn';
    local drawn = measure(piece).volume;
    assert volume > 0 && volume <= drawn : piece.id + ' fills ' + volume + ' m³, more than the ' + drawn + ' m³ prism it is cut from, or none';
    { kgPerM3: material.kgPerM3 * volume / drawn },
  // A roller shutter in a locker wall, from `z[0]` to `z[1]`, as a part of its own: horizontal slats in alternating
  // `alu` and `steel` above a grab bar in `dark` along its foot. It rolls up into the drum behind the wall's head and
  // leaves its bar under the lintel.
  shutter(id, massKg, x0, x1, y0, y1, z, finish):
    local bar = 0.08;
    local pitch = self.slatPitch;
    self.compound(id, massKg, [
      box('bar', 'dark', [x0, y0, z[0]], [x1, y0 + bar, z[1]]),
    ] + [
      box('slat_' + i, if i % 2 == 0 then 'alu' else 'steel', [x0, y0 + bar + i * pitch, z[0]], [x1, std.min(y0 + bar + (i + 1) * pitch, y1), z[1]])
      for i in std.range(0, std.ceil((y1 - y0 - bar) / pitch) - 1)
    ], finish, motion=self.motion.slide('up', y1 - y0 - bar, stow=true)),
  // The height of one roller-shutter slat.
  slatPitch: 0.09,
  // A locker wall's roller shutters, one `shutter` part each from `y0` to `y1`: `spans` gives each locker its `[x0, x1]`
  // along the body and `titles` its part's title. Each part weighs its share of `massKg` by its width.
  lockerShutters(idPrefix, massKg, spans, titles, y0, y1, z, finish):
    assert std.objectFields(spans) == std.objectFields(titles) : idPrefix + ' lockers need a span and a title each';
    local width(name) = spans[name][1] - spans[name][0];
    local total = std.foldl(function(sum, name) sum + width(name), std.objectFields(spans), 0);
    [
      self.shutter(idPrefix + name, std.round(massKg * width(name) / total), spans[name][0], spans[name][1], y0, y1, z, finish)
      + { title: titles[name] }
      for name in std.objectFields(spans)
    ],
  // The x of a fork raked back from its axle at (axle, hub), `rake` m for each metre it rises.
  forkX(axle, hub, rake): function(y) axle - (y - hub) * rake,
  compound(id, massKg, pieces, finish, anchors={}, motion=null, stop=null, indicates=null): part(id, 'compound', massKg, { pieces: pieces }, finish, anchors, motion=motion, stop=stop, indicates=indicates),
  // A part weighed by its pieces that also carries `kg` of declared ballast, mass its vehicle's reference has that no
  // drawn geometry or matching-scope part yet weighs. Every vehicle that carries ballast needs its own owner ruling,
  // the `decision` named here, as it is an exception to weighing from geometry. The ballast is spread over the pieces
  // in proportion to their own masses, so the part's centre of mass stays where its pieces put it, and the part keeps
  // what it weighs without it beside the ballast and the decision, so the export hands all three on.
  ballasted(row, kg, decision):
    local body = row.parts[0];
    assert std.length(row.parts) == 1 && std.objectHas(body, 'pieceMassKg') : row.id + ' is not one part weighed by its pieces';
    assert std.isNumber(kg) && kg > 0 : row.id + ' carries ballast of ' + kg + ' kg, which is not a positive mass';
    assert std.isString(decision) && decision != '' : row.id + ' carries ballast that names no decision ruling it';
    local ballastKg = std.round(10 * kg) / 10;
    local massKg = std.round(10 * (body.massKg + ballastKg)) / 10;
    row + { parts: [body + {
      massKg: massKg,
      pieceMassKg: { [id]: body.pieceMassKg[id] * massKg / body.massKg for id in std.objectFields(body.pieceMassKg) },
      ballast: { kg: ballastKg, weighedKg: body.massKg, decision: decision },
    }] },
  // The kilograms `pieces` weigh by their own geometry, to a tenth, so a part's mass follows what it draws rather than a
  // figure copied from elsewhere: `materials` gives each slot they draw a `kgPerM3` of a piece's volume, its material's
  // density times the share of the drawn volume it fills, and a `kgPerM2` of its broad face, its volume over its least
  // thickness, for a sheet drawn thicker than it is. A closed section drawn as the solid it closes round, as a pillar or
  // a sill is, weighs a `closedKgPerM2` of the faces round its length (`measure`, `round`), and anything run along a
  // member, as its welded flanges are, a `kgPerM` of its longest extent. A sheet's rim, as a pane's rubber seal runs
  // round it, weighs an `edgeKgPerM` of the edge round its broad face, taken as a rectangle its longest extent long.
  // Parts a piece carries inside it that are weighed on their own, as a gearbox's gears are, add their `itemsKg`.
  // `byPiece` gives the material of a piece, by its
  // id, that is made of something other than its slot's, since a finish slot groups pieces by how they look rather
  // than what they are. It gives the part's `massKg` and each piece's share of it by id, for `compound` to hand the
  // export, which centres the part's mass on its pieces' masses rather than their volumes. The total is rounded, so
  // every piece's own mass is scaled by the same factor to sum to it, which keeps their weighted centre where it is.
  weigh(pieces, materials, byPiece={}):
    assert std.all([std.member([piece.id for piece in pieces], id) for id in std.objectFields(byPiece)]) : 'byPiece names a piece not drawn';
    local kg(piece) =
      local material = std.get(byPiece, piece.id, std.get(materials, piece.slot));
      assert material != null : piece.id + ' draws ' + piece.slot + ', which has no material to weigh it by';
      local m = measure(piece);
      local per(key, measured) =
        if std.objectHas(material, key) then
          assert piece.kind != 'turned' : piece.id + ' is turned, which has no length to weigh ' + key + ' by';
          measured() * material[key]
        else 0;
      m.volume * std.get(material, 'kgPerM3', 0) + m.volume / m.thick * std.get(material, 'kgPerM2', 0)
      + per('closedKgPerM2', function() m.round) + per('kgPerM', function() m.long)
      + per('edgeKgPerM', function() 2 * (m.long + m.volume / m.thick / m.long)) + std.get(material, 'itemsKg', 0);
    assert std.length(pieces) > 0 : 'weigh is given no pieces';
    local raw = { [piece.id]: kg(piece) for piece in pieces };
    assert std.length(std.objectFields(raw)) == std.length(pieces) : 'two pieces weighed share an id';
    assert std.all([raw[id] > 0 for id in std.objectFields(raw)]) : 'a piece weighs nothing: ' + std.join(', ', [id for id in std.objectFields(raw) if !(raw[id] > 0)]);
    local rawSum = std.sum(std.objectValues(raw));
    local massKg = std.round(10 * rawSum) / 10;
    assert massKg > 0 : 'the part of ' + std.join(', ', std.objectFields(raw)) + ' weighs ' + rawSum + ' kg, which rounds to nothing at a tenth of a kilogram';
    { massKg: massKg, pieceMassKg: { [id]: raw[id] * massKg / rawSum for id in std.objectFields(raw) } },
  // How a part moves, for `compound`'s `motion`: a list of stages run one after another, so motions join with `+`.
  // Each is a hinge turning on its drawn pins, given as pieces or their ids, and opening `open` degrees toward one of
  // `towards`; or a slide `travel` m toward one, which with `stow` hides whatever it carries past the part's rest
  // bounds on the side it moves toward, so a curtain rises into its head. A direction is read in the part's model frame
  // at rest, near being the side fore × up points to, wherever the part is drawn: a later stage's direction turns with
  // the stages before it, and a mirrored placement turns near into far. A turn spins on its drawn pins both ways from
  // rest to a lock `turns` turns each way, a fraction allowed, as a steering wheel does; it takes no direction, since it
  // goes both ways, and goes first the right-hand way about the line from its first pin to its last. It is the
  // motion's only stage, and its stops are rest, first_lock and second_lock; docs/decisions/0026-turn-motion.md. Pins
  // need not lie along an axis, so two small pins on a raked column draw a raked axis.
  motion: {
    hinge(pins, toward, open):
      assert std.isArray(pins) && std.length(pins) > 0 : 'a hinge needs its pins';
      assert std.member(towards, toward) : 'a hinge opens toward one of ' + std.join(' ', towards) + ', not ' + toward;
      assert std.isNumber(open) && open > 0 && open <= 180 : 'a hinge opens more than 0 and at most 180 degrees';
      [{ kind: 'hinge', pins: [if std.isString(pin) then pin else pin.id for pin in pins], toward: toward, open: open }],
    slide(toward, travel, stow=false):
      assert std.member(towards, toward) : 'a slide moves toward one of ' + std.join(' ', towards) + ', not ' + toward;
      assert std.isNumber(travel) && travel > 0 : 'a slide travels a positive distance';
      assert std.isBoolean(stow) : 'a slide stows or it does not';
      [{ kind: 'slide', toward: toward, travel: travel } + (if stow then { stow: true } else {})],
    // A sweep past a hinge's half turn about one pivot, as a needle's across its dial: equal hinges on the same pins,
    // which share the clock by their angles and so turn at one pace as one hinge would. A hinge is held to half a turn
    // so a part never opens through its carrier, which a part turning in place over its dial never could, and a sweep
    // is held to one turn, past which it would pass its own rest.
    sweep(pins, toward, degrees):
      assert std.isArray(pins) && std.length(pins) > 0 : 'a sweep turns on one set of pins';
      assert std.isNumber(degrees) && degrees > 0 && degrees <= 360 : 'a sweep turns more than 0 and at most 360 degrees';
      local hinges = std.ceil(degrees / 180);
      std.flattenArrays([self.hinge(pins, toward, degrees / hinges) for _ in std.range(1, hinges)]),
    turn(pins, turns):
      assert std.isArray(pins) && std.length(pins) > 0 : 'a turn needs its pins';
      // The cap is `TURN_LIMIT` in tools/packages/motion/src/motion.ts, which the build holds a row to as well.
      assert std.isNumber(turns) && turns > 0 && turns <= 3 : 'a turn locks more than 0 and at most 3 turns each way from rest';
      [{ kind: 'turn', pins: [if std.isString(pin) then pin else pin.id for pin in pins], turns: turns }],
  },
  grain: vehicleGrain,
  // A pair of round pins along `axis`, centred on `a` and `b`, which must lie on a line along that axis: round so a pin
  // turning in its socket keeps the same depth all through the swing. A pin one grain of its part in radius whose centre
  // lies on a neighbour's face sinks at most that grain into it, which the overlap check of
  // docs/decisions/0014-site-overlap.md counts as contact; a part drawn finer than the vehicle passes its own grain. Pins
  // take the part's `paint` slot unless `slot` names another, so by default they read as part of the panel they carry
  // rather than as fittings of their own.
  hingePins(name, axis, a, b, slot='paint', radius=vehicleGrain, length=2 * vehicleGrain):
    local along = { x: 0, y: 1, z: 2 }[axis];
    assert std.all([i == along || a[i] == b[i] for i in [0, 1, 2]]) : name + ' pins must lie on one line along ' + axis;
    assert a[along] != b[along] : name + ' pins must not coincide';
    [turned(name + '_' + end[0], slot, axis, disc(radius, -length / 2, length / 2), end[1]) for end in [['a', a], ['b', b]]],
  // How far the frame facing a hinged part's free edge stands back from it, for an edge `reach` from the hinge axis
  // along the part and an axis `depth` outboard of the part's inner face. The free inner corner swings on a circle
  // sqrt(reach² + depth²) from the axis, wider than the frame's edge `reach` away, so a flush frame would be cut early
  // in the swing; the frame stands off that circle by 2 mm, a real clearance rather than a graze. The gap stays under
  // half a `grain`, so off a free edge drawn on a cell boundary it takes no cell centre and the frame shows no slot.
  swingStandOff(reach, depth, grain=vehicleGrain):
    local gap = std.sqrt(reach * reach + depth * depth) - reach + 0.002;
    assert gap < grain / 2 : 'a ' + gap + ' m stand-off would open a slot at a ' + grain + ' m grain';
    gap,
  // Where the underside of a solid authored from `y` upward shows once drawn at `grain`: a cell fills when its centre
  // lies inside, so the face moves to the low face of the first cell whose centre lies above `y`. A centre within the
  // voxeliser's seam of `y` is on it, and goes as the voxeliser sends it (`centresIn`, tools/packages/thing-export/src/
  // voxelize.ts): left out above the origin, kept below it. A lining thinner than a cell keeps that cell too, when it
  // runs on into the panel above it.
  drawnUnderside(y, grain=vehicleGrain):
    local low = y / grain - 0.5;
    local tie = std.round(low);
    (if std.abs(low - tie) > seamVoxels then std.ceil(low) else if tie >= 0 then tie + 1 else tie) * grain,
  // A level plate, a box or a y or z prism, with a hole straight down through it at each of `holes`: a round one, an
  // { x, z, radius } whose outline is a `sides`-gon, or its own `sides` if it names them, or a rectangular one, an
  // { x: [from, to], z: [from, to] }. A prism must be convex, so the plate is cut into strips along x round a
  // rectangular cell about each hole, and a round hole's cell into sectors of the ring between the hole and the cell's
  // edge. A hole may reach past the plate's edge, so a hole across a joint is cut by each plate it crosses, and a plate
  // no hole reaches is left whole.
  holed(piece, holes, sides=16):
    local slab = slabOf(piece);
    local zs = [p[0] for p in slab.outline];
    local xs = [p[1] for p in slab.outline];
    local round(h) = std.objectHas(h, 'radius');
    local cell(h) =
      if round(h) then { hole: h, z: [h.z - h.radius, h.z + h.radius], x: [h.x - h.radius, h.x + h.radius] }
      else { hole: h, z: h.z, x: h.x };
    local reaches(c) = c.z[1] > std.foldl(std.min, zs, zs[0]) && c.z[0] < std.foldl(std.max, zs, zs[0])
                       && c.x[1] > std.foldl(std.min, xs, xs[0]) && c.x[0] < std.foldl(std.max, xs, xs[0]);
    local cells = std.sort([cell(h) for h in holes if reaches(cell(h))], function(c) c.z[0]);
    // The strips between successive cell edges along x; an end strip's open side is null.
    local edges = [null] + std.set(std.flattenArrays([c.x for c in cells])) + [null];
    local strip(i) =
      local lo = edges[i];
      local hi = edges[i + 1];
      local across = [c for c in cells if lo != null && hi != null && c.x[0] <= lo && c.x[1] >= hi];
      local gaps = [null] + std.flattenArrays([c.z for c in across]) + [null];
      assert std.all([gaps[j] <= gaps[j + 1] for j in std.range(1, std.length(gaps) - 3)]) : piece.id + "'s holes overlap";
      [
        keepAll(slab.outline, (if lo == null then [] else [[[0, -1], -lo]]) + (if hi == null then [] else [[[0, 1], hi]])
                              + (if gaps[2 * j] == null then [] else [[[-1, 0], -gaps[2 * j]]])
                              + (if gaps[2 * j + 1] == null then [] else [[[1, 0], gaps[2 * j + 1]]]))
        for j in std.range(0, std.length(across))
      ];
    // The part of a hole's cell between two rays from its centre, outside the hole's edge between them.
    local sidesOf(h) = std.get(h, 'sides', sides);
    local sector(c, i) =
      local h = c.hole;
      local n = sidesOf(h);
      local at(j) = [std.cos(2 * std.pi * j / n), std.sin(2 * std.pi * j / n)];
      local a = at(i);
      local b = at(i + 1);
      local mid = at(i + 0.5);
      local centre = [h.z, h.x];
      local through(n) = n[0] * centre[0] + n[1] * centre[1];
      keepAll(slab.outline, [
        [[-1, 0], -c.z[0]], [[1, 0], c.z[1]], [[0, -1], -c.x[0]], [[0, 1], c.x[1]],
        [[a[1], -a[0]], through([a[1], -a[0]])],
        [[-b[1], b[0]], through([-b[1], b[0]])],
        [[-mid[0], -mid[1]], through([-mid[0], -mid[1]]) - h.radius * std.cos(std.pi / n)],
      ]);
    local plans = std.flattenArrays([strip(i) for i in std.range(0, std.length(edges) - 2)])
                  + [sector(c, i) for c in cells if round(c.hole) for i in std.range(0, sidesOf(c.hole) - 1)];
    // A cut that keeps all of a piece is left off it, and a piece a cut leaves nothing of is dropped.
    local drawn(n, plan) =
      local corners = [[p[1], y, p[0]] for p in plan for y in slab.y];
      local over(cut) = [dot(cut.normal, q) - cut.offset for q in corners];
      local cuts = [cut for cut in slab.cuts if std.any([v > 1e-9 for v in over(cut)])];
      if std.any([std.all([v >= -1e-9 for v in over(cut)]) for cut in cuts]) then []
      else [yPrism(piece.id + '_' + n, piece.slot, plan, slab.y) + (if cuts == [] then {} else { clip: cuts })];
    if cells == [] then [piece]
    else std.flattenArrays([drawn(n, plans[n]) for n in std.range(0, std.length(plans) - 1) if plans[n] != []]),
  // A hatch: a `lid` `thickness` thick, its origin under the lid's centre, reaching `rear` m back from it, on a hinge
  // at its rear whose pins stand `pinZ` either side of the centre line. The pins stand at the hinge's top rear corner,
  // so the whole lid lies ahead of and below them and never dips under the roof as it swings up `open` degrees. Its
  // `reach` is how far it stands from the lid's axis in plan, at a pin's outer corner or the lid's own `corner` reach,
  // whichever is further. A lid opened past upright leans back beyond that, but only above the pins' axis, `pinHeight`
  // over the roof, so a fitting `reach` off and no taller than `pinHeight` clears it at any facing.
  hingedLid(lid, rear, corner, thickness, open, pinZ):
    local back = -rear - 0.04;
    local top = thickness + 0.03;
    local pins = self.hingePins('hinge_pin', 'z', [back, top, -pinZ], [back, top, pinZ], 'steel');
    local motion = self.motion.hinge(pins, 'up', open);
    {
      pieces: [
        lid,
        box('hinge', 'steel', [back, 0, -pinZ], [-rear + 0.02, top, pinZ]),
        box('handle', 'steel', [rear * 0.3, thickness, -0.06], [rear * 0.3 + 0.03, thickness + 0.03, 0.06]),
      ] + pins,
      motion: motion,
      reach: std.max(corner, std.sqrt(std.pow(back - vehicleGrain, 2) + std.pow(pinZ + vehicleGrain, 2))),
      pinHeight: top,
      pin: [back, top, pinZ],
    },
  // The fixed cheeks of a `hingedLid` laid with its origin at `at`, to be drawn on the part it stands on. Everything of
  // the lid turns about its pins, so without them the open lid hangs in the air. Each is a post beside a pin's outer end,
  // from `at`'s height to the pin's top, in the lattice cell forward of the pin's axis so that its foot keeps inboard of
  // what the lid laps.
  hingeCheeks(lid, at, slot):
    local cell(v) = std.floor(v / vehicleGrain);
    local plane(v) = std.round(v / vehicleGrain);
    local x = cell(at[0] + lid.pin[0]);
    local y = [at[1], (plane(at[1] + lid.pin[1]) + 1) * vehicleGrain];
    [
      local outer = plane(at[2] + side[1] * (lid.pin[2] + vehicleGrain));
      local z = std.sort([outer, outer + side[1]]);
      box('hinge_cheek_' + side[0], slot, [x * vehicleGrain, y[0], z[0] * vehicleGrain], [(x + 1) * vehicleGrain, y[1], z[1] * vehicleGrain])
      for side in [['near', 1], ['far', -1]]
    ],
  // A round hatch, its lid `radius` m across.
  hatch(radius, thickness, open): self.hingedLid(self.hatchLid(radius, thickness), radius, radius, thickness, open, 0.1),
  hatchLid(radius, thickness): turned('lid', 'paint', 'y', disc(radius, 0, thickness)) + { sides: 12 },
  // The hole under a hatch's lid of `lidRadius` centred at (x, z), for `holed`. The lid laps it by two grains all round,
  // so its twelve-sided edge still covers the hole wherever the voxel lattice falls. A game collides with one box round
  // each sector of the plate about the hole, and a sector's box reaches into the hole the further the more of its edge
  // the sector spans, as far as a fifth of the radius across the diagonals of a hole cut in 16. So each sector spans at
  // most a grain of the edge, and its box reaches no deeper than the voxel staircase does; their count is a multiple of
  // four, so the hole is the same about both of its axes.
  hatchHole(x, z, lidRadius):
    local radius = lidRadius - 2 * vehicleGrain;
    { x: x, z: z, radius: radius, sides: 4 * std.ceil(2 * std.pi * radius / (4 * vehicleGrain)) },
  // A rectangular hatch, its lid `length` m along x and `width` m across, hinged along its rear edge with a pin at each
  // end of the hinge, a grain inside the lid's sides, so a wide lid hangs on its whole width.
  panelHatch(length, width, thickness, open):
    local lid = box('lid', 'paint', [-length / 2, 0, -width / 2], [length / 2, thickness, width / 2]);
    self.hingedLid(lid, length / 2, std.sqrt(length * length + width * width) / 2, thickness, open, width / 2 - vehicleGrain),
  // The hole under a `panelHatch`'s lid centred at (x, z), for `holed`. The lid laps it by two grains all round, as a
  // round lid does, so its edge covers the hole wherever the lid's own lattice falls against the plate's.
  panelHatchHole(x, z, length, width):
    local lap = 2 * vehicleGrain;
    { x: [x - length / 2 + lap, x + length / 2 - lap], z: [z - width / 2 + lap, z + width / 2 - lap] },
  // The hole inside a turret ring on the centre line at `x`, for `holed`: as wide as the ring's bore, so the ring stands
  // on the plate round it.
  ringHole(x, inner): { x: x, z: 0, radius: inner },
  // A welded part carries both sides: each near-side piece and its reflection across the centre plane.
  near: near,
  far: far,
  bothSides(pieces): std.map(near, pieces) + std.map(far, pieces),
  // How far a hinged part's face stands off a neighbour it slides across as it swings: enough that the two never
  // touch, and well under a grain, so it opens no empty cell.
  swingGap: 0.001,
  // How far a side-hung door's trailing edge stands off the post behind it, for a door `length` from its pins to that
  // edge whose inner face lies `depth` inside them. Its inner corner swings back across the post as it opens, at most
  // by how much further that corner lies from the pins than the edge's length.
  doorTailGap(length, depth): std.sqrt(length * length + depth * depth) - length + self.swingGap,
  // A lip inside the post behind a side-hung door's trailing edge, over heights `y` and a swing gap inside the face
  // `face` the door closes against, so the gap the door needs to swing clear of the post is not a slot through the body.
  doorJamb(name, rear, y, face): box(name, 'paint', [rear - 0.02, y[0], face - self.jambDepth], [rear + 0.02, y[1], face - self.swingGap]),
  // How far a `doorJamb` reaches in from the face, so whatever stands inside the opening can stop short of it.
  jambDepth: 0.03,
  // The middles along x, back to front, of a ladder frame's `count` crossmembers, each `half` long either side: all
  // but the front one spread from the middle `rear` to the back of the gearbox, `gearboxBack`, so none passes through
  // the gearbox or the engine ahead of it, and the front one closes the rails' ends at `front`, ahead of the engine.
  crossmemberXs(rear, gearboxBack, front, count, half):
    local last = gearboxBack - half;
    assert (last - rear) / (count - 2) >= 2 * half : 'the crossmembers behind the gearbox must not meet';
    [rear + i * (last - rear) / (count - 2) for i in std.range(0, count - 2)] + [front - half],
  // A piece moved by `by`, an [x, y, z] offset, so one part's pieces can be drawn inside another.
  moved(piece, by):
    local shift(profile, a, b) = [[p[0] + by[a], p[1] + by[b]] for p in profile];
    local cut = if std.objectHas(piece, 'clip') then { clip: [c { offset: c.offset + dot(c.normal, by) } for c in piece.clip] } else {};
    (if piece.kind == 'box' then piece { min: add(piece.min, by), max: add(piece.max, by) }
     else if piece.kind == 'turned' then piece { origin: add(piece.origin, by) }
     else
       local along = { x: [0, 1, 2], y: [1, 2, 0], z: [2, 0, 1] }[piece.axis];
       piece { profile: shift(piece.profile, along[1], along[2]), start: piece.start + by[along[0]], end: piece.end + by[along[0]] })
    + cut,
  // A z prism turned `degrees` counter-clockwise about the z axis, so one part's pieces can be laid round a loop.
  rolled(piece, degrees):
    assert piece.kind == 'prism' && piece.axis == 'z' : piece.id + ' is not a z prism, so it cannot roll about z';
    assert !std.objectHas(piece, 'clip') : piece.id + ' is cut by planes, which rolling would leave behind';
    local a = rad(degrees);
    piece { profile: [[p[0] * std.cos(a) - p[1] * std.sin(a), p[0] * std.sin(a) + p[1] * std.cos(a)] for p in piece.profile] },
  // A vehicle whose pressing would be identical to a sibling's fits the sibling's row instead, so a shared part is one
  // row, item and model. A spec's `borrow` maps each such pressing's suffix to the row it fits; `borrows` tells whether a
  // pressing is borrowed, `partId` names the row a fitting takes and `unborrowed` drops the borrowed pressings from a kit's rows.
  borrows(s, suffix): std.objectHas(std.get(s, 'borrow', {}), suffix),
  partId(id, s, suffix): std.get(std.get(s, 'borrow', {}), suffix, id + suffix),
  unborrowed(id, s, rows):
    local borrowed = [id + suffix for suffix in std.objectFields(std.get(s, 'borrow', {}))];
    [row for row in rows if !std.member(borrowed, row.id)],
  // Expose only requested slots that already colour solids; the caller owns the model's declaration, not the kit.
  namedPaintAreas(rows, areas): [
    row { parts: [
      local slots = std.set(std.get(body, 'paintable', []) + [
        area for area in areas
        if std.objectHas(body.finish, area) && std.any([
          std.get(piece, 'slot') == area && !std.objectHas(piece, 'material')
          for piece in std.parseJson(body.params.pieces)
        ])
      ]);
      body + (if std.length(slots) > 0 then { paintable: slots } else {})
      for body in row.parts
    ] }
    for row in rows
  ],
  // A borrowed pressing may differ from the lender's row in its paint, so each fitting of the lender's row carries the
  // paint of the vehicle's own pressing as its finish. `pressings` are the kit's rows before `unborrowed`.
  painted(id, s, pressings, fittings):
    local borrow = std.get(s, 'borrow', {});
    local own = { [row.id]: row.parts[0] for row in pressings };
    local paintOf(suffix) =
      local body = own[id + suffix];
      { [slot]: body.finish[slot] for slot in std.get(body, 'paintable', []) };
    local finish = {
      [borrow[suffix]]: paintOf(suffix)
      for suffix in std.objectFields(borrow)
      if std.objectHas(own, id + suffix) && std.length(paintOf(suffix)) > 0
    };
    [fitting + (if std.objectHas(finish, fitting.part) then { finish: finish[fitting.part] } else {}) for fitting in fittings],
}
