// A wheel as a tyre on a rim (`wheels.libsonnet`) with a brake of its class (`wheel-classes.libsonnet`), a disc or a
// drum as the vehicle chooses. A vehicle fits the wheel as one model, because a game turns the wheel's site and a
// placement cannot carry a part along with another's site; the tyre and the rim are rows of their own too, drawn from
// the same pieces, so a game can yield them from a salvaged wheel. A brake's two parts always have sites of their own:
// they stay on the hub when the wheel comes off, and a caliper or backing plate must not turn with the wheel. A drum
// brake's backing plate is fitted with its shoes and wheel cylinder as one model, as a caliper carries its pads, since
// they come off the hub together; they are rows of their own too, so a game can yield them from a salvaged one.
// A wheel's frame is the hub's centre with the axle along z, +z outboard, x forward and y up at rest. The brake mounts
// inboard of the rim's `face` (`z <= rim.face`) inside the barrel bore (`r < rim.radius - rim.wall`); an optional wheel
// trim sits outboard of `rim.face` and stays within the rim radius and tyre half-width (`z <= tyre.width / 2`).
local k = import 'kit.libsonnet';
local defaultClasses = import 'wheel-classes.libsonnet';
local defaultWheels = import 'wheels.libsonnet';
// A turned row's eight default flats read as an octagon at the vehicle grain, so round parts take more.
local round(piece) = piece + { sides: 24 };

// Each part in its own frame, as its comment says, with the finish of each slot it draws.
// The tyre in the wheel's frame, its bead on the rim's barrel. A tyre with a `tread` stands its lugs that deep proud of
// its body.
local tyre(w) = {
  local t = w.tyre,
  local tread = std.get(t, 'tread'),
  local body = if tread == null then t.outer else t.outer - tread.depth,
  pieces: [round(k.turned('tyre', 'tyre', 'z', k.tyreProfile(t.width, w.rim.radius, body, 0.1)))]
          + (if tread == null then [] else k.shoulderLugs(t.width, body - 0.01, t.outer, tread.lugs)),
  finish: { tyre: 'rubber-black' },
};
// An optional full-face wheel trim in the wheel's frame, seated flush against the rim's outboard face and barrel bore
// without exceeding the rim radius or tyre half-width envelope.
local trim(w) = {
  local tr = w.trim,
  local r = w.rim,
  local inside = r.radius - r.wall,
  local rimFaceOut = r.face + r.faceThickness,
  local barrelOut = r.width / 2,
  local lipOut = barrelOut + std.get(tr, 'lipDepth', 0),
  local centreOut = tr.centreOut,
  local capOut = centreOut + std.get(tr, 'capDepth', 0),
  local pitch = 360 / tr.spokes,
  assert tr.face == rimFaceOut : tr.id + ' must seat flush on the rim face',
  assert tr.face < barrelOut : tr.id + ' must seat inside the barrel outboard lip',
  assert tr.hub < tr.ringInner && tr.ringInner < inside : tr.id + ' radii are out of order',
  assert tr.lipOuter <= r.radius : tr.id + ' reaches past the rim radius',
  assert std.max(lipOut, capOut) <= w.tyre.width / 2 : tr.id + ' protrudes past the tyre width envelope',
  pieces: [
    round(k.turned('trim_centre', 'trim', 'z', k.disc(tr.hub, tr.face, centreOut))),
    round(k.turned('trim_ring', 'trim', 'z', k.annulus(tr.ringInner, inside, tr.face, barrelOut))),
  ] + std.flattenArrays([
    k.arc('trim_spoke_' + i, 'trim', 0, 0, tr.hub, tr.ringInner, 90 + pitch * i - tr.spokeSpan / 2, 90 + pitch * i + tr.spokeSpan / 2, 1, [tr.face, barrelOut])
    for i in std.range(0, tr.spokes - 1)
  ]) + (if std.get(tr, 'lipDepth', 0) > 0 then [
    round(k.turned('trim_lip', 'trim', 'z', k.annulus(tr.ringInner, tr.lipOuter, barrelOut, lipOut))),
  ] else []) + (if std.get(tr, 'capDepth', 0) > 0 then [
    round(k.turned('trim_cap', 'trimCap', 'z', k.disc(tr.capRadius, centreOut, capOut))),
  ] else []),
  finish: { trim: tr.finish } + (if std.get(tr, 'capDepth', 0) > 0 then { trimCap: tr.capFinish } else {}),
};
// The rim in the wheel's frame: a barrel the tyre seats on, and either alloy spokes or a pressed-steel dish nave with
// perimeter vent slots, plus an optional full-face plastic trim clipped outboard of the steel face inside the rim
// radius and tyre half-width envelope. Keeping the trim in the rim preserves the tyre + rim salvage contract.
local rim(w) = {
  local r = w.rim,
  local face = [r.face, r.face + r.faceThickness],
  local inside = r.radius - r.wall,
  local hasCap = std.get(r, 'cap', true),
  local hasNave = std.objectHas(r, 'nave'),
  local at(radius, degrees) = [radius * std.cos(k.rad(degrees)), radius * std.sin(k.rad(degrees))],
  local navePieces =
    local n = r.nave;
    local nz = [n.face, face[1]];
    local pitch = 360 / n.webs;
    assert n.face >= r.face : r.id + ' nave stands inboard of the rim brake face';
    assert n.dishOuter > r.hub && n.ringInner > n.dishOuter && n.ringInner < inside : r.id + ' nave radii are out of order';
    [
      round(k.turned('nave_dish', 'rim', 'z', k.annulus(r.hub, n.dishOuter, nz[0], nz[1]))),
      round(k.turned('nave_outer', 'rim', 'z', k.annulus(n.ringInner, inside, nz[0], nz[1]))),
    ] + std.flattenArrays([
      k.arc('web_' + i, 'rim', 0, 0, n.dishOuter, n.ringInner, 90 + pitch * i - n.webSpan / 2, 90 + pitch * i + n.webSpan / 2, 1, nz)
      for i in std.range(0, n.webs - 1)
    ]),
  local spokePieces = [
    local degrees = 90 + 360 * i / r.spokes;
    k.bar('spoke_' + i, 'rim', at(r.hub * 0.8, degrees), at(inside, degrees), r.spokeWidth, face)
    for i in std.range(0, r.spokes - 1)
  ],
  local trimPart = if std.objectHas(w, 'trim') then trim(w) else { pieces: [], finish: {} },
  steelPieces: [
    round(k.turned('barrel', 'rim', 'z', k.annulus(inside, r.radius, -r.width / 2, r.width / 2))),
    round(k.turned('hub', 'rim', 'z', k.disc(r.hub, face[0], face[1]))),
  ] + (if hasCap then [
    round(k.turned('cap', 'cap', 'z', k.disc(r.hub * 0.5, face[1], face[1] + 0.016))),
  ] else []) + (if hasNave then navePieces else spokePieces),
  trimPieces: trimPart.pieces,
  pieces: self.steelPieces + self.trimPieces,
  finish: { rim: r.finish } + (if hasCap then { cap: 'paint-charcoal' } else {}) + trimPart.finish,
};
// The origin is the centre of the hat's face that bolts against the rim, and the disc stands inboard along -z.
local disc(b) = {
  local d = b.disc,
  pieces: [
    round(k.turned('hat', 'hat', 'z', k.disc(d.hub, -d.hat, 0))),
    round(k.turned('ring', 'ring', 'z', k.annulus(d.hub, d.radius, -d.hat - d.thickness, -d.hat))),
  ],
  finish: d.finish,
};
// The origin is on the axis in the disc ring's middle plane. The caliper wraps the ring's edge behind the hub: the
// housing inboard of the ring, the jaw outboard, and a bridge over the edge that clears the round ring.
local caliper(b) = {
  local p = b.caliper,
  local half = b.disc.thickness / 2,
  local from = 180 - p.span / 2,
  local to = 180 + p.span / 2,
  local steps = std.max(1, std.ceil(p.span / 15)),
  local clear = b.disc.radius / std.cos(k.rad(p.span / steps / 2)),
  pieces: k.arc('housing', 'body', 0, 0, p.inner, p.outer, from, to, steps, [-half - p.housing, -half])
          + k.arc('jaw', 'body', 0, 0, p.inner, p.outer, from + p.span * 0.15, to - p.span * 0.15, steps, [half, half + p.jaw])
          + k.arc('bridge', 'body', 0, 0, clear, p.outer, from, to, steps, [-half, half]),
  finish: { body: p.finish },
};
// The origin is the centre of the face that bolts against the rim, and the barrel runs inboard along -z.
local drum(b) = {
  local d = b.drum,
  local outer = d.radius + d.wall,
  pieces: [
    round(k.turned('face', 'drum', 'z', k.disc(outer, -d.face, 0))),
    round(k.turned('barrel', 'drum', 'z', k.annulus(d.radius, outer, -d.depth, -d.face))),
  ],
  finish: { drum: d.finish },
};
// The rest of a drum brake, each in one frame: the centre of the backing plate's outboard face, where it closes the
// drum's open end, with the shoes and wheel cylinder standing outboard of it inside the drum.
local backingPlate(b) = {
  local p = b.backingPlate,
  pieces: [round(k.turned('plate', 'plate', 'z', k.disc(b.drum.radius + b.drum.wall + p.lip, -p.thickness, 0)))],
  finish: { plate: p.finish },
};
// The shoes just clear the drum's bore: one either side, apart at the top where the cylinder spreads them and at the
// bottom where they pivot.
local shoeOuter(b) = b.drum.radius - 0.002;
local shoes(b) = {
  local s = b.shoes,
  local outer = shoeOuter(b),
  local span = 180 - s.gap,
  local steps = std.ceil(span / 15),
  local shoe(id, from) = k.arc(id, 'shoe', 0, 0, outer - s.thickness, outer, from, from + span, steps, [0, s.width]),
  pieces: shoe('leading', 90 + s.gap / 2) + shoe('trailing', 270 + s.gap / 2),
  finish: { shoe: s.finish },
};
// Across the gap at the top, just inside the shoes so its corners never meet them.
local wheelCylinder(b) = {
  local c = b.wheelCylinder,
  local inside = shoeOuter(b) - b.shoes.thickness - 0.002,
  local at = std.sqrt(inside * inside - c.length * c.length / 4) - c.body / 2,
  pieces: [k.bar('cylinder', 'cylinder', [-c.length / 2, at], [c.length / 2, at], c.body, [0, c.body])],
  finish: { cylinder: c.finish },
};
local shoeAssembly(b) = {
  local parts = [backingPlate(b), shoes(b), wheelCylinder(b)],
  pieces: std.flattenArrays([p.pieces for p in parts]),
  finish: std.foldl(function(all, p) all + p.finish, parts, {}),
};

local massValue(m) = if std.isObject(m) then m.massKg else m;
local partMass(spec, pieces) =
  if std.objectHas(spec, 'weigh') then k.weigh(pieces, spec.weigh, std.get(spec, 'weighByPiece', {}))
  else spec.massKg;
local partRow(p) = k.compound(p.id, p.mass, p.pieces, p.finish) + { title: p.title };
local totalMass(parts) =
  local sum = std.sum([massValue(p.mass) for p in parts]);
  if std.any([std.isObject(p.mass) for p in parts]) then std.round(10 * sum) / 10 else sum;
// Legacy flat specs preserve `(total - drum)` IEEE-754 order for sidecar hash stability until flat classes convert to
// `weigh`.
local shoeAssemblyMass(totalMass, drumMass, loose) =
  local weighed = [std.isObject(p.mass) for p in loose];
  assert std.all(weighed) || !std.any(weighed) : 'a fused brake part mixes weighed and flat rows';
  if std.all(weighed) then {
    massKg: std.round(10 * std.sum([massValue(p.mass) for p in loose])) / 10,
    pieceMassKg: std.foldl(function(all, p) all + p.mass.pieceMassKg, loose, {}),
  } else totalMass - drumMass;
local mountDatum(b) =
  local datum = std.get(std.get(b, 'mount', {}), 'datum', 'face');
  assert datum == 'face' || datum == 'centre' : 'unknown brake mount datum: ' + datum;
  datum;
local mountFits(b, r) = !std.objectHas(b, 'mount') || (mountDatum(b) != null && r.face == b.mount.face);

// Each kind of brake: its atomic parts and their masses, whether it fits a rim, and its parts' sites about the wheel,
// each as the suffix of the wheel's site, the part and where its origin sits along the axle in the wheel's frame. A
// kind without `mount` keeps the legacy face datum (starting at `rim.face`); `mount.datum == 'centre'` places every
// brake site at the wheel centre (`dz = 0`) and requires `rim.face == b.mount.face`.
local kinds = {
  disc: {
    parts(b):
      local d = disc(b);
      local p = caliper(b);
      [
        { id: b.disc.id, title: b.disc.title, pieces: d.pieces, finish: d.finish, mass: partMass(b.disc, d.pieces) },
        { id: b.caliper.id, title: b.caliper.title, pieces: p.pieces, finish: p.finish, mass: partMass(b.caliper, p.pieces) },
      ],
    mass(b): totalMass(self.parts(b)),
    fits(b, r): b.caliper.outer < r.radius - r.wall && mountFits(b, r),
    sites(b, r):
      if mountDatum(b) == 'centre' then [
        { suffix: '_brake_disc', part: b.disc.id, dz: 0 },
        { suffix: '_caliper', part: b.caliper.id, dz: 0 },
      ] else [
        { suffix: '_brake_disc', part: b.disc.id, dz: r.face },
        { suffix: '_caliper', part: b.caliper.id, dz: r.face - b.disc.hat - b.disc.thickness / 2 },
      ],
    rows(b): [partRow(p) for p in self.parts(b)],
  },
  drum: {
    parts(b):
      local d = drum(b);
      [
        { id: b.drum.id, title: b.drum.title, pieces: d.pieces, finish: d.finish, mass: partMass(b.drum, d.pieces) },
      ] + [
        local drawn = part[1](b);
        local spec = b[part[0]];
        { id: spec.id, title: spec.title, pieces: drawn.pieces, finish: drawn.finish, mass: partMass(spec, drawn.pieces) }
        for part in [['backingPlate', backingPlate], ['shoes', shoes], ['wheelCylinder', wheelCylinder]]
      ],
    mass(b): totalMass(self.parts(b)),
    fits(b, r): b.drum.radius + b.drum.wall + b.backingPlate.lip < r.radius - r.wall && mountFits(b, r),
    sites(b, r):
      if mountDatum(b) == 'centre' then [
        { suffix: '_brake_drum', part: b.drum.id, dz: 0 },
        { suffix: '_brake_shoes', part: b.shoeAssembly.id, dz: 0 },
      ] else [
        { suffix: '_brake_drum', part: b.drum.id, dz: r.face },
        { suffix: '_brake_shoes', part: b.shoeAssembly.id, dz: r.face - b.drum.depth },
      ],
    rows(b):
      local ps = self.parts(b);
      local loose = ps[1:];
      local a = shoeAssembly(b);
      local assembly = {
        id: b.shoeAssembly.id,
        title: b.shoeAssembly.title,
        pieces: a.pieces,
        finish: a.finish,
        mass: shoeAssemblyMass(totalMass(ps), massValue(ps[0].mass), loose),
      };
      [partRow(ps[0]), partRow(assembly)] + [partRow(p) for p in loose],
  },
};
local admits(w, classes, c, kind) =
  (c == w.class || std.objectHas(classes[c][kind], 'mount')) && kinds[kind].fits(classes[c][kind], w.rim);

local anchored = { hub: ['barrel', [0.5, 0.5, 0.5]] };

// Weigh a rim (and its optional trim) from geometry when `rim.weigh` is given, keeping legacy flat `massKg` wheels
// untouched.
local weighRim(w, r) =
  if !std.objectHas(w.rim, 'weigh') then w.rim.massKg
  else
    local spec = w.rim.weigh;
    local barrel = [p for p in r.pieces if p.id == 'barrel'][0];
    local meanRadius = w.rim.radius - w.rim.wall / 2;
    local barrelKg = spec.steelKgPerM3 * 2 * std.pi * meanRadius * (w.rim.width * spec.barrelFlangeFactor) * spec.barrelThickness;
    local trimMats =
      if !std.objectHas(w, 'trim') then {}
      else
        local ts = w.trim.weigh;
        local trimKgPerM2 = ts.plasticKgPerM3 * ts.wallThickness * ts.ribFactor;
        { trim: { kgPerM2: trimKgPerM2 }, trimCap: { kgPerM2: trimKgPerM2 } };
    k.weigh(r.pieces, { rim: { kgPerM2: spec.steelKgPerM3 * spec.naveThickness } } + trimMats, {
      barrel: { kgPerM3: barrelKg / k.measure(barrel).volume },
    });

local weighByVolume(pieces, massKg) =
  local vols = { [p.id]: k.measure(p).volume for p in pieces };
  local totalVol = std.sum(std.objectValues(vols));
  { massKg: massKg, pieceMassKg: { [id]: massKg * vols[id] / totalVol for id in std.objectFields(vols) } };

local combineWheelMass(t, tyreMass, rimMass) =
  if !std.isObject(rimMass) then tyreMass + rimMass
  else
    local tw = weighByVolume(t.pieces, tyreMass);
    local total = std.round(10 * (tw.massKg + rimMass.massKg)) / 10;
    {
      massKg: total,
      pieceMassKg: tw.pieceMassKg + rimMass.pieceMassKg,
    };

local wheelRows(wheels, classes, firstWheelForTyre, name) =
  local w = wheels[name];
  local t = tyre(w);
  local r = rim(w);
  local rimMass = weighRim(w, r);
  local wheelMass = combineWheelMass(t, w.tyre.massKg, rimMass);
  local expectedMass = std.round(10 * (w.tyre.massKg + massValue(rimMass))) / 10;
  local tyreOwner = firstWheelForTyre[w.tyre.id];
  local defaultClass = classes[w.class];
  local unfit = [kind for kind in std.objectFields(defaultClass) if !kinds[kind].fits(defaultClass[kind], w.rim)];
  assert unfit == [] : name + "'s rim does not fit its class's " + std.join(' and ', unfit) + ' brake';
  assert std.abs(massValue(wheelMass) - expectedMass) < 1e-9 : name + ' fused mass differs from tyre + rim';
  assert w.tyre == wheels[tyreOwner].tyre && w.rim.radius == wheels[tyreOwner].rim.radius
         : name + ' shares tyre ' + w.tyre.id + ' with ' + tyreOwner + ' but disagrees on tyre spec or bead radius';
  [
    k.compound(name, wheelMass, t.pieces + r.pieces, t.finish + r.finish, anchored) + { title: w.title },
  ] + (if tyreOwner == name then [
    k.compound(w.tyre.id, w.tyre.massKg, t.pieces, t.finish, { hub: ['tyre', [0.5, 0.5, 0.5]] }) + { title: w.tyre.title },
  ] else []) + [
    k.compound(w.rim.id, rimMass, r.pieces, r.finish, anchored) + { title: w.rim.title },
  ];

{
  classes:: defaultClasses,
  wheels:: defaultWheels,
  // The kinds of brake wheel `name`'s class (or `class` when given) offers.
  brakes(name, class=null):
    assert std.objectHas(self.wheels, name) : 'unknown wheel ' + name;
    local c = if class == null then self.wheels[name].class else class;
    assert std.objectHas(self.classes, c) : 'unknown brake class ' + c;
    std.objectFields(self.classes[c]),
  // The `{ class, kind }` brake options wheel `name` admits: its default class's kinds, plus every other class whose
  // kind declares a `mount` interface that fits its rim.
  brakeOptions(name):
    local w = self.wheels[name];
    [
      { class: w.class, kind: kind }
      for kind in std.objectFields(self.classes[w.class])
      if admits(w, self.classes, w.class, kind)
    ] + [
      { class: c, kind: kind }
      for c in std.objectFields(self.classes)
      if c != w.class
      for kind in std.objectFields(self.classes[c])
      if admits(w, self.classes, c, kind)
    ],
  // What one wheel's `kind` of brake of `class` weighs, all its parts together.
  brakeMass(class, kind): kinds[kind].mass(self.classes[class][kind]),
  // Every wheel's row, its tyre's and rim's, and every class's brake rows.
  rows:
    local wheels = self.wheels;
    local classes = self.classes;
    local wheelNames = std.objectFields(wheels);
    // Deduplicate loose tyres shared across wheel variants (e.g. alloy and trimmed steel sharing one tyre SKU) and
    // enforce identical tyre spec and bead radius across all wheels naming the same tyre id.
    local firstWheelForTyre = {
      [tyreId]: [n for n in wheelNames if wheels[n].tyre.id == tyreId][0]
      for tyreId in std.set([wheels[name].tyre.id for name in wheelNames])
    };
    std.flattenArrays([kinds[kind].rows(classes[c][kind]) for c in std.objectFields(classes) for kind in std.objectFields(classes[c])])
    + std.flattenArrays([wheelRows(wheels, classes, firstWheelForTyre, name) for name in wheelNames]),
  // A near and far pair of wheel sites `id`, each wheel's frame placed at `at`, through a vehicle kit's `pair` (see
  // `site.libsonnet`, `kit`) so a game's kit can take them too, with the `brake` its vehicle chooses from its class's
  // (or `class` when given). `brake` is null for the outer wheel of a twin, whose brake sits on the shared hub behind
  // the inner one, and for a wheel its axle brakes, which need not be one of `wheels.libsonnet`'s.
  pair(kit, id, name, at, brake, supportedBy=null, class=null):
    local c = if class == null then self.wheels[name].class else class;
    assert brake == null || std.objectHas(self.classes, c) : 'unknown brake class ' + c;
    assert brake == null || std.member(self.brakes(name, class), brake) : name + "'s " + c + ' brake class offers no ' + brake + ' brake';
    assert brake == null || admits(self.wheels[name], self.classes, c, brake) : name + "'s rim does not admit " + c + ' ' + brake + ' brake';
    kit.pair(id, name, at, supportedBy)
    + (if brake == null then [] else std.flattenArrays([
         kit.pair(id + s.suffix, s.part, [at[0], at[1], at[2] + s.dz], supportedBy)
         for s in kinds[brake].sites(self.classes[c][brake], self.wheels[name].rim)
       ])),
  // The part an axle drawn with its drums is fitted as when its wheels carry the kit's brakes instead: a twin drawn
  // without them, which `shared.libsonnet` lays out for each such axle.
  axle(part, brake): if brake == null then part else part + '_bare',
}
