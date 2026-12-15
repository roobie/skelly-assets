// The vehicles each pack builds, as names of the vehicle files. A vehicle drives on the ground unless another pack
// claims it, so a new road vehicle needs no recipe edit and parallel authors never edit one shared list. A vehicle is
// its file's head rows (models/catalogue/heads.libsonnet), which is all a pack reads of it.
local heads = import 'models/catalogue/heads.libsonnet';
local fleet = {
  [std.strReplace(std.strReplace(path, 'models/vehicles/', ''), '.libsonnet', '')]: heads[path]
  for path in std.objectFields(heads)
  if std.startsWith(path, 'models/vehicles/')
};
local voxel = import 'tools/jsonnet/lib/voxel-grains.libsonnet';
local taxonomy = import 'tools/jsonnet/lib/taxonomy.libsonnet';
local title = import 'tools/jsonnet/lib/title.libsonnet';
local density = import 'models/measures/vehicle-part-density.libsonnet';
local pieces = import 'models/measures/vehicle-collision-pieces.libsonnet';
local claimed = {
  'skelly.aircraft': [
    'air_ambulance',
    'heavy_cargo_helicopter',
    'light_helicopter',
    'military_transport_helicopter',
    'news_helicopter',
    'police_helicopter',
    'short_military_transport_helicopter',
  ],
  'skelly.vehicle-wrecks': [
    'abandoned_ambulance',
    'abandoned_army_truck',
    'abandoned_pickup',
    'burnt_out_bus',
    'burnt_out_saloon',
    'burnt_out_van',
    'crashed_hatchback',
    'crashed_light_helicopter',
    'crashed_military_helicopter',
    'jackknifed_lorry_cab',
    'overturned_delivery_van',
  ],
};
local others = std.flattenArrays(std.objectValues(claimed));
{
  vehicles(pack): if pack == 'skelly.ground-vehicles'
  then [vehicle for vehicle in std.objectFields(fleet) if !std.member(others, vehicle)]
  else claimed[pack],
  // The ids of the part rows the pack's vehicles build.
  parts(pack): std.set([row.id for vehicle in $.vehicles(pack) for row in fleet[vehicle]]),
  // A vehicle part's recipe row. It takes the vehicle voxel class, so it matches the vehicle it sits on, unless the
  // item names its own voxel class or grain, as a fitted gun does (`turret-kit.libsonnet`, `voxelOf`); it carries baked collision,
  // because a site places it on the vehicle, convex pieces of that collision, because a parked vehicle is a volume, and
  // density bounds, so its mass stays one its geometry can carry.
  partRecipe(row): {
    id: row.id,
    kind: 'item',
    source: row.id,
    voxel: voxel.of(voxel.vehicle, row),
    options: { mass: row.exportMass, collision: true, density: density, pieces: pieces },
  } + title.of(row) + taxonomy.of(row),
}
