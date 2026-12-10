local site = import 'site.libsonnet';
local engine = import 'engine-kit.libsonnet';
local s = import 'classic_4x4.spec.libsonnet';
local carrier = import 'spare-carrier.libsonnet';
{
  title: 'Classic 4x4',
  sites: [
    site.one('shell', 'classic_4x4_shell'),
    site.one('windscreen', 'classic_4x4_windscreen'),
    site.one('tailgate_upper', 'classic_4x4_tailgate_upper'),
    site.one('tailgate_lower', 'classic_4x4_tailgate_lower'),
    site.one('bonnet', 'classic_4x4_bonnet'),
    site.one('front_bumper', 'classic_4x4_front_bumper'),
    site.one('grille', 'classic_4x4_grille'),
    site.one('rear_bumper', 'classic_4x4_rear_bumper'),
    site.one('dashboard', 'classic_4x4_dashboard'),
  ] + engine.sites('v8_petrol', [1.25, 0.49, 0], 'assembly') + [
    site.one('gearbox', 'gearbox_inline', [0.63, s.gearboxBase, 0]),
    site.one('transfer_case', 'classic_4x4_transfer_case'),
    // The front axle is a live axle steered on swivel housings, its differential beside the sump; it hangs on its spring
    // seats, which carry no springs or links yet.
    site.one('front_axle', 'drive_axle_light', [s.frontAxle, s.hub - 0.37, 0]),
    site.one('rear_axle', 'beam_axle_light', [s.rearAxle, s.hub - 0.37, 0]),
    // The prop shafts and the exhaust run under the axles' line, so they ride at the hubs' height.
    site.one('prop_shaft', 'prop_shaft_short', [-0.5, s.shaftY, 0]),
    site.one('front_prop_shaft', 'classic_4x4_front_shaft'),
    site.one('radiator', 'radiator_van', [s.front - 0.3, 0.5, 0]),
    site.one('fuel_tank', 'fuel_tank_van', [s.rear + 0.42, 0.36, -0.16]),
    site.one('exhaust', 'exhaust_car', [s.rear + 0.42, s.hub - 0.132, 0.42]),
    site.one('steering_wheel', 'steering_wheel', [s.cowl - 0.4, s.waist - 0.2, -0.37]),
    site.one('gear_lever', 'gear_lever', [s.cowl - 0.4, 0.77, 0]),
    // A two-seat bench fits between the rear wheel arches; a three-seat one would stand on the tyres.
    site.one('rear_bench', 'bench_seat_2', [-1.0, 0.7, 0]),
    // The spare stands upright on the load deck, held off the near side's trim inboard of the arch, between the rear
    // bench and the tailgate; which side the early two-door carried it on is not sourced.
    site.one('spare_wheel', 'spare_wheel_wall_carrier_205r16', [-1.79,s.loadDeck.top + carrier.room(carrier.wheels.wheel_205r16).radius, s.glassIn - 0.04], stowed={ wheel: 'wheel_205r16' }),
    site.one('tow_hitch', 'tow_hitch', [s.rear + 0.02, 0.37, 0]),
  ]
  + site.pair('front_wing', 'classic_4x4_front_wing')
  + site.pair('front_door', 'classic_4x4_front_door')
  + site.pair('tail_lamp', 'classic_4x4_tail_lamp')
  + site.pair('front_wheel', 'wheel_205r16', [s.frontAxle, s.hub, s.wheelZ])
  + site.pair('rear_wheel', 'wheel_205r16', [s.rearAxle, s.hub, s.wheelZ])
  + site.pair('front_seat', 'front_seat', [-0.05, s.floor, 0.37])
  // The mirrors stand near the front of the wings, just under the bonnet's lap behind its castellations, as the early
  // two-door's do.
  + site.pair('wing_mirror', 'wing_mirror', [1.65625, 0.96875, s.side])
  + site.pair('front_lamp', 'classic_4x4_front_lamp')
  + site.pair('headlamp', 'headlamp_sealed_beam', (import 'classic_4x4.pressings.libsonnet').headlamp)
  + site.batteryBay('battery_tray', [s.aPost + 0.25, 0.72, -0.44]),
}
