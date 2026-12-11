// The classic 4x4's axles: Rover-type casings, each with a separate spiral-bevel differential (Rover's 1972 brochure and
// the workshop manual, `changes/`). Both are drawn in the shared light beam axle's frame and on its spring seats, with
// the front axle's differential, which hangs further under the hub than a car axle's does. The manual sets both
// differentials off to the right of the centreline by an amount it doesn't give for the rear one, so that one stands on
// it. The front axle steers its wheels on a swivel housing at each end of its casing, a closed ball round the joint that
// drives the wheel, and carries a disc brake on each hub. Each piece weighs what it draws (`kit.libsonnet`, `weigh`).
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
assert seat.y[0] <= height + radius && seat.y[1] > height + radius : "the axles' spring seats must rest on their beams";
local diffBox(z) = box('diff', 'diff', [-diff.x, height - diff.below, z - diff.half], [diff.x, height + diff.above, z + diff.half]);
local casing(id, from, to) = k.turned(id, 'casing', 'z', k.disc(radius, from, to), [0, height, 0]) + { sides: 12 };
local springSeat = box('spring_seat', 'seat', [-0.09, seat.y[0], seat.z[0]], [0.09, seat.y[1], seat.z[1]]);
// A 6 mm casing round two 30 mm half shafts; a cast-iron differential, as a gear case; pressed seats of the links'
// plate (estimates).
local materials = {
  casing: m.axleCasing(radius, 6, 30),
  diff: m.gearCase,
  hub: m.hub,
  seat: m.tray([0.18, seat.y[1] - seat.y[0], seat.z[1] - seat.z[0]], m.linkWallMm),
};
local finish = { casing: 'steel-grey', diff: 'steel-grey', hub: 'steel-grey', seat: 'steel-grey' };
// The rear casing runs from the differential out to each hub, which turns on its end.
local rearHubZ = track / 2 - 0.1;
local rearHubHalf = 0.06;
local rearPieces = [
  diffBox(0),
] + [
  casing('beam_' + side.id, side.from, side.to)
  for side in [{ id: 'near', from: diff.half, to: rearHubZ - rearHubHalf }, { id: 'far', from: -(rearHubZ - rearHubHalf), to: -diff.half }]
] + k.bothSides([
  springSeat,
  k.turned('drum', 'hub', 'z', k.disc(radius * 2.4, -rearHubHalf, rearHubHalf), [0, height, rearHubZ]) + { sides: 12 },
]);
// The front differential stands at its `diffZ`, beside the engine's sump. Each swivel's ball, `swivel.radius` round,
// stands where the shared axle's swivel housing stood, inboard of the wheel, and the casing runs into it from the
// differential. Outboard of the ball the hub turns, as long as the disc's hat is tall, with the disc's face on its
// inboard end and the caliper over the disc's edge ahead of the hub, its two halves a voxel either side of the face
// (the hub's radius and the caliper's size are estimates). The disc is the early car's solid one, 298 mm across on a
// 70 mm hat (`changes/`).
local frontDiffZ = axles.drive_axle_light.diffZ;
local swivel = { z: track / 2 - 0.15, radius: radius * 1.6 };
local casingEnd = swivel.z - std.sqrt(std.pow(swivel.radius, 2) - std.pow(radius, 2));
local ballSteps = 12;
local ball(id, slot, r, z) = k.turned(id, slot, 'z', [
  [-r * std.cos(std.pi * i / ballSteps), r * std.sin(std.pi * i / ballSteps)]
  for i in std.range(0, ballSteps)
] + [[-r, 0]], [0, height, z]) + { sides: 12 };
local disc = { radius: 0.298 / 2, hat: 0.07 };
local hub = { z: [swivel.z + swivel.radius, swivel.z + swivel.radius + disc.hat], radius: 0.08 };
local caliper = { x: [disc.radius - 0.05, disc.radius + 0.025], half: 0.06, z: [hub.z[0] - k.grain, hub.z[0] + 2 * k.grain] };
local frontPieces = [
  diffBox(frontDiffZ),
  casing('beam_near', frontDiffZ + diff.half, casingEnd),
  casing('beam_far', -casingEnd, frontDiffZ - diff.half),
] + k.bothSides([
  springSeat,
  ball('knuckle', 'swivel', swivel.radius, swivel.z),
  k.turned('hub', 'hub', 'z', k.disc(hub.radius, hub.z[0], hub.z[1]), [0, height, 0]) + { sides: 12 },
  k.turned('disc', 'disc', 'z', k.annulus(hub.radius, disc.radius,hub.z[0], hub.z[0] + k.grain), [0, height, 0]) + { sides: 12 },
  box('caliper', 'caliper', [caliper.x[0], height - caliper.half, caliper.z[0]], [caliper.x[1], height + caliper.half, caliper.z[1]]),
]);
{
  diff: diff,
  rear: k.compound('classic_4x4_rear_axle', k.weigh(rearPieces, materials), rearPieces, finish) + { title: 'Classic 4x4 rear axle' },
  front: k.compound('classic_4x4_front_axle', k.weigh(frontPieces, materials {
    swivel: m.swivel,
    disc: m.brakeDisc,
    caliper: m.caliper,
  }), frontPieces, finish { swivel: 'steel-grey', disc: 'steel-grey', caliper: 'steel-spall-black' }) + { title: 'Classic 4x4 front axle' },
  rows: [self.front, self.rear],
}
