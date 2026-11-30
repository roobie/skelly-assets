local b = import 'packages/thing-authoring-tool/clothing-bags.libsonnet';
local h = import 'packages/thing-authoring-tool/compound.libsonnet';
local atom = b.atom, garment = b.garment;
local paint(row, areas) = row + { parts: [part + { paintable: areas } for part in row.parts] };
local bags = import 'models/measures/bags.libsonnet';
local fit = import 'packages/thing-authoring-tool/worn-fit.libsonnet';
local hair = fit.headroom(0);
local worn(slot, material) = { category: 'clothing', tags: { slot: slot, material: material, setting: ['modern'] } };
// The garment models lie folded flat.
local folded(slot, material) = worn(slot, material) + { tags+: { state: ['folded'] } };
local bag(slot) = { category: 'containers', tags: { slot: slot, material: ['fabric'], setting: ['modern'] } };
local rows = [
  garment('jeans', 0.700, 'pants', 'cloth-denim', 'cloth-charcoal', {
    width: 0.38, height: 0.045, depth: 0.44, sleeveLength: 0, hoodDepth: 0, pocketDepth: 0, cargoDepth: 0, legGap: 0.025,
  }, folded(['legs'], ['fabric'])) + { title: 'Jeans' },
  atom('rubber_boots', 'boots', 1.800, { width: 0.28, height: 0.22, depth: 0.34, gap: 0.025 }, { upper: 'rubber-black', sole: 'steel-grey' }, 'shaft--1', worn(['feet'], ['rubber'])) + { title: 'Rubber boots' },
  atom('sneakers', 'boots', 0.800, { width: 0.26, height: 0.13, depth: 0.32, gap: 0.02 }, { upper: 'cloth-pants-player', sole: 'rubber-black' }, 'shaft--1', worn(['feet'], ['fabric', 'rubber'])) + { title: 'Sneakers' },
  garment('cargo_pants', 0.800, 'pants', 'cord-olive', 'cloth-charcoal', {
    width: 0.40, height: 0.05, depth: 0.46, sleeveLength: 0, hoodDepth: 0, pocketDepth: 0, cargoDepth: 0.035, legGap: 0.025,
  }, folded(['legs'], ['fabric'])) + { title: 'Cargo pants' },
  garment('hoodie', 0.600, 'top', 'cloth-red', 'cloth-charcoal', {
    width: 0.42, height: 0.06, depth: 0.34, sleeveLength: 0.16, hoodDepth: 0.13, pocketDepth: 0.025, cargoDepth: 0, legGap: 0,
  }, folded(['torso', 'arms'], ['fabric'])) + { title: 'Hoodie' } + h.headEndOnPlusZ,
  garment('jacket', 1.200, 'top', 'cloth-brown', 'cloth-charcoal', {
    width: 0.44, height: 0.07, depth: 0.36, sleeveLength: 0.17, hoodDepth: 0, pocketDepth: 0.03, cargoDepth: 0, legGap: 0,
  }, folded(['torso', 'arms'], ['fabric'])) + { title: 'Jacket' } + h.headEndOnPlusZ,
  garment('utility_vest', 0.900, 'vest', 'cloth-olive-drab', 'cloth-charcoal', {
    width: 0.38, height: 0.06, depth: 0.30, sleeveLength: 0, hoodDepth: 0, pocketDepth: 0.035, cargoDepth: 0, legGap: 0,
  }, folded(['torso'], ['fabric'])) + { title: 'Utility vest' },
  atom('fanny_pack', 'bag', 0.200, bags.fanny_pack, bags.finish.fanny_pack, taxonomy=bag(['waist'])) + { title: 'Fanny pack' },
  atom('school_backpack', 'bag', 0.600, bags.school_backpack, bags.finish.school_backpack, 'handle', bag(['back'])) + { title: 'School backpack' },
  atom('hiking_backpack', 'bag', 1.400, bags.hiking_backpack, bags.finish.hiking_backpack, 'handle', bag(['back']) + { keywords: ['camping'] }) + { title: 'Hiking backpack' },
  // The crown stands a garment's layer off the hair's plan, its corners cut clear of the hair's rounded ones.
  atom('baseball_cap', 'cap', 0.080, {
    width: 2 * (hair.halfX + fit.layers.normal), depth: 2 * (hair.halfZ + fit.layers.normal), height: 0.08, chamfer: 0.04,
    brimDepth: 0.09, brimWidth: 0.19, brimThickness: 0.01, brimHeight: 0.014,
  }, { body: 'cloth-blue', trim: 'cloth-charcoal' }) + { title: 'Baseball cap' } + {
    voxelGrain: 0.004,
    taxonomy: { category: 'clothing', tags: { slot: ['head'], setting: ['modern'] } },
  },
];
[
  local areas = if row.parts[0].family == 'boots' then ['upper', 'sole']
                else if row.id == 'jeans' then ['cloth']
                else ['cloth', 'trim'];
  if std.member(['baseball_cap', 'cargo_pants'], row.id) then row else paint(row, areas)
  for row in rows
]
