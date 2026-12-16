local site = import 'site.libsonnet';
local engine = import 'engine-kit.libsonnet';
local body = import 'car-body.libsonnet';
local s = import 'suv.spec.libsonnet';
{
  title: 'SUV',
  sites: [
    site.one('shell', 'suv_shell', openings=body.openings(s)),
    site.one('windscreen', 'suv_windscreen'),
    site.one('tailgate', 'suv_tailgate'),
    site.one('bonnet', 'suv_bonnet'),
    site.one('front_bumper', 'suv_front_bumper'),
    site.one('rear_bumper', 'suv_rear_bumper'),
    site.one('dashboard', 'suv_dashboard'),
  ] + engine.sites('v6_petrol', s.engineAt, 'assembly') + [
    site.one('gearbox', 'gearbox_inline', s.gearboxAt),
    site.one('rear_axle', 'beam_axle_light', [s.rearAxle, 0.032, 0]),
    site.one('prop_shaft', 'prop_shaft_short', [-0.48, 0.42, 0]),
    site.one('radiator', 'radiator_van', [s.front - 0.3, 0.48, 0]),
    site.one('fuel_tank', 'fuel_tank_van', [s.rearAxle - 0.55, 0.34, -0.06]),
    site.one('steering_wheel', 'steering_wheel', [s.cowl - 0.4, s.waist - 0.2, -0.37]),
    site.one('gear_lever', 'gear_lever', [s.cowl - 0.4, (import 'car-shape.libsonnet')(s).tunnel.consoleTop, 0]),
    site.one('rear_bench', 'bench_seat_3', [-0.72, s.floor, 0]),
    site.one('roof_rails', 'suv_roof_rails'),
    site.one('spare_wheel', 'spare_wheel_carrier_265_75r16', [s.rear + 0.05, 1.15, 0], 'tailgate', stowed={ wheel: 'wheel_265_75r16' }),
    site.one('front_axle', 'beam_axle_light', [s.frontAxle, 0.032, 0]),
    // The front shaft runs under the gearbox and the engine's sump to the front diff.
    site.one('front_prop_shaft', 'prop_shaft_short', [0.85, s.gearboxAt[1] - 0.04, 0]),
    site.one('exhaust', 'exhaust_long', [s.rear + 0.58, 0.24, 0.5]),
    site.one('tow_hitch', 'tow_hitch', [s.rear + 0.02, 0.35, 0]),
  ]
  + site.pair('front_wing', 'suv_front_wing')
  + site.pair('front_door', 'suv_front_door')
  + site.pair('rear_door', 'suv_rear_door')
  + site.pair('tail_lamp', 'suv_tail_lamp')
  + site.pair('arch_flare', 'suv_arch_flare')
  + site.pair('rear_door_flare', 'suv_rear_door_flare', rides='rear_door')
  + site.pair('side_step', 'suv_side_step')
  + site.pair('front_wheel', 'wheel_265_75r16', [s.frontAxle, 0.402, s.side - 0.1325])
  + site.pair('rear_wheel', 'wheel_265_75r16', [s.rearAxle, 0.402, s.side - 0.1325])
  + site.pair('front_seat', 'front_seat', [0.05, s.floor, 0.37])
  + site.pair('door_mirror', 'door_mirror', [s.cowl - 0.04, s.waist, s.side - 0.03], rides='front_door')
  + site.headlamps(s.front - 0.07, 0.95, 0.62)
  + site.batteryBay('battery_tray', [s.aPost + 0.25, 0.7, -0.44]),
  unjudged: [
    site.unjudged('engine', 'front_axle', 0.043,
      'The front axle\'s centred differential stands up into the engine\'s sump; a solid front axle under a sump wants its differential beside it.'),
  ],
}
