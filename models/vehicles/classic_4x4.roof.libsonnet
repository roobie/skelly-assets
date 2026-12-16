// What the classic 4x4 draws under the shared body's roof skin (`car-body.libsonnet`, `s.partPieces`): a header across
// its front edge over the windscreen and one across its rear edge over the tailgate, and bows across between them,
// each running between the cant rails inside the roof's thickness. The roof is only two voxels thick, so they share its
// voxels and the headliner's, which the shell gives its own pieces, and none shows. The headers are closed boxes of the
// frame's steel and the bows a pressed hat section of it, 40 mm across its crown with 20 mm sides and 12 mm flanges,
// about 125 mm² of 1.2 mm steel; their number and sections are estimates, as no source gives the early two-door's.
local k = import 'kit.libsonnet';
local box = k.box;
local m = import 'classic_4x4.materials.libsonnet';
local bows = 3;
local width = 0.05;
local inset = 0.005;
{
  pieces(drawn):
    local of(id) = k.bounds([p for p in drawn if p.id == id][0]);
    local roof = of('roof');
    local rail = of('cant_rail_near');
    local y = [roof.min[1] + inset, roof.max[1] - inset];
    local across(id, x) = box(id, 'pan', [x, y[0], -rail.min[2]], [x + width, y[1], rail.min[2]]);
    local front = roof.max[0] - width;
    local back = roof.min[0];
    [across('roof_header_front', front), across('roof_header_rear', back)]
    + [across('roof_bow_' + i, back + (front - back) * (i + 1) / (bows + 1)) for i in std.range(0, bows - 1)],
  materials: {
    roof_header_front: m.frameMember,
    roof_header_rear: m.frameMember,
  } + { ['roof_bow_' + i]: m.steelRun(125) for i in std.range(0, bows - 1) },
}
