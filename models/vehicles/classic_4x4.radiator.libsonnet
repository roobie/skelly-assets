// The classic 4x4's radiator, a copper-and-brass core and side tanks, as a Range Rover Classic's original is described
// (`changes/`; the early car's is inferred to be the same), drawn at the size of the shared van radiator it replaces,
// which its neighbours are fitted round, with that radiator's class of fan and hoses (`cooling-kit.libsonnet`). Every
// piece weighs what it draws.
local m = import 'classic_4x4.materials.libsonnet';
local fittings = import 'classic_4x4.fittings.libsonnet';
local cooling = import 'cooling-kit.libsonnet';
local van = (import 'radiators.libsonnet').radiator_van;
local hose = (import 'cooling-classes.libsonnet')[van.class].hose;
{
  row: cooling.fused('classic_4x4_radiator', { title: 'Classic 4x4 radiator', class: van.class, width: van.width, height: van.height }, {
    core: m.radiatorCore,
    tanks: m.radiatorTank(van.height),
    shroud: m.plasticWall(3, cooling.shroudWall),
    fan: m.fanBlade,
    hose: m.coolantHose(hose.radius),
  }, {
    hub: m.moulded,
    // The near side tank carries the expansion tank (`classic_4x4.fittings.libsonnet`).
    tank_near: m.radiatorTank(van.height) + { itemsKg: fittings.expansionTank },
  }),
}
