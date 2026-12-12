// The classic 4x4's controls under the body: the steering from the bulkhead to the swivels, the Panhard rod that holds
// the front axle across the car, the brake servo, the master cylinders and the brake lines and hoses, the heater and the
// wipers' motor and rack, and the wiring's looms. Where each stands on the reference car is not sourced: each is drawn on the driver's side or
// in the middle where the drawn parts around it leave room, and weighs what it draws (`kit.libsonnet`, `weigh`), its
// walls and fills estimates for its kind of part.
local k = import 'kit.libsonnet';
local box = k.box;
local m = import 'classic_4x4.materials.libsonnet';
local fittings = import 'classic_4x4.fittings.libsonnet';
local chassis = import 'classic_4x4.chassis.libsonnet';
local seated = import 'classic_4x4.driver.libsonnet';
local s = import 'classic_4x4.spec.libsonnet';
// The driver's side, -1 far and 1 near; a span `a` to `b` out from the middle on it, the same on the other side, and
// one from `a` out on the driver's side across to `b` out on the other.
local side = std.sign(seated.z);
local out(a, b) = if side > 0 then [a, b] else [-b, -a];
local away(a, b) = if side > 0 then [-b, -a] else [a, b];
local across(a, b) = if side > 0 then [-b, a] else [-a, b];
local g = k.grain;
// A strip `width` wide along the line from `a` to `b` in a profile's plane.
local strip(a, b, width) =
  local length = std.sqrt(std.pow(b[0] - a[0], 2) + std.pow(b[1] - a[1], 2));
  local n = [-(b[1] - a[1]) / length * width / 2, (b[0] - a[0]) / length * width / 2];
  [[a[0] - n[0], a[1] - n[1]], [b[0] - n[0], b[1] - n[1]], [b[0] + n[0], b[1] + n[1]], [a[0] + n[0], a[1] + n[1]]];
local knuckle = chassis.placed('front_axle', 'knuckle_near');
local beam = chassis.placed('front_axle', 'beam_near');
local finish = { iron: 'steel-spall-black', steel: 'steel-spall-black', shaft: 'steel-grey', copper: 'steel-bright', loom: 'plastic-black', hose: 'plastic-black' };
local part(suffix, label, pieces, materials, byPiece={}) =
  k.compound('classic_4x4' + suffix, k.weigh(pieces, materials, byPiece), pieces, finish) + { title: 'Classic 4x4 ' + label };
// The steering box stands in the driver's front wheel well, ahead of the tyre and under the inner wing's shelf, and its
// drop arm hangs from it to a drag link that runs back under the well's inner wall to an arm ahead of the driver's
// swivel. A track rod behind the axle's beam and under its links joins arms under both swivels. The shaft comes from
// the bulkhead, over the engine's exhaust on the driver's side, and down through the shelf to the box; the column
// drawn in the cabin stops over the cowl, so the shaft's run through the cowl is not drawn.
local shaft = { y: 1.0975, z: 0.37, outer: 0.47, section: 0.025, turn: 0.96, foot: 1.75, drop: 0.845 };
local steerBox = { x: [1.71, 1.8], y: [0.6, 0.75], z: [0.41, 0.53] };
local dropArm = { x: [1.74, 1.77], y: [0.38, steerBox.y[0]], z: [steerBox.z[0], steerBox.z[0] + g] };
local link = { y: [0.38, 0.41], width: 0.03 };
local dragArm = { x: [knuckle.max[0], knuckle.max[0] + 0.06], z: [0.5, 0.56] };
local track = { x: [1.16, 1.19], y: [0.22, 0.25], arm: [1.19, knuckle.min[0] + 0.03], z: [0.5, 0.56] };
local steeringPieces = [
  box('box', 'iron', [steerBox.x[0], steerBox.y[0], out(steerBox.z[0], steerBox.z[1])[0]], [steerBox.x[1], steerBox.y[1], out(steerBox.z[0], steerBox.z[1])[1]]),
  box('drop_arm', 'steel', [dropArm.x[0], dropArm.y[0], out(dropArm.z[0], dropArm.z[1])[0]], [dropArm.x[1], dropArm.y[1], out(dropArm.z[0], dropArm.z[1])[1]]),
  k.yPrism('drag_link', 'steel', strip([side * (dropArm.z[0] + g / 2), (dropArm.x[0] + dropArm.x[1]) / 2], [side * (dragArm.z[0] + dragArm.z[1]) / 2, (dragArm.x[0] + dragArm.x[1]) / 2], link.width), link.y),
  box('drag_arm', 'steel', [dragArm.x[0], link.y[0], out(dragArm.z[0], dragArm.z[1])[0]], [dragArm.x[1], link.y[1], out(dragArm.z[0], dragArm.z[1])[1]]),
  box('track_rod', 'steel', [track.x[0], track.y[0], -track.z[0] - 0.03], [track.x[1], track.y[1], track.z[0] + 0.03]),
] + k.bothSides([
  // Each arm under a swivel meets its knuckle's underside.
  box('track_arm', 'steel', [track.arm[0], track.y[0], track.z[0]], [track.arm[1], knuckle.min[1], track.z[1]]),
]) + [
  box('shaft_bulkhead', 'shaft', [0.7, shaft.y - shaft.section / 2, out(shaft.z - shaft.section / 2, shaft.z + shaft.section / 2)[0]], [0.88, shaft.y + shaft.section / 2, out(shaft.z - shaft.section / 2, shaft.z + shaft.section / 2)[1]]),
  k.yPrism('shaft_cross', 'shaft', strip([side * shaft.z, 0.88], [side * shaft.outer, shaft.turn], shaft.section), [shaft.y - shaft.section / 2, shaft.y + shaft.section / 2]),
  k.bar('shaft_run', 'shaft', [shaft.turn, shaft.y], [shaft.foot, shaft.drop], shaft.section, out(shaft.outer - shaft.section / 2, shaft.outer + shaft.section / 2)),
  box('shaft_foot', 'shaft', [shaft.foot - shaft.section / 2, steerBox.y[1], out(shaft.outer - shaft.section / 2, shaft.outer + shaft.section / 2)[0]], [shaft.foot + shaft.section / 2, shaft.drop, out(shaft.outer - shaft.section / 2, shaft.outer + shaft.section / 2)[1]]),
];
// The Panhard rod runs ahead of the beam from a bracket on the beam on the driver's side, ahead of the sump, up to one
// beside the other front rail, under it.
local panhard = { x: [1.56, 1.59], axle: [0.33, 0.39], y: [0.32, 0.36], frame: { y: [0.46, 0.52], z: [0.32, 0.366] } };
local panhardPieces = [
  box('axle_bracket', 'steel', [beam.max[0], panhard.y[0], out(panhard.axle[0], panhard.axle[1])[0]], [panhard.x[1], panhard.y[1], out(panhard.axle[0], panhard.axle[1])[1]]),
  box('frame_bracket', 'steel', [panhard.x[0], panhard.frame.y[0], away(panhard.frame.z[0], panhard.frame.z[1])[0]], [panhard.x[1], panhard.frame.y[1], away(panhard.frame.z[0], panhard.frame.z[1])[1]]),
  k.xPrism('rod', 'steel', strip([(panhard.y[0] + panhard.y[1]) / 2, side * (panhard.axle[0] + panhard.axle[1]) / 2], [(panhard.frame.y[0] + panhard.frame.y[1]) / 2, -side * (panhard.frame.z[0] + panhard.frame.z[1]) / 2], g), panhard.x),
];
// The pedals' box stands on the bulkhead's engine side behind the pedals, the vacuum servo on it ahead of the brake
// pedal and the brake's master cylinder ahead of that, under the engine's bank, and the clutch's master cylinder beside
// it ahead of the clutch pedal. One line runs back from them under the driver's side rail to the rear axle. The front
// line runs out from the brake's master cylinder to the wheel well's wall in the engine bay, down it, forward along its
// foot to ahead of the front differential and across under the sump to the other wall; from each end a hose passes
// through the wall to the brake on its swivel.
local servo = { x: [0.75, 0.9], y: 0.835, z: 0.28, radius: 0.09 };
local brakeMaster = { x: [servo.x[1], 1.1], radius: 0.022, boreMm: 22.2 };
local clutchMaster = { x: [servo.x[0], 0.95], y: 0.845, z: 0.459, radius: 0.02, boreMm: 19.05 };
local pedalBox = { x: [0.7, servo.x[0]], y: [0.72, 0.96], z: [0.2, 0.52] };
local rail = chassis.rail;
local wellWall = s.frontWell.face - 0.04;
local sump = chassis.placed('engine', 'sump');
local disc = chassis.placed('front_axle', 'disc_near');
local caliper = chassis.placed('front_axle', 'caliper_near');
local frontLine = {
  x: brakeMaster.x[1],
  y: [sump.min[1] - g, sump.min[1]],
  z: [wellWall - g, wellWall],
  cross: [disc.max[0], disc.max[0] + g],
};
local brakePieces = [
  box('pedal_box', 'steel', [pedalBox.x[0], pedalBox.y[0], out(pedalBox.z[0], pedalBox.z[1])[0]], [pedalBox.x[1], pedalBox.y[1], out(pedalBox.z[0], pedalBox.z[1])[1]]),
  k.turned('servo', 'steel', 'x', k.disc(servo.radius, servo.x[0], servo.x[1]), [0, servo.y, side * servo.z]),
  k.turned('brake_master', 'iron', 'x', k.disc(brakeMaster.radius, brakeMaster.x[0], brakeMaster.x[1]), [0, servo.y, side * servo.z]),
  k.turned('clutch_master', 'iron', 'x', k.disc(clutchMaster.radius, clutchMaster.x[0], clutchMaster.x[1]), [0, clutchMaster.y, side * clutchMaster.z]),
  box('rear_line', 'steel', [rail.run[0], rail.frontRun[0] - g, out(rail.inner, rail.inner + g)[0]], [rail.run[1], rail.frontRun[0], out(rail.inner, rail.inner + g)[1]]),
  box('front_line_out', 'steel', [frontLine.x, servo.y - g / 2, out(servo.z, frontLine.z[0])[0]], [frontLine.x + g, servo.y + g / 2, out(servo.z, frontLine.z[0])[1]]),
  box('front_line_down', 'steel', [frontLine.x, frontLine.y[0], out(frontLine.z[0], frontLine.z[1])[0]], [frontLine.x + g, servo.y + g / 2, out(frontLine.z[0], frontLine.z[1])[1]]),
  box('front_line_along', 'steel', [frontLine.x + g, frontLine.y[0], out(frontLine.z[0], frontLine.z[1])[0]], [frontLine.cross[0], frontLine.y[1], out(frontLine.z[0], frontLine.z[1])[1]]),
  box('front_line_across', 'steel', [frontLine.cross[0], frontLine.y[0], -wellWall], [frontLine.cross[1], frontLine.y[1], wellWall]),
] + k.bothSides([
  box('front_hose', 'hose', [frontLine.cross[0], frontLine.y[0], wellWall], [frontLine.cross[1], frontLine.y[1], caliper.min[2]]),
]);
// The heater stands on the bulkhead's engine side in the middle, its matrix and blower inside its case, and the wipers'
// motor on the other side of the middle from the driver, driving the rack that runs across under the cowl.
local heater = { x: [0.7, 0.84], y: [0.9, 1.11], z: 0.17 };
local heaterPieces = [
  box('case', 'steel', [heater.x[0], heater.y[0], -heater.z], [heater.x[1], heater.y[1], heater.z]),
  box('matrix', 'copper', [heater.x[0] + 0.005, 0.92, -0.12], [0.755, 1.08, 0.12]),
  // The blower ahead of the matrix, its fan on its motor's shaft, weighed as the motor.
  k.turned('blower', 'steel', 'z', k.disc(0.04, away(0.06, 0.14)[0], away(0.06, 0.14)[1]), [0.8, 1.0, 0]),
];
local wiper = { x: [0.72, 0.8], y: 1.0, z: [0.3, 0.45], rack: { x: [0.7, 0.7 + g], y: [1.12, 1.12 + g], z: [0.55, 0.4] } };
local wiperPieces = [
  k.turned('motor', 'steel', 'z', k.disc(0.04, away(wiper.z[0], wiper.z[1])[0], away(wiper.z[0], wiper.z[1])[1]), [(wiper.x[0] + wiper.x[1]) / 2, wiper.y, 0]),
  box('gear', 'iron', [wiper.rack.x[0], wiper.y + 0.04, away(0.36, 0.42)[0]], [wiper.rack.x[0] + 0.05, wiper.rack.y[0], away(0.36, 0.42)[1]]),
  box('rack', 'steel', [wiper.rack.x[0], wiper.rack.y[0], across(wiper.rack.z[0], wiper.rack.z[1])[0]], [wiper.rack.x[1], wiper.rack.y[1], across(wiper.rack.z[0], wiper.rack.z[1])[1]]),
];
// The wiring's looms where the drawn parts leave them a run: one along the inner wing's shelf on the side away from the
// steering, to the lamps, and one under the driver's side rail beside the brake line, to the tail. The looms behind
// the facia and along the bulkhead are not drawn, as the facia, the heater and the pedals' box fill the room they run in.
local loomPieces = [
  box('engine_bay', 'loom', [0.88, 0.82, away(0.5, 0.5 + g)[0]], [1.8, 0.82 + g, away(0.5, 0.5 + g)[1]]),
  box('rear', 'loom', [rail.run[0], rail.frontRun[0] - g, out(rail.inner + g, rail.inner + 2 * g)[0]], [rail.run[1], rail.frontRun[0], out(rail.inner + g, rail.inner + 2 * g)[1]]),
];
{
  rows: [
    part('_steering', 'steering gear', steeringPieces, {
      // A cast-iron box of gears; forged arms drawn at about their section; tubes for the links; a solid shaft.
      iron: m.gearCase,
      steel: m.tube(30, 4, link.width),
      shaft: m.roundBar(19, shaft.section),
    }, {
      drop_arm: m.forged,
      drag_arm: m.forged,
      track_arm_near: m.forged,
      track_arm_far: m.forged,
      track_rod: m.tube(30, 4, track.y[1] - track.y[0]),
    }),
    part('_panhard_rod', 'Panhard rod', panhardPieces, {
      steel: m.boxSection(panhard.axle[1] - panhard.axle[0], panhard.y[1] - panhard.y[0], m.linkWallMm),
    }, {
      rod: m.tube(40, 4, g),
      frame_bracket: m.hollowBox([panhard.x[1] - panhard.x[0], panhard.frame.y[1] - panhard.frame.y[0], panhard.frame.z[1] - panhard.frame.z[0]], m.linkWallMm),
    }),
    // The pedals' box carries the throttle's, the choke's and the speedometer's cables, the brake's master cylinder the
    // hydraulics' fluid, the wiper motor the washer, and the engine bay's loom the battery's cables
    // (`classic_4x4.fittings.libsonnet`).
    local pedalSteel = m.hollowBox([pedalBox.x[1] - pedalBox.x[0], pedalBox.y[1] - pedalBox.y[0], pedalBox.z[1] - pedalBox.z[0]], 1.5);
    part('_brakes', 'brake and clutch gear', brakePieces, {
      steel: pedalSteel,
      iron: m.boredIron(brakeMaster.radius, brakeMaster.boreMm),
    }, {
      pedal_box: pedalSteel + { itemsKg: fittings.controlCables },
      brake_master: m.boredIron(brakeMaster.radius, brakeMaster.boreMm) + { itemsKg: fittings.hydraulics },
      servo: m.can(servo.radius, servo.x[1] - servo.x[0], 1.2),
      clutch_master: m.boredIron(clutchMaster.radius, clutchMaster.boreMm),
      rear_line: m.tube(4.76, 0.7, g),
      front_line_out: m.tube(4.76, 0.7, g),
      front_line_down: m.tube(4.76, 0.7, g),
      front_line_along: m.tube(4.76, 0.7, g),
      front_line_across: m.tube(4.76, 0.7, g),
      // A brake hose about 10.5 mm across round a 3.2 mm bore (estimates).
      front_hose_near: m.hose(10.5, 3.2, g),
      front_hose_far: m.hose(10.5, 3.2, g),
    }),
    part('_heater', 'heater', heaterPieces, {
      steel: m.hollowBox([heater.x[1] - heater.x[0], heater.y[1] - heater.y[0], 2 * heater.z], 0.8),
      copper: m.matrix,
    }, { blower: m.motor }),
    part('_wipers', 'wiper motor and rack', wiperPieces, {
      steel: m.motor,
      iron: m.gearCase,
    }, {
      motor: m.motor + { itemsKg: fittings.washer },
      // The rack's tube round the cable it drives the wheel boxes by.
      rack: { kgPerM3: m.tube(12.7, 1, g).kgPerM3 + m.roundBar(6, g).kgPerM3 },
    }),
    part('_wiring', 'wiring', loomPieces, { loom: m.loom(20, g) }, { engine_bay: m.loom(20, g) + { itemsKg: fittings.batteryCables } }),
  ],
}
