local h = import 'packages/thing-authoring-tool/compound.libsonnet';
local paintable = import 'packages/thing-authoring-tool/paintable.libsonnet';
// A moulded break-action 26.5 mm signal pistol, 230 mm long and 155 mm tall, muzzle at +x as the compound guns lie
// (models/bolt-gun.libsonnet). It signals by light, as the road flare does, so it shelves with the light sources rather
// than the firearms pack's cartridge guns. The bore is a dark core set back from the muzzle, so the wide barrel reads
// hollow, and the trigger guard is large enough for a gloved finger.
local bore = 0.01325;
local axis = 0.127;
local pieces = [
  h.taperedBlock('receiver', 'body', [0.025, 0.102, -0.019], [0.085, 0.15, 0.019], 0.006, [0.002, 0.002, 0.002], 0.004),
  h.box('frame', 'body', [0.025, 0.093, -0.014], [0.12, 0.104, 0.014]),
  h.hollowCylinder('barrel', 'body', 'x', bore, 0.0175, 0.085, 0.214, [axis, 0]),
  h.hollowCylinder('muzzle', 'body', 'x', bore, 0.0195, 0.214, 0.23, [axis, 0]),
  h.cylinder('bore', 'bore', 'x', bore, 0.085, 0.216, [axis, 0]),
  h.box('rib', 'body', [0.09, 0.143, -0.0035], [0.214, 0.1495, 0.0035]),
  h.box('front-sight', 'body', [0.204, 0.149, -0.002], [0.212, 0.156, 0.002]),
  h.box('rear-sight-l', 'body', [0.074, 0.15, -0.007], [0.082, 0.156, -0.002]),
  h.box('rear-sight-r', 'body', [0.074, 0.15, 0.002], [0.082, 0.156, 0.007]),
  h.box('hinge-lug', 'body', [0.09, 0.098, -0.011], [0.12, 0.113, 0.011]),
  h.cylinder('hinge-pin', 'metal', 'z', 0.004, -0.0135, 0.0135, [0.111, 0.104]),
  h.box('latch', 'trim', [0.03, 0.15, -0.006], [0.052, 0.157, 0.006]),
  h.box('hammer', 'trim', [0.013, 0.118, -0.004], [0.027, 0.152, 0.004]),
  h.box('hammer-spur', 'trim', [0.006, 0.146, -0.0045], [0.02, 0.156, 0.0045]),
  h.prism('grip', 'body', 'z', [[0.005, 0], [0.052, 0], [0.07, 0.1], [0.025, 0.11]], -0.015, 0.015),
  h.prism('panel-l', 'trim', 'z', [[0.013, 0.012], [0.046, 0.012], [0.061, 0.09], [0.031, 0.097]], -0.017, -0.015),
  h.prism('panel-r', 'trim', 'z', [[0.013, 0.012], [0.046, 0.012], [0.061, 0.09], [0.031, 0.097]], 0.015, 0.017),
  h.turned('lanyard-ring', 'metal', 'z', [[-0.0015, 0.004], [-0.0015, 0.0065], [0.0015, 0.0065], [0.0015, 0.004], [-0.0015, 0.004]], [0.013, -0.002, 0]),
  h.prism('trigger', 'trim', 'z', [[0.071, 0.07], [0.074, 0.068], [0.08, 0.08], [0.08, 0.094], [0.072, 0.094]], -0.003, 0.003),
] + h.bend('guard', 'body', [[0.063, 0.062], [0.075, 0.054], [0.108, 0.054], [0.12, 0.066], [0.118, 0.095]], 0.006, -0.005, 0.005);
local pistol = h.compound('flare_pistol', 0.32, pieces, {
  body: 'plastic-orange', trim: 'plastic-black', bore: 'void-black', metal: 'steel-grey',
});
[
  paintable.compound(pistol, ['body']) + { title: 'Flare pistol' } + h.gripOn('flare_pistol', 'grip') + {
    anchors: { muzzle: { part: 'flare_pistol', solid: 'muzzle', fraction: [1, 0.5, 0.5] } },
    voxelGrain: 0.002,
    taxonomy: { category: 'lighting', tags: { material: ['plastic'], setting: ['modern'] } },
  },
]
