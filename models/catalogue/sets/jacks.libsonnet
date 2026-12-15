local taxonomy = import 'tools/jsonnet/lib/taxonomy.libsonnet';
local b = import 'packages/thing-authoring-tool/jacks.libsonnet';
local stow = import 'models/stowage.libsonnet';
local tool = b.tool;
taxonomy.inherit({ category: 'tools', tags: { material: ['metal'] } }, [
  // A car's scissor jack, 200 mm long, 104 mm tall. Its mass takes every drawn piece as solid steel, 7850 kg/m3, over
  // the voxels it occupies counted once where links, pins and plates overlap: 4652 voxels of 4 mm weigh 2.337 kg,
  // rounded to 0.1 kg.
  tool('scissor_jack', 'scissorJack', 2.3, {
    baseLength: 0.2, baseWidth: 0.09, baseThickness: 0.006,
    halfSpan: 0.095, halfHeight: 0.045, linkWidth: 0.02, linkDepth: 0.006, linkOffset: 0.03,
    screwRadius: 0.006, crankLength: 0.04, crankRadius: 0.008,
    saddleLength: 0.09, saddleWidth: 0.07, saddleThickness: 0.008,
  }, { frame: 'steel-parkerized', link: 'steel-grey', screw: 'paint-terracotta' }) + { title: 'Scissor jack' }
  // The seat is the middle of the jack's footprint, which the crank takes 100 mm one way and 135 mm the other from
  // its base's middle. That midpoint is 17.5 mm smooth and 18 mm voxel, so the 20 mm offset is rounded to 5 mm.
  + stow.stows(stow.resting('scissor-jack', [0.02, 0, 0])) + { voxelGrain: 0.004 } + { taxonomy: { tags: { place: ['workshop'] } } },
  tool('bottle_jack', 'bottleJack', 5.5, {
    baseLength: 0.15, baseWidth: 0.12, baseThickness: 0.012,
    bodyRadius: 0.05, bodyHeight: 0.12, shoulderRadius: 0.035, shoulderHeight: 0.02,
    ramRadius: 0.022, ramHeight: 0.07, saddleRadius: 0.03, saddleThickness: 0.01,
    socketRadius: 0.009, socketLength: 0.03,
  }, { frame: 'steel-parkerized', body: 'plastic-red', ram: 'steel-grey' }) + { title: 'Bottle jack' } + { taxonomy: { tags: { place: ['workshop'] } } },
  tool('engine_hoist', 'engineHoist', 48, {
    legLength: 1.0, legSpread: 0.7, legWidth: 0.06, legHeight: 0.07,
    mastHeight: 1.3, mastWidth: 0.09, boomReach: 1.1, boomRise: 0.25, boomWidth: 0.07,
    ramWidth: 0.05, ramFoot: 0.25, ramJoin: 0.45,
    casterRadius: 0.05, casterWidth: 0.04,
    chainLength: 0.45, chainWidth: 0.012, hookWidth: 0.04, hookHeight: 0.06,
  }, { frame: 'paint-charcoal', boom: 'plastic-blue', ram: 'steel-grey', chain: 'steel-grey', caster: 'paint-charcoal' }) + { title: 'Engine hoist' } + { taxonomy: { tags: { place: ['workshop'] } } },
])
