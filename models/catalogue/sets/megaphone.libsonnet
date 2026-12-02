local h = import 'packages/thing-authoring-tool/compound.libsonnet';
local paintable = import 'packages/thing-authoring-tool/paintable.libsonnet';
// A handheld 25 W megaphone of the kind police and stewards carry: 360 mm long, a 230 mm mouth and 1.1 kg with its
// batteries. The horn is drawn hollow to the driver's grille in its throat, since an open flare is what tells a megaphone
// from a loud-hailer's sealed horn. It stands on its pistol grip, the trigger ahead of it under the battery body.
local axis = 0.155; // the horn's axis height, the grip's length below the battery body
local barrel(id, slot, x0, profile) = h.turned(id, slot, 'x', profile, [x0, axis, 0]);
// The flare's outer wall as [along from the throat, radius]; the inner wall is the same less its thickness.
local flare = [[0, 0.045], [0.06, 0.055], [0.11, 0.07], [0.15, 0.088], [0.185, 0.105], [0.205, 0.115]];
local wall = 0.004;
local horn = flare + [[p[0], p[1] - wall] for p in std.reverse(flare)] + [flare[0]];
local bodyBottom = axis - 0.05;
local pieces = [
  barrel('rear-cap', 'cap', -0.186, [[0, 0], [0, 0.046], [0.003, 0.052], [0.010, 0.052], [0.010, 0]]),
  barrel('battery', 'body', -0.177, [[0, 0], [0, 0.050], [0.137, 0.050], [0.147, 0.045], [0.147, 0]]),
  barrel('seam', 'trim', -0.121, [[0, 0], [0, 0.0505], [0.003, 0.0505], [0.003, 0]]),
  barrel('horn', 'body', -0.030, horn),
  barrel('lip', 'trim', 0.169, [[0, 0.110], [0, 0.118], [0.006, 0.118], [0.006, 0.110], [0, 0.110]]),
  barrel('driver', 'grille', -0.032, [[0, 0], [0, 0.041], [0.006, 0.041], [0.006, 0]]),
  h.turned('volume', 'control', 'x', [[0, 0], [0, 0.010], [0.008, 0.010], [0.008, 0]], [-0.194, axis + 0.018, 0]),
  h.box('siren', 'switch', [-0.150, axis + 0.046, -0.008], [-0.128, axis + 0.054, 0.008]),
  h.taperedBlock('grip', 'grip', [-0.112, 0.008, -0.016], [-0.074, bodyBottom + 0.01, 0.016], 0.008, [0, 0, 0], 0),
  h.taperedBlock('grip-foot', 'grip', [-0.116, 0, -0.019], [-0.069, 0.010, 0.019], 0.009, [0.002, 0.002, 0.002], 0.002),
  h.prism('trigger', 'trigger', 'z', [[-0.072, bodyBottom + 0.004], [-0.054, bodyBottom + 0.004], [-0.060, bodyBottom - 0.032], [-0.070, bodyBottom - 0.032]], -0.007, 0.007),
];
local megaphone = h.compound('megaphone', 1.1, pieces, {
  body: 'plastic-gloss-white', cap: 'plastic-charcoal', trim: 'plastic-red', grille: 'mesh-black',
  control: 'plastic-black', switch: 'plastic-red', grip: 'plastic-charcoal', trigger: 'plastic-black',
});
[
  paintable.compound(megaphone, ['body']) + h.gripOn('megaphone', 'grip') + {
    // Held as a pistol is, mouth ahead and the grip upright in the fist.
    handling+: { hold: 'forward', roll: 0 },
    title: 'Megaphone',
    voxelGrain: 0.002,
    taxonomy: { category: 'electrical', tags: { material: ['plastic'], setting: ['modern'] }, keywords: ['police'] },
  },
]
