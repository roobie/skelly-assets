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
local seats = import 'classic_4x4.seats.libsonnet';
local shape = (import 'car-shape.libsonnet')(s);
// The driver sits on the far side.
local driver = -seats.frontSeat[2];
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
// An estimate of the early two-door's wheel, 0.38 m across, square to a column raked 40 degrees below level. The low
// seats lift a driver's knees to the dash's height and the driver's seat back tips forward under the wheel, so the
// wheel stands high and forward: lower, larger or further back, its rim would meet the knees or the tipping back
// (`changes/`).
local wheel = {
  hub: [0.34, 1.28, driver],
  radius: 0.19,
  column: 0.025,
  rake: 40 * std.pi / 180,
  // The wheel's own up and the column's forward line, in (x, y).
  up: [std.sin(self.rake), std.cos(self.rake)],
  along: [std.cos(self.rake), -std.sin(self.rake)],
  at(r, angle): [self.hub[0] + r * std.cos(angle) * self.up[0], self.hub[1] + r * std.cos(angle) * self.up[1], self.hub[2] + r * std.sin(angle)],
  // The top of the column's section where it passes `x`.
  columnTop(x): self.hub[1] + (x - self.hub[0]) * self.along[1] / self.along[0] + self.column / self.along[0],
};
// The nacelle stands on the facia's top ahead of the driver, its back sloping under the windscreen, its hood
// overhanging the dials' board, which stands over the column where the column meets the facia.
local nacelle = { z: [driver - 0.15, driver + 0.16], top: 1.32, board: [1.2, 1.29] };
assert wheel.columnTop(face - 0.016) <= nacelle.board[0] : 'the column must pass under the dials board';
local rimBoxes = 36;
// The spokes dip a little below the hub's level on their way out, as the early wheel's do.
local spokeDip = 15 * std.pi / 180;
local pedal = {
  pad: { x: [0.48, 0.515], y: [s.floor + 0.05, s.floor + 0.17], half: 0.045 },
  clutch: driver - 0.13,
  brake: driver + 0.03,
};
local finish = { trim: 'plastic-black', pad: 'vinyl-black', dark: 'steel-spall-black', rubber: 'rubber-black' };
{
  rows(title):
    local part(suffix, label, massKg, pieces, partFinish=finish) = k.compound('classic_4x4' + suffix, massKg, pieces, partFinish) + { title: title + ' ' + label };
    [
      // An estimate: a pressed steel facia, its padding and the pedal box.
      part('_dashboard', 'dashboard', 18, [
        box('facia', 'trim', [face, bottom, -half], [s.cowl, top, half]),
        box('roll', 'pad', [face - k.grain, top - 2 * k.grain, -half], [face, top, half]),
        // The centre panel runs down from the facia to the tunnel, over the gearbox's front.
        box('centre', 'trim', [face, shape.tunnel.top, -0.16], [s.cowl, bottom, 0.16]),
        k.prism('nacelle', 'trim', [[face, top], [s.cowl - 0.01, top], [s.cowl - 0.01, top + 0.04], [glassAt(nacelle.top) - 0.02, nacelle.top], [face, nacelle.top]], nacelle.z),
        box('nacelle_hood', 'trim', [face - k.grain, nacelle.board[1], nacelle.z[0]], [face, nacelle.top, nacelle.z[1]]),
        local from = [wheel.hub[0] + 0.06 * wheel.along[0], wheel.hub[1] + 0.06 * wheel.along[1]];
        local to = [s.cowl - 0.02, wheel.hub[1] + (s.cowl - 0.02 - wheel.hub[0]) * wheel.along[1] / wheel.along[0]];
        k.bar('column', 'dark', from, to, 2 * wheel.column, [driver - wheel.column, driver + wheel.column]),
      ] + std.flattenArrays([
        // Each pedal hangs on an arm from the facia's underside.
        [
          box(p[0] + '_pad', 'rubber', [pedal.pad.x[0], pedal.pad.y[0], p[1] - pedal.pad.half], [pedal.pad.x[1], pedal.pad.y[1], p[1] + pedal.pad.half]),
          k.bar(p[0] + '_arm', 'dark', [pedal.pad.x[1] - 0.01, pedal.pad.y[1] - 0.02], [s.cowl - 0.03, bottom], k.grain, [p[1] - 0.016, p[1] + 0.016]),
        ]
        for p in [['clutch', pedal.clutch], ['brake', pedal.brake]]
      ]) + [
        k.bar('accelerator', 'rubber', [0.42, s.floor + 0.025], [0.58, s.floor + 0.13], k.grain, [driver + 0.14, driver + 0.2]),
      ], finish),
      // The dials, needles and lamps, drawn on a grain of their own because a needle is millimetres across and would
      // vanish at the car's. Their boards stand on the facia's face: one in the nacelle, one at the facia's centre.
      local board = [face - 0.016, face];
      local dial(n, z, y, r, needles) = [
        k.turned('bezel_' + n, 'bezel', 'x', k.annulus(r - 0.006, r, board[0] - 0.008, board[0]), [0, y, z]),
        k.turned('face_' + n, 'dial', 'x', k.disc(r - 0.006, board[0] - 0.004, board[0]), [0, y, z]),
      ] + [
        local at = [std.cos(needle[1]), std.sin(needle[1])];
        local reach = 0.8 * (r - 0.006);
        local w = 0.004;
        k.xPrism('needle_' + needle[0], 'needle', [
          [y + w * at[1], z - w * at[0]],
          [y + reach * at[0] + w * at[1], z + reach * at[1] - w * at[0]],
          [y + reach * at[0] - w * at[1], z + reach * at[1] + w * at[0]],
          [y - w * at[1], z + w * at[0]],
        ], [board[0] - 0.008, board[0] - 0.004])
        // `needle[1]` is its angle in the board's (up, near) plane.
        for needle in needles
      ];
      local dialY = (nacelle.board[0] + nacelle.board[1]) / 2;
      local centreY = 0.98;
      // The six warning lamps, top to bottom; which lamp is which colour is not sourced.
      local lamps = ['red', 'amber', 'green', 'blue', 'amber', 'red'];
      part('_instruments', 'instruments', 2, [
        box('nacelle_board', 'board', [board[0], nacelle.board[0], nacelle.z[0] + 0.01], [board[1], nacelle.board[1], nacelle.z[1] - 0.01]),
        box('centre_board', 'board', [board[0], centreY - 0.05, -0.19], [board[1], centreY + 0.05, 0.19]),
      ] + dial('speedometer', driver - 0.08, dialY, 0.045, [['speed', 0.7]])
      // The second dial carries the water temperature's needle and the fuel's.
      + dial('gauges', driver + 0.08, dialY, 0.045, [['temperature', 1.9], ['fuel', -1.9]])
      + [
        k.turned('lamp_' + i, lamps[i], 'x', k.disc(0.006, board[0] - 0.006, board[0]), [0, nacelle.board[1] - 0.012 - 0.016 * i, driver])
        for i in std.range(0, std.length(lamps) - 1)
      ]
      // The clock on the left of the centre, and the blanks for three more instruments.
      + dial('clock', -0.135, centreY, 0.035, [['hours', 2.2], ['minutes', 0.3]])
      + [
        k.turned('blank_' + i, 'dial', 'x', k.disc(0.035, board[0] - 0.004, board[0]), [0, centreY, [-0.045, 0.045, 0.135][i]])
        for i in [0, 1, 2]
      ], {
        board: 'steel-spall-black', bezel: 'steel-bright', dial: 'plastic-black', needle: 'plastic-white',
        red: 'plastic-red', amber: 'plastic-amber', green: 'plastic-green', blue: 'plastic-blue',
      }) + { voxelGrain: instrumentGrain },
      // The rim is a ring of short boxes standing closer than their width, so it reads unbroken, and two spokes reach
      // it from the boss.
      part('_steering_wheel', 'steering wheel', 3, [
        local at = wheel.at(wheel.radius, 2 * std.pi * i / rimBoxes);
        box('rim_' + i, 'grip', [at[0] - 0.02, at[1] - 0.02, at[2] - 0.02], [at[0] + 0.02, at[1] + 0.02, at[2] + 0.02])
        for i in std.range(0, rimBoxes - 1)
      ] + [
        box('boss', 'hub', [wheel.hub[0] - 0.045, wheel.hub[1] - 0.045, wheel.hub[2] - 0.05], [wheel.hub[0] + 0.045, wheel.hub[1] + 0.045, wheel.hub[2] + 0.05]),
      ] + [
        local at = wheel.at((0.3 + 0.14 * i) * wheel.radius, side * (std.pi / 2 + spokeDip));
        box('spoke_%s_%d' % [if side > 0 then 'near' else 'far', i], 'hub', [at[0] - 0.016, at[1] - 0.016, at[2] - 0.016], [at[0] + 0.016, at[1] + 0.016, at[2] + 0.016])
        for side in [-1, 1]
        for i in std.range(0, 4)
      ], { grip: 'polymer-black', hub: 'plastic-black' }),
    ],
}
