// Row helpers shared by catalogue batches, so each batch file holds only its own rows.
local poses = import 'models/measures/handling.libsonnet';
local params(values) = { [key]: if std.type(values[key]) == 'array' then std.manifestJsonMinified(values[key]) else std.toString(values[key]) for key in std.objectFields(values) };
// One part of a row, met to the others at its `ports`, such as a lamp's reservoir or the lid that comes off a can.
local part(id, family, massKg, dimensions, finish, ports=[]) = { id: id, family: family, massKg: massKg, params: params(dimensions), finish: finish, ports: ports };
local item(id, family, massKg, dimensions, finish) = { id: id, exportMass: 'parts', parts: [part(id, family, massKg, dimensions, finish)], connections: [] };
local axisIndex(axis) = std.find(axis, ['x', 'y', 'z'])[0];
// The axes a prism's profile points lie along, by the prism's own axis (see `prism`).
local profileAxes = { x: ['y', 'z'], y: ['z', 'x'], z: ['x', 'y'] };
// The two axes across `axis`, in x, y, z order: the order a cylinder's `at` lists them in.
local across(axis) = std.filter(function(a) a != axis, ['x', 'y', 'z']);
// Holds when a cylinder along `axis` from `from` to `to` through `at` is well formed. The helpers assert it on the piece
// they return, so a caller that edits the piece afterwards cannot skip it.
local assertCylinder(what, id, axis, from, to, at) =
  assert std.member(['x', 'y', 'z'], axis) : '%s %s: axis %s is not x, y or z' % [what, id, axis];
  assert std.isArray(at) && std.length(at) == 2 && std.all([std.isNumber(v) for v in at]) : '%s %s: `at` is not two numbers' % [what, id];
  assert from != to : '%s %s: it has no length' % [what, id];
  true;
// Where a cylinder along `axis` starts: at `from` along it and `at` across it.
local cylinderOrigin(axis, from, at) = [if a == axis then from else at[std.find(a, across(axis))[0]] for a in ['x', 'y', 'z']];
// A solid cylinder along `axis` from `from` to `to`, its axis through `at`: [y, z] for x, [x, z] for y, [x, y] for z.
local cylinder(id, slot, axis, radius, from, to, at=[0, 0]) = {
  assert assertCylinder('cylinder', id, axis, from, to, at),
  assert radius > 0 : 'cylinder %s: radius %g is not above 0' % [id, radius],
  id: id,
  slot: slot,
  kind: 'turned',
  axis: axis,
  profile: [[0, 0], [0, radius], [to - from, radius], [to - from, 0]],
  origin: cylinderOrigin(axis, from, at),
};
// A hollow cylinder along `axis`, placed as `cylinder` is, with the bore at radius `r0` and the wall out to `r1`. A turned
// ring off its axis must close its outline on its first point, or the hole fills.
local hollowCylinder(id, slot, axis, r0, r1, from, to, at=[0, 0]) = {
  assert assertCylinder('hollow cylinder', id, axis, from, to, at),
  assert r0 >= 0 : 'hollow cylinder %s: inner radius %g is below 0' % [id, r0],
  assert r0 < r1 : 'hollow cylinder %s: inner radius %g is not below outer radius %g' % [id, r0, r1],
  id: id,
  slot: slot,
  kind: 'turned',
  axis: axis,
  profile: [[0, r0], [0, r1], [to - from, r1], [to - from, r0], [0, r0]],
  origin: cylinderOrigin(axis, from, at),
};
local with(values, i, value) = [if j == i then value else values[j] for j in std.range(0, std.length(values) - 1)];
// A convex counterclockwise profile cut to the half-plane `point[c] >= limit` (`<=` with `keep` -1).
local cutProfile(profile, c, limit, keep) =
  local n = std.length(profile);
  local inside(p) = keep * (p[c] - limit) >= 0;
  local crossing(p, q) = local t = (limit - p[c]) / (q[c] - p[c]); [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
  local kept = std.flattenArrays([
    local p = profile[i], q = profile[(i + 1) % n];
    if inside(p) then (if inside(q) then [p] else [p, crossing(p, q)]) else (if inside(q) then [crossing(p, q)] else [])
    for i in std.range(0, n - 1)
  ]);
  local m = std.length(kept);
  // A point on the cut line is its own crossing, which would repeat it.
  [kept[i] for i in std.range(0, m - 1) if std.abs(kept[i][0] - kept[(i + 1) % m][0]) + std.abs(kept[i][1] - kept[(i + 1) % m][1]) > 1e-9];
// The box `lo`..`hi` just holding `points`.
local bounds(points) = { lo: [std.minArray([p[k] for p in points]) for k in [0, 1, 2]], hi: [std.maxArray([p[k] for p in points]) for k in [0, 1, 2]] };
// How far a turned piece reaches along axis `i`, as [from, to].
local turnedExtent(p, i) =
  local o = std.get(p, 'origin', [0, 0, 0])[i];
  if axisIndex(p.axis) == i then [o + std.minArray([q[0] for q in p.profile]), o + std.maxArray([q[0] for q in p.profile])]
  else local r = std.maxArray([q[1] for q in p.profile]); [o - r, o + r];
{
  item: item,
  part: part,
  compound(id, massKg, pieces, finish): item(id, 'compound', massKg, { pieces: pieces }, finish),
  // Mixed into a row, draws every part of it smooth, from its authored mesh rather than voxels, colliding as one hull per
  // solid; see `tools/packages/thing-export/README.md`, "Voxelized export".
  smooth: { parts: [part + { smooth: true } for part in super.parts] },
  // Where two parts meet: `normal` points out of the part and `up` sets the roll. A host port turned off the
  // vertical tips the part fitted to it, so a lid can sit askew without its own pieces turning.
  port(id, gender, pos, normal, up=[1, 0, 0]): { id: id, mount: 'assembly-joint', gender: gender, pos: pos, normal: normal, up: up, required: true },
  box(id, slot, min, max): { id: id, slot: slot, kind: 'box', min: min, max: max },
  turned(id, slot, axis, profile, origin=null): { id: id, slot: slot, kind: 'turned', axis: axis, profile: profile } + (if origin == null then {} else { origin: origin }),
  // The compound check takes counterclockwise outlines only, so a clockwise one is turned round here. On the y axis
  // the outline's points are [z, x], not [x, z]: `g.flat` in garments.libsonnet swaps them for an [x, z] outline.
  prism(id, slot, axis, profile, start, end):
    local n = std.length(profile);
    local area = std.sum([profile[i][0] * profile[(i + 1) % n][1] - profile[(i + 1) % n][0] * profile[i][1] for i in std.range(0, n - 1)]);
    { id: id, slot: slot, kind: 'prism', axis: axis, profile: if area > 0 then profile else std.reverse(profile), start: start, end: end },
  cylinder: cylinder,
  hollowCylinder: hollowCylinder,
  // A moulded block from `min` to `max` that reads shaped rather than cut, for helmet shells and housings: its plan's
  // corners cut by `corner`, its sides sloping in from its foot to its top by `taper`, [either side, front (+z), back
  // (-z)], and its top edges chamfered at 45 degrees by `crown`. It keeps its whole plan at its foot and a flat top, so
  // its bounds stay `min`..`max` and an anchor given as a share of them stays where it was on a plain box.
  taperedBlock(id, slot, min, max, corner, taper, crown):
    local c = [(min[0] + max[0]) / 2, (min[2] + max[2]) / 2], half = [(max[0] - min[0]) / 2, (max[2] - min[2]) / 2];
    local height = max[1] - min[1];
    // Each plan direction [x, z], with how far the foot's outline reaches along it and how far that face slopes in.
    local faces = [
      { u: [1, 0], reach: half[0], inset: taper[0] },
      { u: [-1, 0], reach: half[0], inset: taper[0] },
      { u: [0, 1], reach: half[1], inset: taper[1] },
      { u: [0, -1], reach: half[1], inset: taper[2] },
    ] + [
      { u: [sx / std.sqrt(2), sz / std.sqrt(2)], reach: (half[0] + half[1] - corner) / std.sqrt(2), inset: (taper[0] + taper[if sz > 0 then 1 else 2]) / std.sqrt(2) }
      for sx in [1, -1]
      for sz in [1, -1]
    ];
    local along(f) = f.u[0] * c[0] + f.u[1] * c[1];
    // Keeps dot(normal, p) <= offset: a face meeting the foot at its reach and the top `inset` further in, and a chamfer
    // meeting the top `crown` in from that.
    local slope(f) = { normal: [f.u[0] * height, f.inset, f.u[1] * height], offset: (f.reach + along(f)) * height + f.inset * min[1] };
    local chamfer(f) = { normal: [f.u[0], 1, f.u[1]], offset: f.reach + along(f) - f.inset - crown + max[1] };
    self.prism(id, slot, 'y', [[min[2], min[0]], [min[2], max[0]], [max[2], max[0]], [max[2], min[0]]], min[1], max[1])
    + { clip: [slope(f) for f in faces] + [chamfer(f) for f in faces] },
  // A bar bent along a polyline of points across `axis`, lying from z0 to z1 along it, `w` wide or one width per point
  // for a taper. The points are [x, y] across z, [y, z] across x and [z, x] across y.
  // Prisms must be convex, so each straight run is its own prism; the runs are mitred at every bend so neighbours
  // share their joint face and the bar reads as one piece, not a chain of offset blocks.
  bend(prefix, slot, pts, w, z0, z1, axis='z'):
    local n = std.length(pts);
    local half(i) = (if std.isArray(w) then w[i] else w) / 2;
    local normal(i) =
      local dx = pts[i + 1][0] - pts[i][0], dy = pts[i + 1][1] - pts[i][1], len = std.sqrt(dx * dx + dy * dy);
      [-dy / len, dx / len];
    local offset(i) =
      local a = normal(std.max(0, i - 1)), b = normal(std.min(n - 2, i));
      local sx = a[0] + b[0], sy = a[1] + b[1], sl = std.sqrt(sx * sx + sy * sy);
      local mx = sx / sl, my = sy / sl, k = half(i) / (mx * a[0] + my * a[1]);
      [mx * k, my * k];
    local side(i, s) = local o = offset(i); [pts[i][0] + s * o[0], pts[i][1] + s * o[1]];
    [
      $.prism('%s-%d' % [prefix, i], slot, axis, [side(i, 1), side(i, -1), side(i + 1, -1), side(i + 1, 1)], z0, z1)
      for i in std.range(0, n - 2)
    ],
  // A round pipe or wire of radius `r` (or one radius per point) bent along a polyline at depth `z` along `axis`, its
  // points as `bend` takes them across that axis: two crossed bends whose eight edges sit on the circle, the nearest an
  // extruded bend comes to a round section.
  pipe(prefix, slot, pts, r, z=0, axis='z'):
    local rs = if std.isArray(r) then r else [r for p in pts];
    local depth = std.sum(rs) / std.length(rs);
    local c = std.cos(std.pi / 8), s = std.sin(std.pi / 8);
    $.bend(prefix + '-wide', slot, pts, [2 * c * q for q in rs], z - s * depth, z + s * depth, axis)
    + $.bend(prefix + '-deep', slot, pts, [2 * s * q for q in rs], z - c * depth, z + c * depth, axis),
  // Arithmetic on [x, y, z] points and directions, for the rows that lay pieces askew.
  vec: {
    add(a, b): [a[i] + b[i] for i in [0, 1, 2]],
    sub(a, b): [a[i] - b[i] for i in [0, 1, 2]],
    mul(a, k): [v * k for v in a],
    dot(a, b): std.sum([a[i] * b[i] for i in [0, 1, 2]]),
    cross(a, b): [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
    unit(a): self.mul(a, 1 / std.sqrt(self.dot(a, a))),
  },
  // A convex solid cut from the box `lo`..`hi` by `planes`, each keeping dot(normal, p) <= offset. A prism lies along
  // an axis and cannot turn, so this is how a piece lies askew.
  clipped(id, slot, lo, hi, planes):
    $.prism(id, slot, 'y', [[lo[2], lo[0]], [lo[2], hi[0]], [hi[2], hi[0]], [hi[2], lo[0]]], lo[1], hi[1]) + { clip: planes },
  // A solid lofted along `axis` through `stations`, each { at, section } with its section a convex outline in the
  // axis's profile order (as `prism`'s: [x, y] along z, [y, z] along x, [z, x] along y), for a hull, a fuselage or a
  // nose that tapers and changes shape along its length rather than in steps. Prisms must be convex, so each pair of
  // neighbouring stations makes one piece, the convex hull of the two sections; neighbours share their station's
  // section as a face, so the solid reads as one. A section may be a point or a line, where a hull closes to a stem.
  // Two parallel convex sections' hull has a side face on each edge of either section, through the point of the other
  // reaching furthest past that edge; an edge of each facing the same way makes one face, kept once.
  loft(prefix, slot, stations, axis='z'):
    local v = $.vec, eps = 1e-9, count = std.length(stations);
    local name(i) = 'loft %s: station %d' % [prefix, i];
    assert count >= 2 : 'loft %s needs at least two stations' % prefix;
    local cross2(o, a, b) = (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    // Each section counterclockwise, whichever way it was given.
    local outline(i) =
      local s = stations[i].section, n = std.length(s);
      assert n >= 1 : '%s has an empty section' % name(i);
      local area = std.sum([cross2([0, 0], s[j], s[(j + 1) % n]) for j in std.range(0, n - 1)]);
      local ccw = if area < 0 then std.reverse(s) else s;
      assert n < 2 || std.all([std.abs(s[j][0] - s[(j + 1) % n][0]) + std.abs(s[j][1] - s[(j + 1) % n][1]) > eps for j in std.range(0, n - 1)]) : '%s repeats a point' % name(i);
      assert n < 3 || std.all([cross2(ccw[j], ccw[(j + 1) % n], ccw[(j + 2) % n]) >= -eps for j in std.range(0, n - 1)]) : '%s has a section that is not convex' % name(i);
      ccw;
    local outlines = [outline(i) for i in std.range(0, count - 1)];
    // Each station's outline in the piece's own frame: [u, v] across the axis and w along it.
    local local3(i) = [[p[0], p[1], stations[i].at] for p in outlines[i]];
    // A point or direction [u, v, w] in the row's [x, y, z].
    local uvw = profileAxes[axis] + [axis];
    local world(p) = [p[std.find(c, uvw)[0]] for c in ['x', 'y', 'z']];
    // Each edge of a section with its outward direction across the axis, a line's both ways and a point's none.
    local edges(ps) =
      local n = std.length(ps);
      if n < 2 then [] else [
        local a = ps[j], b = ps[(j + 1) % n], d = [b[0] - a[0], b[1] - a[1]], l = std.sqrt(d[0] * d[0] + d[1] * d[1]);
        { a: a, b: b, out: [d[1] / l, -d[0] / l] }
        for j in std.range(0, n - 1)
      ];
    // The point of `ps` reaching furthest along the direction `out`.
    local support(ps, out) = std.foldl(function(best, p) if p[0] * out[0] + p[1] * out[1] > best[0] * out[0] + best[1] * out[1] + eps then p else best, ps, ps[0]);
    // The outward plane through edge `e` and point `q`; its across part leans the way the edge faces.
    local face(e, q) =
      local n = v.cross(v.sub(e.b, e.a), v.sub(q, e.a));
      local u = v.unit(if n[0] * e.out[0] + n[1] * e.out[1] < 0 then v.mul(n, -1) else n);
      { normal: world(u), offset: v.dot(u, e.a) };
    local piece(i) =
      assert stations[i + 1].at > stations[i].at : '%s does not lie past station %d' % [name(i + 1), i];
      local a = local3(i), b = local3(i + 1), ea = edges(a), eb = edges(b);
      local facing(e, f) = e.out[0] * f.out[0] + e.out[1] * f.out[1] > 1 - eps;
      local planes = [face(e, support(b, e.out)) for e in ea]
                     + [face(e, support(a, e.out)) for e in eb if !std.any([facing(e, f) for f in ea])];
      local all = [world(p) for p in a + b];
      $.clipped('%s-%d' % [prefix, i], slot, [std.minArray([p[k] for p in all]) for k in [0, 1, 2]], [std.maxArray([p[k] for p in all]) for k in [0, 1, 2]], planes);
    [piece(i) for i in std.range(0, count - 2)],
  // A convex solid wrapped round `points`, for a soft rounded body no primitive describes, such as a filled sack: the
  // points' bounds cut by a plane touching the outermost point along each of `rings` x `segments` directions, the
  // bounds' own faces serving the poles and the axes. The directions are spread evenly over the points' bounds rather
  // than over a sphere, so a flat body is faceted as finely along its long sides as over its crown.
  hull(id, slot, points, rings=8, segments=16):
    local v = $.vec;
    assert std.length(points) >= 4 && std.all([std.isArray(p) && std.length(p) == 3 && std.all([std.isNumber(c) for c in p]) for p in points]) : 'hull %s: points must be at least four [x, y, z]' % id;
    assert std.isNumber(rings) && rings == std.floor(rings) && rings >= 2 : 'hull %s: rings must be a whole number of at least 2' % id;
    assert std.isNumber(segments) && segments == std.floor(segments) && segments >= 3 : 'hull %s: segments must be a whole number of at least 3' % id;
    local box = bounds(points), lo = box.lo, hi = box.hi;
    assert std.all([hi[k] > lo[k] for k in [0, 1, 2]]) : 'hull %s: its points lie in a plane' % id;
    // The bounds' own faces already stand where the axis directions would, so those directions are left out.
    local onAxis(j, k) = 2 * j == rings && 4 * k % segments == 0;
    local directions = [
      local lat = std.pi * (j / rings - 0.5), lon = 2 * std.pi * k / segments;
      [std.cos(lat) * std.cos(lon), std.sin(lat), std.cos(lat) * std.sin(lon)]
      for j in std.range(1, rings - 1)
      for k in std.range(0, segments - 1)
      if !onAxis(j, k)
    ];
    // Scaled by the bounds' half extents, the normal an ellipsoid has at each direction.
    local normals = [v.unit([d[k] * 2 / (hi[k] - lo[k]) for k in [0, 1, 2]]) for d in directions];
    $.clipped(id, slot, lo, hi, [{ normal: n, offset: std.maxArray([v.dot(n, p) for p in points]) } for n in normals]),
  // A straight bar of rectangular section from `p` to `q` at any slant. Only `normal`'s part across the bar counts: the
  // thickness lies along that part and the width across both it and the bar, so `normal` must not lie along the bar.
  slantBar(id, slot, p, q, width, thickness, normal):
    local v = $.vec;
    local d = v.sub(q, p), length = std.sqrt(v.dot(d, d));
    local along = v.unit(d), across = v.cross(along, normal);
    assert v.dot(across, across) > 1e-12 * v.dot(normal, normal) : 'slant bar %s: its normal lies along it' % id;
    local side = v.unit(across), up = v.cross(side, along);
    local centre = v.mul(v.add(p, q), 0.5);
    local faces = [[along, length / 2], [side, width / 2], [up, thickness / 2]];
    local corners = [
      v.add(centre, v.add(v.mul(along, a * length / 2), v.add(v.mul(side, b * width / 2), v.mul(up, c * thickness / 2))))
      for a in [1, -1]
      for b in [1, -1]
      for c in [1, -1]
    ];
    local box = bounds(corners);
    $.clipped(id, slot, box.lo, box.hi, [
      local n = v.mul(f[0], s);
      { normal: n, offset: v.dot(n, centre) + f[1] }
      for f in faces
      for s in [1, -1]
    ]),
  // A bar of rectangular section bent along [x, y, z] points, one slanted bar per run. Each run's width lies in the
  // plane of it and its neighbours, so the width follows the curve, and runs overrun each inner joint by half the width
  // so the joints close; the chain's two ends stop at their points, to seat inside what they meet. Where the chain runs
  // straight its plane is any one holding the run.
  bentBar(prefix, slot, points, width, thickness):
    local v = $.vec, n = std.length(points);
    [
      local a = points[std.max(i - 1, 0)], b = points[i], c = points[i + 1], e = points[std.min(i + 2, n - 1)];
      local d = v.unit(v.sub(c, b));
      local plane = v.cross(d, v.sub(if i + 2 < n then e else c, a));
      local straight = v.cross(d, if std.abs(d[2]) < 0.9 then [0, 0, 1] else [0, 1, 0]);
      local overrun = v.mul(d, width / 2);
      $.slantBar('%s-%d' % [prefix, i], slot,
                 if i > 0 then v.sub(b, overrun) else b,
                 if i + 2 < n then v.add(c, overrun) else c,
                 width, thickness, if v.dot(plane, plane) > 1e-12 then plane else straight)
      for i in std.range(0, n - 2)
    ],
  // A round tube of radius `r` (or one radius per point, for a taper) swept along an open chain of [x, y, z] points,
  // one clipped prism of `sides` faces per run; a closed loop is not supported. A turned piece lies only along an axis,
  // so this is how a round section follows a curve off the axes, such as an inflatable boat's collar sweeping up into
  // its bow. Each joint is mitred on the plane that halves its bend, so neighbours share their joint face; a chain's two
  // ends are cut square. The first run's faces are laid from its level side, so with an even `sides` a flat face lies
  // on top and under it; each later run carries the faces of the one before through the bend, so they line up across
  // every joint. A taper leaves a small step at a sharp bend's mitre, where its two runs lean in by different slopes.
  sweptTube(prefix, slot, points, r, sides=12):
    local v = $.vec, n = std.length(points);
    assert n >= 2 : 'swept tube %s: needs at least two points' % prefix;
    local rs = if std.isArray(r) then r else [r for p in points];
    assert std.length(rs) == n : 'swept tube %s: has %d radii for %d points' % [prefix, std.length(rs), n];
    local runs = std.range(0, n - 2);
    local lengths = [std.sqrt(v.dot(v.sub(points[i + 1], points[i]), v.sub(points[i + 1], points[i]))) for i in runs];
    assert std.all([lengths[i] > 1e-6 for i in runs]) : 'swept tube %s: repeats a point' % prefix;
    local dirs = [v.mul(v.sub(points[i + 1], points[i]), 1 / lengths[i]) for i in runs];
    // The cosine of the bend at point i, 1 at the chain's two ends.
    local bend(i) = if i == 0 || i == n - 1 then 1 else v.dot(dirs[i - 1], dirs[i]);
    // The sharpest bend whose mitre stays inside the box a run cuts its faces from: tan(70 degrees) < 3.
    local sharpest = std.cos(140 * std.pi / 180);
    assert std.all([bend(i) > sharpest for i in std.range(1, n - 2)]) : 'swept tube %s: bends past 140 degrees' % prefix;
    // How far past point i, along a run, its mitre leans out at the tube's skin per unit of radius: tan(bend / 2).
    local lean(i) = std.sqrt((1 - bend(i)) / (1 + bend(i)));
    local thickest(i) = std.max(rs[i], rs[i + 1]);
    local cramped = [i for i in runs if lengths[i] < thickest(i) * (lean(i) + lean(i + 1))];
    assert cramped == [] : 'swept tube %s: run %d is too short for the mitres at its two ends' % [prefix, cramped[0]];
    // The plane a run ends on at point i, by the runs either side of it.
    local mitre(i) = v.unit(v.add(dirs[std.max(i - 1, 0)], dirs[std.min(i, n - 2)]));
    // Turns `x` by the least rotation taking unit `from` onto unit `to`, which the bend limit keeps from reversing.
    local carry(x, from, to) =
      local axis = v.cross(from, to);
      v.add(v.add(v.mul(x, v.dot(from, to)), v.cross(axis, x)), v.mul(axis, v.dot(axis, x) / (1 + v.dot(from, to))));
    local first = v.unit(v.cross(dirs[0], if std.abs(dirs[0][1]) < 0.9 then [0, 1, 0] else [1, 0, 0]));
    // Each run's side, the direction its faces are laid from.
    local across = std.foldl(function(acc, i) acc + [v.unit(carry(acc[i - 1], dirs[i - 1], dirs[i]))], std.range(1, n - 2), [first]);
    [
      local a = points[i], b = points[i + 1], d = dirs[i];
      local side = across[i], up = v.cross(side, d);
      // A face's plane leans in along the run by the taper, so it meets the radius at both ends.
      local taper = (rs[i + 1] - rs[i]) / lengths[i];
      // The box the faces cut, with room for a mitre leaning past the run's ends on the sharpest bend allowed.
      local reach = thickest(i) * 3;
      local faces = [
        local angle = 2 * std.pi * k / sides;
        local out = v.add(v.mul(up, std.cos(angle)), v.mul(side, std.sin(angle)));
        local normal = v.sub(out, v.mul(d, taper));
        { normal: normal, offset: v.dot(normal, a) + rs[i] }
        for k in std.range(0, sides - 1)
      ];
      local start = mitre(i), end = mitre(i + 1);
      $.clipped('%s-%d' % [prefix, i], slot,
                [std.min(a[k], b[k]) - reach for k in [0, 1, 2]], [std.max(a[k], b[k]) + reach for k in [0, 1, 2]],
                faces + [
                  { normal: v.mul(start, -1), offset: -v.dot(start, a) },
                  { normal: end, offset: v.dot(end, b) },
                ])
      for i in runs
    ],
  // A syringe lying along x with its needle cap at +x, for a vaccine, an oil dose or a drawn injection. `dose` is the
  // filled share of the barrel. Slots: barrel, dose, stopper, plunger, hub, cap.
  syringe(length, radius, dose=0.8, capLength=null):
    local half = length / 2, y = radius * 1.5, stopper = std.max(0.003, length * 0.06), cap = if capLength == null then length * 0.6 else capLength;
    [
      cylinder('barrel', 'barrel', 'x', radius, -half, half, [y, 0]),
      cylinder('dose', 'dose', 'x', radius * 0.85, -half + stopper, -half + stopper + dose * (length - stopper), [y, 0]),
      cylinder('stopper', 'stopper', 'x', radius * 0.95, -half, -half + stopper, [y, 0]),
      { id: 'flange', slot: 'barrel', kind: 'box', min: [-half - 0.002, y - radius * 0.4, -radius * 2.4], max: [-half, y + radius * 0.4, radius * 2.4] },
      cylinder('rod', 'plunger', 'x', radius * 0.5, -half - length * 0.6, -half - 0.002, [y, 0]),
      cylinder('thumb', 'plunger', 'x', radius * 1.4, -half - length * 0.6 - 0.003, -half - length * 0.6, [y, 0]),
      cylinder('hub', 'hub', 'x', radius * 0.6, half, half + 0.006, [y, 0]),
      { id: 'cap', slot: 'cap', kind: 'turned', axis: 'x', profile: [[0, 0], [0, radius * 0.6], [cap, radius * 0.5], [cap, 0]], origin: [half + 0.006, y, 0] },
    ],
  // A low domed tablet, slot tablet, for `blister`.
  tablet(radius): function(id, x, z, y0) [
    { id: id, slot: 'tablet', kind: 'turned', axis: 'y', profile: [[0, 0], [0, radius], [0.0015, radius], [0.003, radius * 0.7], [0.003, 0]], origin: [x, y0, z] },
  ],
  // A two-tone capsule lying along z, slots capsule-a and capsule-b, for `blister`.
  capsule(length, radius): function(id, x, z, y0) [
    { id: id + '-a', slot: 'capsule-a', kind: 'turned', axis: 'z', profile: [[0, 0], [0, radius * 0.6], [radius * 0.5, radius], [length / 2, radius], [length / 2, 0]], origin: [x, y0 + radius, z - length / 2] },
    { id: id + '-b', slot: 'capsule-b', kind: 'turned', axis: 'z', profile: [[0, 0], [0, radius], [length / 2 - radius * 0.5, radius], [length / 2, radius * 0.6], [length / 2, 0]], origin: [x, y0 + radius, z] },
  ],
  // A blister card lying flat, `length` along x, with a printed band at -x and `columns` by `rows` pills
  // from `h.tablet` or `h.capsule`. Slots: foil, print, and the pill's own.
  blister(length, width, columns, rows, pill):
    local band = length * 0.12, x0 = -length / 2 + band, dx = (length - band) / columns, dz = width / rows;
    [
      { id: 'card', slot: 'foil', kind: 'box', min: [-length / 2, 0, -width / 2], max: [length / 2, 0.002, width / 2] },
      { id: 'print', slot: 'print', kind: 'box', min: [-length / 2, 0.002, -width / 2], max: [x0, 0.0025, width / 2] },
    ] + std.flattenArrays([
      pill('pill-%d-%d' % [i, j], x0 + dx * (i + 0.5), -width / 2 + dz * (j + 0.5), 0.002)
      for i in std.range(0, columns - 1)
      for j in std.range(0, rows - 1)
    ]),
  // A sealed flat sachet lying along x with crimped ends. Slots: pouch, crimp.
  sachet(length, width, thickness): [
    { id: 'pouch', slot: 'pouch', kind: 'box', min: [-length / 2 + 0.005, 0, -width / 2], max: [length / 2 - 0.005, thickness, width / 2] },
    { id: 'crimp-a', slot: 'crimp', kind: 'box', min: [-length / 2, thickness * 0.35, -width / 2], max: [-length / 2 + 0.005, thickness * 0.65, width / 2] },
    { id: 'crimp-b', slot: 'crimp', kind: 'box', min: [length / 2 - 0.005, thickness * 0.35, -width / 2], max: [length / 2, thickness * 0.65, width / 2] },
  ],
  // A garment folded flat on a shelf, `width` along x and `depth` along z, with `folds` stacked layers whose
  // front edges roll over, so a shirt, jumper or trousers reads as folded cloth. Slot: cloth.
  // Hex-packed centres for a bundle of rods of radius `r` along x: rows of the given counts, the bottom row on the floor.
  hexPack(r, rows): std.flattenArrays([
    [{ y: r + i * 2 * r * 0.866, z: (j - (rows[i] - 1) / 2) * 2 * r } for j in std.range(0, rows[i] - 1)]
    for i in std.range(0, std.length(rows) - 1)
  ]),
  // A closed pouch standing on y, `w` along x, `d` deep with its front on +z, under a flap that wraps the top and
  // comes `flap` down the front, with `back` vertical straps behind for a belt or vest. Slots: body, flap, strap.
  pouch(w, ht, d, flap, back=2, t=0.003): [
    $.box('body', 'body', [-w / 2, 0, -d / 2], [w / 2, ht, d / 2]),
    $.box('flap-top', 'flap', [-w / 2 - t, ht, -d / 2], [w / 2 + t, ht + t, d / 2 + t]),
    $.box('flap-front', 'flap', [-w / 2 - t, ht - flap, d / 2], [w / 2 + t, ht, d / 2 + t]),
  ] + [
    $.box('back-strap-%d' % i, 'strap', [x - 0.0125, ht * 0.15, -d / 2 - 0.004], [x + 0.0125, ht * 0.95, -d / 2])
    for i in std.range(0, back - 1)
    for x in [if back == 1 then 0 else -w * 0.25 + i * w * 0.5 / (back - 1)]
  ],
  // A press stud at (x, y) standing `t` proud of a front face at `z`.
  stud(id, slot, x, y, z, r=0.007, t=0.004): $.turned(id, slot, 'z', [[0, 0], [0, r], [t * 0.5, r], [t, r * 0.6], [t, 0]], [x, y, z]),
  // Rows of webbing 25 mm tall from `x0` to `x1` at heights `ys` across a face at `z`, for attaching pouches.
  webbing(prefix, slot, x0, x1, ys, z, t=0.003): [
    $.box('%s-%d' % [prefix, i], slot, [x0, ys[i], z], [x1, ys[i] + 0.025, z + t])
    for i in std.range(0, std.length(ys) - 1)
  ],
  foldedGarment(width, depth, height, folds=3):
    local t = height / folds, r = t / 2;
    std.flattenArrays([
      local inset = (i % 2) * std.min(0.006, width * 0.03);
      [
        { id: 'fold-%d' % i, slot: 'cloth', kind: 'box', min: [-width / 2 + inset, i * t, -depth / 2 + r], max: [width / 2 - inset, (i + 1) * t, depth / 2] },
        cylinder('edge-%d' % i, 'cloth', 'x', r, -width / 2 + inset, width / 2 - inset, [i * t + r, -depth / 2 + r]),
      ]
      for i in std.range(0, folds - 1)
    ]),
  // A steel or plastic drum standing on y with rolled chimes. `hoops` rolling hoops ring the body; a closed
  // head carries two bungs in its top, an open head a bolted clamp ring. Slots: body, chime, and bung or clamp.
  drum(radius, height, hoops=2, closedHead=true):
    local chime = std.min(0.012, radius * 0.05), lip = 0.02;
    [
      { id: 'body', slot: 'body', kind: 'turned', axis: 'y', profile: [[0, 0], [0, radius - chime], [chime, radius], [height - chime, radius], [height, radius - chime], [height, 0]] },
      hollowCylinder('chime-top', 'chime', 'y', radius * 0.92, radius + 0.004, height - lip, height),
      hollowCylinder('chime-foot', 'chime', 'y', radius * 0.92, radius + 0.004, 0, lip * 0.7),
    ] + [
      local from = height * i / (hoops + 1) - 0.01;
      cylinder('hoop-%d' % i, 'body', 'y', radius + 0.01, from, from + 0.02)
      for i in std.range(1, hoops)
    ] + (
      if closedHead then [
        cylinder('bung-large', 'bung', 'y', radius * 0.12, height - 0.01, height + 0.02, [radius * 0.6, 0]),
        cylinder('bung-small', 'bung', 'y', radius * 0.085, height - 0.01, height + 0.02, [-radius * 0.6, 0]),
      ] else [
        hollowCylinder('clamp', 'clamp', 'y', radius * 0.95, radius + 0.012, height - 0.03, height),
        { id: 'clamp-bolt', slot: 'clamp', kind: 'box', min: [radius, height - 0.035, -0.03], max: [radius + 0.04, height + 0.005, 0.03] },
      ]
    ),
  // The part of an [x, z] outline on one side of x = a, without repeated points.
  clipX(poly, a, above):
    local n = std.length(poly);
    local ins(p) = if above then p[0] >= a - 1e-9 else p[0] <= a + 1e-9;
    local raw = std.flattenArrays([
      local p = poly[i];
      local q = poly[(i + 1) % n];
      (if ins(p) then [p] else [])
      + (if ins(p) != ins(q) then [[a, p[1] + (q[1] - p[1]) * (a - p[0]) / (q[0] - p[0])]] else [])
      for i in std.range(0, n - 1)
    ]);
    local m = std.length(raw);
    [raw[i] for i in std.range(0, m - 1) if m > 0 && (std.abs(raw[i][0] - raw[(i + 1) % m][0]) > 1e-6 || std.abs(raw[i][1] - raw[(i + 1) % m][1]) > 1e-6)],
  local halfWidth(poly) = std.max(-std.foldl(function(a, p) std.min(a, p[0]), poly, 1e9), std.foldl(function(a, p) std.max(a, p[0]), poly, -1e9)),
  // A plate lying convex side up and curved across x with radius `r`: its [x, z] outline, centred on its middle, is
  // cut into `n` strips so the edges rest at y0 and the middle stands proud. Prisms must be convex, so a curved shell
  // is built from strips. A layer laid on a wider plate passes that plate's half-width as `curveHalf`.
  curvedPlate(prefix, slot, outline, y0, thick, r, n, cx=0, cz=0, curveHalf=null):
    local x0 = std.foldl(function(a, p) std.min(a, p[0]), outline, 1e9);
    local x1 = std.foldl(function(a, p) std.max(a, p[0]), outline, -1e9);
    local half = if curveHalf == null then halfWidth(outline) else curveHalf;
    local w = (x1 - x0) / n;
    [
      local xa = x0 + i * w;
      local band = $.clipX($.clipX(outline, xa, true), xa + w, false);
      local mid = xa + w / 2;
      local s = (half * half - mid * mid) / (2 * r);
      $.prism('%s-%d' % [prefix, i], slot, 'y', [[p[1] + cz, p[0] + cx] for p in band], y0 + s, y0 + s + thick)
      for i in std.range(0, n - 1)
    ],
  // Height of a curvedPlate's top face at local x.
  curvedTopAt(outline, y0, thick, r, x): local half = halfWidth(outline); y0 + thick + (half * half - x * x) / (2 * r),
  // A strip `w` wide lying on a curvedPlate's face from [xa, za] to [xb, zb]: cracks, labels, straps and seams.
  onCurvedFace(id, slot, outline, y0, thick, r, a, b, w=0.004, cx=0, cz=0):
    local dx = b[0] - a[0];
    local dz = b[1] - a[1];
    local len = std.sqrt(dx * dx + dz * dz);
    local nx = -dz / len * w / 2;
    local nz = dx / len * w / 2;
    local y = $.curvedTopAt(outline, y0, thick, r, (a[0] + b[0]) / 2);
    $.prism(id, slot, 'y', [[a[1] + nz + cz, a[0] + nx + cx], [b[1] + nz + cz, b[0] + nx + cx], [b[1] - nz + cz, b[0] - nx + cx], [a[1] - nz + cz, a[0] - nx + cx]], y - 0.003, y + 0.002),
  // A flat crescent between radii r0 and r1 over [a0, a1] degrees (0 points to +z), lying on y from y0 to y1, built
  // from `steps` convex quads because prisms must be convex. For collars, neck cut-outs and arcs. Another `axis` stands
  // the crescent across it instead, each name here moving on with the axes in their order: about x, 0 points to +y, the
  // angle turns toward +z, and cz and cx centre it along y and z.
  crescent(prefix, slot, r0, r1, a0, a1, steps, y0, y1, cx=0, cz=0, axis='y'):
    local ang(i) = (a0 + (a1 - a0) * i / steps) * std.pi / 180;
    local pt(r, i) = [r * std.sin(ang(i)) + cx, r * std.cos(ang(i)) + cz];
    [
      $.prism('%s-%d' % [prefix, i], slot, axis, [[q[1], q[0]] for q in [pt(r1, i), pt(r1, i + 1), pt(r0, i + 1), pt(r0, i)]], y0, y1)
      for i in std.range(0, steps - 1)
    ],
  // Webbing rows 25 mm wide lying on a flat, upward face at height y, along x from x0 to x1, at each z in zs; for gear
  // laid flat, outside up. `webbing` draws them on an upright face instead.
  webbingFlat(prefix, slot, x0, x1, zs, y, t=0.003): [
    $.box('%s-%d' % [prefix, i], slot, [x0, y, zs[i]], [x1, y + t, zs[i] + 0.025])
    for i in std.range(0, std.length(zs) - 1)
  ],
  // A strap `w` wide and `t` thick lying flat on y as a closed loop: two straight runs `length` long along x joined by
  // half-round ends of centre radius `r`, centred on [cx, cz]. For bandoliers, slings and belts laid out.
  strapLoop(prefix, slot, length, r, w, t, y=0, cx=0, cz=0, steps=8):
    [
      $.box(prefix + '-near', slot, [cx - length / 2, y, cz + r - w / 2], [cx + length / 2, y + t, cz + r + w / 2]),
      $.box(prefix + '-far', slot, [cx - length / 2, y, cz - r - w / 2], [cx + length / 2, y + t, cz - r + w / 2]),
    ]
    + $.crescent(prefix + '-right', slot, r - w / 2, r + w / 2, 0, 180, steps, y, y + t, cx + length / 2, cz)
    + $.crescent(prefix + '-left', slot, r - w / 2, r + w / 2, 180, 360, steps, y, y + t, cx - length / 2, cz),
  // A domed shell `t` thick: a spherical cap `a` in rim radius and `h` high, turned about `axis` with its rim at
  // `origin` and its crown along the positive axis. For knee and elbow cups, helmet crowns and bowls.
  dome(id, slot, a, h, t, axis='y', origin=null, steps=8):
    local R = (a * a + h * h) / (2 * h);
    local c = h - R;
    local rAt(rad, y) = std.sqrt(std.max(0, rad * rad - (y - c) * (y - c)));
    local outer = [[h * i / steps, rAt(R, h * i / steps)] for i in std.range(0, steps)];
    local inner = [[(h - t) * (steps - i) / steps, rAt(R - t, (h - t) * (steps - i) / steps)] for i in std.range(0, steps)];
    $.turned(id, slot, axis, outer + inner + [outer[0]], origin),
  // A ball of radius `r` turned about y, its centre at [x, y, z]; `squash` scales its height. For pebbles, knobs,
  // lobes and balls.
  ball(id, slot, r, x, y, z, squash=1, steps=8):
    local pts = [
      local a = std.pi * i / steps;
      [r * squash * (1 - std.cos(a)), r * std.sin(a)]
      for i in std.range(0, steps)
    ];
    $.turned(id, slot, 'y', [[0, 0]] + pts[1:std.length(pts) - 1] + [[2 * r * squash, 0]], [x, y - r * squash, z]),
  // The same pieces moved by `by`, so pieces authored in one frame can be handed over in another. A clip plane moves
  // with its piece, so it keeps cutting the same corner.
  moved(pieces, by): [
    local along(axis) = by[axisIndex(axis)];
    p + (
      if p.kind == 'box' then { min: [p.min[i] + by[i] for i in [0, 1, 2]], max: [p.max[i] + by[i] for i in [0, 1, 2]] }
      else if p.kind == 'prism' then (
        local uv = profileAxes[p.axis];
        { profile: [[q[0] + along(uv[0]), q[1] + along(uv[1])] for q in p.profile], start: p.start + along(p.axis), end: p.end + along(p.axis) }
      )
      else { origin: local o = std.get(p, 'origin', [0, 0, 0]); [o[i] + by[i] for i in [0, 1, 2]] }
    ) + (if std.objectHas(p, 'clip') then { clip: [c { offset: c.offset + std.sum([c.normal[i] * by[i] for i in [0, 1, 2]]) } for c in p.clip] } else {})
    for p in pieces
  ],
  // The same pieces raised `dy` along y, so a shell authored on a body frame stands on the floor as its ground model.
  lifted(pieces, dy): self.moved(pieces, [0, dy, 0]),
  // The pieces cut to the side of the plane `axis = at` that `keep` names (1 keeps above, -1 below), dropping any left
  // empty, so one shell can be shared out among the parts of a body that bends where the shell does not. A turned piece
  // is not sliced, since its profile is not a section, so one the plane crosses is refused unless the caller hands such
  // pieces whole: given `whole`, it goes to the side of the plane holding its middle.
  cut(pieces, axis, at, keep, whole=false): std.flattenArrays([
    local i = axisIndex(axis);
    local clamp(lo, hi) = if keep > 0 then [std.max(lo, at), hi] else [lo, std.min(hi, at)];
    if p.kind == 'box' then (
      local r = clamp(p.min[i], p.max[i]);
      if r[1] > r[0] then [p { min: with(p.min, i, r[0]), max: with(p.max, i, r[1]) }] else []
    ) else if p.kind == 'turned' then (
      local extent = turnedExtent(p, i);
      // How far it reaches past the plane into the side kept and into the other.
      local kept = if keep > 0 then extent[1] - at else at - extent[0];
      local dropped = if keep > 0 then at - extent[0] else extent[1] - at;
      if dropped <= 0 then [p]
      else if kept <= 0 then []
      else (
        assert whole : '%s straddles the cut at %s = %g' % [p.id, axis, at];
        local middle = (extent[0] + extent[1]) / 2;
        if (if keep > 0 then middle >= at else middle < at) then [p] else []
      )
    ) else if p.axis == axis then (
      local r = clamp(p.start, p.end);
      if r[1] > r[0] then [p { start: r[0], end: r[1] }] else []
    ) else (
      local profile = cutProfile(p.profile, std.find(axis, profileAxes[p.axis])[0], at, keep);
      if std.length(profile) >= 3 then [p { profile: profile }] else []
    )
    for p in pieces
  ]),
  // The same pieces made k times larger about the origin, for oversized cuts of a model.
  scaled(pieces, k): [
    p + (
      if p.kind == 'box' then { min: [v * k for v in p.min], max: [v * k for v in p.max] }
      else if p.kind == 'prism' then { profile: [[v * k for v in q] for q in p.profile], start: p.start * k, end: p.end * k }
      else { profile: [[v * k for v in q] for q in p.profile] } + (if std.objectHas(p, 'origin') then { origin: [v * k for v in p.origin] } else {})
    ) + (if std.objectHas(p, 'clip') then { clip: [c { offset: c.offset * k } for c in p.clip] } else {})
    for p in pieces
  ],
  // curvedPlate with each strip filled down to the height of its outer edge, so neighbouring strips meet without a
  // see-through step and the shell reads as one curved sheet. Tops match curvedTopAt.
  smoothPlate(prefix, slot, outline, y0, thick, r, n, cx=0, cz=0):
    local x0 = std.foldl(function(a, p) std.min(a, p[0]), outline, 1e9);
    local x1 = std.foldl(function(a, p) std.max(a, p[0]), outline, -1e9);
    local half = std.max(-x0, x1), w = (x1 - x0) / n;
    local lift(x) = (half * half - x * x) / (2 * r);
    [
      local xa = x0 + i * w;
      local band = $.clipX($.clipX(outline, xa, true), xa + w, false);
      local outer = if std.abs(xa) > std.abs(xa + w) then xa else xa + w;
      $.prism('%s-%d' % [prefix, i], slot, 'y', [[p[1] + cz, p[0] + cx] for p in band], y0 + lift(outer), y0 + lift(xa + w / 2) + thick)
      for i in std.range(0, n - 1)
    ],
  // A strip `w` wide lying across a curved plate at local z, `half` either side of its middle, piece by piece so it
  // follows the curve; each piece stands on the higher of its two ends so the shell never covers it. Rims, edges and
  // straps across smoothPlate or curvedPlate shells.
  plateBand(prefix, slot, outline, y0, t, r, cx, cz, z, half, w, n=6): [
    local xa = -half + 2 * half * i / n, xb = -half + 2 * half * (i + 1) / n;
    local top = $.curvedTopAt(outline, y0, t, r, if xa < 0 && xb > 0 then 0 else std.min(std.abs(xa), std.abs(xb)));
    $.box('%s-%d' % [prefix, i], slot, [cx + xa, top - 0.004, cz + z - w / 2], [cx + xb, top + 0.002, cz + z + w / 2])
    for i in std.range(0, n - 1)
  ],
  // A rim `w` wide round the edge of a smoothPlate or curvedPlate shell with the same convex [x, z] outline, wrapping
  // its edge from underneath and standing `proud` above its face: shield and lid edging, binding and trim. Each edge is
  // cut into runs no more than `step` across x, so the rim follows the curve, and each run reaches from the lowest to
  // the highest height its shell takes under it, so the shell never shows through.
  plateRim(prefix, slot, outline, y0, t, r, w, proud, cx=0, cz=0, step=0.03):
    local n = std.length(outline), half = halfWidth(outline);
    local lift(x) = (half * half - x * x) / (2 * r);
    local area = std.sum([outline[i][0] * outline[(i + 1) % n][1] - outline[(i + 1) % n][0] * outline[i][1] for i in std.range(0, n - 1)]);
    local inward(i) =
      local p = outline[i], q = outline[(i + 1) % n];
      local dx = q[0] - p[0], dz = q[1] - p[1], len = std.sqrt(dx * dx + dz * dz), s = std.sign(area);
      [-s * dz / len, s * dx / len];
    // The outline inset by w: each corner mitred where its two inset edges meet.
    local inner(i) =
      local a = inward((i + n - 1) % n), b = inward(i), k = w / (1 + a[0] * b[0] + a[1] * b[1]);
      [outline[i][0] + k * (a[0] + b[0]), outline[i][1] + k * (a[1] + b[1])];
    local at(p, q, f) = [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f];
    std.flattenArrays([
      local p = outline[i], q = outline[(i + 1) % n], pi = inner(i), qi = inner((i + 1) % n);
      local runs = std.max(1, std.ceil(std.abs(q[0] - p[0]) / step));
      [
        local quad = [at(p, q, j / runs), at(p, q, (j + 1) / runs), at(pi, qi, (j + 1) / runs), at(pi, qi, j / runs)];
        local xs = [c[0] for c in quad];
        local far = std.foldl(std.max, [std.abs(x) for x in xs], 0);
        local near = if std.foldl(std.min, xs, 1e9) < 0 && std.foldl(std.max, xs, -1e9) > 0 then 0 else std.foldl(std.min, [std.abs(x) for x in xs], 1e9);
        $.prism('%s-%d-%d' % [prefix, i, j], slot, 'y', [[c[1] + cz, c[0] + cx] for c in quad], y0 + lift(far), y0 + t + lift(near) + proud)
        for j in std.range(0, runs - 1)
      ]
      for i in std.range(0, n - 1)
    ]),
  // A chestplate or cuirass laid front up on its backplate, neck towards -z: a breastplate `w` across and `l` from
  // the neck edge to the hem, curved across x with radius `r`, its neck edge `neck` either side of the middle and its
  // armholes cut `arm` down the sides. Options, each off by default unless noted: ridge (on) down the middle; rim (on)
  // rolled at the neck and armholes; straps (on) buckled over the shoulders and at the sides; lames below the hem;
  // tassets (two lames over each thigh, hung from the lowest lame); spaulder (lames arched over each upper arm);
  // plackart (a second plate riveted over the belly); edgeRivets round the edge; dents ([x, z] hammer marks).
  // Slots: plate, back, rim, strap, buckle, rivet, dent.
  chestplate(o={}):
    local c = {
      w: 0.4, l: 0.36, t: 0.004, r: 0.3, n: 14, neck: 0.11, arm: 0.08,
      ridge: true, rim: true, straps: true, lames: 0, tassets: false, spaulder: 0, plackart: false, edgeRivets: false, dents: [],
    } + o;
    local w = c.w, l = c.l, t = c.t, r = c.r, hw = w / 2, zn = -l / 2, zh = l / 2;
    local yb = 0.008;
    local front = [[-c.neck, zn], [c.neck, zn], [hw, zn + c.arm], [hw, zh], [-hw, zh], [-hw, zn + c.arm]];
    local top(x) = $.curvedTopAt(front, yb, t, r, x);
    local face(id, slot, a, b, wd) = $.onCurvedFace(id, slot, front, yb, t, r, a, b, wd);
    local rivet(id, x, y, z) = $.box(id, 'rivet', [x - 0.004, y - 0.001, z - 0.004], [x + 0.004, y + 0.004, z + 0.004]);
    local sides = [['l', -1], ['r', 1]];
    local lameEnd = zh - 0.01 + c.lames * 0.045;
    local rect(rw, rl) = [[-rw / 2, -rl / 2], [rw / 2, -rl / 2], [rw / 2, rl / 2], [-rw / 2, rl / 2]];
    [$.prism('back', 'back', 'y', [[q[1], q[0] * 1.03] for q in front], 0, yb)]
    + $.smoothPlate('breast', 'plate', front, yb, t, r, c.n)
    + (if c.ridge then [face('ridge', 'rim', [0, zn + 0.03], [0, zh - 0.01], 0.01)] else [])
    + (if c.rim then
         $.plateBand('neck-rim', 'rim', front, yb, t, r, 0, 0, zn + 0.01, c.neck, 0.02)
         + [face('arm-rim-' + sd[0], 'rim', [sd[1] * (c.neck + 0.01), zn + 0.005], [sd[1] * (hw - 0.003), zn + c.arm], 0.012) for sd in sides]
       else [])
    + [face('dent-%d' % i, 'dent', [c.dents[i][0] - 0.012, c.dents[i][1]], [c.dents[i][0] + 0.012, c.dents[i][1]], 0.022) for i in std.range(0, std.length(c.dents) - 1)]
    + (if c.edgeRivets then [
         rivet('edge-rivet-%d' % i, p[0], top(p[0]) - 0.003, p[1])
         for i in std.range(0, 9)
         for p in [[
           [-c.neck * 0.6, zn + 0.025], [c.neck * 0.6, zn + 0.025],
           [-hw + 0.025, zn + l * 0.45], [hw - 0.025, zn + l * 0.45], [-hw + 0.025, zn + l * 0.75], [hw - 0.025, zn + l * 0.75],
           [-hw * 0.7, zh - 0.025], [-hw * 0.25, zh - 0.025], [hw * 0.25, zh - 0.025], [hw * 0.7, zh - 0.025],
         ][i]]
       ] else [])
    // Shoulder straps from the backplate over the shoulder to a buckle on the breast, and two buckled side straps.
    + (if c.straps then std.flattenArrays([
         local s = sd[0], sx = sd[1], mx = (c.neck + hw) / 2;
         [
           $.box('shoulder-strap-' + s, 'strap', [sx * mx - 0.012, yb, zn - 0.04], [sx * mx + 0.012, top(mx) + 0.002, zn + 0.03]),
           $.box('shoulder-buckle-' + s, 'buckle', [sx * mx - 0.016, top(mx) - 0.002, zn + 0.028], [sx * mx + 0.016, top(mx) + 0.006, zn + 0.048]),
         ]
         + [face('side-strap-%s-%d' % [s, k], 'strap', [sx * hw, zn + l * [0.5, 0.8][k]], [sx * (hw - 0.05), zn + l * [0.5, 0.8][k]], 0.022) for k in [0, 1]]
         + [
           $.box('side-buckle-%s-%d' % [s, k], 'buckle', [sx * hw - 0.008, 0, zn + l * [0.5, 0.8][k] - 0.014], [sx * hw + 0.008, 0.022, zn + l * [0.5, 0.8][k] + 0.014])
           for k in [0, 1]
         ]
         for sd in sides
       ]) else [])
    // Waist lames, each a little narrower and lower than the one above, riveted at both ends.
    + std.flattenArrays([
      local z0 = zh - 0.01 + i * 0.045, half = hw - 0.01 - i * 0.012, yl = yb - 0.002 - i * 0.003;
      local ol = [[-half, 0], [half, 0], [half, 0.055], [-half, 0.055]];
      $.smoothPlate('lame-%d' % i, 'plate', ol, yl, t, r, 10, 0, z0)
      + $.plateBand('lame-edge-%d' % i, 'rim', ol, yl, t, r, 0, z0, 0.05, half - 0.004, 0.006)
      + [rivet('lame-rivet-%d-%s' % [i, sd[0]], sd[1] * (half - 0.015), $.curvedTopAt(ol, yl, t, r, half - 0.015), z0 + 0.025) for sd in sides]
      for i in std.range(0, c.lames - 1)
    ])
    + (if c.tassets then std.flattenArrays([
         local s = sd[0], sx = sd[1];
         [$.box('tasset-hanger-' + s, 'strap', [sx * hw * 0.5 - 0.01, 0, lameEnd - 0.03], [sx * hw * 0.5 + 0.01, 0.012, lameEnd + 0.02])]
         + std.flattenArrays([
           local ol = [[-0.08, 0], [0.08, 0], [0.075, 0.065], [-0.075, 0.065]], z0 = lameEnd + 0.01 + k * 0.055;
           $.smoothPlate('tasset-%s-%d' % [s, k], 'plate', ol, 0.004 - k * 0.002, t, 0.2, 8, sx * hw * 0.5, z0)
           + $.plateBand('tasset-edge-%s-%d' % [s, k], 'rim', ol, 0.004 - k * 0.002, t, 0.2, sx * hw * 0.5, z0, 0.06, 0.07, 0.006)
           for k in [0, 1]
         ])
         for sd in sides
       ]) else [])
    + (if c.spaulder > 0 then std.flattenArrays([
         local ol = rect(0.12, 0.05), z0 = zn + 0.03 + k * 0.04, s = sd[0], sx = sd[1];
         $.smoothPlate('spaulder-%s-%d' % [s, k], 'plate', ol, 0.012 - k * 0.004, t, 0.09, 8, sx * (hw + 0.07), z0)
         + $.plateBand('spaulder-edge-%s-%d' % [s, k], 'rim', ol, 0.012 - k * 0.004, t, 0.09, sx * (hw + 0.07), z0, -0.022, 0.055, 0.006)
         for sd in sides
         for k in std.range(0, c.spaulder - 1)
       ]) + [
         $.box('spaulder-strap-' + sd[0], 'strap', [sd[1] * (hw + 0.03) - 0.01, 0, zn + 0.02], [sd[1] * (hw + 0.03) + 0.01, 0.014, zn + 0.06])
         for sd in sides
       ] else [])
    + (if c.plackart then
         local px = hw * 0.85;
         local pl = [[-hw * 0.65, zh - 0.14], [hw * 0.65, zh - 0.14], [px, zh - 0.06], [px, zh], [-px, zh], [-px, zh - 0.06]];
         local yp = yb + (hw * hw - px * px) / (2 * r) + t;
         $.smoothPlate('plackart', 'plate', pl, yp, t, r, 12)
         + [
           rivet('plackart-rivet-%d' % i, p[0], $.curvedTopAt(pl, yp, t, r, p[0]), p[1])
           for i in std.range(0, 3)
           for p in [[[-hw * 0.5, zh - 0.12], [hw * 0.5, zh - 0.12], [-px + 0.03, zh - 0.02], [px - 0.03, zh - 0.02]][i]]
         ]
       else []),
  // A small thing held upright in the hand by its named solid, as the medicine bottles in food-medical.libsonnet are.
  inHand(id, solid): { handling: poses.inHand + { part: id, solid: solid } },
  // A held tool gripped on a named solid, its working end at +z, the default; a family authored on another axis names
  // it once. A row that turns its own `forward` is legacy, kept until it is re-authored.
  gripOn(id, solid): { handling: poses.grip + { part: id, solid: solid } },
  // A thing standing with its front on +z, held as gripOn holds a tool but turned to stand.
  gripStanding(id, solid): { handling: $.gripOn(id, solid).handling + poses.gripStanding },
  // Things lying on their back put their head end at -z, so their front is +z, the default, and needs no turn; see
  // docs/decisions/0002-model-frame.md. These row-level turns are legacy: each turns a source whose head end lies
  // elsewhere onto -z, kept until the row is re-authored with its head end at -z. A family that fronts another axis
  // names that front axis once. A garment's head end is the neck of a top or the waist of trousers or a skirt; a
  // mattress's is where its user's head goes.
  headEndOnPlusZ: { forward: '-z' },
  headEndOnMinusX: { forward: '+x' },
  headEndOnPlusX: { forward: '-x' },
  // The print on a packaged item's named solid and face; with no text it prints the model's display name.
  label(solid, face, text=null, up=null): { label: { solid: solid, face: face } + (if text == null then {} else { text: text }) + (if up == null then {} else { up: up }) },
}
