local h = import 'packages/thing-authoring-tool/compound.libsonnet';
local box = h.box;
local turned = h.turned;
local cylinder = h.cylinder;
// A flat ring standing on y, radii `r0` to `r1`, from `y0` to `y1`, centred at (x, z).
// A ring facing z, radii `r0` to `r1`, from `z0` to `z1`, centred at (x, y).
[
  // A plastic pet tag, 38 mm by 22 mm and 2 mm thick, shaped like a bone, on a small split ring.
  h.compound('pet_tag', 0.0024, [
    box('bar', 'tag', [-0.013, 0, -0.006], [0.013, 0.002, 0.006]),
    cylinder('lobe-a', 'tag', 'y', 0.0055, 0, 0.002, [-0.0055, -0.0135]),
    cylinder('lobe-b', 'tag', 'y', 0.0055, 0, 0.002, [0.0055, -0.0135]),
    cylinder('lobe-c', 'tag', 'y', 0.0055, 0, 0.002, [-0.0055, 0.0135]),
    cylinder('lobe-d', 'tag', 'y', 0.0055, 0, 0.002, [0.0055, 0.0135]),
    box('name', 'print', [-0.009, 0.002, -0.003], [0.009, 0.0025, 0.003]),
    h.hollowCylinder('ring', 'ring', 'y', 0.006, 0.008, 0, 0.002, [0, -0.026]),
  ], { tag: 'plastic-red', print: 'paint-white', ring: 'metal-silver' }) + { title: 'Pet tag' }
  + { voxelGrain: 0.002 } + { taxonomy: { category: 'household', tags: { material: ['plastic', 'metal'], setting: ['modern'] } } },

  // A down pillow rolled up for carrying, 400 mm long and 180 mm across, held by two webbing straps; its
  // ends show the rolled layers.
  h.compound('down_pillow', 0.66, [
    cylinder('roll', 'cover', 'x', 0.09, -0.2, 0.2, [0.09, 0]),
  ] + std.flattenArrays([
    [
      h.hollowCylinder('layer-a-%d' % s, 'cover', 'x', 0.03, 0.05, x, x + 0.004, [0.09, 0]),
      h.hollowCylinder('layer-b-%d' % s, 'shadow', 'x', 0.05, 0.07, x, x + 0.004, [0.09, 0]),
      cylinder('core-%d' % s, 'shadow', 'y', 0.03, 0, 0.004) + { axis: 'x', origin: [x, 0.09, 0] },
    ]
    for s in [0, 1]
    for x in [[-0.204, 0.2][s]]
  ]) + [
    h.hollowCylinder('strap-%d' % i, 'strap', 'x', 0.09, 0.094, x - 0.012, x + 0.012, [0.09, 0])
    for i in [0, 1]
    for x in [[-0.11, 0.11][i]]
  ] + [
    box('buckle', 'buckle', [0.1, 0.176, -0.016], [0.122, 0.186, 0.016]),
  ], { cover: 'cloth-white', shadow: 'cloth-cotton', strap: 'cloth-navy', buckle: 'plastic-black' }) + { title: 'Down pillow' }
  + { voxelGrain: 0.004 } + { taxonomy: { category: 'household', tags: { material: ['fabric'], setting: ['modern'] } } },

  // A small loose heap of parts pulled from circuit boards, about 45 mm by 35 mm: banded resistors, a can
  // capacitor, blue disc capacitors and black diodes, their wire legs clipped short.
  local resistor(id, x, z, along) =
    if along then [
      cylinder(id, 'resistor', 'x', 0.0025, x - 0.005, x + 0.005, [0.0025, 0]) + { origin: [x - 0.005, 0.0025, z] },
      cylinder(id + '-band', 'band', 'x', 0.0027, x - 0.001, x + 0.001, [0.0025, 0]) + { origin: [x - 0.001, 0.0025, z] },
      box(id + '-leg-a', 'leg', [x - 0.009, 0.002, z - 0.0005], [x - 0.005, 0.003, z + 0.0005]),
      box(id + '-leg-b', 'leg', [x + 0.005, 0.002, z - 0.0005], [x + 0.009, 0.003, z + 0.0005]),
    ] else [
      h.cylinder(id, 'resistor', 'z', 0.0025, z - 0.005, z - 0.005 + 0.01, [x, 0.0025]),
      h.cylinder(id + '-band', 'band', 'z', 0.0027, z - 0.001, z - 0.001 + 0.002, [x, 0.0025]),
      box(id + '-leg-a', 'leg', [x - 0.0005, 0.002, z - 0.009], [x + 0.0005, 0.003, z - 0.005]),
      box(id + '-leg-b', 'leg', [x - 0.0005, 0.002, z + 0.005], [x + 0.0005, 0.003, z + 0.009]),
    ];
  h.compound('electronic_scrap', 0.0029, resistor('r1', -0.008, -0.01, true) + resistor('r2', 0.012, 0.004, false) + resistor('r3', -0.01, 0.01, true) + [
    cylinder('can', 'can', 'y', 0.004, 0, 0.012, [-0.008, 0.004]),
    cylinder('can-top', 'cantop', 'y', 0.0035, 0.012, 0.0125, [-0.008, 0.004]),
    box('can-stripe', 'cantop', [0.0075, 0.001, -0.0095], [0.0085, 0.011, -0.0065]),
    h.cylinder('disc-a', 'ceramic', 'z', 0.004, -0.001, 0.001, [-0.014, 0.004]),
    h.cylinder('disc-b', 'ceramic', 'z', 0.0035, -0.012, -0.01, [0.016, 0.0035]),
    cylinder('diode-a', 'diode', 'x', 0.0015, 0.0, 0.006, [0.0015, 0]) + { origin: [0.0, 0.0015, 0.013] },
    cylinder('diode-a-band', 'leg', 'x', 0.0016, 0.0, 0.001, [0.0015, 0]) + { origin: [0.005, 0.0015, 0.013] },
    box('diode-a-legs', 'leg', [-0.005, 0.001, 0.0125], [0.011, 0.002, 0.0135]),
    cylinder('diode-b', 'diode', 'x', 0.0015, 0.0, 0.006, [0.0045, 0]) + { origin: [-0.004, 0.0045, -0.001] },
    cylinder('diode-b-band', 'leg', 'x', 0.0016, 0.0, 0.001, [0.0045, 0]) + { origin: [-0.004, 0.0045, -0.001] },
  ], { resistor: 'paperboard-tan', band: 'paint-oxblood', leg: 'steel-stainless', can: 'plastic-blue', cantop: 'alu-bare', ceramic: 'paint-crane-yellow', diode: 'plastic-black' }) + { title: 'Electronic scrap' }
  + { voxelGrain: 0.002 } + { taxonomy: { category: 'electrical', tags: { material: ['plastic', 'metal'], setting: ['modern'] } } },

  // A kettle heating element: a sheathed steel tube 8 mm thick bent into a flat loop 90 mm across, its two
  // legs running back 60 mm to a round mounting flange 50 mm across with a hex nut and two terminal pins.
  h.compound('heating_element', 0.22, [
    h.hollowCylinder('loop', 'sheath', 'y', 0.037, 0.045, 0.021, 0.029, [0, 0.11]),
    cylinder('leg-a', 'sheath', 'x', 0.004, 0.006, 0.072, [0.025, 0]) + { origin: [0.006, 0.025, -0.012] },
    cylinder('leg-b', 'sheath', 'x', 0.004, 0.006, 0.072, [0.025, 0]) + { origin: [0.006, 0.025, 0.012] },
    cylinder('flange', 'flange', 'x', 0.025, 0, 0.004, [0.025, 0]) + { origin: [0.002, 0.025, 0] },
    h.prism('nut', 'flange', 'x', [[0.025 + 0.016 * std.cos(k * std.pi / 3), 0.016 * std.sin(k * std.pi / 3)] for k in std.range(0, 5)], -0.008, 0.002),
    cylinder('pin-a', 'pin', 'x', 0.002, -0.026, -0.012, [0.025, 0]) + { origin: [-0.026, 0.025, -0.006] },
    cylinder('pin-b', 'pin', 'x', 0.002, -0.026, -0.012, [0.025, 0]) + { origin: [-0.026, 0.025, 0.006] },
    cylinder('insulator', 'insulator', 'x', 0.009, -0.016, -0.008, [0.025, 0]) + { origin: [-0.016, 0.025, 0] },
  ], { sheath: 'steel-stainless', flange: 'steel', pin: 'brass', insulator: 'ceramic-white' }) + { title: 'Heating element' }
  + { voxelGrain: 0.002 } + { taxonomy: { category: 'electrical', tags: { material: ['metal'], setting: ['modern'] } } },

  // An evaporator coil from a cooling unit, 500 mm long, 300 mm tall and 60 mm deep: two banks of copper tube
  // running back and forth through a stack of thin aluminium fins, bent round in U turns past galvanised end
  // plates.
  local rows = 8, pitch = 0.034, y0 = 0.03, zs = [-0.014, 0.014];
  // A half ring along z joining two tubes at its open side, built from convex quarters since a prism must be convex.
  local bend(id, x, y, r, side) = [
    local a0 = k * std.pi / 6, a1 = (k + 1) * std.pi / 6;
    h.prism('%s-%d-%d' % [id, k, zi], 'tube', 'z', [
      [x + side * (r - 0.005) * std.sin(a0), y + (r - 0.005) * std.cos(a0)],
      [x + side * (r + 0.005) * std.sin(a0), y + (r + 0.005) * std.cos(a0)],
      [x + side * (r + 0.005) * std.sin(a1), y + (r + 0.005) * std.cos(a1)],
      [x + side * (r - 0.005) * std.sin(a1), y + (r - 0.005) * std.cos(a1)],
    ], zs[zi] - 0.005, zs[zi] + 0.005)
    for k in std.range(0, 5)
    for zi in [0, 1]
  ];
  h.compound('evaporator_coil', 3, [
    cylinder('tube-%d-%d' % [i, j], 'tube', 'x', 0.005, -0.25, 0.25, [y0 + i * pitch, 0]) + { origin: [-0.25, y0 + i * pitch, zs[j]] }
    for i in std.range(0, rows - 1)
    for j in [0, 1]
  ] + std.flattenArrays([
    bend('bend-%d' % i, if i % 2 == 0 then 0.25 else -0.25, y0 + (i + 0.5) * pitch, pitch / 2, if i % 2 == 0 then 1 else -1)
    for i in std.range(0, rows - 2)
  ]) + [
    box('plate-%d' % s, 'plate', [x - 0.002, 0, -0.03], [x + 0.002, 0.3, 0.03])
    for s in [0, 1]
    for x in [[-0.236, 0.236][s]]
  ] + [
    box('fin-%d' % i, 'fin', [-0.22 + i * 0.02, 0.006, -0.026], [-0.218 + i * 0.02, 0.294, 0.026])
    for i in std.range(0, 22)
  ] + [
    cylinder('stub-in', 'tube', 'x', 0.006, -0.29, -0.25, [y0, 0]) + { origin: [-0.29, y0, zs[0]] },
    cylinder('stub-out', 'tube', 'x', 0.008, -0.29, -0.25, [y0 + (rows - 1) * pitch, 0]) + { origin: [-0.29, y0 + (rows - 1) * pitch, zs[1]] },
  ], { tube: 'copper', fin: 'alu-bare', plate: 'steel-galvanised' }) + { title: 'Evaporator coil' }
  + { voxelGrain: 0.004 } + { taxonomy: { category: 'machinery', tags: { material: ['metal'], setting: ['modern'] } } },

  // A desk fan 420 mm tall: a round weighted base 220 mm across, a short stem, a motor housing at the back and
  // three blades inside a wire guard 300 mm across, facing +z.
  local hubY = 0.27, gr = 0.15;
  local guards = [
    { id: 'front', dir: 1, r: [gr, 0.12, 0.085, 0.045, 0.012], z: [0.006, 0.016, 0.026, 0.032, 0.034] },
    { id: 'back', dir: -1, r: [gr, 0.11, 0.07, 0.03], z: [-0.006, -0.016, -0.024, -0.028] },
  ];
  h.compound('desk_fan', 1.3, [
    cylinder('base', 'body', 'y', 0.11, 0, 0.03, [0.0, 0]),
    cylinder('base-top', 'body', 'y', 0.09, 0.03, 0.04, [0.0, 0]),
    box('switch', 'switch', [-0.05, 0.03, 0.07], [0.05, 0.045, 0.09]),
    cylinder('stem', 'body', 'y', 0.016, 0.04, hubY - 0.05, [-0.02, 0]),
    box('yoke', 'body', [-0.02, hubY - 0.06, -0.04], [0.02, hubY - 0.02, 0.0]),
    turned('motor', 'body', 'z', [[0, 0], [0, 0.04], [0.02, 0.06], [0.09, 0.06], [0.11, 0.05], [0.11, 0]], [0, hubY, -0.14]),
    turned('spinner', 'hub', 'z', [[0, 0], [0, 0.028], [0.016, 0.024], [0.024, 0]], [0, hubY, 0.0]),
  ] + [
    local a = k * 2 * std.pi / 3, c = std.cos(a), s = std.sin(a), p = [-s, c];
    h.prism('blade-%d' % k, 'blade', 'z', [
      [c * 0.025 + p[0] * 0.012, hubY + s * 0.025 + p[1] * 0.012],
      [c * 0.025 - p[0] * 0.012, hubY + s * 0.025 - p[1] * 0.012],
      [c * 0.11 - p[0] * 0.04, hubY + s * 0.11 - p[1] * 0.04],
      [c * 0.135, hubY + s * 0.135],
      [c * 0.12 + p[0] * 0.035, hubY + s * 0.12 + p[1] * 0.035],
    ], -0.004 + k * 0.002, 0.0 + k * 0.002)
    for k in [0, 1, 2]
  ] + [
    h.hollowCylinder('rim', 'guard', 'z', gr - 0.004, gr, -0.008, 0.008, [0, hubY]),
  ] + std.flattenArrays([
    // Each guard is a stepped dome: rings that draw in towards the middle, joined by spokes.
    local g = guards[side], n = std.length(g.r);
    [
      h.hollowCylinder('%s-ring-%d' % [g.id, i], 'guard', 'z', g.r[i] - 0.002, g.r[i], std.min(g.z[i], g.z[i] + g.dir * 0.004), std.max(g.z[i], g.z[i] + g.dir * 0.004), [0, hubY])
      for i in std.range(1, n - 2)
    ] + [
      local a = k * std.pi / 6 + side * std.pi / 12, c = std.cos(a), s = std.sin(a), w = 0.0012, r0 = g.r[i + 1], r1 = g.r[i];
      h.prism('%s-spoke-%d-%d' % [g.id, i, k], 'guard', 'z', [
        [c * r0 - s * w, hubY + s * r0 + c * w],
        [c * r0 + s * w, hubY + s * r0 - c * w],
        [c * r1 + s * w, hubY + s * r1 - c * w],
        [c * r1 - s * w, hubY + s * r1 + c * w],
      ], std.min(g.z[i], g.z[i + 1] + g.dir * 0.004), std.max(g.z[i], g.z[i + 1] + g.dir * 0.004))
      for i in std.range(0, n - 2)
      for k in std.range(0, 11)
    ]
    for side in [0, 1]
  ]) + [
    cylinder('badge', 'hub', 'y', 0.02, 0, 0.004) + { axis: 'z', origin: [0, hubY, 0.034] },
  ], { body: 'plastic-white', switch: 'plastic-grey', hub: 'plastic-blue', blade: 'plastic-clear-blue', guard: 'steel-stainless' }) + { title: 'Desk fan' }
  + { voxelGrain: 0.004 } + { taxonomy: { category: 'electrical', tags: { material: ['plastic'], setting: ['modern'] }, keywords: ['appliance'] } },

  // A portable hard drive, 118 mm by 80 mm and 18 mm thick, its long sides rounded, with a hand-written label on
  // top, a status light and a short cable coiled beside it.
  h.compound('backup_drive', 0.21, [
    box('core', 'shell', [-0.059, 0, -0.031], [0.059, 0.018, 0.031]),
    cylinder('side-a', 'shell', 'x', 0.009, -0.059, 0.059, [0.009, 0]) + { origin: [-0.059, 0.009, -0.031] },
    cylinder('side-b', 'shell', 'x', 0.009, -0.059, 0.059, [0.009, 0]) + { origin: [-0.059, 0.009, 0.031] },
    box('label', 'label', [-0.045, 0.018, -0.028], [0.03, 0.0185, 0.028]),
  ] + [
    box('line-%d' % i, 'ink', [-0.04, 0.0185, -0.02 + i * 0.012], [0.02 - (i % 2) * 0.015, 0.019, -0.018 + i * 0.012])
    for i in [0, 1, 2, 3]
  ] + [
    box('port', 'port', [0.059, 0.005, -0.006], [0.061, 0.011, 0.006]),
    box('light', 'light', [0.045, 0.018, 0.018], [0.05, 0.019, 0.024]),
    h.hollowCylinder('coil', 'cable', 'y', 0.018, 0.022, 0, 0.004, [0.01, 0.085]),
    box('lead', 'cable', [0.061, 0.0, -0.002], [0.07, 0.004, 0.002]),
  ], { shell: 'plastic-charcoal', label: 'paper-white', ink: 'paint-police-blue', port: 'alu-bare', light: 'lcd-green', cable: 'plastic-black' }) + { title: 'Backup drive' }
  + { voxelGrain: 0.002 } + { taxonomy: { category: 'electrical', tags: { material: ['plastic'], setting: ['modern'] }, keywords: ['computer'] } },

  // An insulating fire brick, 230 mm by 114 mm by 64 mm, lying on its broad face: a plain pale buff block.
  h.compound('fire_brick', 1.2, [
    box('brick', 'brick', [-0.115, 0, -0.057], [0.115, 0.064, 0.057]),
  ], { brick: 'brick-buff' }) + { title: 'Fire brick' }
  + { voxelGrain: 0.004 } + { taxonomy: { category: 'materials', tags: { material: ['ceramic'] } } },

  // A round glass fishbowl 260 mm across and 222 mm tall with a flared lip, filled with water over a bed of
  // gravel, a goldfish swimming in it.
  h.compound('fish_bowl', 8.5, [
    turned('bowl', 'glass', 'y', [
      [0, 0], [0, 0.07], [0.02, 0.1], [0.06, 0.125], [0.11, 0.13], [0.16, 0.118], [0.19, 0.095], [0.21, 0.075], [0.22, 0.08],
      [0.222, 0.08], [0.222, 0.074], [0.21, 0.07], [0.19, 0.089], [0.16, 0.112], [0.11, 0.124], [0.06, 0.119], [0.024, 0.095],
      [0.006, 0.066], [0.006, 0],
    ]),
    turned('water', 'water', 'y', [[0, 0], [0, 0.064], [0.018, 0.093], [0.054, 0.117], [0.104, 0.122], [0.154, 0.11], [0.164, 0.104], [0.164, 0]], [0, 0.006, 0]),
    turned('gravel', 'gravel', 'y', [[0, 0], [0, 0.064], [0.016, 0.088], [0.02, 0]], [0, 0.006, 0]),
    turned('fish', 'fish', 'x', [[0, 0], [0, 0.006], [0.01, 0.012], [0.03, 0.01], [0.04, 0.004], [0.04, 0]], [-0.02, 0.1, 0.03]),
    h.prism('tail', 'fish', 'z', [[0.02, 0.1], [0.036, 0.088], [0.036, 0.112]], 0.028, 0.032),
    h.prism('fin', 'fish', 'z', [[-0.008, 0.11], [0.006, 0.11], [-0.004, 0.118]], 0.028, 0.032),
    box('eye', 'eye', [-0.016, 0.102, 0.039], [-0.012, 0.106, 0.041]),
  ], { glass: 'glass-clear', water: 'plastic-clear-blue', gravel: 'stone-grey', fish: 'plastic-orange', eye: 'plastic-black' }) + { title: 'Fish bowl' }
  + { voxelGrain: 0.004 } + { taxonomy: { category: 'household', tags: { material: ['glass'], setting: ['modern'] } } },

  // A loose cut gemstone, a round brilliant 10 mm across and 7 mm deep, lying on its table with its point up.
  h.compound('garnet', 0.0009, [
    turned('stone', 'stone', 'y', [[0, 0], [0, 0.003], [0.0016, 0.005], [0.0024, 0.005], [0.007, 0]], [0.001, 0, 0.001]),
  ], { stone: 'gem-red' }) + { title: 'Garnet' }
  + { voxelGrain: 0.002 } + { taxonomy: { category: 'nature', tags: { material: ['stone'] } } },

  // A pair of dark teardrop lenses from a pair of sunglasses, each 56 mm wide and 47 mm tall and 2 mm thick,
  // lying side by side.
  local lens(side) = [[p[1], side * 0.032 + side * p[0]] for p in [
    [-0.027, -0.012], [-0.022, -0.02], [-0.008, -0.024], [0.016, -0.023], [0.027, -0.016], [0.028, 0.0], [0.02, 0.014],
    [0.006, 0.022], [-0.012, 0.023], [-0.024, 0.014], [-0.028, 0.002],
  ]];
  h.compound('tinted_lenses', 0.021, [
    h.prism('lens-a', 'lens', 'y', lens(-1), 0, 0.002),
    h.prism('lens-b', 'lens', 'y', lens(1), 0, 0.002),
  ], { lens: 'glass-grey' }) + { title: 'Tinted lenses' }
  + { voxelGrain: 0.002 } + { taxonomy: { category: 'materials', tags: { material: ['glass'] } } },

  // A sheaf of letter-size ledger forms, 216 mm by 279 mm and 6 mm thick, a little out of square, held at the top
  // edge by a black binder clip, columns of figures on the top sheet.
  h.compound('accounting_records', 0.3, [
    box('sheets-%d' % i, if i == 2 then 'top' else 'paper', [-0.108 + i * 0.003 - 0.003, i * 0.002, -0.1395 + (i % 2) * 0.004], [0.108 + i * 0.003 - 0.003, (i + 1) * 0.002, 0.1395 + (i % 2) * 0.004])
    for i in [0, 1, 2]
  ] + [
    box('row-%d' % i, 'ink', [-0.09, 0.006, -0.1 + i * 0.012], [-0.09 + [0.18, 0.12, 0.16, 0.1, 0.17, 0.14][i % 6], 0.0065, -0.098 + i * 0.012])
    for i in std.range(0, 15)
  ] + [
    box('heading', 'heading', [-0.09, 0.006, -0.125], [0.02, 0.0065, -0.115]),
    box('clip', 'clip', [-0.025, -0.002, -0.143], [0.025, 0.008, -0.126]),
    box('clip-wire-a', 'wire', [-0.018, 0.008, -0.16], [-0.016, 0.01, -0.13]),
    box('clip-wire-b', 'wire', [0.016, 0.008, -0.16], [0.018, 0.01, -0.13]),
    box('clip-wire-c', 'wire', [-0.018, 0.008, -0.162], [0.018, 0.01, -0.16]),
  ], { paper: 'paper-white', top: 'paint-cream', ink: 'plastic-grey', heading: 'paint-oxblood', clip: 'plastic-black', wire: 'steel-stainless' }) + { title: 'Accounting records' }
  + { voxelGrain: 0.002 } + { taxonomy: { category: 'documents', tags: { material: ['paper'], place: ['office'], setting: ['modern'] } } },

  // A glassy egg from a giant spider, a ball 46 mm across with a short drawn-out tip, shards of hard
  // glowing matter crowded at its centre.
  h.compound('glowing_egg', 0.06, [
    turned('shell', 'shell', 'y', [[0, 0], [0, 0.012], [0.006, 0.019], [0.016, 0.023], [0.028, 0.021], [0.036, 0.016], [0.042, 0.011], [0.047, 0.007], [0.052, 0.0045], [0.057, 0.0025], [0.059, 0]], [0.001, 0, 0.001]),
    cylinder('core', 'core', 'y', 0.012, 0.01, 0.03, [0.001, 0.001]),
  ] + [
    // Shards long enough to break the shell, so the glow shows through it even where the glass reads opaque.
    local a = k * std.pi / 3, c = std.cos(a), s = std.sin(a), w = 0.003, l = 0.0245;
    h.prism('shard-%d' % k, 'shard', 'y', [[0.001 - c * w, 0.001 + s * w], [0.001 + c * w, 0.001 - s * w], [0.001 + s * l, 0.001 + c * l]], 0.012 + (k % 3) * 0.004, 0.02 + (k % 3) * 0.004)
    for k in std.range(0, 5)
  ], { shell: 'gem-clear', core: 'crystal-glow-violet', shard: 'crystal-glow-violet' }) + { title: 'Glowing spider egg' }
  + { voxelGrain: 0.002 } + { taxonomy: { category: 'nature', tags: { material: ['glass'] } } },
]
