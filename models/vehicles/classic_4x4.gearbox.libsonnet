// The classic 4x4's main gearbox, the four-speed half of its combined gearbox and transfer case, whose gearbox casing
// is cast iron (`changes/`); its bell housing is assumed cast iron too. It stands where the shared inline gearbox did, at that row's size, which its neighbours are fitted
// round: the main case runs back from the clutch, and the bell housing forward of it is a cast wall round the flywheel
// and clutch, which stay on the engine's row and are not counted here. The transfer half is the car's own transfer case.
local k = import 'kit.libsonnet';
local m = import 'classic_4x4.materials.libsonnet';
local inline = (import 'gearboxes.libsonnet').gearbox_inline;
local sites = (import 'classic_4x4.placements.libsonnet').sites;
local at(id) = [x for x in sites if x.id == id][0].at;
local engine = std.parseJson((import 'classic_4x4.engine.libsonnet').row.parts[0].params.pieces);
// An engine piece's bounds in the gearbox's frame.
local fromEngine(id) =
  local b = k.bounds(k.moved([p for p in engine if p.id == id][0], at('engine')));
  local origin = at('gearbox');
  { min: [b.min[a] - origin[a] for a in [0, 1, 2]], max: [b.max[a] - origin[a] for a in [0, 1, 2]] };
local flywheel = fromEngine('flywheel');
local clutch = fromEngine('clutch');
// The bell's wall stands a voxel round the flywheel, about the crank's axis, from the clutch's back to the block's.
local bell = {
  axis: (flywheel.min[1] + flywheel.max[1]) / 2,
  inner: (flywheel.max[2] - flywheel.min[2]) / 2,
  outer: self.inner + k.grain,
  wallMm: 8,
};
local pieces = [
  k.box('case', 'casting', [-inline.length / 2, 0, -inline.width / 2], [clutch.min[0], inline.height, inline.width / 2]),
  k.turned('bell_housing', 'casting', 'x', k.annulus(bell.inner, bell.outer, clutch.min[0], flywheel.max[0]), [0, bell.axis, 0]) + { sides: 16 },
];
{
  row: k.compound('classic_4x4_gearbox', k.weigh(pieces, { casting: m.gearCase }, {
    // The bell housing's wall, an estimated thickness, drawn a voxel thick.
    bell_housing: m.castWall(bell.wallMm, k.grain),
  }), pieces, { casting: 'steel-grey' }) + { title: 'Classic 4x4 gearbox' },
}
