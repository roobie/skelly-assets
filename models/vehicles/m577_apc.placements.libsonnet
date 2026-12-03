local site = import 'site.libsonnet';
local s = import 'm577_apc.spec.libsonnet';
local one(name) = site.one(name,'m577_apc_'+name);
{
  sites: [one(n) for n in ['chassis','hull','nose','glazing','roof_rail','roof_hatch','turret_carriage','roof_turret','roof_guns','nose_turret','nose_guns']]
    + [one('cab_door')+{mirror:true}]
    + site.pair('side_panel','m577_apc_side_panel')
    + std.flattenArrays([
      [site.one(name+'_axle','m577_apc_axle',[x,s.wheel.radius,0])]
      + site.pair(name+'_tyre','m577_apc_tyre',[x,s.wheel.radius,s.wheel.z])
      + site.pair(name+'_wheel_disc','m577_apc_wheel_disc',[x,s.wheel.radius,s.wheel.z])
      for i in [0,1] for x in [s.axles[i]] for name in [if i==0 then 'front' else 'rear']
    ]),
  tags: {'vehicle-role':['military']},
}
