local site = import 'site.libsonnet';
local one = site.one;
local pair = site.pair;
local s = import 'apc.spec.libsonnet';
local turret = import 'turret-kit.libsonnet';
local axlePart(i) = if i < 2 then 'apc_axle_steered' else 'apc_axle_driven';
{
  title: 'APC',
  sites: [
    one('belly', 'apc_hull_belly'),
    one('nose', 'apc_hull_nose'),
    one('roof', 'apc_hull_roof', openings={ driver_hatch: ['driver_hatch'] } + site.doors(['squad_hatch'])),
    one('rear', 'apc_hull_rear', openings={ ramp: ['ramp'] }),
    one('ramp', 'apc_ramp'),
    one('turret_ring', 'apc_turret_ring', [s.turretX, s.roofTop, 0]),
  ] + turret.sites('apc_turret', [s.turretX, s.roofTop + s.ring.height, 0], 'assembly') + [
    one('cupola', 'apc_cupola', [s.cupola.x, s.roofTop, s.cupola.z]),
    one('cupola_lid', 'apc_hatch', [s.cupola.x, s.roofTop + s.cupola.height, s.cupola.z]),
    one('driver_hatch', 'apc_driver_hatch', [s.driverX, s.roofTop, s.driverZ]),
    one('engine_deck', 'apc_engine_deck'),
    one('engine', 'engine_v8_turbo_diesel', [1.95, 0.85, 0.47]),
    one('gearbox', 'gearbox_heavy', [0.95, 0.85, 0.47]),
    one('radiator', 'radiator_truck', [2.6, 1.0, 0.47]),
    one('exhaust', 'exhaust_military', [1.1, 1.85, 0.6]),
    one('driver_seat', 'front_seat', [s.driverX, s.floor, s.driverZ]),
    one('steering_wheel', 'steering_wheel', [s.driverX + 0.43, s.floor + 0.52, s.driverZ]),
    one('driver_panel', 'apc_driver_panel'),
    one('rifle_rack', 'apc_rifle_rack'),
    one('ammo_rack', 'apc_ammo_rack'),
    // Under the sill, low enough that the lowered ramp clears its ball.
    one('tow_hitch', 'tow_hitch', [s.rear - 0.125, s.belly - 0.08, 0]),
  ]
  + [one('axle_' + i, axlePart(i), [s.axles[i], s.hub, 0]) for i in std.range(0, 3)]
  + std.flattenArrays([pair('wheel_' + i, 'wheel_military_22_5', [s.axles[i], s.hub, s.wheelZ]) for i in std.range(0, 3)])
  + pair('side', 'apc_hull_side')
  + std.flattenArrays([
    pair('plate_' + i, 'apc_applique', [s.plateFirst + s.platePitch * i, s.shelf + 0.1, s.side])
    for i in std.range(0, 4)
  ])
  + pair('stowage_bin', 'apc_stowage_bin')
  + pair('squad_hatch', 'apc_hatch', [s.squadHatch.x, s.roofTop, s.squadHatch.z])
  + pair('periscope_rear', 'apc_bench_prism', [s.periscopes.bench[0], s.roofTop, s.periscopes.bench[1]])
  + pair('bench', 'apc_bench')
  + pair('wall_locker', 'apc_wall_locker')
  + pair('headlamp', 'headlamp_military', [s.nose + 0.03, 1.0, 0.95])
  + pair('fuel_tank', 'apc_fuel_tank', [s.rear - 0.14, 0.86, 0.94], fillers={ filler: 'fuel_tank' })
  + pair('tail_lamp', 'tail_lamp_small', [s.rear - 0.14, 1.85, 0.95])
  + [
    local at = s.periscopes.driver[i];
    one('driver_periscope_' + i, if i == 1 then 'apc_driver_prism' else 'apc_driver_side_prism', [at[0], s.roofTop, at[1]])
    // The side prism is drawn looking toward +z, so the far one is its mirror.
    + (if i == 0 then { mirror: true } else {})
    for i in std.range(0, 2)
  ]
  + site.batteryBay('truck_battery_tray', [-2.75, s.floor + 0.3, 0.5]),
  tags: { 'vehicle-role': ['military'] },
  overlaps: [
    site.overlap('nose', 'roof', 0.05,
      'The sloped nose rises to the roof, so the top edge of its cheek runs into the roof plate it meets.'),
  ],
}
