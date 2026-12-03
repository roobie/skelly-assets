local h = import 'packages/thing-authoring-tool/compound.libsonnet';
local paintable = import 'packages/thing-authoring-tool/paintable.libsonnet';
// A flat-backed demolition slab, not a grenade can or a mine's pressure plate. The raised igniter and exposed
// fuse stay on the outward face so the charge can sit flush against a door in the consumer's +Y-outward pose.
local pieces = [
  h.box('backing', 'backing', [-0.09, 0, -0.055], [0.09, 0.006, 0.055]),
  h.taperedBlock('body', 'body', [-0.09, 0.006, -0.055], [0.09, 0.045, 0.055], 0.012, [0.004, 0.004, 0.004], 0.004),
  h.box('label', 'label', [-0.067, 0.045, -0.029], [-0.017, 0.047, 0.029]),
  h.cylinder('igniter-seat', 'metal', 'y', 0.016, 0.043, 0.052, [0.015, 0.045]),
  h.cylinder('igniter', 'igniter', 'y', 0.011, 0.052, 0.078, [0.015, 0.045]),
  h.cylinder('igniter-cap', 'metal', 'y', 0.013, 0.078, 0.082, [0.015, 0.045]),
  h.cylinder('pin', 'metal', 'x', 0.002, 0.033, 0.071, [0.069, 0.015]),
  h.hollowCylinder('pull-ring', 'metal', 'z', 0.010, 0.014, 0.013, 0.017, [0.078, 0.069]),
] + h.pipe('fuse', 'fuse', [[0.045, 0.059], [0.015, 0.067], [-0.004, 0.059], [-0.008, 0.045]], 0.003, 0.015);
local charge = h.compound('breach_charge', 1.0, pieces, {
    body: 'paint-sand', backing: 'rubber-black', label: 'paint-signal-yellow',
    igniter: 'paint-charcoal', metal: 'steel-bright', fuse: 'cord-olive',
});
[
  paintable.compound(charge, ['body']) + {
    title: 'Breach charge',
    handling: { part: 'breach_charge', solid: 'body', fraction: [0.5, 0.5, 0.5], turn: [0, -90, -90], hold: 'upright', roll: 0 },
    anchors: { support: { part: 'breach_charge', solid: 'backing', fraction: [0.5, 0, 0.5] } },
    voxelGrain: 0.002,
    taxonomy: { category: 'weapons', tags: { weapon: ['explosive'], material: ['metal', 'rubber'], setting: ['modern'] } },
  },
]
