local frame = import 'frame.libsonnet';
local k = import 'kit.libsonnet';
local driveline = import 'driveline.libsonnet';
local vehicle = import 'classic_4x4.placements.libsonnet';
local s = import 'classic_4x4.spec.libsonnet';
local m = import 'classic_4x4.materials.libsonnet';
local classic = import 'classic_4x4.pressings.libsonnet';
local pressings = classic.rows(vehicle.title) + (import 'classic_4x4.dash.libsonnet').rows(vehicle.title);
local own = [row.id for row in pressings] + classic.replaced;
local frontAxle = driveline.axles.drive_axle_light;
local finish = { steel: 'steel-grey' };
// The transfer case's front output stands forward of the exhaust's front end; the front shaft runs from it into the
// back of the front differential, as a shaft ends inside the unit it drives.
local frontOutput = [s.transferX[1] - 0.2, s.transferX[1]];
local diffBack = s.frontAxle - frontAxle.diff.x;
local transferPieces = [
  k.box('case', 'steel', [s.transferX[0], s.shaftY - 0.06, -0.12], [s.transferX[1], s.gearboxBase, 0.12]),
  k.box('front_output', 'steel', [frontOutput[0], s.shaftY - 0.06, 0.12], [frontOutput[1], s.shaftY + 0.06, frontAxle.diffZ + 0.07]),
];
local frontShaftPieces = [
  k.turned('tube', 'steel', 'x', k.disc(driveline.propShaftRadius, frontOutput[1], diffBack + 0.02), [0, s.shaftY, frontAxle.diffZ]),
];
frame.vehicleRows({ tags: { 'vehicle-body': ['car'] } }, std.filter(function(row) !std.member(own, row.id), (import 'car-body.libsonnet').rows('classic_4x4', vehicle.title, s)) + pressings + (import 'classic_4x4.seats.libsonnet').rows(vehicle.title) + [
  // The transfer half of a combined gearbox and transfer case, a cast-iron case of gears.
  k.compound('classic_4x4_transfer_case', k.weigh(transferPieces, { steel: m.gearCase }), transferPieces, finish) + { title: 'Classic 4x4 transfer case' },
  k.compound('classic_4x4_front_shaft', k.weigh(frontShaftPieces, { steel: m.propTube(driveline.propShaftRadius) }), frontShaftPieces, finish) + { title: 'Classic 4x4 front shaft' },
])
