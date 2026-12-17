local frame = import 'frame.libsonnet';
local k = import 'kit.libsonnet';
local driveline = import 'driveline.libsonnet';
local fluids = import 'fluids.libsonnet';
local vehicle = import 'classic_4x4.placements.libsonnet';
local s = import 'classic_4x4.spec.libsonnet';
local m = import 'classic_4x4.materials.libsonnet';
local chassis = import 'classic_4x4.chassis.libsonnet';
local classic = import 'classic_4x4.pressings.libsonnet';
local roof = import 'classic_4x4.roof.libsonnet';
local pressings = classic.rows(vehicle.title) + (import 'classic_4x4.dash.libsonnet').rows(vehicle.title) + roof.rows(vehicle.title);
local own = [row.id for row in pressings] + classic.replaced;
// The shared body's parts as this car presses them, with the hardware it fits inside its doors and the frame under its
// roof.
local doors = import 'classic_4x4.doors.libsonnet';
local body = s + {
  partPieces: { _front_door: doors.pieces, _shell: roof.pieces },
  partMaterials+: { _front_door+: { pieces+: doors.materials }, _shell+: { pieces+: roof.materials } },
};
local frontAxle = driveline.axles.drive_axle_light;
// D-3GWOZFJJJO4ZJNNQ: ruled kerb weight less what the parts weigh, mass no source yet places; half on each axle.
local ballast = { kg: s.kerb.kg - 1443.5, decision: 'D-3GWOZFJJJO4ZJNNQ' };
local finish = { steel: 'steel-grey' };
// The transfer case stands from the centre's ground clearance up to the gearbox, its rear output on the centreline at
// the case's foot. The front output stands forward of the exhaust's front end, low beside the case at the front
// differential's pinion, and the front shaft runs level from it into the back of that differential, as a shaft ends
// inside the unit it drives. The rear shaft falls from the rear output to the rear differential's pinion and ends
// inside it as deep as the shared rear shafts do (`seating.libsonnet`).
local outputHalf = s.transferOutputHalf;
local frontOutput = [s.transferX[1] - 0.2, s.transferX[1]];
local diffBack = s.frontAxle - frontAxle.diff.x;
local axles = import 'classic_4x4.axle.libsonnet';
local rearDiffFront = s.rearAxle + axles.diff.x;
local transferPieces = [
  k.box('case', 'steel', [s.transferX[0], s.centreClearance, -0.12], [s.transferX[1], s.gearboxBase, 0.12]),
  k.box('front_output', 'steel', [frontOutput[0], s.pinionY - outputHalf, 0.12], [frontOutput[1], s.pinionY + outputHalf, frontAxle.diffZ + 0.07]),
];
// The transfer half of the LT95 (`classic_4x4.lt95.libsonnet`), its case cast in one with the gearbox's (`changes/`), so
// cast iron as that is: each box's walls round the gears it carries, its top the gearbox's floor where it meets the
// gearbox, and the front output's inner face the case's wall.
local lt95 = import 'classic_4x4.lt95.libsonnet';
local transferCase =
  local gearbox = chassis.fitted('gearbox');
  local boundsOf(pieces, id, at=[0, 0, 0]) = k.bounds(k.moved([p for p in pieces if p.id == id][0], at));
  local case = boundsOf(transferPieces, 'case');
  local output = boundsOf(transferPieces, 'front_output');
  local size(b) = [b.max[a] - b.min[a] for a in [0, 1, 2]];
  local underGearbox = lt95.sharedM2(case, boundsOf(gearbox.pieces, 'case', gearbox.at));
  k.compound('classic_4x4_transfer_case', k.weigh(transferPieces, {}, {
    case: m.castCase(size(case), lt95.wallMm, lt95.kg(lt95.transferItems), underGearbox),
    front_output: m.castCase(size(output), lt95.wallMm, lt95.kg(lt95.frontOutputItems), lt95.sharedM2(case, output)),
  }), transferPieces, finish) + { title: 'Classic 4x4 transfer case' };
// Each shaft carries a universal joint at either end and a slip joint, weighed as the steel parts they are rather than
// drawn, as they stand inside the units the shaft runs into, each volume counted once (all estimates, in millimetres).
// A joint is its flange yoke's 95 mm flange 8 mm thick; four ears, its two yokes', each a block 40 by 30 by 15 mm bored
// through 28 mm for a cap; its spider, a cross of two pins 16 mm across and 75 mm long, less the Steinmetz solid where
// they cross (16/3 of the pins' radius cubed); and on each pin a cap 28 mm across and 20 mm long, a 3 mm floor and a
// 3 mm wall round the pin's end, the 16-to-22 mm ring between them eight tenths needle rollers. The slip joint is a
// splined shaft 30 mm across at the splines' root inside a sleeve 50 mm across bored 35 mm at their tips, both 150 mm
// long, the ring between root and tip taken as full of steel, the shaft's teeth and the sleeve's filling it between them.
local shaftItemsKg =
  local ear = m.blockKg(m.density.steel, [40, 30, 15]) - m.steelDiscKg(28, 0, 15);
  local spider = 2 * m.steelDiscKg(16, 0, 75) - 16 / 3 * std.pow(8 / 1000, 3) * m.density.steel;
  local cap = m.steelDiscKg(28, 22, 17) + m.steelDiscKg(28, 0, 3) + 0.8 * m.steelDiscKg(22, 16, 17);
  local joint = m.steelDiscKg(95, 0, 8) + 4 * ear + spider + 4 * cap;
  local slip = m.steelDiscKg(50, 35, 150) + m.steelDiscKg(35, 0, 150);
  2 * joint + slip;
local frontShaftPieces = [
  k.turned('tube', 'steel', 'x', k.disc(driveline.propShaftRadius, frontOutput[1], diffBack + 0.02), [0, s.pinionY, frontAxle.diffZ]),
];
// A sloping shaft is drawn as the square bar its round tube fills, cut square to its length, so the rear one's end
// stands back by its slope where its lower edge reaches furthest into the differential.
local shaftSide = 2 * driveline.propShaftRadius;
local rearShaftEnd =
  local run = s.transferX[0] - rearDiffFront;
  local rise = s.rearOutputY - s.pinionY;
  rearDiffFront - 0.04 + shaftSide / 2 * rise / std.sqrt(run * run + rise * rise);
local rearShaftPieces = [
  k.bar('tube', 'steel', [rearShaftEnd, s.pinionY], [s.transferX[0], s.rearOutputY], shaftSide, [-shaftSide / 2, shaftSide / 2]),
];
// The liquids it carries at its kerb weight: the tank filled to 90 %, as a kerb mass counts it, the sump's
// oil standing a quarter of its depth, the gear oil a third of each case's depth in half the room its gears leave, and
// so too in each axle's differential, and coolant through the radiator's side tanks, a fifth of its core where the
// tubes run among the fins, and a tenth of the block as its water jacket (estimates, but the fuel's fill). The front
// axle's swivel housings hold oil too, which is not drawn, as a liquid's box cannot stand inside their balls.
local holder(id, ids, level, share=1) = local part = chassis.fitted(id); fluids.holder(id, part, ids, part.at, level, share);
local liquids = [
  fluids.liquid('classic_4x4_fuel', 'Classic 4x4 fuel', m.fluids.petrol, [holder('fuel_tank', ['body'], 0.9)]),
  fluids.liquid('classic_4x4_engine_oil', 'Classic 4x4 engine oil', m.fluids.oil, [holder('engine', ['sump'], 0.25)]),
  fluids.liquid('classic_4x4_gear_oil', 'Classic 4x4 gear oil', m.fluids.gearOil, [
    holder('gearbox', ['case'], 1 / 3, 0.5),
    fluids.holder('transfer_case', { pieces: transferPieces, finish: finish }, ['case'], [0, 0, 0], 1 / 3, 0.5),
  ]),
  fluids.liquid('classic_4x4_front_axle_oil', 'Classic 4x4 front axle oil', m.fluids.gearOil, [holder('front_axle', ['diff'], 1 / 3, 0.5)]),
  fluids.liquid('classic_4x4_rear_axle_oil', 'Classic 4x4 rear axle oil', m.fluids.gearOil, [holder('rear_axle', ['diff'], 1 / 3, 0.5)]),
  fluids.liquid('classic_4x4_coolant', 'Classic 4x4 coolant', m.fluids.coolant, [
    holder('radiator', ['tank_near', 'tank_far'], 1),
    holder('radiator', ['core'], 1, 0.2) + { name: 'radiator_core' },
    holder('engine', ['block'], 1, 0.1),
  ]),
];
frame.vehicleRows({ tags: { 'vehicle-body': ['car'] } }, std.filter(function(row) !std.member(own, row.id), (import 'car-body.libsonnet').rows('classic_4x4', vehicle.title, body)) + pressings + (import 'classic_4x4.seats.libsonnet').rows(vehicle.title) + chassis.rows + (import 'classic_4x4.controls.libsonnet').rows + liquids + [
  (import 'classic_4x4.engine.libsonnet').row,
  (import 'classic_4x4.gearbox.libsonnet').row,
  (import 'classic_4x4.radiator.libsonnet').row,
  (import 'classic_4x4.tank.libsonnet').row,
  (import 'classic_4x4.exhaust.libsonnet').row,
  transferCase,
  k.compound('classic_4x4_front_shaft', k.weigh(frontShaftPieces, { steel: m.propTube(driveline.propShaftRadius) + { itemsKg: shaftItemsKg } }), frontShaftPieces, finish) + { title: 'Classic 4x4 front shaft' },
  k.compound('classic_4x4_rear_shaft', k.weigh(rearShaftPieces, { steel: m.tube(1000 * shaftSide, 2, shaftSide) + { itemsKg: shaftItemsKg } }), rearShaftPieces, finish) + { title: 'Classic 4x4 rear shaft' },
] + [k.ballasted(row, ballast.kg / 2, ballast.decision) for row in axles.rows])
