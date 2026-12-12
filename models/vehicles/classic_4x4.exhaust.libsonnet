// The classic 4x4's exhaust, drawn as the shared car exhaust it stands in for, whose run its neighbours are fitted
// round, but with plain pipe where that one's catalytic converter stands, as the early car had none. Every piece
// weighs what it draws: the pipe and its tip 1.5 mm steel, and the muffler a shell of 1.2 mm steel round its oval,
// closed at both ends, holding two baffles of its section and a perforated pipe 50 mm across through its length, of
// the same sheet with half of it punched away (all estimates).
local k = import 'kit.libsonnet';
local m = import 'classic_4x4.materials.libsonnet';
local light = (import 'exhaust-classes.libsonnet').light;
local car = [r for r in import 'models/vehicles/shared.libsonnet' if r.id == 'exhaust_car'][0].parts[0];
local drawn = std.parseJson(car.params.pieces);
local only(slot) = local found = [p for p in drawn if p.slot == slot]; assert std.length(found) == 1 : 'the car exhaust draws one ' + slot; found[0];
local cat = only('converter');
local throughPipe =
  local axial = [p[0] for p in cat.profile];
  k.turned('through_pipe', 'pipe', cat.axis, k.disc(light.pipe.radius, std.foldl(std.min, axial, axial[0]), std.foldl(std.max, axial, axial[0])), cat.origin) + { sides: cat.sides };
local pieces = [p for p in drawn if p.slot != 'converter'] + [throughPipe];
local finish = { [slot]: car.finish[slot] for slot in std.objectFields(car.finish) if slot != 'converter' };
local muffler =
  local can = only('muffler');
  m.shellPrism(can, 1.2, 2) + { itemsKg: 0.5 * std.pi * 0.05 * (can['end'] - can.start) * 0.0012 * m.density.steel };

{
  row: k.compound('classic_4x4_exhaust', k.weigh(pieces, {
    pipe: m.pipe(light.pipe.radius, 1.5),
    tip: m.pipe(light.tip.radius, 1.5),
    muffler: muffler,
  }), pieces, finish) + { title: 'Classic 4x4 exhaust' },
}
