local frame = import 'frame.libsonnet';
local k = import 'kit.libsonnet';
local m = import 'military-kit.libsonnet';
local opening = import 'opening.libsonnet';
local s = import 'military_ambulance.spec.libsonnet';
local box = k.box;
local bothSides = k.bothSides;
local finish = { white: 'paint-white', cross: 'paint-green', paint: 'paint-olive', frame: 'steel-parkerized', floor: 'steel-grey', dark: 'steel-spall-black', frost: 'plastic-frosted', mattress: 'canvas-grey', trim: 'paint-charcoal' };
// The box's ends, `back` and `fore`, its floor's underside `low`, its deck `deck` and its roof `top`: the box's fittings
// are set from these, so they follow the chassis's bed.
local back = s.bedRear;
local fore = s.bedFront;
local low = s.deckBottom;
local deck = s.deckTop;
local top = s.boxTop;
// The red cross's fields stand at the box's middle, on the vehicle's grain so their edges stay crisp.
local mid = k.grain * std.round((back + fore) / 2 / k.grain);
// The rear door turns on pins at its leaves' outer ends, on its outer edge, so none of it swings into the rear post.
local rearDoorHinge = s.boxSide - 0.2;
local rearDoorPins = k.hingePins('hinge', 'y', [back - 0.04, top - 0.35, rearDoorHinge], [back - 0.04, low + 0.31, rearDoorHinge], 'dark');
// The windows: one near each end of each side, each with a frame above and below it.
local windows = [{ n: '', x: [fore - 0.81, fore - 0.35] }, { n: '_aft', x: [back + 0.22, back + 0.68] }];
// The stretcher rack stands toward the rear doors, so a stretcher slides straight in.
local rack = [back + 0.36, back + 2.36];
// Each leaf's volume stops short of its pins, at the box's outer edge, by the leaf's depth there, which its inner face
// swings in toward.
local rearDoorways = [
  opening.endDoor('rear_door_' + side[0], {
    z: std.sort([side[1] * 0.005, side[1] * (rearDoorHinge - (back + 0.03 - (back - 0.04)) - k.grain)]),
    y: [deck + 0.04, top - 0.14],
    inner: back + 0.05,
    outer: back,
  }, k.grain)
  for side in [['near', 1], ['far', -1]]
];
frame.vehicleRows({ tags: { 'vehicle-body': ['truck'] } }, [
  // Stops inside the walls, which run down past it.
  k.compound('military_ambulance_box_floor', s.boxFloorMass, [
    box('floor', 'floor', [back + 0.05, low, -s.boxSide + 0.04], [fore, deck, s.boxSide - 0.04]),
  ], finish) + { title: 'Military ambulance box floor' },
  k.compound('military_ambulance_box', s.boxMass, [
    box('roof', 'paint', [back - 0.04, top, -s.boxSide - 0.03], [fore + 0.03, top + 0.05, s.boxSide + 0.03]),
    box('front_wall', 'paint', [fore - 0.04, deck, -s.boxSide], [fore, top, s.boxSide]),
    box('rear_lintel', 'paint', [back, top - 0.14, -s.boxSide], [back + 0.05, top, s.boxSide]),
    box('rear_sill', 'paint', [back, low, -s.boxSide], [back + 0.05, deck + 0.04, s.boxSide]),
    box('vent_fore', 'trim', [fore - 0.67, top + 0.05, -0.2], [fore - 0.27, top + 0.13, 0.2]),
    box('vent_aft', 'trim', [back + 0.26, top + 0.05, -0.2], [back + 0.66, top + 0.13, 0.2]),
    box('roof_field', 'white', [mid - 0.625, top + 0.05, -0.625], [mid + 0.625, top + 0.08125, 0.625]),
    box('roof_cross_long', 'cross', [mid - 0.46875, top + 0.08125, -0.15625], [mid + 0.46875, top + 0.1125, 0.15625]),
    box('roof_cross_short', 'cross', [mid - 0.15625, top + 0.08125, -0.46875], [mid + 0.15625, top + 0.1125, 0.46875]),
  ] + bothSides([
    box('field', 'white', [mid - 0.46875, deck + 0.34375, s.boxSide], [mid + 0.46875, deck + 1.28125, s.boxSide + 0.03125]),
    box('cross_bar', 'cross', [mid - 0.34375, deck + 0.6875, s.boxSide + 0.03125], [mid + 0.34375, deck + 0.9375, s.boxSide + 0.0625]),
    box('cross_post', 'cross', [mid - 0.125, deck + 0.46875, s.boxSide + 0.03125], [mid + 0.125, deck + 1.15625, s.boxSide + 0.0625]),
    box('side', 'paint', [back, low, s.boxSide - 0.04], [fore, top, s.boxSide]),
    box('rear_post', 'paint', [back, deck, s.boxSide - 0.2], [back + 0.05, top - 0.14, s.boxSide]),
    box('rub', 'frame', [back, low - 0.04, s.boxSide - 0.02], [fore, low, s.boxSide + 0.01]),
  ] + std.flattenArrays([
    [
      box('window' + (if w.n == '' then '_fore' else w.n), 'frost', [w.x[0], top - 0.8, s.boxSide], [w.x[1], top - 0.32, s.boxSide + 0.01]),
      box('frame_top' + w.n, 'trim', [w.x[0] - 0.04, top - 0.32, s.boxSide], [w.x[1] + 0.04, top - 0.28, s.boxSide + 0.015]),
      box('frame_low' + w.n, 'trim', [w.x[0] - 0.04, top - 0.84, s.boxSide], [w.x[1] + 0.04, top - 0.8, s.boxSide + 0.015]),
    ]
    for w in windows
  ])), finish) + { title: 'Military ambulance box' } + opening.ports(rearDoorways),
  k.compound('military_ambulance_rear_door', s.doorMass, [
    box('skin', 'paint', [back - 0.03, deck + 0.04, 0.005], [back + 0.03, top - 0.14, s.boxSide - 0.2]),
    box('hinge_top', 'dark', [back - 0.05, top - 0.38, rearDoorHinge - 0.08], [back - 0.03, top - 0.32, rearDoorHinge]),
    box('hinge_low', 'dark', [back - 0.05, low + 0.28, rearDoorHinge - 0.08], [back - 0.03, low + 0.34, rearDoorHinge]),
    box('handle', 'dark', [back - 0.08, low + 0.6, 0.07], [back - 0.04, low + 0.92, 0.11]),
    box('handle_foot_top', 'dark', [back - 0.08, low + 0.88, 0.03], [back - 0.04, low + 0.92, 0.07]),
  ] + rearDoorPins, finish, motion=k.motion.hinge(rearDoorPins, 'rear', s.rearDoorOpens)) + { title: 'Military ambulance rear door' },
  k.compound('military_ambulance_rear_step', 24, [
    box('tread_top', 'frame', [back - 0.3, low - 0.2, -0.6], [back - 0.04, low - 0.16, 0.6]),
    box('tread_low', 'frame', [back - 0.42, low - 0.68, -0.6], [back - 0.16, low - 0.64, 0.6]),
  ] + bothSides([
    box('stringer', 'frame', [back - 0.24, low - 0.64, 0.56], [back - 0.2, low - 0.2, 0.6]),
    box('hanger', 'frame', [back - 0.06, low - 0.2, 0.56], [back, low, 0.6]),
    box('grab', 'dark', [back - 0.06, deck + 0.3, s.boxSide - 0.02], [back, deck + 1.1, s.boxSide + 0.02]),
  ]), finish) + { title: 'Military ambulance rear step' },
  k.compound('military_ambulance_stretcher_rack', s.rackMass, [
    box('lower_mattress', 'mattress', [rack[0], low + 0.5, 0.5], [rack[1], low + 0.56, 1.1]),
    box('upper_mattress', 'mattress', [rack[0], low + 1.06, 0.5], [rack[1], low + 1.12, 1.1]),
    box('lower_rail', 'frame', [rack[0], low + 0.48, 0.5], [rack[1], low + 0.5, 1.1]),
    box('upper_rail', 'frame', [rack[0], low + 1.04, 0.5], [rack[1], low + 1.06, 1.1]),
    box('post_aft', 'frame', [rack[0] - 0.04, deck, 0.46], [rack[0], top, 0.5]),
    box('post_fore', 'frame', [rack[1], deck, 0.46], [rack[1] + 0.04, top, 0.5]),
    box('wall_tie_aft', 'frame', [rack[0] - 0.04, top - 0.16, 0.5], [rack[0], top - 0.12, 1.16]),
    box('wall_tie_fore', 'frame', [rack[1], top - 0.16, 0.5], [rack[1] + 0.04, top - 0.12, 1.16]),
  ], finish) + { title: 'Military ambulance stretcher rack' },
])
