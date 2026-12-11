// The classic 4x4's radiator, a copper-and-brass core and side tanks, as a Range Rover Classic's original is described
// (`changes/`; the early car's is inferred to be the same), drawn at the size of the shared van radiator it replaces,
// which its neighbours are fitted round, with that radiator's class of fan and hoses (`cooling-kit.libsonnet`). The
// core and tanks weigh what they draw.
local k = import 'kit.libsonnet';
local m = import 'classic_4x4.materials.libsonnet';
local cooling = import 'cooling-kit.libsonnet';
local van = (import 'radiators.libsonnet').radiator_van;
{
  row: cooling.fused('classic_4x4_radiator', { title: 'Classic 4x4 radiator', class: van.class, width: van.width, height: van.height }, function(pieces)
    // Its total only: the fused fan and hoses keep their class figures, whose basis awaits the owner's ruling.
    k.weigh(pieces, { core: m.radiatorCore, tanks: m.radiatorTank(van.height) }).massKg),
}
