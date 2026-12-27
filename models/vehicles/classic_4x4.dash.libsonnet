// The classic 4x4's dash and driving controls, as the early two-door's (1970–79), Autocar 1970 (`changes/`): a plain
// facia the same either side of the centre, which a left- or right-hand car fits alike, with a padded roll along its
// top and a raised nacelle ahead of the driver holding a large speedometer and a dial for temperature and fuel, the
// warning lamps between them in a column; a clock left of the facia's centre beside blanks for three more instruments;
// a large two-spoke wheel; and pendant clutch and brake pedals with a floor-hinged accelerator. The levers on the
// gearbox and the hand brake are shared rows (`shared.libsonnet`) the placements stand on the tunnel. Each row is drawn
// in the car's frame, its site at the origin, since the wheel's rake and the column's line are built in.
local k = import 'kit.libsonnet';
local box = k.box;
local voxels = import 'models/voxel-grains.libsonnet';
local s = import 'classic_4x4.spec.libsonnet';
local m = import 'classic_4x4.materials.libsonnet';
local fittings = import 'classic_4x4.fittings.libsonnet';
local seated = import 'classic_4x4.driver.libsonnet';
local shape = (import 'car-shape.libsonnet')(s);
// The driver sits on the far side.
local driver = seated.z;
// The facia's face: the instruments are drawn on their own grain and seat on this plane, which lies on both their
// lattice and the car's, so the two parts meet flush. It stands far enough forward that a seated driver's knees, which
// the low seats lift to the dash's height, pass under the padded roll.
local face = 0.5;
local instrumentGrain = 2 * voxels.detailGrain;
local onLattice(x, grain) = std.abs(x / grain - std.round(x / grain)) < 1e-9;
assert onLattice(face, k.grain) && onLattice(face, instrumentGrain) : 'the facia face must lie on both lattices';
local top = s.waist - 0.05;
local bottom = 0.86;
local half = s.skin - 0.06;
// The windscreen glass's inner face at height `y`.
local glassAt(y) = s.cowl - (y - s.waist) * s.aLean / (s.roof - s.waist);
// The early two-door's 16-inch wheel, square to its column; no source gives the column's rake, the hub's place or the
// rim's section, so all three are estimates. The low seats lift a seated driver's knees to the dash's height, so the
// wheel stands over the knees, which it clears at every angle it turns to, as does the driver's seat back tipping
// forward (`tools/test/classic-4x4-driver.test.mjs`). The hub stands as far down as the knees leave room for, and the
// column is raked flat enough that the rim's bottom swings back over them and its top lies well under the seated eye's
// line ahead over the bonnet, so the wheel takes little of the view of the road; turned, the rim can rise over that
// line.
local wheel = {
  hub: [0.22, 1.30, driver],
  // The rim's half section, a slim grip of the period, and the radius of its middle line, inside the wheel's outer edge.
  rim: 0.011,
  radius: 0.4064 / 2 - self.rim,
  column: 0.025,
  rake: k.rad(35),
  // The wheel's own up and the column's forward line, in (x, y).
  up: [std.sin(self.rake), std.cos(self.rake)],
  along: [std.cos(self.rake), -std.sin(self.rake)],
};
// The instruments' boards, from their face to the facia's, which they stand on.
local board = [face - 0.016, face];
// The nacelle stands on the facia's top ahead of the driver, its back sloping under the windscreen, its hood
// overhanging the dials' board. The board stands where the seated eye, looking level down the road, sees the
// speedometer's middle on it `glance` under its line: the angle the board already stood at, kept by the owner's call;
// set from the eye so a change to the wheel or column no longer moves the dials. No source gives it.
// That middle drops to the middle of a cell of the instruments' lattice, where the nacelle's dials' and lamps' centres
// across the car lie too, so they draw symmetric on the lattice. The eye's lines to the dials' edges then pass the
// wheel at rest, the dash and the hood, and the nacelle stays under the eye's line over the bonnet. That holds for the
// edges' sampled points, not for the bezels or the wheel turned.
local glance = k.rad(33);
// The six warning lamps down the board between the dials, top to bottom, each `inset` from the board's edge to its
// centre; which lamp is which colour is not sourced.
local lamps = { colours: ['red', 'amber', 'green', 'blue', 'amber', 'red'], radius: 0.006, pitch: 0.016, inset: 0.012 };
// The fuel's half of the second dial: the angles round from the dial's top, as `k.dial` measures them, of the empty and
// full marks, with the half mark midway between them. Its needle is a part of its own that turns about the dial's centre
// on a `hub`, swept from empty at rest up to full. The scale is stretched at the low end, the first tenth of the tank
// taking three tenths of the sweep, so that the few litres a driver often runs on stand off the empty mark from the
// seat; half and full stand at their marks. No source gives the dial's scale.
local fuel = {
  empty: 110,
  full: 20,
  hub: 0.006,
  // The needle's tip as a share of the face's radius: shorter than the other needles, since unlike them it points at
  // its marks and keeps a clear cell from them.
  reach: 0.52,
  // The needle and its hub, moulded, weigh about 2 g, too little for `k.weigh` to round; the instruments weigh that
  // much less than they weigh with the needle's place in their pieces.
  massKg: 0.002,
  indicates: {
    quantity: 'fuel_level',
    unit: 'full',
    scale: [{ value: 0, clock: 0 }, { value: 0.1, clock: 0.3 }, { value: 0.5, clock: 0.5 }, { value: 1, clock: 1 }],
  },
};
local nacelle = {
  z: [driver - 0.15, driver + 0.16],
  // The board is as tall as its column of lamps, which is taller than the dials, so the hood over it clears the dials'
  // tops.
  local tall = 2 * lamps.inset + lamps.pitch * (std.length(lamps.colours) - 1),
  local eye = seated.pose.eye,
  local sighted = eye[1] - std.tan(glance) * (board[0] - eye[0]),
  local middle = (std.floor(sighted / instrumentGrain - 0.5) + 0.5) * instrumentGrain,
  board: [middle - tall / 2, middle + tall / 2],
  top: self.board[1] + 0.03,
};
assert glassAt(nacelle.top) - 0.02 > face : 'the nacelle must stand under the windscreen';
// The wheel lies square to the raked column, askew in the car, so each of its solids is the planes bounding it cut out of
// the z prism round the points `hull` it lies inside. `weigh` measures a cut solid as that prism, so each weighs its own
// `volume` (`k.filling`).
local authoring = import 'tools/packages/thing-authoring-tool/compound.libsonnet';
local v = authoring.vec;
local around = {
  along: wheel.along + [0],
  // In the wheel's plane, the line out from the hub `angle` round from its top toward +z, and the line round it there.
  out(angle): v.add(v.mul(wheel.up + [0], std.cos(angle)), v.mul([0, 0, 1], std.sin(angle))),
  round(angle): v.add(v.mul(wheel.up + [0], -std.sin(angle)), v.mul([0, 0, 1], std.cos(angle))),
  // The point `r` out along `out` and `t` along the column from the hub.
  at(out, r, t): v.add(wheel.hub, v.add(v.mul(out, r), v.mul(self.along, t))),
};
// The plane facing out along `normal` that bounds a solid `off` past `through`.
local bound(normal, through, off) = { normal: normal, offset: v.dot(normal, through) + off };
local solid(id, slot, faces, hull, volume) =
  local lo(i) = std.minArray([p[i] for p in hull]);
  local hi(i) = std.maxArray([p[i] for p in hull]);
  local profile = [[lo(0), lo(1)], [hi(0), lo(1)], [hi(0), hi(1)], [lo(0), hi(1)]];
  { piece: k.clipped(k.prism(id, slot, profile, [lo(2), hi(2)]), faces), volume: volume };
local octagon(apothem) = 8 * apothem * apothem * std.tan(std.pi / 8);
// The rim is an octagon in section swept round the hub in segments, the first centred on its top, each one solid to draw
// and to collide with: enough that it reads round from the seat, few enough that the wheel collides as few pieces
// (below).
local rimSegments = 32;
local rimStep = 2 * std.pi / rimSegments;
local rimSegment(i) =
  local step = rimStep;
  local from = step * (i - 0.5);
  local to = step * (i + 0.5);
  local mid = step * i;
  local centre = v.add(wheel.hub, v.mul(around.out(mid), wheel.radius));
  local corner = wheel.rim / std.cos(std.pi / 8);
  // Square to its middle the segment is the rim's section, a straight bar whose ends the planes through the hub cut
  // aslant; they lengthen it outward as much as they shorten it inward, so it holds the section times its length at
  // the section's middle line.
  solid('rim_' + i, 'grip', [
    bound(v.add(v.mul(around.out(mid), std.cos(j * std.pi / 4)), v.mul(around.along, std.sin(j * std.pi / 4))), centre, wheel.rim)
    for j in std.range(0, 7)
  ] + [bound(v.mul(around.round(from), -1), wheel.hub, 0), bound(around.round(to), wheel.hub, 0)], [
    around.at(around.out(a), r / std.cos(step / 2), t)
    for a in [from, to]
    for r in [wheel.radius - corner, wheel.radius + corner]
    for t in [-corner, corner]
  ], octagon(wheel.rim) * 2 * wheel.radius * std.tan(step / 2));
// The boss, an octagon round the column reaching `back` from the rim's plane toward the driver and `front` from it
// toward the facia, where the column starts. The wheel turns on two pins inside it on the column's line, each halfway
// from the hub to one of its ends.
local boss = { radius: 0.04, back: 0.045, front: 0.06 };
local pin = { radius: 0.015, half: 0.015 };
local columnPins = [
  local at = v.add(wheel.hub, v.mul(around.along, end[1]));
  k.turned('column_' + end[0], 'hub', 'y', k.disc(pin.radius, -pin.half, pin.half), at)
  for end in [['a', boss.front / 2], ['b', -boss.back / 2]]
];
// The boss weighs what of it the pins do not, as they weigh themselves.
local bossSolid =
  local corner = boss.radius / std.cos(std.pi / 8);
  solid('boss', 'hub', [
    bound(around.out((j + 0.5) * std.pi / 4), wheel.hub, boss.radius)
    for j in std.range(0, 7)
  ] + [bound(around.along, wheel.hub, boss.front), bound(v.mul(around.along, -1), wheel.hub, boss.back)], [
    around.at(around.out(j * std.pi / 4), corner, t)
    for j in std.range(0, 7)
    for t in [-boss.back, boss.front]
  ], octagon(boss.radius) * (boss.back + boss.front) - std.length(columnPins) * std.pi * pin.radius * pin.radius * 2 * pin.half);
// The two flat spokes dip below the hub's level on their way out to the rim, each running square from a face of the
// boss to the inner face of the rim's segment there, so no two of the wheel's solids share any space and each weighs
// only its own. Their dip is chosen so they meet those faces square at their middles and their thickness so their ends
// fill the rim's inner face; both are estimates, as is their width.
local spoke = { width: 0.03, thick: 2 * wheel.rim * std.tan(std.pi / 8), dip: 2 * rimStep };
local whole(x) = std.abs(x - std.round(x)) < 1e-9;
assert whole((std.pi / 2 + spoke.dip) / (std.pi / 4) - 0.5) && whole((std.pi / 2 + spoke.dip) / rimStep) : "a spoke must meet the boss's face and the rim's segment square at their middles";
local spokeSolid(side) =
  local angle = side * (std.pi / 2 + spoke.dip);
  local out = around.out(angle);
  local round = around.round(angle);
  solid('spoke_' + (if side > 0 then 'near' else 'far'), 'hub', [
    bound(out, wheel.hub, wheel.radius - wheel.rim),
    bound(v.mul(out, -1), wheel.hub, -boss.radius),
    bound(round, wheel.hub, spoke.width / 2),
    bound(v.mul(round, -1), wheel.hub, spoke.width / 2),
    bound(around.along, wheel.hub, spoke.thick / 2),
    bound(v.mul(around.along, -1), wheel.hub, spoke.thick / 2),
  ], [
    v.add(around.at(out, r, t), v.mul(round, u))
    for r in [boss.radius, wheel.radius - wheel.rim]
    for u in [-spoke.width / 2, spoke.width / 2]
    for t in [-spoke.thick / 2, spoke.thick / 2]
  ], spoke.width * spoke.thick * (wheel.radius - wheel.rim - boss.radius));
local wheelSolids = [rimSegment(i) for i in std.range(0, rimSegments - 1)] + [bossSolid] + [spokeSolid(side) for side in [-1, 1]];
// The pedals lie under the seated driver's soles: each pendant pad's face along the sole under the ball of its foot,
// the clutch's under the left and the brake's under the right, and the floor-hinged accelerator along the sole ahead
// of the heel, beside the brake, where the right foot swings to it.
local pedal = {
  // The sole's line from heel to toe.
  along: [std.cos(seated.pose.pitch), std.sin(seated.pose.pitch)],
  // A point `d` along the sole from the heel, and `off` under it.
  under(d, off): [
    seated.pose.heel[0] + d * self.along[0] + off * self.along[1],
    seated.pose.heel[1] + d * self.along[1] - off * self.along[0],
  ],
  pad: { length: 0.12, half: 0.045 },
  clutch: driver - seated.doll.hipOut,
  brake: driver + seated.doll.hipOut,
  local beside = self.brake + self.pad.half,
  accelerator: { from: 0.06, to: 0.26, z: [beside + 0.01, beside + 0.07] },
};
local finish = { trim: 'plastic-black', pad: 'vinyl-black', dark: 'steel-spall-black', shaft: 'steel-spall-black', rubber: 'rubber-black' };
{
  // What the driver's fit is judged against (`tools/test/classic-4x4-driver.test.mjs`).
  wheel:: wheel,
  pedal:: pedal,
  speedometer:: [face, (nacelle.board[0] + nacelle.board[1]) / 2],
  // The fine grain the car's small fittings are drawn on, where the car's own would lose them.
  instrumentGrain:: instrumentGrain,
  rows(title):
    // Each part weighs what it draws, of the materials it is made of.
    // `less` is what a part's own pieces weigh in another part, as a needle split from its dial does, taken off the
    // whole in proportion.
    local part(suffix, label, materials, pieces, partFinish=finish, motion=null, byPiece={}, less=0) =
      local whole = k.weigh(pieces, materials, byPiece);
      local massKg = whole.massKg - less;
      local weighed = { massKg: massKg, pieceMassKg: { [id]: whole.pieceMassKg[id] * massKg / whole.massKg for id in std.objectFields(whole.pieceMassKg) } };
      k.compound('classic_4x4' + suffix, weighed, pieces, partFinish, motion=motion) + { title: title + ' ' + label };
    // A dial's bezel, face and needles stand on the board's face, with its rim 6 mm wide (`k.dial`).
    local rim = 0.006;
    local dialY = (nacelle.board[0] + nacelle.board[1]) / 2;
    local gauges = { z: driver + 0.08, r: 0.045 };
    // The grain draws no figures, so a nacelle dial's needles are read against a scale of marks at `angles` round its
    // face. The needles shorten to `needle` of the face's radius and the marks stand at `reach` of it, which leaves a
    // clear cell between a mark and the bezel's steps and between a mark and a needle wherever it stands
    // (`classic-4x4-driver.test.mjs` holds both).
    local scale(angles) = { needle: 0.6, marks: { angles: angles, reach: 0.75, grain: instrumentGrain } };
    // `count` angles evenly from `from` to `to`.
    local sweep(from, to, count) = [from + (to - from) * i / (count - 1) for i in std.range(0, count - 1)];
    [
      // A pressed steel facia under its padded roll, the column and the pedals; the facia carries its switches, clock,
      // lamps, fuse box and flasher (`classic_4x4.fittings.libsonnet`).
      part('_dashboard', 'dashboard', { trim: m.steelPanel, pad: m.plasticTrim, dark: m.steelBar, rubber: m.pedalPad, shaft: m.roundBar(16, k.grain) }, [
        box('facia', 'trim', [face, bottom, -half], [s.cowl, top, half]),
        box('roll', 'pad', [face - k.grain, top - 2 * k.grain, -half], [face, top, half]),
        // The centre panel runs down from the facia to the tunnel, over the gearbox's front.
        box('centre', 'trim', [face, shape.tunnel.top, -0.16], [s.cowl, bottom, 0.16]),
        k.prism('nacelle', 'trim', [[face, top], [s.cowl - 0.01, top], [s.cowl - 0.01, top + 0.04], [glassAt(nacelle.top) - 0.02, nacelle.top], [face, nacelle.top]], nacelle.z),
        box('nacelle_hood', 'trim', [face - k.grain, nacelle.board[1], nacelle.z[0]], [face, nacelle.top, nacelle.z[1]]),
        // The column ends at the facia's back; its shaft's run on through the cowl, about 120 mm, is not drawn, as it
        // stands out of sight behind the facia.
        local from = [wheel.hub[0] + boss.front * wheel.along[0], wheel.hub[1] + boss.front * wheel.along[1]];
        local to = [s.cowl - 0.02, wheel.hub[1] + (s.cowl - 0.02 - wheel.hub[0]) * wheel.along[1] / wheel.along[0]];
        k.bar('column', 'dark', from, to, 2 * wheel.column, [driver - wheel.column, driver + wheel.column]),
      ] + std.flattenArrays([
        // Each pedal hangs on an arm from the facia's underside to its pad's top end.
        local ball = seated.pose.ballAlong;
        local top = pedal.under(ball + pedal.pad.length / 2, k.grain / 2);
        [
          k.bar(p[0] + '_pad', 'rubber', pedal.under(ball - pedal.pad.length / 2, k.grain / 2), top, k.grain, [p[1] - pedal.pad.half, p[1] + pedal.pad.half]),
          k.bar(p[0] + '_arm', 'dark', top, [s.cowl - 0.03, bottom], k.grain, [p[1] - 0.016, p[1] + 0.016]),
        ]
        for p in [['clutch', pedal.clutch], ['brake', pedal.brake]]
      ]) + [
        // The arms hang on a cross shaft under the facia, through the pedals' box on the bulkhead
        // (`classic_4x4.controls.libsonnet`).
        box('pedal_shaft', 'shaft', [s.cowl - 0.03 - k.grain / 2, bottom - k.grain, pedal.clutch - 0.05], [s.cowl - 0.03 + k.grain / 2, bottom, pedal.brake + 0.05]),
        k.bar('accelerator', 'rubber', pedal.under(pedal.accelerator.from, k.grain / 2), pedal.under(pedal.accelerator.to, k.grain / 2), k.grain, pedal.accelerator.z),
      ], finish, byPiece={ facia: m.steelPanel + { itemsKg: fittings.facia } }),
      // The dials, needles and lamps, drawn on a grain of their own because a needle is millimetres across and would
      // vanish at the car's. Their boards stand on the facia's face: one in the nacelle, one at the facia's centre.
      local dial(name, y, z, r, needles, scale=null) =
        if scale == null then k.dial(name, board[0], y, z, r, rim, needles)
        else k.dial(name, board[0], y, z, r, rim, needles, scale.needle, scale.marks);
      local centreY = 0.98;
      part('_instruments', 'instruments', {
        board: m.instrumentBoard, bezel: m.bezel, dial: m.moulded, needle: m.moulded, mark: m.moulded,
        red: m.moulded, amber: m.moulded, green: m.moulded, blue: m.moulded,
      }, [
        box('nacelle_board', 'board', [board[0], nacelle.board[0], nacelle.z[0] + 0.01], [board[1], nacelle.board[1], nacelle.z[1] - 0.01]),
        box('centre_board', 'board', [board[0], centreY - 0.05, -0.19], [board[1], centreY + 0.05, 0.19]),
      ] + dial('speedometer', dialY, driver - 0.08, 0.045, [['speed', k.rad(50.625)]], scale(sweep(k.rad(-135), k.rad(135), 9)))
      // The second dial carries the water temperature's needle and the fuel's from one pivot, each over a scale of its
      // own on its half of the face; the fuel's needle is a part of its own, since it moves.
      + dial('gauges', dialY, gauges.z, gauges.r, [['temperature', k.rad(-45)]], scale(sweep(k.rad(-110), k.rad(-20), 3) + sweep(k.rad(fuel.full), k.rad(fuel.empty), 3)))
      + [
        k.turned('lamp_' + i, lamps.colours[i], 'x', k.disc(lamps.radius, board[0] - 0.006, board[0]), [0, nacelle.board[1] - lamps.inset - lamps.pitch * i, driver])
        for i in std.range(0, std.length(lamps.colours) - 1)
      ]
      // The clock on the left of the centre, and the blanks for three more instruments, each rimmed as a dial is, so
      // the row reads as the clock's fellows rather than as holes in the board. The blanks stand on the middles of
      // the lattice's cells across the car, so their rims draw symmetric.
      + dial('clock', centreY, -0.135, 0.035, [['hours', 2.2], ['minutes', 0.3]])
      + std.flattenArrays([dial('blank_' + i, centreY, [-0.046, 0.046, 0.134][i], 0.035, []) for i in [0, 1, 2]]), {
        board: 'steel-spall-black', bezel: 'steel-bright', dial: 'plastic-black', needle: 'plastic-white', mark: 'plastic-white',
        red: 'plastic-red', amber: 'plastic-amber', green: 'plastic-green', blue: 'plastic-blue',
      }, less=fuel.massKg) + { voxelGrain: instrumentGrain },
      // The fuel's needle, drawn at empty, in the plane of the temperature's, on a hub that covers where the two cross
      // at the pivot and that its motion turns it on.
      local hub = k.turned('hub', 'needle', 'x', k.disc(fuel.hub, board[0] - 0.012, board[0] - 0.004), [0, dialY, gauges.z]);
      k.compound('classic_4x4_fuel_needle', fuel.massKg, [
        hub,
        k.needle('fuel', board[0], dialY, gauges.z, gauges.r - rim, k.rad(fuel.empty), fuel.reach),
      ], { needle: 'plastic-white' }, motion=k.motion.sweep([hub], 'up', fuel.empty - fuel.full), stop='full_scale', indicates=fuel.indicates)
      + { title: title + ' fuel needle', voxelGrain: instrumentGrain },
      // The wheel is drawn smooth, as the dinghy's rigging is, and so collides as its 37 solids, the column's two pins
      // among them: the car's grain breaks its slim rim into steps, and the instruments' grain cuts its ring, raked off
      // the lattice, into 1,399 collision pieces. It turns 1.9 turns each way to lock, the car's 3.8 lock to lock.
      local wheelMaterials = { grip: m.steeringWheel, hub: m.steeringWheel };
      part('_steering_wheel', 'steering wheel', wheelMaterials, columnPins + [w.piece for w in wheelSolids], {
        grip: 'polymer-black',
        hub: 'plastic-black',
      }, motion=k.motion.turn(columnPins, 1.9), byPiece={
        [w.piece.id]: k.filling(wheelMaterials[w.piece.slot], w.piece, w.volume)
        for w in wheelSolids
      }) + authoring.smooth,
    ],
}
