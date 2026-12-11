// The classic 4x4's engine: the shared light V8's core as drawn (`engine-kit.libsonnet`), weighed as the reference car's
// all-aluminium V8 (`changes/`) rather than at the shared row's dressed mass, which is an estimate for a car's V8 of
// its size. The accessories at its own sites stay the shared ones. Each piece weighs its drawn volume at the share of
// it that its kind of part fills, an estimate for that kind of part, not a measure of this engine's: the crankcase and
// the banks (the cylinders' barrels and the heads over them) are aluminium castings round the iron and steel of the
// crank, the liners and the valve gear; the intake an aluminium manifold; the sump and the valve covers pressed steel
// trays; the exhaust manifolds cast-iron pipes; the pulleys cast iron. The flywheel, timing cover and water pump are
// not drawn.
local k = import 'kit.libsonnet';
local m = import 'classic_4x4.materials.libsonnet';
local core = [r for r in import 'models/vehicles/shared.libsonnet' if r.id == 'engine_v8_petrol_core'][0].parts[0];
local pieces = std.parseJson(core.params.pieces);
local size(id) = local b = k.bounds([p for p in pieces if p.id == id][0]); [b.max[a] - b.min[a] for a in [0, 1, 2]];
local casting = m.casting;
local materials = {
  sump: m.tray(size('sump'), 1.2),
  block: casting(0.12, 0.05),
  intake: casting(0.15, 0),
  bank_near: casting(0.15, 0.03),
  bank_far: self.bank_near,
  cover_near: m.tray(size('cover_near'), 1),
  cover_far: self.cover_near,
  exhaust_near: casting(0, 0.25),
  exhaust_far: self.exhaust_near,
  crank_pulley: casting(0, 0.5),
  pump_pulley: self.crank_pulley,
  alternator_boss: casting(1, 0),
};
k.compound('classic_4x4_engine', k.weigh(pieces, {}, materials), pieces, core.finish) + { title: 'Classic 4x4 V8 engine core' }
