// The classic 4x4's fuel tank, drawn as the shared van tank it stands in for, whose place its neighbours are fitted
// round, so it holds what that one holds, but weighed as a pressed steel tank of its day: a 1 mm steel shell closed
// round the drawn body with one baffle of its section, and its gauge's sender unit of about 0.3 kg; the filler neck a
// 1 mm steel pipe under a 1 mm steel cap; and each strap a 40 by 3 mm flat bar (all estimates).
local k = import 'kit.libsonnet';
local m = import 'classic_4x4.materials.libsonnet';
local van = [r for r in import 'models/vehicles/shared.libsonnet' if r.id == 'fuel_tank_van'][0].parts[0];
local pieces = std.parseJson(van.params.pieces);
local only(slot) = local found = [p for p in pieces if p.slot == slot]; assert std.length(found) == 1 : 'the van tank draws one ' + slot; found[0];
// The radius a turned slot is drawn at.
local radius(slot) = std.foldl(std.max, [point[1] for p in pieces if p.slot == slot for point in p.profile], 0);
local cap =
  local axial = [point[0] for point in only('fuel_tank_filler_neck_cap').profile];
  m.can(radius('fuel_tank_filler_neck_cap'), std.foldl(std.max, axial, axial[0]) - std.foldl(std.min, axial, axial[0]), 1);
local strap = m.steelRun(40 * 3);

{
  row: k.compound('classic_4x4_fuel_tank', k.weigh(pieces, {
    body: m.shellPrism(only('body'), 1, 1) + { itemsKg: 0.3 },
    fuel_tank_filler_neck_neck: m.pipe(radius('fuel_tank_filler_neck_neck'), 1),
    fuel_tank_filler_neck_cap: cap,
    fuel_tank_strap_front_strap: strap,
    fuel_tank_strap_rear_strap: strap,
  }), pieces, van.finish { body: 'steel-spall-black' }) + { title: 'Classic 4x4 fuel tank' },
}
