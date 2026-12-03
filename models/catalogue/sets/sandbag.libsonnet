local h = import 'packages/thing-authoring-tool/compound.libsonnet';
local paintable = import 'packages/thing-authoring-tool/paintable.libsonnet';
local poses = import 'models/measures/handling.libsonnet';
// One filled sandbag 610 mm long and 18 kg, lying flat along x as it is laid in a wall: a woven bag 300 mm wide filled
// two thirds, slumped flat underneath and domed on top, its open end at +x gathered into a neck, tied with cord and
// flaring above the tie. The body is a moulded block so it reads as a stuffed pillow rather than a crate.
local neckY = 0.055;
// The gathered shoulder, rising from inside the body and narrowing to the neck at x 0.26, so it comes out of the
// body's rounded end already narrower than it: 120 mm either side and 125 mm high at x 0, 35 mm and 85 mm at the
// neck, its underside lifting off the ground from x 0.16 and its top edges bevelled so the gathered cloth rounds into
// the neck rather than boxing out of the body's crown. Each plane keeps one side.
local shoulder = h.clipped('shoulder', 'cloth', [0, 0, -0.14], [0.26, 0.125, 0.14], [
  { normal: [0.327, 0, 1], offset: 0.12 },
  { normal: [0.327, 0, -1], offset: 0.12 },
  { normal: [0.1538, 1, 0], offset: 0.125 },
  { normal: [0.25, -1, 0], offset: 0.04 },
  { normal: [0.442, 1, 1], offset: 0.215 },
  { normal: [0.442, 1, -1], offset: 0.215 },
]);
local pieces = [
  h.taperedBlock('bag', 'cloth', [-0.3, 0, -0.15], [0.15, 0.13, 0.15], 0.06, [0.03, 0.03, 0.03], 0.035),
  shoulder,
  h.cylinder('neck', 'cloth', 'x', 0.024, 0.25, 0.29, [neckY, 0]),
  h.cylinder('tie', 'tie', 'x', 0.03, 0.262, 0.276, [neckY, 0]),
  h.turned('tuft', 'cloth', 'x', [[0, 0], [0, 0.022], [0.03, 0.042], [0.04, 0.046], [0.045, 0.036], [0.045, 0]], [0.288, neckY, 0]),
  // The tie's loose ends, hanging from its knot down the bag's shoulder.
  h.box('tie-end-a', 'tie', [0.262, 0.012, 0.022], [0.27, neckY, 0.03]),
  h.box('tie-end-b', 'tie', [0.268, 0.004, 0.03], [0.276, neckY - 0.01, 0.038]),
];
local bag = h.compound('sandbag', 18, pieces, { cloth: 'cloth-canvas', tie: 'cord-cotton' });
[
  paintable.compound(bag, ['cloth']) + {
    title: 'Sandbag',
    handling: poses.material + { part: 'sandbag', solid: 'bag' },
    anchors: { support: { part: 'sandbag', solid: 'bag', fraction: [0.5, 0, 0.5] } },
    voxelGrain: 0.004,
    taxonomy: { category: 'structures', keywords: ['military'], tags: { material: ['fabric'], setting: ['modern'] } },
  },
]
