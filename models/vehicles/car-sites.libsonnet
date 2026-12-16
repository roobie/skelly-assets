// The sites of a car pressed by `car-body.libsonnet`, laid out from its spec, so a car on that body names only what
// it changes; see `site.libsonnet`, `adjust`, for `o.over`, `o.drop` and `o.add`. `o.engine` names the engine-kit
// engine and where it stands, since `o.over` would move its core and leave its accessories behind.
local k = import 'kit.libsonnet';
local body = import 'car-body.libsonnet';
local engine = import 'engine-kit.libsonnet';
local site = import 'site.libsonnet';
local one = site.one;
local pair = site.pair;
// Hub height and width of each road wheel a spec's `tyre` may name, which set where the wheels and their axles sit.
local tyres = {
  wheel_205_55r16: { hub: 0.316, width: 0.21 },
  wheel_225_60r17: { hub: 0.351, width: 0.225 },
};
function(id, s, o={})
  local tyre = std.get(s, 'tyre', 'wheel_205_55r16');
  local hub = tyres[tyre].hub;
  local wheelZ = s.side - tyres[tyre].width / 2;
  local part(suffix) = k.partId(id, s, suffix);
  local fitted = { name: 'i4_petrol', at: [s.frontAxle - 0.02, 0.28, 0] } + std.get(o, 'engine', {});
  local sites = [
    one('shell', part('_shell'), openings=body.openings(s)),
    one('windscreen', part('_windscreen')),
    if std.get(s, 'boot', false) then one('boot_lid', part('_boot_lid')) else one('tailgate', part('_tailgate')),
    one('bonnet', part('_bonnet')),
    one('front_bumper', part('_front_bumper')),
    one('rear_bumper', part('_rear_bumper')),
    one('dashboard', part('_dashboard')),
  ] + engine.sites(fitted.name, fitted.at, 'assembly') + [
    one('gearbox', 'gearbox_transaxle', [s.frontAxle - 0.02, 0.3, -0.36]),
    one('radiator', 'radiator_car', [s.front - 0.3, 0.32, 0]),
    one('fuel_tank', 'fuel_tank_car', [s.rearAxle + 0.65, s.sill, 0]),
    one('exhaust', 'exhaust_car', [s.rear + 0.46, 0.12 + std.get(s, 'lift', 0), 0.42]),
    one('rear_axle', 'twist_beam', [s.rearAxle, hub - 0.316, 0]),
    one('steering_wheel', 'steering_wheel', [s.cowl - 0.4, s.waist - 0.2, -0.37]),
    one('gear_lever', 'gear_lever', [s.cowl - 0.4, (import 'car-shape.libsonnet')(s).tunnel.consoleTop, 0]),
    one('rear_bench', 'bench_seat_3', [-0.55, s.floor, 0]),
  ]
  + pair('front_wing', part('_front_wing'))
  + pair('front_door', part('_front_door'))
  + (if std.get(s, 'twoDoor', false) then [] else pair('rear_door', part('_rear_door')))
  + pair('tail_lamp', part('_tail_lamp'))
  + pair('front_strut', 'front_strut', [s.frontAxle, hub - 0.036, wheelZ - 0.05])
  + pair('front_wheel', tyre, [s.frontAxle, hub, wheelZ])
  + pair('rear_wheel', tyre, [s.rearAxle, hub, wheelZ])
  + pair('front_seat', 'front_seat', [0.05, s.floor, 0.37])
  + pair('door_mirror', 'door_mirror', [s.cowl - 0.04, s.waist, s.side - 0.03], rides='front_door')
  + site.headlamps(s.front - 0.07, 0.66, 0.62)
  + site.batteryBay('battery_tray', [s.aPost + 0.25, 0.5, -0.44]);
  k.painted(id, s, body.pressings(id, s), site.adjust(sites, std.get(o, 'over', {}), std.get(o, 'drop', []), std.get(o, 'add', [])))
