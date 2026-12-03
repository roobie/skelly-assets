local h = import 'packages/thing-authoring-tool/compound.libsonnet';
local box = h.box;
local turned = h.turned;
local cylinder = h.cylinder;
// A flat sheet lying on y, `l` along x and `w` along z, `t` thick: the face in `face`, a band `e` wide along each
// edge in `edge` so the sheet's rim reads, and a maker's sticker in one corner.
local sheet(l, w, t, e, face, edge) = [
  box('face', face, [-l / 2 + e, 0, -w / 2 + e], [l / 2 - e, t, w / 2 - e]),
  box('edge-front', edge, [-l / 2, 0, w / 2 - e], [l / 2, t, w / 2]),
  box('edge-back', edge, [-l / 2, 0, -w / 2], [l / 2, t, -w / 2 + e]),
  box('edge-left', edge, [-l / 2, 0, -w / 2 + e], [-l / 2 + e, t, w / 2 - e]),
  box('edge-right', edge, [l / 2 - e, 0, -w / 2 + e], [l / 2, t, w / 2 - e]),
];
[
  // A small glass bottle of mercury, 32 mm across and 62 mm tall with a black screw cap: 30 mL of the metal
  // fills its lower part, under a white warning label.
  h.compound('mercury', 0.35, [
    turned('bottle', 'glass', 'y', [[0, 0], [0, 0.016], [0.002, 0.016], [0.044, 0.016], [0.05, 0.009], [0.052, 0.0085], [0.052, 0]]),
    cylinder('metal', 'metal', 'y', 0.0145, 0.003, 0.038),
    cylinder('cap', 'cap', 'y', 0.0105, 0.051, 0.063),
    cylinder('cap-top', 'captop', 'y', 0.0095, 0.063, 0.064),
    h.hollowCylinder('label', 'label', 'x', 0.016, 0.0166, 0, 0.026) + { axis: 'y', origin: [0, 0.012, 0] },
    box('label-mark', 'mark', [-0.006, 0.017, 0.0164], [0.006, 0.033, 0.0172]),
  ], { glass: 'glass-clear', metal: 'mirror-silver', cap: 'plastic-black', captop: 'plastic-charcoal', label: 'paper-white', mark: 'paint-red' }) + { title: 'Mercury' }
  + { voxelGrain: 0.002 } + { taxonomy: { category: 'materials', tags: { material: ['glass', 'metal'] } } },

  // A sheet of window glass, 1220 mm by 915 mm and 2.4 mm thick, lying flat, its green-tinged edges showing and a
  // maker's sticker in one corner.
  h.compound('glass_sheet', 6.7, sheet(1.22, 0.915, 0.0024, 0.006, 'glass', 'edge') + [
    box('sticker', 'sticker', [0.5, 0.0024, 0.34], [0.58, 0.0034, 0.4]),
  ], { glass: 'glass-clear', edge: 'syrup-green', sticker: 'paper-white' }) + { title: 'Glass sheet' }
  + { voxelGrain: 0.004 } + { taxonomy: { category: 'materials', tags: { material: ['glass'] } } },

  // A pane of bullet-resistant glass, 305 mm square and 57 mm thick: layers of glass and clear plastic bonded
  // together, held in a steel channel frame whose lips cover 12 mm of each face.
  local s = 0.305, t = 0.057, lip = 0.012, wall = 0.004;
  h.compound('reinforced_glass_pane', 15, [
    box('core', 'glass', [-s / 2 + wall, 0, -s / 2 + wall], [s / 2 - wall, t, s / 2 - wall]),
  ] + [
    box('layer-%d' % i, 'interlayer', [-s / 2 + wall, y, -s / 2 + wall], [s / 2 - wall, y + 0.002, s / 2 - wall])
    for i in [0, 1, 2]
    for y in [[0.014, 0.028, 0.042][i]]
  ] + [
    box('frame-front', 'frame', [-s / 2, 0, s / 2 - wall], [s / 2, t, s / 2]),
    box('frame-back', 'frame', [-s / 2, 0, -s / 2], [s / 2, t, -s / 2 + wall]),
    box('frame-left', 'frame', [-s / 2, 0, -s / 2 + wall], [-s / 2 + wall, t, s / 2 - wall]),
    box('frame-right', 'frame', [s / 2 - wall, 0, -s / 2 + wall], [s / 2, t, s / 2 - wall]),
  ] + std.flattenArrays([
    [
      box('lip-%s-front' % f, 'frame', [-s / 2, y, s / 2 - lip], [s / 2, y + 0.003, s / 2]),
      box('lip-%s-back' % f, 'frame', [-s / 2, y, -s / 2], [s / 2, y + 0.003, -s / 2 + lip]),
      box('lip-%s-left' % f, 'frame', [-s / 2, y, -s / 2 + lip], [-s / 2 + lip, y + 0.003, s / 2 - lip]),
      box('lip-%s-right' % f, 'frame', [s / 2 - lip, y, -s / 2 + lip], [s / 2, y + 0.003, s / 2 - lip]),
    ]
    for f in ['top', 'bottom']
    for y in [if f == 'top' then t else 0]
  ]), { glass: 'glass-clear', interlayer: 'plastic-frosted', frame: 'steel-grey' }) + { title: 'Reinforced glass pane' }
  + { voxelGrain: 0.004 } + { taxonomy: { category: 'materials', tags: { material: ['glass', 'metal'] } } },

  // A sheet of bullet-resistant glass, 1220 mm by 915 mm and 19 mm thick, lying flat: laminated glass edged all
  // round with a steel strip, a stencilled rating stripe along the front edge.
  h.compound('reinforced_glass_sheet', 57, sheet(1.22, 0.915, 0.019, 0.02, 'glass', 'frame') + [
    box('layer-%d' % i, 'interlayer', [-0.6, y, -0.4375], [0.6, y + 0.002, 0.4375])
    for i in [0, 1]
    for y in [[0.006, 0.012][i]]
  ] + [
    box('stripe', 'stripe', [-0.3, 0.019, 0.4], [0.3, 0.02, 0.45]),
  ], { glass: 'glass-clear', interlayer: 'plastic-frosted', frame: 'steel-grey', stripe: 'paint-crane-yellow' }) + { title: 'Reinforced glass sheet' }
  + { voxelGrain: 0.004 } + { taxonomy: { category: 'materials', tags: { material: ['glass', 'metal'] } } },

  // A sheet of tempered safety glass, 1220 mm by 965 mm and 6 mm thick, lying flat, with the etched maker's mark
  // tempered glass carries in one corner.
  h.compound('tempered_glass_sheet', 18, sheet(1.22, 0.965, 0.006, 0.006, 'glass', 'edge') + [
    box('mark', 'mark', [0.52, 0.006, 0.4], [0.58, 0.007, 0.44]),
  ], { glass: 'glass-clear', edge: 'syrup-green', mark: 'plastic-frosted' }) + { title: 'Tempered glass sheet' }
  + { voxelGrain: 0.004 } + { taxonomy: { category: 'materials', tags: { material: ['glass'] } } },

  // A gallon can of paint, 168 mm across and 192 mm tall: a steel can with rolled rims, a pressed lid, a wire bail
  // with a plastic grip, a wide label band in the paint's colour and a run of paint down the front from the rim.
  local r = 0.084, ht = 0.192;
  h.compound('red_paint', 4.6, [
    cylinder('body', 'can', 'y', r - 0.002, 0.004, ht - 0.004),
    turned('chime-bottom', 'can', 'y', [[0, 0], [0, r], [0.004, r], [0.004, 0]]),
    h.hollowCylinder('chime-top', 'can', 'y', 0.07, r, ht - 0.006, ht - 0.006 + 0.006),
    cylinder('lid', 'lid', 'y', 0.07, ht - 0.006, ht - 0.002),
    h.hollowCylinder('lid-ring', 'can', 'y', 0.06, 0.07, ht - 0.002, ht - 0.002 + 0.003),
    h.hollowCylinder('label', 'paint', 'x', r - 0.002, r + 0.0005, 0, 0.11) + { axis: 'y', origin: [0, 0.04, 0] },
    box('label-panel', 'panel', [-0.03, 0.07, r - 0.002], [0.03, 0.12, r + 0.002]),
    box('drip', 'paint', [0.034, 0.15, r - 0.008], [0.044, ht, r + 0.001]),
    box('drip-top', 'paint', [0.03, ht - 0.002, 0.06], [0.05, ht + 0.001, r]),
    box('ear-left', 'can', [-r - 0.004, 0.15, -0.008], [-r + 0.002, 0.166, 0.008]),
    box('ear-right', 'can', [r - 0.002, 0.15, -0.008], [r + 0.004, 0.166, 0.008]),
  ] + h.bend('bail', 'bail', [[-r - 0.003, 0.158], [-r - 0.003, 0.198], [-0.04, 0.244], [0.04, 0.244], [r + 0.003, 0.198], [r + 0.003, 0.158]], 0.004, -0.002, 0.002) + [
    cylinder('grip', 'grip', 'x', 0.007, -0.03, 0.03, [0.244, 0]),
  ], { can: 'steel-stainless', lid: 'steel-grey', paint: 'paint-red', panel: 'paper-white', bail: 'steel-bright', grip: 'plastic-black' }) + { title: 'Bucket of paint' }
  + { voxelGrain: 0.004 } + { taxonomy: { category: 'containers', tags: { material: ['metal'], setting: ['modern'] } } },

  // A door viewer, 14 mm across and 48 mm long, lying on its side: a brass barrel with a wide domed lens flange at
  // one end and a slotted eyepiece flange that screws in from the other.
  h.compound('peephole', 0.04, [
    cylinder('barrel', 'brass', 'x', 0.0065, -0.02, 0.022, [0.0105, 0]),
    cylinder('flange', 'brass', 'x', 0.0105, 0.018, 0.022, [0.0105, 0]),
    turned('lens', 'lens', 'x', [[0, 0], [0, 0.0065], [0.002, 0.0055], [0.003, 0.0035], [0.0035, 0]], [0.022, 0.0105, 0]),
    cylinder('sleeve', 'sleeve', 'x', 0.0075, -0.026, -0.006, [0.0105, 0]),
    cylinder('eyepiece', 'sleeve', 'x', 0.0095, -0.028, -0.024, [0.0105, 0]),
    box('slot-a', 'slot', [-0.0282, 0.0105 - 0.0008, -0.0085], [-0.0275, 0.0105 + 0.0008, -0.004]),
    box('slot-b', 'slot', [-0.0282, 0.0105 - 0.0008, 0.004], [-0.0275, 0.0105 + 0.0008, 0.0085]),
    cylinder('eye-glass', 'lens', 'x', 0.004, -0.0286, -0.0278, [0.0105, 0]),
  ], { brass: 'brass-polished', sleeve: 'brass-dull', lens: 'glass-clear', slot: 'plastic-black' }) + { title: 'Peephole' }
  + { voxelGrain: 0.002 } + { taxonomy: { category: 'structures', tags: { material: ['metal'], setting: ['modern'] } } },

  // A roll of insect screen, 300 mm wide and 66 mm across, wound on a card core: its loose end lies a little
  // way out in front and a strip of tape holds the roll.
  h.compound('screen_mesh', 0.16, [
    cylinder('roll', 'mesh', 'x', 0.033, -0.15, 0.15, [0.033, 0]),
  ] + [
    h.hollowCylinder('wind-%d-%d' % [s, i], 'shade', 'x', 0.012 + i * 0.008, 0.016 + i * 0.008, x, x + 0.002, [0.033, 0])
    for s in [0, 1]
    for i in [0, 1, 2]
    for x in [[-0.1505, 0.1485][s]]
  ] + [
    h.hollowCylinder('core-%d' % s, 'core', 'x', 0.009, 0.012, x, x + 0.004, [0.033, 0])
    for s in [0, 1]
    for x in [[-0.152, 0.148][s]]
  ] + [
    box('tail', 'mesh', [-0.15, 0, 0.02], [0.15, 0.002, 0.09]),
    h.hollowCylinder('tape', 'tape', 'x', 0.033, 0.0345, -0.012, 0.012, [0.033, 0]),
  ], { mesh: 'mesh-black', shade: 'plastic-charcoal', core: 'paperboard-tan', tape: 'tape-tan' }) + { title: 'Screen mesh' }
  + { voxelGrain: 0.002 } + { taxonomy: { category: 'materials', tags: { material: ['plastic'] } } },
]
