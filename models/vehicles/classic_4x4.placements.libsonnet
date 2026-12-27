local site = import 'site.libsonnet';
local engine = import 'engine-kit.libsonnet';
local s = import 'classic_4x4.spec.libsonnet';
local carrier = import 'spare-carrier.libsonnet';
local k = import 'kit.libsonnet';
local body = import 'car-body.libsonnet';
local seats = import 'classic_4x4.seats.libsonnet';
local roof = import 'classic_4x4.roof.libsonnet';
local shape = (import 'car-shape.libsonnet')(s);
local gearbox = (import 'gearboxes.libsonnet').gearbox_inline;
local spare = carrier.room(carrier.wheels.wheel_205r16);
// The engine's own row stands its pulleys forward of the shared core's, on its timing cover and water pump, and the
// belt and the alternator with them.
local ownEngine = import 'classic_4x4.engine.libsonnet';
local engineSites = engine.sites('v8_petrol', [1.25, 0.49, 0], 'assembly');
local forward(id) = local at = [x.at for x in engineSites if x.id == id][0]; { at: [at[0] + ownEngine.forward, at[1], at[2]] };
// A door mirror's mount stands at the front foot of the door's glass, on the door's stepped skin across the car and on
// voxel lines along and up it: a voxel under the waist, so its arm meets the top of the door's skin, and a voxel clear
// behind the A-pillar's foot, in the voxel copy as in the smooth one. Its housing stands outboard of the line of the
// door's hinge pins, on the body's outer face, and stays outboard of it through the door's swing, so it clears the
// pillar and the wing, which stand inboard of that line.
local mirrorX = 0.5;
local mirrorY = s.waist - k.grain;
{
  title: 'Classic 4x4',
  overlaps: [
    site.overlap('shell', 'steering', 0.063, 'The steering shaft passes down through the inner wing to the box under it.'),
    site.overlap('shell', 'brakes', 0.04, "The front brakes' hoses pass through the wheel wells' walls from the line in the engine bay."),
  ] + [
    site.overlap('shell', fitting, roof.headlinerSink, "The headliner's underside is drawn higher than it is authored, and the roof's fittings stand against it as drawn.")
    for fitting in ['sun_visor_near', 'sun_visor_far', 'interior_mirror']
  ],
  sites: [
    site.one('shell', 'classic_4x4_shell', openings=body.openings(s), fillers={ filler: 'fuel_tank' }),
    site.one('windscreen', 'classic_4x4_windscreen'),
    site.one('tailgate_upper', 'classic_4x4_tailgate_upper'),
    site.one('tailgate_lower', 'classic_4x4_tailgate_lower'),
    site.one('bonnet', 'classic_4x4_bonnet'),
    site.one('front_bumper', 'classic_4x4_front_bumper'),
    site.one('grille', 'classic_4x4_grille'),
    site.one('rear_bumper', 'classic_4x4_rear_bumper'),
    site.one('dashboard', 'classic_4x4_dashboard'),
  // The engine's core is its own row, weighed as the reference's V8 (`classic_4x4.engine.libsonnet`).
  ] + site.adjust(engineSites, over={
    engine: { part: 'classic_4x4_engine' },
    alternator: forward('alternator'),
    drive_belt: forward('drive_belt'),
  }) + [
    // The gearbox is its own row at the shared inline gearbox's place and size (`classic_4x4.gearbox.libsonnet`).
    site.one('gearbox', 'classic_4x4_gearbox', [0.63, s.gearboxBase, 0]),
    site.one('transfer_case', 'classic_4x4_transfer_case'),
    // The front axle is a live axle steered on swivel housings, its differential beside the sump
    // (`classic_4x4.axle.libsonnet`). Both axles carry the body on the springs over their seats and are located by links
    // to the chassis (`classic_4x4.chassis.libsonnet`).
    site.one('front_axle', 'classic_4x4_front_axle', [s.frontAxle, s.hub - 0.37, 0]),
    site.one('rear_axle', 'classic_4x4_rear_axle', [s.rearAxle, s.hub - 0.37, 0]),
    site.one('chassis', 'classic_4x4_chassis'),
    site.one('a_frame', 'classic_4x4_a_frame'),
    site.one('levelling_unit', 'classic_4x4_levelling_unit'),
    site.one('steering', 'classic_4x4_steering'),
    site.one('panhard_rod', 'classic_4x4_panhard_rod'),
    site.one('brakes', 'classic_4x4_brakes'),
    site.one('heater', 'classic_4x4_heater'),
    site.one('wipers', 'classic_4x4_wipers'),
    site.one('wiring', 'classic_4x4_wiring'),
    // The prop shafts run from the transfer case to the axles' pinions (`classic_4x4.libsonnet`), and the exhaust under
    // the axles' line, at the hubs' height.
    site.one('prop_shaft', 'classic_4x4_rear_shaft'),
    site.one('front_prop_shaft', 'classic_4x4_front_shaft'),
    // The radiator is its own row at the shared van radiator's place and size (`classic_4x4.radiator.libsonnet`).
    site.one('radiator', 'classic_4x4_radiator', [s.front - 0.3, 0.5, 0]),
    // The tank and the exhaust are their own rows, drawn as the shared van tank and car exhaust
    // (`classic_4x4.tank.libsonnet`, `classic_4x4.exhaust.libsonnet`). The tank, 0.25 m tall, hangs 7.5 mm under the
    // rear floor's 0.1 m pan, which stands low for the rear riders' heads.
    site.one('fuel_tank', 'classic_4x4_fuel_tank', [s.rear + 0.42, body.inside(s).bootFloor - 0.1 - 0.25 - 0.0075, -0.16]),
    site.one('exhaust', 'classic_4x4_exhaust', [s.rear + 0.42, s.hub - 0.132, 0.42]),
    site.one('instruments', 'classic_4x4_instruments'),
    site.one('fuel_needle', 'classic_4x4_fuel_needle'),
    site.one('steering_wheel', 'classic_4x4_steering_wheel'),
    // The interior mirror hangs from the roof between the sun visors, which pair either side of it
    // (`classic_4x4.roof.libsonnet`).
    site.one('interior_mirror', 'classic_4x4_interior_mirror'),
    // The levers stand on the gearbox's top behind the facia's centre panel, the transfer lever and the diff lock's knob
    // to the gear lever's right, as Autocar 1970 places them; that side is the gearbox's, so it holds whichever side
    // the driver sits.
    site.one('levers', 'transfer_levers', [0.38, s.gearboxBase + gearbox.height, 0]),
    // The hand brake comes up off the tunnel's top beside the driver's inboard knee, as Autocar 1970 has it by a
    // right-hand driver's left knee.
    site.one('hand_brake', 'hand_brake_pull_up', [0.25, shape.tunnel.top, -0.09]),
    // The squab rides the bench, so folded down onto it, it tips forward with it.
    site.one('rear_bench', 'classic_4x4_rear_bench', seats.bench),
    site.one('rear_squab', 'classic_4x4_rear_squab', seats.bench, 'rear_bench'),
    // The spare stands upright on the load deck, held off the near side's trim inboard of the arch, a voxel behind the
    // rear squab; which side the early two-door carried it on is not sourced.
    site.one('spare_wheel', 'spare_wheel_wall_carrier_205r16', [seats.benchBack - k.grain - spare.radius, s.loadDeck.top + spare.radius, body.inside(s).loadSide], stowed={ wheel: 'wheel_205r16' }),
    site.one('tow_hitch', 'tow_hitch', [s.rear + 0.02, 0.37, 0]),
    // The liquids stand inside the parts that hold them (`fluids.libsonnet`).
    site.one('fuel', 'classic_4x4_fuel'),
    site.one('engine_oil', 'classic_4x4_engine_oil'),
    site.one('gear_oil', 'classic_4x4_gear_oil'),
    site.one('front_axle_oil', 'classic_4x4_front_axle_oil'),
    site.one('rear_axle_oil', 'classic_4x4_rear_axle_oil'),
    site.one('coolant', 'classic_4x4_coolant'),
  ]
  + site.pair('front_spring', 'classic_4x4_front_spring')
  + site.pair('rear_spring', 'classic_4x4_rear_spring')
  + site.pair('radius_arm', 'classic_4x4_radius_arm')
  + site.pair('trailing_link', 'classic_4x4_trailing_link')
  + site.pair('front_wing', 'classic_4x4_front_wing')
  + site.pair('front_door', 'classic_4x4_front_door')
  + site.pair('tail_lamp', 'classic_4x4_tail_lamp')
  + site.pair('front_wheel', 'wheel_205r16', [s.frontAxle, s.hub, s.wheelZ])
  + site.pair('rear_wheel', 'wheel_205r16', [s.rearAxle, s.hub, s.wheelZ])
  // Each front seat's back stands on its frame and tips forward over its cushion; it rides the seat, so it goes forward
  // with the cushion as it tips.
  + site.pair('front_seat', 'classic_4x4_front_seat', seats.frontSeat)
  + site.pair('front_seat_back', 'classic_4x4_front_seat_back', seats.frontSeat, 'front_seat')
  // The mirrors stand on the doors' upper front corners, as on the later cars rather than on the early two-door's wings,
  // their arms at the top of the door's skin; each rides its door, so it swings with it.
  + site.pair('door_mirror', 'door_mirror', [mirrorX, mirrorY, shape.sideAt(mirrorY)], 'front_door')
  + site.pair('sun_visor', 'classic_4x4_sun_visor')
  + site.pair('front_lamp', 'classic_4x4_front_lamp')
  + site.pair('headlamp', 'headlamp_sealed_beam', (import 'classic_4x4.pressings.libsonnet').headlamp)
  + site.batteryBay('battery_tray', [s.aPost + 0.25, 0.72, -0.44]),
}
