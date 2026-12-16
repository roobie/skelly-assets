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
  rake: 35 * std.pi / 180,
  // The wheel's own up and the column's forward line, in (x, y).
  up: [std.sin(self.rake), std.cos(self.rake)],
  along: [std.cos(self.rake), -std.sin(self.rake)],
};
// The nacelle stands on the facia's top ahead of the driver, its back sloping under the windscreen, a cowl over each of
// the dials on its face (in the instruments). The dials' board stands where the seated eye, looking level down the road, sees the dials'
// bottom edge `glance` under its line: a glance of the eyes alone, without the head tipping, as the dials of a car are
// set to be read. The eye's lines to the dials' edges then pass inside the wheel at rest and under the hood, and the
// nacelle stays under the eye's line over the bonnet. That holds for the edges' sampled points, not for the bezels or
// the wheel turned.
local glance = 33 * std.pi / 180;
local nacelle = {
  z: [driver - 0.15, driver + 0.16],
  local eye = seated.pose.eye,
  local bottom = eye[1] - std.tan(glance) * (face - 0.024 - eye[0]),
  board: [bottom - 0.003, self.board[0] + 0.096],
  top: self.board[1] + 0.03,
};
assert glassAt(nacelle.top) - 0.02 > face : 'the nacelle must stand under the windscreen';
// The wheel lies square to the raked column, askew in the car, so each of its solids is the planes bounding it cut out of
// the z prism round the points `hull` it lies inside. `weigh` measures a cut solid as that prism, so each weighs its own
// `volume` (`k.filling`).
local v = (import 'tools/packages/thing-authoring-tool/compound.libsonnet').vec;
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
// The rim is an octagon in section swept round the hub in segments, each one solid to draw and to collide with: enough
// that it reads round from the seat, few enough that the wheel costs no more than the instruments do.
local rimSegments = 32;
local rimSegment(i) =
  local step = 2 * std.pi / rimSegments;
  local from = step * i;
  local to = step * (i + 1);
  local mid = step * (i + 0.5);
  local centre = v.add(wheel.hub, v.mul(around.out(mid), wheel.radius));
  local corner = wheel.rim / std.cos(std.pi / 8);
  solid('rim_' + i, 'grip', [
    bound(v.add(v.mul(around.out(mid), std.cos(j * std.pi / 4)), v.mul(around.along, std.sin(j * std.pi / 4))), centre, wheel.rim)
    for j in std.range(0, 7)
  ] + [bound(v.mul(around.round(from), -1), wheel.hub, 0), bound(around.round(to), wheel.hub, 0)], [
    around.at(around.out(a), r / std.cos(step / 2), t)
    for a in [from, to]
    for r in [wheel.radius - corner, wheel.radius + corner]
    for t in [-corner, corner]
  ], octagon(wheel.rim) * wheel.radius * step);
// The boss, an octagon round the column reaching from in front of the rim's plane back to the column's end, and the two
// flat spokes, which dip a little below the hub's level on their way out to the rim's middle, as the early wheel's do.
local boss = { radius: 0.04, back: 0.045, front: 0.06 };
local bossSolid =
  local corner = boss.radius / std.cos(std.pi / 8);
  solid('boss', 'hub', [
    bound(around.out((j + 0.5) * std.pi / 4), wheel.hub, boss.radius)
    for j in std.range(0, 7)
  ] + [bound(around.along, wheel.hub, boss.front), bound(v.mul(around.along, -1), wheel.hub, boss.back)], [
    around.at(around.out(j * std.pi / 4), corner, t)
    for j in std.range(0, 7)
    for t in [-boss.back, boss.front]
  ], octagon(boss.radius) * (boss.back + boss.front));
local spoke = { width: 0.03, thick: 0.012, dip: 15 * std.pi / 180 };
local spokeSolid(side) =
  local angle = side * (std.pi / 2 + spoke.dip);
  local out = around.out(angle);
  local round = around.round(angle);
  solid('spoke_' + (if side > 0 then 'near' else 'far'), 'hub', [
    bound(out, wheel.hub, wheel.radius),
    bound(v.mul(out, -1), wheel.hub, -boss.radius),
    bound(round, wheel.hub, spoke.width / 2),
    bound(v.mul(round, -1), wheel.hub, spoke.width / 2),
    bound(around.along, wheel.hub, spoke.thick / 2),
    bound(v.mul(around.along, -1), wheel.hub, spoke.thick / 2),
  ], [
    v.add(around.at(out, r, t), v.mul(round, u))
    for r in [boss.radius, wheel.radius]
    for u in [-spoke.width / 2, spoke.width / 2]
    for t in [-spoke.thick / 2, spoke.thick / 2]
  ], spoke.width * spoke.thick * (wheel.radius - boss.radius));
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
// The facia's pressing is painted the body's colour, as a utility car's bare metal inside is; the nacelle round the
// dials stays black, so it throws no glare onto the windscreen or into the eye.
local finish = { paint: s.paint, trim: 'plastic-black', pad: 'vinyl-black', dark: 'steel-spall-black', shaft: 'steel-spall-black', rubber: 'rubber-black' };
{
  // What the driver's fit is judged against (`tools/test/classic-4x4-driver.test.mjs`).
  wheel:: wheel,
  pedal:: pedal,
  speedometer:: [face, (nacelle.board[0] + nacelle.board[1]) / 2],
  rows(title):
    // Each part weighs what it draws, of the materials it is made of.
    local part(suffix, label, materials, pieces, partFinish=finish, motion=null, byPiece={}) = k.compound('classic_4x4' + suffix, k.weigh(pieces, materials, byPiece), pieces, partFinish, motion=motion) + { title: title + ' ' + label };
    [
      // A pressed steel facia under its padded roll, the column and the pedals; the facia carries its switches, clock,
      // lamps, fuse box and flasher (`classic_4x4.fittings.libsonnet`).
      part('_dashboard', 'dashboard', { paint: m.painted(m.steelPanel), trim: m.steelPanel, pad: m.plasticTrim, dark: m.steelBar, rubber: m.pedalPad, shaft: m.roundBar(16, k.grain) }, [
        box('facia', 'paint', [face, bottom, -half], [s.cowl, top, half]),
        box('roll', 'pad', [face - k.grain, top - 2 * k.grain, -half], [face, top, half]),
        // The centre panel runs down from the facia to the tunnel, over the gearbox's front.
        box('centre', 'paint', [face, shape.tunnel.top, -0.16], [s.cowl, bottom, 0.16]),
        k.prism('nacelle', 'trim', [[face, top], [s.cowl - 0.01, top], [s.cowl - 0.01, top + 0.04], [glassAt(nacelle.top) - 0.02, nacelle.top], [face, nacelle.top]], nacelle.z),
        // The column ends at the facia's back; its shaft's run on through the cowl, about 120 mm, is not drawn, as it
        // stands out of sight behind the facia.
        local from = [wheel.hub[0] + 0.06 * wheel.along[0], wheel.hub[1] + 0.06 * wheel.along[1]];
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
      ], finish, byPiece={ facia: m.painted(m.steelPanel) + { itemsKg: fittings.facia } }),
      // The dials, needles and lamps, drawn on a grain of their own because a needle is millimetres across and would
      // vanish at the car's. Their boards stand on the facia's face: one in the nacelle, one at the facia's centre.
      local board = [face - 0.016, face];
      // A white bar on a dial's face, out from `from` to `to` of the face's radius `r` at `angle` in degrees round from
      // the dial's top toward +z: a needle from the middle, or a mark of the scale round the face's rim, which the eye
      // reads a needle's place against where the 4 mm grain draws no figures.
      local mark(id, y, z, r, angle, from, to, half) =
        local at = [std.cos(angle * std.pi / 180), std.sin(angle * std.pi / 180)];
        k.xPrism(id, 'needle', [
          [y + from * r * at[0] + half * at[1], z + from * r * at[1] - half * at[0]],
          [y + to * r * at[0] + half * at[1], z + to * r * at[1] - half * at[0]],
          [y + to * r * at[0] - half * at[1], z + to * r * at[1] + half * at[0]],
          [y + from * r * at[0] - half * at[1], z + from * r * at[1] + half * at[0]],
        ], [board[0] - 0.008, board[0] - 0.004]);
      // A dial's needles, each [name, angle], and the angles of its scale's marks.
      local dial(n, z, y, r, needles, scale) = [
        k.turned('bezel_' + n, 'bezel', 'x', k.annulus(r - 0.006, r, board[0] - 0.008, board[0]), [0, y, z]),
        k.turned('face_' + n, 'dial', 'x', k.disc(r - 0.006, board[0] - 0.004, board[0]), [0, y, z]),
      ] + [
        mark('needle_' + needle[0], y, z, r - 0.006, needle[1], 0, 0.8, 0.004)
        for needle in needles
      ] + [
        mark('scale_' + n + '_' + i, y, z, r - 0.006, scale[i], 0.65, 0.9, 0.003)
        for i in std.range(0, std.length(scale) - 1)
      ];
      // A scale of `count` marks evenly from `from` to `to` degrees.
      local sweep(from, to, count) = [from + (to - from) * i / (count - 1) for i in std.range(0, count - 1)];
      // A nacelle dial's cowl, a moulded ring over the upper part of its bezel standing out from the board to shade the
      // face, wide and shallow enough that the seated eye's lines to the face's edge pass under it. Its arc is cut into
      // convex trapezoids, as a prism must be convex.
      local cowl = { inner: 0.055, outer: 0.061, depth: 0.028, from: -100, to: 100, steps: 6 };
      local cowled(n, z, y) = [
        local a0 = (cowl.from + (cowl.to - cowl.from) * i / cowl.steps) * std.pi / 180;
        local a1 = (cowl.from + (cowl.to - cowl.from) * (i + 1) / cowl.steps) * std.pi / 180;
        k.xPrism('cowl_' + n + '_' + i, 'cowl', [
          [y + cowl.inner * std.cos(a0), z + cowl.inner * std.sin(a0)],
          [y + cowl.outer * std.cos(a0), z + cowl.outer * std.sin(a0)],
          [y + cowl.outer * std.cos(a1), z + cowl.outer * std.sin(a1)],
          [y + cowl.inner * std.cos(a1), z + cowl.inner * std.sin(a1)],
        ], [board[0] - cowl.depth, board[0]])
        for i in std.range(0, cowl.steps - 1)
      ];
      local dialY = (nacelle.board[0] + nacelle.board[1]) / 2;
      local centreY = 0.98;
      // The six warning lamps, top to bottom; which lamp is which colour is not sourced.
      local lamps = ['red', 'amber', 'green', 'blue', 'amber', 'red'];
      part('_instruments', 'instruments', {
        board: m.instrumentBoard, bezel: m.bezel, dial: m.moulded, needle: m.moulded, cowl: m.moulded,
        red: m.moulded, amber: m.moulded, green: m.moulded, blue: m.moulded,
      }, [
        box('nacelle_board', 'board', [board[0], nacelle.board[0], nacelle.z[0] + 0.01], [board[1], nacelle.board[1], nacelle.z[1] - 0.01]),
        box('centre_board', 'board', [board[0], centreY - 0.05, -0.19], [board[1], centreY + 0.05, 0.19]),
      ] + dial('speedometer', driver - 0.08, dialY, 0.045, [['speed', 40]], sweep(-135, 135, 9))
      // The second dial carries the water temperature's needle and the fuel's, each over its own half of the face.
      + dial('gauges', driver + 0.08, dialY, 0.045, [['temperature', -90], ['fuel', 60]], sweep(-150, -30, 3) + sweep(30, 150, 3))
      + cowled('speedometer', driver - 0.08, dialY) + cowled('gauges', driver + 0.08, dialY)
      + [
        k.turned('lamp_' + i, lamps[i], 'x', k.disc(0.006, board[0] - 0.006, board[0]), [0, nacelle.board[1] - 0.012 - 0.016 * i, driver])
        for i in std.range(0, std.length(lamps) - 1)
      ]
      // The clock on the left of the centre, and the blanks for three more instruments, each a plain face in its bezel.
      + dial('clock', -0.135, centreY, 0.035, [['hours', 126], ['minutes', 17]], sweep(0, 270, 4))
      + std.flattenArrays([
        dial('blank_' + i, [-0.045, 0.045, 0.135][i], centreY, 0.035, [], [])
        for i in [0, 1, 2]
      ])
      // The six switches' toggles in a row on the facia under the centre board, each a lever out of its nut; their
      // bodies behind the facia are weighed with it (`classic_4x4.fittings.libsonnet`).
      + std.flattenArrays([
        local z = -0.15 + 0.06 * i;
        local y = centreY - 0.075;
        [
          k.turned('switch_nut_' + i, 'bezel', 'x', k.disc(0.008, face - 0.004, face), [0, y, z]),
          box('switch_' + i, 'bezel', [face - 0.024, y - 0.003, z - 0.003], [face - 0.004, y + 0.003, z + 0.003]),
        ]
        for i in std.range(0, 5)
      ]), {
        board: 'steel-spall-black', bezel: 'steel-bright', dial: 'plastic-black', needle: 'plastic-white', cowl: 'plastic-black',
        red: 'plastic-red', amber: 'plastic-amber', green: 'plastic-green', blue: 'plastic-blue',
      }) + { voxelGrain: instrumentGrain },
      // The wheel is drawn smooth, as the dinghy's rigging is: the car's grain breaks its slim rim into steps, and on the
      // instruments' grain its ring, raked off the lattice, is cut into some 1,400 collision pieces, more than the rest
      // of the car's. It turns 1.9 turns each way to lock, the car's 3.8 lock to lock, on two pins inside its boss on the
      // column's line.
      local columnPins = [
        k.turned('column_' + end[0], 'hub', 'y', k.disc(0.015, -0.015, 0.015), [wheel.hub[0] + end[1] * wheel.along[0], wheel.hub[1] + end[1] * wheel.along[1], wheel.hub[2]])
        for end in [['a', 0.02], ['b', -0.02]]
      ];
      local wheelMaterials = { grip: m.moulded, hub: m.moulded };
      part('_steering_wheel', 'steering wheel', wheelMaterials, columnPins + [w.piece for w in wheelSolids], {
        grip: 'polymer-black',
        hub: 'plastic-black',
      }, motion=k.motion.turn(columnPins, 1.9), byPiece={
        [w.piece.id]: k.filling(wheelMaterials[w.piece.slot], w.piece, w.volume)
        for w in wheelSolids
      }) + { parts: [wheelPart + { smooth: true } for wheelPart in super.parts] },
    ],
}
