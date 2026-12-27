// Pressings the military family shares. `truckRows`, `truckItems` and `truckFittings` press one high-clearance
// bonneted six-wheeled chassis, the `military_truck_` rows that `military_cargo_truck` emits, so its cargo and box
// bodies differ only by what stands on the deck and each new body adds no chassis rows. All three axles are driven,
// through a transfer case, so the chassis has its own axles rather than a road truck's dead steered beam.
// Its wheels and winch are its own rows too, because their real weights are far above the shared parts that look alike.
// The item and fitting builders take a game's vehicle kit as an argument, so this folder imports no game content.
local k = import 'kit.libsonnet';
local mk = import 'machine-kit.libsonnet';
local opening = import 'opening.libsonnet';
local filler = import 'filler.libsonnet';
local site = import 'site.libsonnet';
local spareCarrier = import 'spare-carrier.libsonnet';
local stow = import 'models/stowage.libsonnet';
local voxels = import 'models/voxel-grains.libsonnet';
local box = k.box;
local prism = k.prism;
local bothSides = k.bothSides;
local grain = k.grain;
// A prism along x has the (y, z) profile.
local slats(id, slot, from, to, count, make) = [
  local at = from + (to - from) * i / (count - 1);
  make(id + '_' + i, slot, at)
  for i in std.range(0, count - 1)
];
local arcY(a, dx) = a.y + std.sqrt(std.max(0, a.r * a.r - dx * dx));
// A flat panel at `z` from x[0] to x[1] and y[0] to y[1] with round wheel openings: full-height piers between
// the openings and vertical-sided columns over each arc. `arches` are { x, y, r } hub centres, sorted by x.
local arched(id, slot, x, y, z, arches, steps=8) =
  local n = std.length(arches);
  local edges = [x[0]] + std.flattenArrays([[a.x - a.r, a.x + a.r] for a in arches]) + [x[1]];
  [
    box(id + '_pier_' + i, slot, [edges[2 * i], y[0], z[0]], [edges[2 * i + 1], y[1], z[1]])
    for i in std.range(0, n)
    if edges[2 * i + 1] > edges[2 * i]
  ] + std.flattenArrays([
    local a = arches[j];
    [
      local x0 = a.x - a.r + 2 * a.r * i / steps;
      local x1 = a.x - a.r + 2 * a.r * (i + 1) / steps;
      local y0 = std.max(y[0], arcY(a, x0 - a.x));
      local y1 = std.max(y[0], arcY(a, x1 - a.x));
      prism(id + '_arc_' + j + '_' + i, slot, [[x0, y0], [x1, y1], [x1, y[1]], [x0, y[1]]], z)
      for i in std.range(0, steps - 1)
    ]
    for j in std.range(0, n - 1)
  ]);
// A military flat guard: a level top with ends sloping down, from `inner` to `outer` across z.
local flatGuard(id, slot, x, top, drop, run, z, thick=0.04) = [
  box(id + '_top', slot, [x[0], top - thick, z[0]], [x[1], top, z[1]]),
  prism(id + '_fore', slot, [[x[1], top - thick], [x[1] + run, top - thick - drop], [x[1] + run, top - drop], [x[1], top]], z),
  prism(id + '_aft', slot, [[x[0] - run, top - thick - drop], [x[0], top - thick], [x[0], top], [x[0] - run, top - drop]], z),
];
// A panel `thick` deep bent along `path`, the (x, y) points its outer face runs through, counter-clockwise around what
// it covers: one quad per leg, its inner corners on the mitre of the legs they join so the bends close. Leg `i` spans
// `z[i]` across.
local inward(a, b) = local l = std.sqrt(std.pow(b[0] - a[0], 2) + std.pow(b[1] - a[1], 2)); [(a[1] - b[1]) / l, (b[0] - a[0]) / l];
local band(id, slot, path, thick, z) =
  local n = std.length(path);
  local normals = [inward(path[i], path[i + 1]) for i in std.range(0, n - 2)];
  local inner = [
    local before = normals[std.max(i - 1, 0)];
    local after = normals[std.min(i, n - 2)];
    local m = thick / (1 + before[0] * after[0] + before[1] * after[1]);
    [path[i][0] + (before[0] + after[0]) * m, path[i][1] + (before[1] + after[1]) * m]
    for i in std.range(0, n - 1)
  ];
  [prism(id + '_' + i, slot, [path[i], path[i + 1], inner[i + 1], inner[i]], z[i]) for i in std.range(0, n - 2)];

local truckDefaults = {
  paint: 'paint-olive',
  frame: 'steel-parkerized',
  gearboxLength: 0.95,
  engineLength: 1.0,
  doorOpens: 65,
  bonnetOpens: 55,
};
local truckSpec(s) = truckDefaults + s;
// Where the transfer case hangs, and the front shaft that runs from its front face to the front axle's differential.
local transferX(s) = s.cabBack - 0.25;
local frontShaft(s) = { from: transferX(s) + 0.24, to: s.frontAxle - 0.16, y: s.r + 0.08 };
// The axles' half-track: their beams reach into the wheels' hubs, their drums inside the rims. The front axle's spring
// seats span the springs the chassis hangs it from, at the rails, and the bogie's the walking beam they carry.
local halfTrack(s) = s.wheelZ - 0.045;
local springZ(s) = [s.railZ - 0.04, s.railZ + 0.1];
local beamZ(s) = [s.railZ + 0.02, s.railZ + 0.14];
// The top of the axles' spring seats, which the springs and the walking beam rest on.
local seatTop(s) = s.r + 0.12;
// Where the gearbox's middle stands, behind the engine.
local gearboxX(s) = s.engineX - s.engineLength / 2 - s.gearboxLength / 2;
// Where the chassis's crossmembers stand, and the battery tray's x: it sits between the rails, so it stands in the
// middle of a bay between two crossmembers rather than across one.
local crossXs(s) = k.crossmemberXs(s.rear + 0.1, gearboxX(s) - s.gearboxLength / 2, s.nose, 8, 0.05);
local batteryX(s) = local cross = crossXs(s); (cross[4] + cross[5]) / 2;
// The fuel tank hangs below the rails on its straps, its floor at the straps' top.
local tankY(s) = s.railBottom - 0.43;
// The fuel cap near the front end of the tank's outer face.
local fuelCap = filler.disc('filler', [0.3, 0.4, 0.26], [0, 0, 1], 3 * k.grain, 'paint', 'dark');
// The spare is the truck's own road wheel, stowed across the truck in the gap between the cab and the bed: its hub
// stands where a lattice-thick plate fits between it and the cab, on a cradle whose top, under the wheel, lies on the
// vehicle's lattice.
local spareWheel(s) = { word: 'wheel-military-truck', half: s.tyreWidth / 2, outer: s.r };
local spareAt(s) =
  local room = spareCarrier.room(spareWheel(s));
  [grain * std.floor(s.cabBack / grain) - grain - room.half, grain * std.ceil((s.railTop + 0.08) / grain) + room.radius, 0];
// The bonnet hinges where it meets the cab, its pins outboard of its sides beside a cheek on the cab's cowl at each end.
// The axis stands two grains ahead of the cab's front: any nearer, a pin's drawn voxels swing back into the windscreen.
local bonnetPin(s) = [s.cabFront + 2 * grain, s.bonnetBack];
local bonnetHingeZ(s) = grain * std.round(s.bonnetZ / grain);
// The x, ahead of the bonnet's pins, at height `y` of the circle `r` round them.
local aroundBonnetPin(s, r, y) = bonnetPin(s)[0] + std.sqrt(std.pow(r, 2) - std.pow(bonnetPin(s)[1] - y, 2));
// The radius round the pins on which the bonnet's sides end.
local bonnetReach(s) = std.sqrt(std.pow(s.nose - 0.03 - bonnetPin(s)[0], 2) + std.pow(s.bonnetFront - bonnetPin(s)[1], 2));
// How far outside that radius the grille's returns begin. A side turns as drawn voxels, whose corners stand past its
// authored edge as a return's stand short of its own, by up to half a voxel's diagonal each.
local bonnetStandOff = std.sqrt(2) * grain;

// The cab is laid out as the Ural-4320's: a driver's seat on the far side and a two-seat bench beside it, a gearbox hump
// between them that the levers rise from, and a flat painted metal dash carrying an instrument board.
// Where the seats stand: their backs clear the cab's back wall, the driver at `seatZ` on the far side and the bench
// against the near door.
local seatX(s) = s.cabBack + 0.45;
local benchHalf = 0.45;
local benchZ(s) = s.skin - 0.02 - benchHalf;
// The gearbox hump: it covers the gearbox, which stands under the cab's front, from just behind the gearbox's rear
// face, so it stops short of the seats.
local hump(s) = { x: [gearboxX(s) - s.gearboxLength / 2 - 0.03, s.cabFront], half: 0.22, top: s.floor + 0.28 };
// The dash's face: the instrument board is drawn on its own grain and seats on this plane, which lies on both its
// lattice and the vehicle's, so the two parts meet flush.
local dashFace = 1.5;
// The steering column leans `columnRake` below level, forward from the hub, and the wheel lies square to it.
local columnRake = 55 * std.pi / 180;
local hub(s) = [dashFace - 0.25, s.waist + 0.1, -s.seatZ];
// The wheel's own fore-and-up line, in its plane, square to the column.
local wheelUp = [std.sin(columnRake), std.cos(columnRake)];
local wheelRadius = 0.25;
local rimBoxes = 32;
// The instrument board's grain: on the detail lattice every row's own grain must nest in, at twice its pitch, as the
// bus's folding doors are, so needles and toggles a few millimetres across still span two voxels.
local instrumentGrain = 2 * voxels.detailGrain;
local onLattice(x, grain) = std.abs(x / grain - std.round(x / grain)) < 1e-9;
assert onLattice(dashFace, grain) && onLattice(dashFace, instrumentGrain) : 'the dash face must lie on both lattices';
// The levers' feet on the hump and their heads, leaning back toward the driver, with their spans across the cab.
local levers(s) = local h = hump(s); [
  { n: 'gear_lever', foot: h.x[0] + 0.22, head: h.x[0] + 0.04, top: s.floor + 0.78, z: [-0.125, -0.0625] },
  { n: 'transfer_lever', foot: h.x[0] + 0.28, head: h.x[0] + 0.2, top: s.floor + 0.62, z: [0, 0.0625] },
  { n: 'hand_brake', foot: h.x[0] + 0.05, head: h.x[0] - 0.06, top: s.floor + 0.58, z: [-0.21875, -0.15625] },
];
// The pedals, each a part turning on one cross-shaft drawn through its top: the clutch and the brake hang from shafts
// whose tops meet the dash's underside, and the accelerator lies on the floor on a heel shaft that stands on it. The
// travels and masses are estimates, as no source gives the Ural's: a cab pedal's arc and a pressed-steel pedal's
// weight. Each lists its pieces in the model frame, and `z` the span across the cab its shaft covers.
local pedalPin = 0.015;
local pedals(s) = [
  local pivot = [dashFace + 0.015, s.floor + 0.405 - pedalPin];
  {
    n: pedal.n,
    massKg: 2,
    z: [pedal.z - 0.02, pedal.z + 0.02],
    pivot: pivot,
    toward: 'fore',
    travel: pedal.travel,
    pieces: [
      // The arm leans up and forward from the pad to the shaft, ending at its centre so its corners never swing up
      // into the dash.
      prism(pedal.n + '_arm', 'dark', [[dashFace - 0.15, s.floor + 0.28], [dashFace - 0.12, s.floor + 0.28], [pivot[0] + 0.012, pivot[1]], [pivot[0] - 0.012, pivot[1]]], [pedal.z - 0.02, pedal.z + 0.02]),
      box(pedal.n + '_pad', 'rubber', [dashFace - 0.18, s.floor + 0.155, pedal.z - 0.05], [dashFace - 0.14, s.floor + 0.28, pedal.z + 0.05]),
    ],
  }
  for pedal in [{ n: 'clutch', z: -s.seatZ - 0.2, travel: 30 }, { n: 'brake', z: -s.seatZ + 0.01, travel: 25 }]
] + [
  // The plate rises from its shaft steeper than it tips when pressed, so no corner reaches the floor.
  local pivot = [dashFace - 0.235, s.floor + pedalPin];
  local z = [-s.seatZ + 0.15, -s.seatZ + 0.21];
  {
    n: 'accelerator',
    massKg: 0.5,
    z: z,
    pivot: pivot,
    toward: 'down',
    travel: 15,
    pieces: [
      prism('accelerator', 'rubber', [[pivot[0], pivot[1]], [pivot[0] + 0.16, pivot[1] + 0.09], [pivot[0] + 0.14, pivot[1] + 0.125], [pivot[0] - 0.02, pivot[1] + 0.035]], z),
    ],
  },
];
// The instrument board's top edge, which everything on it is set down from.
local boardTop(s) = s.waist - 0.045;
// The speedometer, whose needle is a part of its own that shows the truck's speed: its needle rests at zero, low on
// the left, and sweeps clockwise as the driver sees it, three quarters of a turn, to full scale, low on the right, with
// even marks between. Angles are in degrees round from the dial's top toward +z, as `k.dial` measures them in radians.
// The Ural-4320 tops out at 82 km/h (https://en.wikipedia.org/wiki/Ural-4320); the dial's 120 km/h past it, its even
// scale, its sweep and the needle's mass are estimates.
local speedometer = {
  n: 'speed',
  z: -0.675,
  r: 0.05,
  inset: 0.008,
  zero: -135,
  sweep: 270,
  hub: 0.008,
  massKg: 0.004,
  indicates: { quantity: 'speed', unit: 'km/h', scale: [{ value: 0, clock: 0 }, { value: 120, clock: 1 }] },
};

local id = 'military_truck';
local title = 'Military truck';
local truckRows(s0) = {
  local s = truckSpec(s0),
  local finish = { paint: s.paint, trim: 'paint-charcoal', glass: 'glass-clear', dark: 'steel-spall-black', frame: s.frame, liner: 'cloth-olive-drab', spring: 'steel-grey' },
  local bogie = (s.rearAxles[0] + s.rearAxles[1]) / 2,
  local cross = crossXs(s),
  local bearers = [s.bedRear + 0.1 + i * (s.bedFront - s.bedRear - 0.2) / 6 for i in std.range(0, 6)],
  local flap = { x: s.rearAxles[1] - s.r - 0.21, top: s.mudguardTop - 0.26, z: [s.railZ + 0.4, s.bedSide - 0.03] },
  // The winch stands amidships as the Ural-4320's does, between the rails under the bed in the bay behind the
  // battery's, so nothing of it hangs below the truck's front to catch the ground. Its drum lies across the frame
  // over the prop shaft and under the bed's centre web, its worm gearbox ahead of it.
  local winchX = (cross[3] + cross[4]) / 2,
  local winchY = s.railBottom + 0.17,
  local shaft = frontShaft(s),
  // The door turns on pins at its leaves' outer fore corners, so no part of it reaches past the axis into the cab. Its
  // rear edge stands off the rear post by as far as its inboard corner swings back on the way out: that corner lies no
  // farther from the axis than the post's face does.
  local doorBack = s.doorFront - std.sqrt(std.pow(s.doorFront - s.doorRear, 2) - std.pow(s.side + grain - s.skin, 2)),
  local leafY = [s.waist - 0.11, s.floor + 0.15],
  local doorLeaves = [
    box('hinge_' + leaf[0], 'trim', [s.doorFront - 0.07, leaf[1] - 0.03, s.side], [s.doorFront, leaf[1] + 0.03, s.side + grain])
    for leaf in [['top', leafY[0]], ['low', leafY[1]]]
  ],
  local doorPins = k.hingePins('hinge', 'y', [s.doorFront, leafY[0], s.side + grain], [s.doorFront, leafY[1], s.side + grain], 'trim'),
  local pressed = [
    k.compound(id + '_chassis', s.chassisMass, [
      box('crossmember_' + i, 'frame', [cross[i] - 0.05, s.railBottom + 0.03, -s.railZ], [cross[i] + 0.05, s.railTop - 0.03, s.railZ])
      for i in std.range(0, 7)
    ] + [
      box('bearer_' + i, 'frame', [bearers[i] - 0.05, s.runnerTop, -s.bedSide + 0.02], [bearers[i] + 0.05, s.deckBottom, s.bedSide - 0.02])
      for i in std.range(0, 6)
    ] + [
      box('bed_web', 'dark', [s.bedRear + 0.02, s.runnerTop, -0.04], [s.bedFront, s.deckBottom, 0.04]),
    ] + bothSides([
      box('rail', 'frame', [s.rear + 0.04, s.railBottom, s.railZ - 0.08], [s.nose, s.railTop, s.railZ]),
      box('runner', 'frame', [s.bedRear + 0.02, s.railTop, s.railZ - 0.08], [s.bedFront, s.runnerTop, s.railZ]),
      // The springs and the bogie's walking beam sit on the axles, so they stand off the axles' line, not the rails.
      prism('front_spring', 'spring', [[s.frontAxle - 0.6, s.railBottom - 0.06], [s.frontAxle - 0.12, seatTop(s)], [s.frontAxle + 0.12, seatTop(s)], [s.frontAxle + 0.6, s.railBottom - 0.06], [s.frontAxle + 0.6, s.railBottom], [s.frontAxle - 0.6, s.railBottom]], springZ(s)),
      box('walking_beam', 'spring', [s.rearAxles[1] - 0.14, seatTop(s), beamZ(s)[0]], [s.rearAxles[0] + 0.14, s.r + 0.22, beamZ(s)[1]]),
      box('trunnion', 'frame', [bogie - 0.2, s.r + 0.22, s.railZ - 0.08], [bogie + 0.2, s.railBottom, s.railZ + 0.1]),
      box('bumper_hanger', 'frame', [s.nose - 0.1, s.railBottom, s.railZ - 0.08], [s.nose + 0.04, s.bumperLow, s.railZ]),
      box('step_hanger', 'frame', [s.doorRear + 0.3, s.stepY, s.railZ], [s.doorRear + 0.38, s.stepY + 0.05, s.side + 0.1]),
      box('step_post', 'frame', [s.doorRear + 0.3, s.stepY + 0.05, s.railZ], [s.doorRear + 0.38, s.railBottom + 0.08, s.railZ + 0.06]),
    ]) + [
      box('tank_strap', 'frame', [s.tankX - 0.2, tankY(s) - 0.03, s.railZ], [s.tankX + 0.2, tankY(s), 1.04]),
      box('tank_hanger', 'frame', [s.tankX - 0.04, tankY(s) - 0.03, s.railZ], [s.tankX + 0.04, s.railBottom + 0.1, s.railZ + 0.08]),
      box('locker', 'paint', [s.lockerX[0], s.lockerY[0], -0.96], [s.lockerX[1], s.lockerY[1], -s.railZ - 0.02]),
      box('locker_lid', 'trim', [s.lockerX[0] + 0.04, s.lockerY[0] + 0.05, -0.97], [s.lockerX[1] - 0.04, s.lockerY[1] - 0.05, -0.96]),
      box('locker_hanger', 'frame', [s.lockerX[0] + 0.1, s.lockerY[1], -0.5], [s.lockerX[1] - 0.1, s.railBottom + 0.04, -s.railZ]),
    ], finish) + { title: title + ' chassis' },
    k.compound(id + '_cab', s.shellMass, bothSides([
      box('sill', 'paint', [s.cabBack, s.floor - 0.12, s.skin], [s.cabFront, s.floor, s.side]),
      box('rear_post', 'paint', [s.cabBack, s.floor, s.skin], [s.doorRear, s.roof, s.side]),
      box('corner', 'paint', [s.doorFront, s.floor, s.skin], [s.cabFront, s.waist, s.side]),
      box('a_post', 'paint', [s.doorFront, s.waist, s.skin], [s.cabFront, s.roof, s.side]),
      box('cant_rail', 'paint', [s.cabBack, s.roof - 0.08, s.skin], [s.cabFront, s.roof, s.side]),
      box('bonnet_hinge_cheek', 'paint', [s.cabFront, s.waist - 2 * grain, bonnetHingeZ(s) + 2 * grain],
          [s.cabFront + 3 * grain, grain * std.ceil((s.bonnetBack + grain) / grain), bonnetHingeZ(s) + 3 * grain]),
    ]) + [
      box('floor', 'trim', [s.cabBack, s.floor - 0.05, -s.skin], [s.cabFront, s.floor, s.skin]),
      local h = hump(s);
      box('hump', 'paint', [h.x[0], s.floor, -h.half], [h.x[1], h.top, h.half]),
      box('back_lower', 'paint', [s.cabBack, s.floor - 0.05, -s.side], [s.cabBack + 0.05, s.waist, s.side]),
      box('back_upper', 'paint', [s.cabBack, s.roof - 0.1, -s.side], [s.cabBack + 0.05, s.roof, s.side]),
      box('back_post', 'paint', [s.cabBack, s.waist, -0.12], [s.cabBack + 0.05, s.roof - 0.1, 0.12]),
      box('firewall', 'paint', [s.cabFront - 0.06, s.floor - 0.05, -s.side], [s.cabFront, s.waist, s.side]),
      box('centre_post', 'paint', [s.cabFront - 0.05, s.waist, -0.04], [s.cabFront, s.roof, 0.04]),
      box('roof', 'paint', [s.cabBack - 0.02, s.roof, -s.side - 0.02], [s.cabFront + 0.08, s.roof + 0.05, s.side + 0.02]),
      box('roof_crown', 'paint', [s.cabBack + 0.08, s.roof + 0.05, -s.side + 0.12], [s.cabFront - 0.1, s.roof + 0.09, s.side - 0.12]),
      box('headliner', 'liner', [s.cabBack + 0.05, s.roof - 0.02, -s.skin], [s.cabFront - 0.06, s.roof, s.skin]),
      k.turned('dome_lamp', 'lamp', 'y', k.disc(0.0625, -0.03125, 0), [s.cabBack + 0.6, s.roof - 0.02, 0]),
    ] + bothSides([
      // A sun visor folded up under the cant rail above each half of the windscreen.
      box('visor', 'liner', [s.cabFront - 0.3, s.roof - 0.07, 0.08], [s.cabFront - 0.08, s.roof - 0.02, s.skin - 0.12]),
    ]), finish + { lamp: 'plastic-frosted' }) + { title: title + ' cab' },
    k.compound(id + '_door', 55, [
      box('skin', 'paint', [doorBack, s.floor, s.skin], [s.doorFront, s.waist, s.side]),
      box('rail_rear', 'paint', [doorBack, s.waist, s.skin], [s.doorRear + 0.06, s.roof - 0.08, s.side]),
      box('rail_front', 'paint', [s.doorFront - 0.06, s.waist, s.skin], [s.doorFront, s.roof - 0.08, s.side]),
      box('glass', 'glass', [s.doorRear + 0.06, s.waist, s.skin + 0.01], [s.doorFront - 0.06, s.roof - 0.08, s.skin + 0.03]),
      box('handle', 'trim', [s.doorRear + 0.08, s.waist - 0.12, s.side], [s.doorRear + 0.22, s.waist - 0.08, s.side + 0.02]),
      // Inside: a pull to close it by and the window's winder.
      box('pull', 'dark', [s.doorRear + 0.25, s.waist - 0.2, s.skin - 0.04], [s.doorRear + 0.5, s.waist - 0.15, s.skin]),
      k.turned('winder_boss', 'dark', 'z', k.disc(0.03125, s.skin - 0.03125, s.skin), [s.doorFront - 0.3, s.waist - 0.3, 0]),
      box('winder_arm', 'dark', [s.doorFront - 0.32, s.waist - 0.42, s.skin - 0.0625], [s.doorFront - 0.28, s.waist - 0.3, s.skin - 0.03125]),
      box('winder_knob', 'dark', [s.doorFront - 0.32, s.waist - 0.45, s.skin - 0.11], [s.doorFront - 0.28, s.waist - 0.41, s.skin - 0.0625]),
    ] + doorLeaves + doorPins, finish, motion=k.motion.hinge(doorPins, 'near', s.doorOpens)) + { title: title + ' door' },
    k.compound(id + '_windscreen', 26, [
      box('glass_' + side.n, 'glass', [s.cabFront - 0.04, s.waist, side.a], [s.cabFront - 0.01, s.roof - 0.02, side.b])
      for side in [{ n: 'near', a: 0.04, b: s.skin }, { n: 'far', a: -s.skin, b: -0.04 }]
    ] + bothSides([
      box('back_glass', 'glass', [s.cabBack + 0.01, s.waist, 0.12], [s.cabBack + 0.04, s.roof - 0.1, s.skin]),
    ]), { glass: 'glass-clear' }) + { title: title + ' windscreen' },
    // 300 litres, inside the Ural-4320's 270 to 360.
    k.compound(id + '_fuel_tank', 34, [
      box('tank', 'paint', [-0.5, 0, -0.26], [0.5, 0.58, 0.26]),
    ] + fuelCap.pieces, finish) + { title: title + ' fuel tank' } + opening.ports([fuelCap.port]),
    // Painted steel like the cab, with a lip under the windscreen. The column runs from under the hub down through the
    // dash to the firewall. The pedals are parts of their own, since each moves; the dash weighs what it did with them,
    // less theirs.
    k.compound(id + '_dashboard', 32 - std.sum([pedal.massKg for pedal in pedals(s)]), [
      box('panel', 'paint', [dashFace, s.floor + 0.405, -s.skin], [s.cabFront - 0.06, s.waist - 0.045, s.skin]),
      box('lip', 'paint', [dashFace - 0.03125, s.waist - 0.045, -s.skin], [s.cabFront - 0.04, s.waist, s.skin]),
      box('glovebox', 'paint', [dashFace - 0.03125, s.floor + 0.47, 0.3125], [dashFace, s.floor + 0.625, 0.75]),
      box('glovebox_latch', 'dark', [dashFace - 0.0625, s.floor + 0.56, 0.5], [dashFace - 0.03125, s.floor + 0.59, 0.5625]),
      k.turned('grab_bar', 'dark', 'z', k.disc(0.03125, 0.25, 0.85), [dashFace - 0.16, s.waist - 0.06, 0]),
    ] + [
      local z = [0.28, 0.82][i];
      box('grab_post_' + i, 'dark', [dashFace - 0.16, s.waist - 0.09, z - 0.03125], [dashFace, s.waist - 0.03, z + 0.03125])
      for i in [0, 1]
    ] + [
      local h = hub(s);
      local reach = (s.cabFront - 0.06 - h[0]) / std.cos(columnRake);
      local r = 0.03125;
      local from = [h[0] + 0.05 * std.cos(columnRake), h[1] - 0.05 * std.sin(columnRake)];
      local to = [h[0] + reach * std.cos(columnRake), h[1] - reach * std.sin(columnRake)];
      prism('column', 'dark', [
        [from[0] - r * wheelUp[0], from[1] - r * wheelUp[1]],
        [to[0] - r * wheelUp[0], to[1] - r * wheelUp[1]],
        [to[0] + r * wheelUp[0], to[1] + r * wheelUp[1]],
        [from[0] + r * wheelUp[0], from[1] + r * wheelUp[1]],
      ], [h[2] - r, h[2] + r]),
    ], finish) + { title: title + ' dashboard' },
    // The dials, needles, warning lamps and switches, drawn on a grain of their own because a needle or a toggle is
    // millimetres across and would vanish at the vehicle's. Its board's back stands on the dash's face. The
    // speedometer's needle is a part of its own, since it moves; the board weighs what it did with it, less the needle's.
    local top = boardTop(s);
    k.compound(id + '_instruments', 3 - speedometer.massKg, [
      box('cluster', 'board', [dashFace - 0.016, top - 0.135, -0.8], [dashFace, top, -0.26]),
      box('switch_board', 'board', [dashFace - 0.016, top - 0.175, -0.24], [dashFace, top - 0.015, 0.04]),
    ] + std.flattenArrays([
      // Each dial's one needle is named for the dial, at its angle `at`; the speedometer's moves, so it is a part of its
      // own, `speedometer_needle`.
      k.dial(dial.n, dashFace - 0.016, top - 0.0675, dial.z, dial.r, 0.008, [[dial.n, dial.at]])
      for dial in [
        { n: 'oil', z: -0.765, r: 0.025, at: 2.2 },
        { n: 'air', z: -0.555, r: 0.05, at: 2.0 },
        { n: 'water', z: -0.465, r: 0.025, at: 0.6 },
        { n: 'fuel', z: -0.405, r: 0.025, at: 1.2 },
        { n: 'amps', z: -0.345, r: 0.025, at: 1.6 },
      ]
    ]) + k.dial(speedometer.n, dashFace - 0.016, top - 0.0675, speedometer.z, speedometer.r, speedometer.inset, []) + [
      k.turned('lamp_' + lamp.n, lamp.n, 'x', k.disc(0.01, dashFace - 0.022, dashFace - 0.016), [0, top - lamp.down, -0.29])
      for lamp in [{ n: 'red', down: 0.115 }, { n: 'amber', down: 0.085 }, { n: 'green', down: 0.055 }, { n: 'blue', down: 0.025 }]
    ] + [
      local y = top - [0.135, 0.055][row];
      local z = -0.2 + 0.05 * col;
      box('toggle_%d_%d' % [row, col], 'bezel', [dashFace - 0.04, y - 0.004, z - 0.004], [dashFace - 0.016, y + 0.004, z + 0.004])
      for row in [0, 1]
      for col in std.range(0, 4)
    ] + [
      k.turned('knob_' + i, 'knob', 'x', k.disc(0.012, dashFace - 0.032, dashFace - 0.016), [0, top - 0.095, [-0.175, -0.025][i]])
      for i in [0, 1]
    ], {
      board: 'steel-spall-black', bezel: 'steel-grey', dial: 'plastic-black', needle: 'plastic-white', knob: 'plastic-black',
      red: 'plastic-red', amber: 'plastic-amber', green: 'plastic-green', blue: 'plastic-blue',
    }) + { title: title + ' instruments', voxelGrain: instrumentGrain },
    // The speedometer's needle turns on a hub at the dial's centre, which stands on the dial's face as the needle does.
    local face = dashFace - 0.016;
    local centre = [boardTop(s) - 0.0675, speedometer.z];
    local hub = k.turned('hub', 'needle', 'x', k.disc(speedometer.hub, face - 0.012, face - 0.004), [0, centre[0], centre[1]]);
    k.compound(id + '_speedometer_needle', speedometer.massKg, [
      hub,
      k.needle(speedometer.n, face, centre[0], centre[1], speedometer.r - speedometer.inset, k.rad(speedometer.zero)),
    ], { needle: 'plastic-white' }, motion=k.motion.sweep([hub], 'up', speedometer.sweep), stop='full_scale', indicates=speedometer.indicates)
    + { title: title + ' speedometer needle', voxelGrain: instrumentGrain },
  ] + [
    local pin = k.turned(pedal.n + '_shaft', 'dark', 'z', k.disc(pedalPin, pedal.z[0], pedal.z[1]), [pedal.pivot[0], pedal.pivot[1], 0]);
    k.compound(id + '_' + pedal.n + '_pedal', pedal.massKg, [pin] + pedal.pieces, finish + { rubber: 'rubber-black' }, motion=k.motion.hinge([pin], pedal.toward, pedal.travel), stop='pressed')
    + { title: title + ' ' + pedal.n + ' pedal' }
    for pedal in pedals(s)
  ] + [
    // The Ural's big near-flat wheel. Fittings don't turn, so the rake is built in, as in `steering_wheel_raked`: a ring
    // of short boxes square to the column, and three spokes, two across and one down toward the driver. The boxes stand
    // closer than their width, so the ring reads unbroken. It turns a turn and a half each way to lock, as the Ural's
    // does, on two pins inside its hub on the column's line.
    local columnPins = [
      local c = hub(s);
      local d = std.cos(columnRake), e = std.sin(columnRake);
      k.turned('column_' + end[0], 'hub', 'y', k.disc(0.015, -0.015, 0.015), [c[0] + end[1] * d, c[1] - end[1] * e, c[2]])
      for end in [['a', 0.03], ['b', -0.03]]
    ];
    k.compound(id + '_steering_wheel', 3, columnPins + [
      local c = hub(s);
      local t = 2 * std.pi * i / rimBoxes;
      local at = [c[0] + wheelRadius * std.cos(t) * wheelUp[0], c[1] + wheelRadius * std.cos(t) * wheelUp[1], c[2] + wheelRadius * std.sin(t)];
      box('rim_' + i, 'grip', [at[0] - 0.025, at[1] - 0.025, at[2] - 0.025], [at[0] + 0.025, at[1] + 0.025, at[2] + 0.025])
      for i in std.range(0, rimBoxes - 1)
    ] + [
      local c = hub(s);
      box('hub', 'hub', [c[0] - 0.045, c[1] - 0.045, c[2] - 0.045], [c[0] + 0.045, c[1] + 0.045, c[2] + 0.045]),
      local c = hub(s);
      box('spoke_across', 'hub', [c[0] - 0.02, c[1] - 0.02, c[2] - wheelRadius + 0.02], [c[0] + 0.02, c[1] + 0.02, c[2] + wheelRadius - 0.02]),
    ] + [
      local c = hub(s);
      local f = [0.35, 0.55, 0.75][i];
      local at = [c[0] - f * wheelRadius * wheelUp[0], c[1] - f * wheelRadius * wheelUp[1]];
      box('spoke_down_' + i, 'hub', [at[0] - 0.02, at[1] - 0.02, c[2] - 0.02], [at[0] + 0.02, at[1] + 0.02, c[2] + 0.02])
      for i in [0, 1, 2]
    ], { grip: 'polymer-black', hub: 'plastic-black' }, motion=k.motion.turn(columnPins, 1.5)) + { title: title + ' steering wheel' },
    // The levers rise from the hump between the seats, leaning back toward the driver: the long gear lever, the
    // transfer case's beside it toward the bench, and the hand brake by the driver's seat.
    k.compound(id + '_levers', 6, [
      local h = hump(s);
      local half = 0.016;
      prism(lever.n, 'stick', [[lever.foot - half, h.top], [lever.foot + half, h.top], [lever.head + half, lever.top], [lever.head - half, lever.top]], lever.z)
      for lever in levers(s)
    ] + [
      k.turned(lever.n + '_knob', 'knob', 'y', [[0, 0], [0, 0.025], [0.035, 0.035], [0.065, 0.02], [0.07, 0], [0, 0]], [lever.head, lever.top - 0.01, (lever.z[0] + lever.z[1]) / 2])
      for lever in levers(s)
    ] + [
      local h = hump(s);
      box('gaiter', 'gaiter', [levers(s)[0].foot - 0.06, h.top, -0.1875], [levers(s)[0].foot + 0.06, h.top + 0.0625, 0]),
    ], { stick: 'steel-spall-black', knob: 'plastic-black', gaiter: 'rubber-black' }) + { title: title + ' levers' },
    // A sprung driver's seat on a painted pedestal, its back raked, and a two-seat bench whose base stands clear of the
    // hump while its cushion reaches over the hump's edge. Both have their backs at -x and stand on the floor at y 0.
    k.compound(id + '_driver_seat', 24, [
      box('pedestal', 'paint', [-0.2, 0, -0.22], [0.2, 0.28, 0.22]),
      box('cushion', 'vinyl', [-0.24, 0.28, -0.25], [0.24, 0.42, 0.25]),
      prism('back', 'vinyl', [[-0.26, 0.38], [-0.16, 0.38], [-0.26, 0.98], [-0.36, 0.98]], [-0.25, 0.25]),
      box('back_frame', 'paint', [-0.3, 0.38, -0.25], [-0.22, 0.44, 0.25]),
    ], { paint: s.paint, vinyl: 'vinyl-black' }, { hips: ['cushion', [0.4, 1, 0.5]] }) + { title: title + ' driver seat' },
    k.compound(id + '_bench', 30, [
      local base = hump(s).half + 0.04 - benchZ(s);
      box('base', 'paint', [-0.2, 0, base], [0.2, 0.28, benchHalf - 0.02]),
      box('cushion', 'vinyl', [-0.24, 0.28, -benchHalf], [0.24, 0.42, benchHalf]),
      prism('back', 'vinyl', [[-0.26, 0.38], [-0.16, 0.38], [-0.26, 0.98], [-0.36, 0.98]], [-benchHalf, benchHalf]),
    ], { paint: s.paint, vinyl: 'vinyl-black' }) + { title: title + ' bench' },
    // The lid carries its sides down to the wings' crowns, so they are what a player standing by it aims at. Each
    // side's front edge runs round the pins, inside where the grille's returns begin, so it swings clear of them.
    local bonnetPins = k.hingePins('hinge', 'z', bonnetPin(s) + [bonnetHingeZ(s) + grain], bonnetPin(s) + [-bonnetHingeZ(s) - grain], 'trim');
    local sideTop(x) = s.bonnetBack - 0.04 + (s.bonnetFront - s.bonnetBack) * (x - s.cabFront) / (s.nose - s.cabFront);
    local edge = bonnetReach(s);
    local edgeTop = sideTop(aroundBonnetPin(s, edge, sideTop(s.nose - 0.03)));
    local edgeSteps = 4;
    k.compound(id + '_bonnet', 60, [
      prism('top', 'paint', [[s.cabFront, s.bonnetBack - 0.05], [s.nose, s.bonnetFront - 0.05], [s.nose, s.bonnetFront], [s.cabFront, s.bonnetBack]], [-s.bonnetZ, s.bonnetZ]),
    ] + bothSides([
      prism('side', 'paint', [[s.cabFront, s.wingTop]] + [
        local y = s.wingTop + (edgeTop - s.wingTop) * i / edgeSteps;
        [aroundBonnetPin(s, edge, y), y]
        for i in std.range(0, edgeSteps)
      ] + [[s.cabFront, s.bonnetBack - 0.04]], [s.bonnetZ - 0.03, s.bonnetZ]),
    ] + slats('louvre', 'trim', s.cabFront + 0.3, s.nose - 0.5, 5, function(id, slot, x) box(id, slot, [x, s.wingTop + 0.05, s.bonnetZ], [x + 0.08, s.bonnetBack - 0.18, s.bonnetZ + 0.01]))) + bonnetPins, finish, motion=k.motion.hinge(bonnetPins, 'up', s.bonnetOpens)) + { title: title + ' bonnet' },
    // The grille's bars and the gaps between them are each two voxels wide, and the cheeks' inner faces lie on the
    // lattice too, so every bar and every gap draws alike: 8 bars fill the 34 voxels between the cheeks, with a gap
    // at each end.
    local bars = 8;
    local inside = (4 * bars + 2) / 2 * grain;
    local cheek = inside + 2 * grain;
    // The backing stops under the bonnet's lid, and above the wings' crowns inboard of its sides, which swing through
    // the space ahead of it. A return each side fills the wedge ahead of the side's edge, clear of the swing. The gap
    // that clearance leaves is closed from behind by a lap inboard of the side, two grains under its edge.
    local backingTop = s.bonnetFront - 0.055;
    local sideInner = s.bonnetZ - 0.03;
    local returnSteps = 4;
    // A strip from the circle `r` round the bonnet's pins forward to `to`, from the wings' crowns up to the backing's top.
    local fromSwing(name, slot, r, to, z) = [
      local low = s.wingTop + (backingTop - s.wingTop) * i / returnSteps;
      local high = s.wingTop + (backingTop - s.wingTop) * (i + 1) / returnSteps;
      prism(name + '_' + i, slot, [[aroundBonnetPin(s, r, low), low], [to, low], [to, high], [aroundBonnetPin(s, r, high), high]], z)
      for i in std.range(0, returnSteps - 1)
    ];
    k.compound(id + '_grille', 65, [
      box('backing', 'dark', [s.nose - 0.03, s.bonnetLow - 0.04, -s.bonnetZ], [s.nose + 0.03, s.wingTop, s.bonnetZ]),
      box('backing_top', 'dark', [s.nose - 0.03, s.wingTop, -sideInner], [s.nose + 0.03, backingTop, sideInner]),
      box('head', 'paint', [s.nose + 0.03, s.bonnetFront - 0.08, -cheek], [s.nose + 0.08, s.bonnetFront + 0.02, cheek]),
      box('foot', 'paint', [s.nose + 0.03, s.bonnetLow - 0.04, -cheek], [s.nose + 0.08, s.bonnetLow + 0.04, cheek]),
    ] + bothSides([
      box('cheek', 'paint', [s.nose + 0.03, s.bonnetLow - 0.04, inside], [s.nose + 0.08, s.bonnetFront + 0.02, cheek]),
    ]
      + fromSwing('return', 'paint', bonnetReach(s) + bonnetStandOff, s.nose + 0.03, [sideInner, s.bonnetZ])
      + fromSwing('lap', 'paint', bonnetReach(s) - 2 * grain, s.nose - 0.03, [sideInner - grain, sideInner])
    ) + [
      local z = -inside + (2 + 4 * i) * grain;
      box('bar_' + i, 'paint', [s.nose + 0.03, s.bonnetLow + 0.04, z], [s.nose + 0.07, s.bonnetFront - 0.08, z + 2 * grain])
      for i in std.range(0, bars - 1)
    ], finish) + { title: title + ' grille' },
    // The Ural's wing, open at the side; the running board runs along the cab to the door's front.
    // The crown is a flat plate, square-edged, from the cab's front to the nose and from the bonnet's side out past
    // the tyre. Its outer side is open all along: the tyre shows under it. Under its front end a box housing holds the
    // headlamp in its front face, reaching in to the bonnet's side. The tail drops steeply from the crown's rear edge,
    // outside the cab's side, onto the board.
    local gauge = 0.05;
    local tail = [[s.cabFront, s.wingTop], [s.doorFront + 0.08, s.boardY + 0.28], [s.doorFront + 0.02, s.boardY + 0.05]];
    local outside = [s.side, s.wingZ];
    k.compound(id + '_wing', 58, [
      box('crown', 'paint', [s.cabFront, s.wingTop - gauge, s.bonnetZ], [s.nose, s.wingTop, s.wingZ]),
      box('lamp_housing', 'paint', [s.nose - 0.3, s.lampY - 0.17, s.bonnetZ], [s.nose, s.wingTop - gauge, s.lampZ + 0.17]),
    ] + band('tail', 'paint', tail, gauge, [outside, outside]) + [
      // The apron closes the engine bay under the bonnet's sides.
      box('apron', 'paint', [s.cabFront, s.bonnetLow, s.bonnetZ], [s.nose, s.wingTop - gauge, s.bonnetZ + 0.03]),
      box('running_board', 'trim', [s.cabBack + 0.02, s.boardY, s.skin - 0.1], [s.doorFront + 0.02, s.boardY + 0.05, s.wingZ]),
      box('board_hanger', 'frame', [s.doorRear + 0.05, s.boardY - 0.03, s.railZ], [s.doorRear + 0.13, s.boardY, s.wingZ - 0.02]),
      box('board_tie', 'frame', [s.doorRear + 0.05, s.boardY + 0.05, s.skin - 0.04], [s.doorRear + 0.13, s.floor - 0.12, s.skin]),
      box('step', 'trim', [s.doorRear + 0.22, s.stepY + 0.05, s.side + 0.02], [s.doorFront - 0.2, s.stepY + 0.09, s.side + 0.18]),
      box('step_tread_post', 'frame', [s.doorRear + 0.3, s.stepY + 0.05, s.side + 0.04], [s.doorRear + 0.36, s.boardY, s.side + 0.08]),
    ], finish) + { title: title + ' wing' },
    k.compound(id + '_rear_mudguard', 22, flatGuard('guard', 'paint', [s.rearAxles[1] - s.r - 0.08, s.rearAxles[0] + s.r + 0.08], s.mudguardTop, 0.22, 0.12, [s.railZ + 0.16, s.bedSide - 0.03], 0.04) + [
      // The hangers rise to the bed's bearers' undersides, wherever along the bed a bearer stands.
      box('hanger_fore', 'frame', [s.rearAxles[0] + 0.42, s.mudguardTop, s.railZ + 0.2], [s.rearAxles[0] + 0.5, s.runnerTop, s.railZ + 0.28]),
      box('hanger_aft', 'frame', [s.rearAxles[1] - 0.5, s.mudguardTop, s.railZ + 0.2], [s.rearAxles[1] - 0.42, s.runnerTop, s.railZ + 0.28]),
      // The bar the mudflap hangs from, back from the guard's rear edge.
      box('flap_bar', 'frame', [flap.x - 0.03, flap.top + 0.01, flap.z[0]], [s.rearAxles[1] - s.r - 0.08, flap.top + 0.05, flap.z[1]]),
    ], finish) + { title: title + ' rear mudguard' },
    // Rubber hanging free from its bar on pins along its top edge, so it swings either way as the truck moves, a fifth
    // of a quarter turn each way: forward, that still clears the tyre.
    local flapPins = k.hingePins('hinge', 'z', [flap.x, flap.top, flap.z[0] + 0.05], [flap.x, flap.top, flap.z[1] - 0.05], 'dark');
    k.compound(id + '_mudflap', 6, [
      box('flap', 'dark', [flap.x - 0.01, s.r - 0.2, flap.z[0]], [flap.x + 0.01, flap.top, flap.z[1]]),
    ] + flapPins, finish, motion=k.motion.turn(flapPins, 0.05)) + { title: title + ' mudflap' },
    k.compound(id + '_front_bumper', 110, [
      box('bar', 'paint', [s.nose + 0.04, s.bumperLow, -s.wingZ], [s.front, s.bumperTop, s.wingZ]),
    ] + bothSides([
      box('tow_eye', 'dark', [s.front, s.bumperLow + 0.06, 0.5], [s.front + 0.04, s.bumperTop - 0.06, 0.56]),
    ]), finish) + { title: title + ' front bumper' },
    k.compound(id + '_winch', s.winchMass, [
      k.turned('drum', 'steel', 'z', k.disc(0.15, -0.25, 0.25), [winchX, winchY, 0]) + { sides: 12 },
      box('gearbox', 'casting', [winchX + 0.18, winchY - 0.13, -0.3], [winchX + 0.36, winchY + 0.13, 0.3]),
    ] + bothSides([
      k.turned('flange', 'steel', 'z', k.disc(0.17, 0.25, 0.28), [winchX, winchY, 0]) + { sides: 12 },
      box('cheek', 'frame', [winchX - 0.16, winchY - 0.13, 0.28], [winchX + 0.16, winchY + 0.13, s.railZ - 0.08]),
    ]), finish + { steel: 'steel-grey', casting: 'steel-grey' }) + { title: title + ' winch' },
    mk.wheel(id + '_wheel', s.wheelMass, s.tyreWidth, 0.254, s.r, 26, 0.04, s.frame) + { title: title + ' wheel' } + spareCarrier.hub(spareWheel(s)),
    // The spare wheel's carrier, in the wheel's hub frame: the cradle over the rails, a plate the wheel hangs from, and
    // the Ural's hoist, a davit on the far side with its post clear of the tyre, its boom over the tyre's top to a hook
    // above the hub, and a hand winch on the post that lowers the spare to the ground.
    local room = spareCarrier.room(spareWheel(s));
    local rails = s.railTop - spareAt(s)[1];
    local cradleTop = -room.radius;
    k.compound(id + '_spare_wheel_carrier', s.spareCarrierMass, [
      box('cradle', 'frame', [-0.15, rails, -s.railZ], [room.half + grain, cradleTop, s.railZ]),
      box('bracket', 'frame', [room.half, cradleTop, -0.125], [room.half + grain, 0.125, 0.125]),
      box('hoist_foot', 'frame', [-0.08, rails, -s.r - 0.12], [0.08, cradleTop, -s.railZ]),
      box('hoist_post', 'frame', [-0.04, cradleTop, -s.r - 0.1], [0.04, s.r + 0.16, -s.r - 0.03]),
      box('hoist_boom', 'frame', [-0.03, s.r + 0.1, -s.r - 0.03], [0.03, s.r + 0.16, 0.03]),
      box('hoist_hook', 'dark', [-0.02, s.r + 0.03, -0.02], [0.02, s.r + 0.1, 0.02]),
      box('hoist_winch', 'dark', [-0.08, -0.1, -s.r - 0.2], [0.08, 0.1, -s.r - 0.1]),
      box('hoist_crank', 'dark', [-0.02, -0.02, -s.r - 0.26], [0.02, 0.14, -s.r - 0.2]),
    ], finish)
    + { title: title + ' spare wheel carrier' }
    + stow.ports([stow.wheelSlot('wheel', spareWheel(s).word, room.half, room.radius, room.half)]),
    k.compound(id + '_front_shaft', s.frontShaftMass, [
      k.turned('tube', 'steel', 'x', k.disc(0.04, -(shaft.to - shaft.from) / 2, (shaft.to - shaft.from) / 2)),
    ], { steel: 'steel-grey' }) + { title: title + ' front shaft' },
    mk.driveAxle(id + '_front_axle', s.frontAxleMass, halfTrack(s), true, springZ(s)) + { title: title + ' front axle' },
    mk.driveAxle(id + '_axle', s.axleMass, halfTrack(s), false, beamZ(s)) + { title: title + ' rear axle' },
    k.compound(id + '_transfer_case', s.transferCaseMass, [
      box('case', 'casting', [-0.28, 0, -0.3], [0.28, 0.5, 0.3]),
    ], { casting: 'steel-grey' }) + { title: title + ' transfer case' },
    k.compound(id + '_rear_bumper', 40, [
      box('bar', 'frame', [s.rear, s.railBottom - 0.22, -s.bedSide + 0.1], [s.rear + 0.1, s.railBottom - 0.08, s.bedSide - 0.1]),
    ] + bothSides([
      box('hanger', 'frame', [s.rear + 0.02, s.railBottom - 0.08, s.railZ - 0.08], [s.rear + 0.1, s.railBottom + 0.04, s.railZ]),
    ]), finish) + { title: title + ' rear bumper' },
  ],
  // The doorway stops short of the door's pins by the door's depth at them, because the door's inner face swings
  // forward into the cutout as it opens.
  rows: opening.fit(pressed, id + '_cab', opening.doors('door', { x: [doorBack, s.doorFront - (s.side + grain - s.skin)], y: [s.floor, s.waist], inner: s.skin, outer: s.side }, grain)),
}.rows;

local truckItems(kit) = local pile = kit.pileSize; local name = 'military truck'; [
  kit.part(id + '_chassis', name + ' chassis', pile, ['structure']),
  kit.part(id + '_cab', name + ' cab', pile, ['structure', 'protection']),
  kit.part(id + '_door', name + ' door', pile, ['entry', 'glazing', 'protection']),
  kit.part(id + '_windscreen', name + ' windscreen', pile, ['glazing']),
  kit.part(id + '_dashboard', name + ' dashboard', pile, ['structure']),
  kit.part(id + '_instruments', name + ' instruments', [4, 2], []),
  kit.part(id + '_speedometer_needle', name + ' speedometer needle', [1, 1], []),
  kit.part(id + '_steering_wheel', name + ' steering wheel', [4, 4], []),
  kit.part(id + '_clutch_pedal', name + ' clutch pedal', [2, 3], []),
  kit.part(id + '_brake_pedal', name + ' brake pedal', [2, 3], []),
  kit.part(id + '_accelerator_pedal', name + ' accelerator pedal', [2, 2], []),
  kit.part(id + '_levers', name + ' levers', [4, 2], []),
  kit.part(id + '_driver_seat', name + ' driver seat', [4, 4], []),
  kit.part(id + '_bench', name + ' bench', [6, 4], []),
  kit.part(id + '_bonnet', name + ' bonnet', pile, ['protection']),
  kit.part(id + '_grille', name + ' grille', pile, ['protection']),
  kit.part(id + '_wing', name + ' wing', pile, ['protection']),
  kit.part(id + '_rear_mudguard', name + ' rear mudguard', pile, ['protection']),
  kit.part(id + '_mudflap', name + ' mudflap', [4, 4], []),
  kit.part(id + '_front_bumper', name + ' front bumper', pile, ['protection']),
  kit.part(id + '_rear_bumper', name + ' rear bumper', pile, ['protection']),
  kit.part(id + '_fuel_tank', name + ' fuel tank', [9, 5], ['fuel']),
  kit.part(id + '_winch', name + ' winch', [6, 4], []),
  kit.part(id + '_wheel', name + ' wheel', [6, 6], ['wheel']),
  kit.part(id + '_spare_wheel_carrier', name + ' spare wheel carrier', [6, 4], ['storage']),
  kit.part(id + '_front_axle', name + ' front axle', [12, 4], ['steered', 'driven', 'structure']),
  kit.part(id + '_axle', name + ' axle', [12, 4], ['driven', 'structure']),
  kit.part(id + '_transfer_case', name + ' transfer case', [4, 3], ['driven']),
  kit.part(id + '_front_shaft', name + ' front shaft', [8, 1], []),
];

local truckFittings(kit, s0) =
  local s = truckSpec(s0);
  local fitting = kit.fitting;
  local pair = kit.pair;
  local on = kit.on;
  local origin = kit.origin;
  local bogie = (s.rearAxles[0] + s.rearAxles[1]) / 2;
  local shaftFrom = gearboxX(s) - s.gearboxLength / 2;
  local front = frontShaft(s);
  [
    fitting('chassis', id + '_chassis', origin),
    fitting('cab', id + '_cab', origin, ['chassis']),
    fitting('windscreen', id + '_windscreen', origin, ['cab']),
    fitting('dashboard', id + '_dashboard', origin, ['cab']),
    fitting('bonnet', id + '_bonnet', origin, ['chassis']),
    fitting('grille', id + '_grille', origin, ['chassis']),
    fitting('front_bumper', id + '_front_bumper', origin, ['chassis']),
    fitting('rear_bumper', id + '_rear_bumper', origin, ['chassis']),
    fitting('front_axle', id + '_front_axle', [s.frontAxle, s.r - 0.52, 0], ['chassis']),
    fitting('rear_axle_0', id + '_axle', [s.rearAxles[0], s.r - 0.52, 0], ['chassis']),
    fitting('rear_axle_1', id + '_axle', [s.rearAxles[1], s.r - 0.52, 0], ['chassis']),
    fitting('engine', 'engine_v8_diesel', [s.engineX, s.engineY, 0], ['chassis']),
    fitting('gearbox', 'gearbox_heavy', [gearboxX(s), s.engineY - 0.08, 0], ['engine']),
    fitting('transfer_case', id + '_transfer_case', [transferX(s), s.railBottom - 0.5, 0], ['chassis']),
    fitting('front_shaft', id + '_front_shaft', [(front.from + front.to) / 2, front.y, 0], ['transfer_case', 'front_axle']),
    fitting('winch', id + '_winch', origin, ['chassis']),
    fitting('prop_shaft', 'prop_shaft_long', [(shaftFrom + s.rearAxles[0]) / 2, s.railBottom - 0.04, 0], ['gearbox', 'transfer_case', 'rear_axle_0']),
    fitting('inter_axle_shaft', 'prop_shaft_short', [bogie, s.r + 0.14, 0], ['rear_axle_0', 'rear_axle_1']),
    fitting('radiator', 'radiator_truck', [s.nose - 0.14, s.railBottom + 0.06, 0], ['chassis']),
    fitting('fuel_tank', id + '_fuel_tank', [s.tankX, tankY(s), s.tankZ], ['chassis']),
    fitting('spare_wheel', id + '_spare_wheel_carrier', spareAt(s), ['chassis']),
    fitting('exhaust', 'exhaust_side_high', [s.cabBack - 0.01, s.railBottom + 0.13, s.side], ['engine', 'chassis']),
    fitting('instruments', id + '_instruments', origin, ['dashboard']),
    fitting('speedometer_needle', id + '_speedometer_needle', origin, ['instruments']),
    fitting('steering_wheel', id + '_steering_wheel', origin, ['dashboard']),
    fitting('clutch_pedal', id + '_clutch_pedal', origin, ['dashboard']),
    fitting('brake_pedal', id + '_brake_pedal', origin, ['dashboard']),
    fitting('accelerator_pedal', id + '_accelerator_pedal', origin, ['cab']),
    fitting('levers', id + '_levers', origin, ['cab']),
    fitting('driver_seat', id + '_driver_seat', [seatX(s), s.floor, -s.seatZ], ['cab']),
    fitting('bench', id + '_bench', [seatX(s), s.floor, benchZ(s)], ['cab']),
    fitting('battery_tray', 'truck_battery_tray', [batteryX(s), s.railBottom + 0.04, 0], ['chassis']),
    fitting('battery', 'car_battery', [batteryX(s), s.railBottom + 0.07, 0], ['battery_tray']),
  ]
  + pair('front_wheel', id + '_wheel', [s.frontAxle, s.r, s.wheelZ], on(['front_axle']))
  + pair('middle_wheel', id + '_wheel', [s.rearAxles[0], s.r, s.wheelZ], on(['rear_axle_0']))
  + pair('rear_wheel', id + '_wheel', [s.rearAxles[1], s.r, s.wheelZ], on(['rear_axle_1']))
  + pair('door', id + '_door', origin, on(['cab']))
  + pair('wing', id + '_wing', origin, on(['chassis']))
  + pair('rear_mudguard', id + '_rear_mudguard', origin, on(['chassis']))
  + pair('mudflap', id + '_mudflap', origin, on(paired=['rear_mudguard']))
  + pair('mirror', 'door_mirror_large', [s.doorFront + 0.04, s.waist, s.side], on(['cab']))
  + pair('headlamp', 'headlamp_military', [s.nose + 0.07, s.lampY - 0.125, s.lampZ], on(paired=['wing']))
  + pair('side_lamp', 'marker_lamp', [s.frontAxle + 0.5, s.wingTop, s.wingZ - 0.14], on(paired=['wing']))
  + pair('tail_lamp', 'tail_lamp_small', [s.rear - 0.01, s.railBottom - 0.2, s.bedSide - 0.36], on(['rear_bumper']));

// The sites of `truckFittings`, with the cab's doorways bound to the doors that shut them and the tank's filler to the
// tank: a game's kit places no port, so this is the one place the bindings are given, and the carrier's load-out.
local truckSites(s0) =
  site.adjust(truckFittings(site.kit, s0), {
    cab: { openings: site.doors(['door']) },
    fuel_tank: { fillers: { filler: 'fuel_tank' } },
    spare_wheel: { stowed: { wheel: id + '_wheel' } },
  });

{
  slats: slats,
  arched: arched,
  flatGuard: flatGuard,
  truckRows: truckRows,
  truckItems: truckItems,
  truckFittings: truckFittings,
  truckSites: truckSites,
}
