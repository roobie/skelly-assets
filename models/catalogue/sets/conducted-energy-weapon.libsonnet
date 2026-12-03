local h = import 'packages/thing-authoring-tool/compound.libsonnet';
local paintable = import 'packages/thing-authoring-tool/paintable.libsonnet';
// A pistol-shaped conducted-energy weapon lying on its side along x, its cartridge at +x: a yellow moulded body 160 mm
// from the back of the frame to the cartridge's face and 87 mm tall over its sights, a black rubber grip standing on a
// battery pack, a yellow trigger guard, and a laser and light under the cartridge bay. The black cartridge holds two
// probe ports one above the other behind its grey blast doors. Its mass is the loaded weapon's.
local w = { back: -0.062, bay: 0.052, foot: 0.042, top: 0.082, half: 0.0165 };
local cart = { front: 0.096, foot: 0.042, top: 0.084, half: 0.018 };
local pieces = [
  h.taperedBlock('frame', 'body', [w.back, w.foot, -w.half], [w.bay, w.top, w.half], 0.006, [0.002, 0.002, 0.002], 0.004),
  // The chin runs forward under the cartridge to carry the laser and light at its face.
  h.box('chin', 'body', [0.018, 0.03, -0.014], [cart.front - 0.002, w.foot + 0.002, 0.014]),
  h.prism('grip', 'grip', 'z', [[-0.062, 0.006], [-0.032, 0.006], [-0.016, w.foot + 0.002], [-0.056, w.foot + 0.002]], -0.015, 0.015),
  h.box('battery', 'battery', [-0.066, 0, -0.016], [-0.029, 0.008, 0.016]),
  h.prism('trigger', 'trigger', 'z', [[-0.006, 0.024], [-0.001, 0.024], [0.003, w.foot], [-0.004, w.foot]], -0.003, 0.003),
  h.box('safety-left', 'switch', [-0.046, 0.064, w.half], [-0.034, 0.072, w.half + 0.003]),
  h.box('safety-right', 'switch', [-0.046, 0.064, -w.half - 0.003], [-0.034, 0.072, -w.half]),
  h.box('display', 'display', [w.back - 0.002, 0.052, -0.008], [w.back, 0.074, 0.008]),
  // The rear sight is two posts either side of the notch the front post is seen through.
  h.box('rear-sight-left', 'switch', [-0.058, w.top - 0.001, 0.003], [-0.05, w.top + 0.005, 0.008]),
  h.box('rear-sight-right', 'switch', [-0.058, w.top - 0.001, -0.008], [-0.05, w.top + 0.005, -0.003]),
  h.box('front-sight', 'switch', [0.04, w.top - 0.001, -0.002], [0.046, w.top + 0.005, 0.002]),
  h.cylinder('laser', 'laser', 'x', 0.003, cart.front - 0.003, cart.front, [0.036, -0.007]),
  h.cylinder('light', 'light', 'x', 0.003, cart.front - 0.003, cart.front, [0.036, 0.007]),
  h.taperedBlock('cartridge', 'cartridge', [w.bay, cart.foot, -cart.half], [cart.front, cart.top, cart.half], 0.004, [0.001, 0.001, 0.001], 0.002),
  h.box('blast-doors', 'doors', [cart.front - 0.001, cart.foot + 0.004, -0.014], [cart.front + 0.0015, cart.top - 0.004, 0.014]),
  h.cylinder('probe-upper', 'port', 'x', 0.0045, cart.front, cart.front + 0.003, [0.073, 0]),
  h.cylinder('probe-lower', 'port', 'x', 0.0045, cart.front, cart.front + 0.003, [0.053, 0]),
] + h.bend('guard', 'body', [[-0.03, 0.016], [0.006, 0.016], [0.016, 0.026], [0.016, w.foot + 0.002]], 0.005, -0.006, 0.006);
local weapon = h.compound('conducted_energy_weapon', 0.2, pieces, {
  body: 'plastic-yellow', grip: 'rubber-black', battery: 'plastic-charcoal', trigger: 'plastic-black', switch: 'plastic-black',
  display: 'screen-black', laser: 'plastic-clear-red', light: 'glass-clear', cartridge: 'plastic-black', doors: 'plastic-grey',
  port: 'steel-gunmetal',
});
[
  paintable.compound(weapon, ['body']) + { title: 'Conducted energy weapon' } + { forward: '+x' } + h.gripOn('conducted_energy_weapon', 'grip') + {
    voxelGrain: 0.002,
    taxonomy: { category: 'weapons', keywords: ['police'], tags: { weapon: ['handgun'], material: ['plastic', 'metal'], setting: ['modern'] } },
  },
]
