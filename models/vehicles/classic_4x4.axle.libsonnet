// The classic 4x4's rear axle: a Rover-type casing with a separate spiral-bevel differential, as its front axle's is
// (Rover's 1972 brochure and the workshop manual, `changes/`). It is drawn as the shared light beam axle is, in that
// axle's frame and on its spring seats, but with the front axle's differential, which hangs further under the hub. The
// manual sets both differentials off to the right of the centreline by an amount it doesn't give, so this one stands on
// it. Each piece weighs what it draws (`kit.libsonnet`, `weigh`).
local k = import 'kit.libsonnet';
local box = k.box;
local driveline = import 'driveline.libsonnet';
local m = import 'classic_4x4.materials.libsonnet';
local axles = driveline.axles;
local track = 1.5;
local radius = 0.0625;
local height = 0.37;
local diff = axles.drive_axle_light.diff;
local seat = axles.beam_axle_light.seat;
// The casing runs from the differential out to each hub, which turns on its end.
local hubZ = track / 2 - 0.1;
local hubHalf = 0.06;
local pieces = [
  box('diff', 'diff', [-diff.x, height - diff.below, -diff.half], [diff.x, height + diff.above, diff.half]),
] + [
  k.turned('beam_' + side.id, 'casing', 'z', k.disc(radius, side.from, side.to), [0, height, 0]) + { sides: 12 }
  for side in [{ id: 'near', from: diff.half, to: hubZ - hubHalf }, { id: 'far', from: -(hubZ - hubHalf), to: -diff.half }]
] + k.bothSides([
  box('spring_seat', 'seat', [-0.09, seat.y[0], seat.z[0]], [0.09, seat.y[1], seat.z[1]]),
  k.turned('drum', 'hub', 'z', k.disc(radius * 2.4, -hubHalf, hubHalf), [0, height, hubZ]) + { sides: 12 },
]);
assert seat.y[0] <= height + radius && seat.y[1] > height + radius : "the rear axle's spring seats must rest on its beam";
{
  diff: diff,
  // A 6 mm casing round two 30 mm half shafts; a cast-iron differential, as a gear case; pressed seats of the links'
  // plate (estimates).
  row: k.compound('classic_4x4_rear_axle', k.weigh(pieces, {
    casing: m.axleCasing(radius, 6, 30),
    diff: m.gearCase,
    hub: m.hub,
    seat: m.tray([0.18, seat.y[1] - seat.y[0], seat.z[1] - seat.z[0]], m.linkWallMm),
  }), pieces, { casing: 'steel-grey', diff: 'steel-grey', hub: 'steel-grey', seat: 'steel-grey' }) + { title: 'Classic 4x4 rear axle' },
}
