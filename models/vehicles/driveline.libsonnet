// The driveline measures a ladder chassis is laid around, so the axles and shafts `shared.libsonnet` draws and the
// frame `truck-cab.libsonnet` lays read the same numbers.
local mk = import 'machine-kit.libsonnet';
// The wide axles carry an off-road truck, so their spring seats stand on lift blocks this tall, which raise its frame
// clear of rough ground.
local lift = 0.15;
local lightSeat = { y: [0.4225, 0.4725], z: [0.39, 0.53] };
{
  propShaftRadius: 0.04,
  // Each sprung axle by part id. `seat` is its near spring seat in the axle's frame: its bottom and top along `y` and
  // its inner and outer edge along `z`. A chassis hangs its springs on the seats, so a seat must span the spring under
  // the rail it carries. A driven axle whose differential stands off the centreline gives its `diffZ`, which its shaft
  // runs along, and a beam axle drawn with a differential of its own size gives its `diff` (`shared.libsonnet`,
  // `beamAxle`). A steered I-beam gives the bottom and top along `y` of its `drop`, the middle that drops between its
  // spring seats, as a real truck's forged front beam does, so the engine's sump stands over it rather than through it.
  axles: {
    beam_axle_light: { seat: lightSeat },
    // A light 4x4's front differential stands beside a car engine's sump, clear of its side, and its crown wheel hangs
    // its housing further under the hub than a car axle's does.
    drive_axle_light: { seat: lightSeat, diffZ: 0.34, diff: { x: 0.14, below: 0.18, above: 0.11, half: 0.11 } },
    beam_axle_van: { seat: { y: [0.4225, 0.4725], z: [0.48, 0.62] } },
    beam_axle_truck: { seat: { y: [0.58, 0.63], z: [0.32, 0.46] } },
    steered_axle_heavy: { seat: { y: [0.58, 0.62], z: [0.32, 0.46] }, drop: { y: [0.28, 0.4] } },
    steered_axle_medium: { seat: { y: [0.475, 0.5], z: [0.32, 0.46] }, drop: { y: [0.185, 0.275] } },
    beam_axle_wide: { seat: { y: [0.61, 0.66 + lift], z: [0.6, 0.74] } },
    drive_axle_wide: { seat: { y: [mk.driveAxleSeat[0], mk.driveAxleSeat[1] + lift], z: [0.6, 0.74] }, diffZ: -0.44 },
  },
}
