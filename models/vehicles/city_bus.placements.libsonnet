local site = import 'site.libsonnet';
local s = import 'city_bus.spec.libsonnet';
local pole(id, x, z) = site.one(id, 'grab_pole', [x, s.floor, z]);
{
  title: 'City bus',
  doorPairs:: (import 'bus-body.libsonnet').doorPairs(s),
  overlaps: [
    site.overlap(onRail[0], 'rail_' + onRail[1], 0.042, 'The grab pole\'s head runs up through the ceiling rail it is clamped to.')
    for onRail in [['pole_front', 'near'], ['pole_door_fwd', 'near'], ['pole_door_aft', 'near'], ['pole_stand_far', 'far'], ['pole_step', 'far']]
  ],
  sites: [
    fitting + (if fitting.id == 'shell' then { finish: { paint: s.paint, band: s.band } }
               else if fitting.id == 'battery_flap' then { finish: { band: s.band } } else {})
    for fitting in (import 'bus-body.libsonnet').fittings(site.kit, 'city_bus', s)
  ] + [
    pole('pole_front', 3.9, 0.3),
    pole('pole_door_fwd', 1.6, 0.3),
    pole('pole_door_aft', 0.12, 0.3),
    pole('pole_stand_far', 1.02, -0.3),
    pole('pole_step', -0.58, -0.3),
    site.one('roof_unit', 'city_bus_roof_unit', [-2.6, s.roof, 0]),
  ]
  + site.pair('rail', 'city_bus_ceiling_rail', [0.95, 2.62, 0.3]),
}
