local h = import 'packages/thing-authoring-tool/compound.libsonnet';
local box = h.box;
// A hollow turned vessel standing on y: outer [height, radius] points from the base up to the rim, then the wall
// `t` thick coming back down to a floor `t` thick, so the open mouth shows inside.
local vessel(id, slot, outer, t, origin=[0, 0, 0]) =
  local top = outer[std.length(outer) - 1];
  h.turned(id, slot, 'y', [[0, 0]] + outer + [[top[0], top[1] - t]] + [[if p[0] == 0 then t else p[0], p[1] - t] for p in std.reverse(outer[0:std.length(outer) - 1])] + [[t, 0]], origin);
// A closed loop of round wire lying on y at height y, centre radius r, wire radius w.
[
  // A wooden fruit and cider press 500 mm wide, 440 mm deep and 900 mm tall: a heavy plank base with a pouring lip
  // at the front, two posts and a crossbeam carrying an iron screw, and a hooped slatted basket under the pressing
  // block. It stands where it is used.
  h.compound('fruit_press', 34, [
    box('base', 'wood', [-0.25, 0.06, -0.22], [0.25, 0.14, 0.2]),
    box('foot-l', 'wood', [-0.25, 0, -0.22], [-0.19, 0.06, 0.2]),
    box('foot-r', 'wood', [0.19, 0, -0.22], [0.25, 0.06, 0.2]),
    // The juice tray rim and its spout at the front.
    box('rim-b', 'wood', [-0.2, 0.14, -0.2], [0.2, 0.16, -0.18]),
    box('rim-l', 'wood', [-0.2, 0.14, -0.2], [-0.18, 0.16, 0.18]),
    box('rim-r', 'wood', [0.18, 0.14, -0.2], [0.2, 0.16, 0.18]),
    box('lip', 'wood', [-0.03, 0.1, 0.2], [0.03, 0.13, 0.24]),
    box('post-l', 'wood', [-0.25, 0.14, -0.04], [-0.19, 0.84, 0.04]),
    box('post-r', 'wood', [0.19, 0.14, -0.04], [0.25, 0.84, 0.04]),
    box('beam', 'wood', [-0.27, 0.72, -0.05], [0.27, 0.82, 0.05]),
    // The slatted basket: an oak tub with dark gaps between staves, bound by two iron hoops.
    h.hollowCylinder('tub', 'wood', 'y', 0.13, 0.15, 0.16, 0.46),
  ] + [
    box('gap-%d' % i, 'gap', [-0.004 + 0.151 * std.sin(i * std.pi / 6) - 0.002, 0.16, 0.151 * std.cos(i * std.pi / 6) - 0.004], [0.004 + 0.151 * std.sin(i * std.pi / 6), 0.46, 0.151 * std.cos(i * std.pi / 6) + 0.004])
    for i in std.range(0, 11)
  ] + [
    h.hollowCylinder('hoop-a', 'iron', 'y', 0.152 - 0.006, 0.152 + 0.006, 0.2, 0.2 + 2 * 0.006),
    h.hollowCylinder('hoop-b', 'iron', 'y', 0.152 - 0.006, 0.152 + 0.006, 0.4, 0.4 + 2 * 0.006),
    // The pressing block sitting in the mouth of the basket, the screw rising from it through the beam, and the
    // tommy bar through its head.
    h.cylinder('block', 'wood', 'y', 0.125, 0.44, 0.5),
    h.cylinder('screw', 'iron', 'y', 0.02, 0.5, 0.9),
  ] + [
    h.hollowCylinder('thread-%d' % i, 'iron', 'y', 0.022 - 0.003, 0.022 + 0.003, 0.52 + i * 0.03, 0.52 + i * 0.03 + 2 * 0.003)
    for i in std.range(0, 5)
  ] + [
    h.cylinder('nut', 'iron', 'y', 0.04, 0.82, 0.86),
    h.cylinder('head', 'iron', 'y', 0.03, 0.86, 0.9),
    box('bar', 'iron', [-0.2, 0.87, -0.01], [0.2, 0.89, 0.01]),
  ], { wood: 'wood-oak', gap: 'paint-charcoal', iron: 'iron-dull' }) + { title: 'Fruit press' } + { voxelGrain: 0.008 } + { taxonomy: { category: 'machinery', tags: { material: ['wood', 'metal'] } } },

  // A shallow woven sieve 240 mm across and 45 mm deep: a coiled rim of plant strips round a tight basket-weave
  // floor.
  h.compound('woven_sieve', 0.11, [
    vessel('tray', 'weave', [[0, 0.11], [0.04, 0.12]], 0.004),
    h.hollowCylinder('rim', 'rim', 'y', 0.12 - 0.004, 0.12 + 0.004, 0.038, 0.038 + 2 * 0.004),
    // The floor: dark gaps under a basket weave of strips 8 mm wide.
    h.cylinder('floor', 'gap', 'y', 0.108, 0.004, 0.005),
  ] + [
    local x = -0.1 + i * 0.0125, c = std.sqrt(0.0121 - x * x) - 0.004;
    box('warp-%d' % i, if i % 2 == 0 then 'weave' else 'strip', [x - 0.004, 0.005, -c], [x + 0.004, 0.007, c])
    for i in std.range(0, 16)
  ] + [
    local z = -0.1 + i * 0.0125, c = std.sqrt(0.0121 - z * z) - 0.004;
    box('weft-%d' % i, if i % 2 == 0 then 'strip' else 'weave', [-c, 0.006, z - 0.004], [c, 0.008, z + 0.004])
    for i in std.range(0, 16)
  ], { weave: 'straw-wicker', strip: 'plant-dried', rim: 'plant-dried', gap: 'bark' }) + { title: 'Woven sieve' } + { voxelGrain: 0.002 } + { taxonomy: { category: 'household', tags: { material: ['plant'] } } },

  // A laboratory test sieve 200 mm across and 50 mm tall: a polished stainless frame with a stepped skirt that
  // nests on the next sieve, and a fine woven mesh across its middle.
  h.compound('steel_sieve', 0.61, [
    vessel('frame', 'frame', [[0, 0.094], [0.012, 0.094], [0.012, 0.1], [0.05, 0.1]], 0.002),
    h.hollowCylinder('lip', 'frame', 'y', 0.1 - 0.002, 0.1 + 0.002, 0.046, 0.046 + 2 * 0.002),
    h.cylinder('mesh', 'mesh', 'y', 0.093, 0.012, 0.014),
  ] + [
    local z = -0.084 + i * 0.008, c = std.sqrt(0.0086 - z * z);
    box('wire-x-%d' % i, 'wire', [-c, 0.014, z - 0.001], [c, 0.016, z + 0.001])
    for i in std.range(0, 21)
  ] + [
    local x = -0.084 + i * 0.008, c = std.sqrt(0.0086 - x * x);
    box('wire-z-%d' % i, 'wire', [x - 0.001, 0.014, -c], [x + 0.001, 0.016, c])
    for i in std.range(0, 21)
  ] + [
    // A stamped label plate on the front of the frame.
    box('label', 'label', [-0.025, 0.022, 0.099], [0.025, 0.036, 0.102]),
  ], { frame: 'steel-stainless', mesh: 'steel-grey', wire: 'steel-bright', label: 'brass' }) + { title: 'Steel sieve' } + { voxelGrain: 0.002 } + { taxonomy: { category: 'household', tags: { material: ['metal'], place: ['laboratory'] } } },

  // A hand sieve twisted from stiff wire: a loop 130 mm across holding a disc of fine mesh, its two wire ends
  // twisted into a 120 mm handle with a hanging loop, 255 mm overall. Lies along x, handle to +x.
  h.compound('makeshift_wire_sieve', 0.15, [
    h.hollowCylinder('frame', 'wire', 'y', 0.065 - 0.002, 0.065 + 0.002, 0.0, 0.0 + 2 * 0.002, [0, -0.06]),
    h.cylinder('mesh', 'mesh', 'y', 0.064, 0.001, 0.003, [0, -0.06]),
  ] + [
    local z = -0.054 + i * 0.012, c = std.sqrt(0.0039 - z * z);
    box('strand-%d' % i, 'strand', [-0.06 - c, 0.002, z - 0.001], [-0.06 + c, 0.004, z + 0.001])
    for i in std.range(0, 9)
  ] + [
    // The twisted handle: two wires wound round each other, drawn as alternating offsets.
    box('twist-%d' % i, 'wire', [0.005 + i * 0.012, 0.0, -0.003 + (i % 2) * 0.002], [0.017 + i * 0.012, 0.004, -0.001 + (i % 2) * 0.002])
    for i in std.range(0, 9)
  ] + [
    h.hollowCylinder('loop', 'wire', 'y', 0.012 - 0.002, 0.012 + 0.002, 0.0, 0.0 + 2 * 0.002, [0, 0.135]),
  ], { wire: 'steel-bright', mesh: 'steel-grey', strand: 'steel-stainless' }) + { title: 'Makeshift wire sieve' } + h.gripOn('makeshift_wire_sieve', 'twist-5') + {
    voxelGrain: 0.002,
  } + { taxonomy: { category: 'household', keywords: ['improvised'], tags: { material: ['metal'] } } },

  // A countertop shaved-ice maker 240 mm wide, 190 mm deep and 300 mm tall: a red housing with a clear ice hopper
  // on top under a push-down lid, a chute at the front and a clear catch tray on the base.
  h.compound('shaved_ice_maker', 1.4, [
    box('plinth', 'body', [-0.12, 0, -0.095], [0.12, 0.025, 0.095]),
    box('tower', 'body', [-0.085, 0.025, -0.095], [0.085, 0.2, -0.005]),
    box('neck', 'body', [-0.05, 0.12, -0.005], [0.05, 0.2, 0.04]),
    // The chute under the blade housing, open at the front.
    box('chute', 'trim', [-0.035, 0.1, 0.0], [0.035, 0.12, 0.06]),
    box('chute-mouth', 'dark', [-0.028, 0.098, 0.005], [0.028, 0.1, 0.055]),
    h.cylinder('hopper', 'clear', 'y', 0.07, 0.2, 0.27, [-0.03, 0]),
    h.hollowCylinder('collar', 'trim', 'y', 0.07 - 0.004, 0.07 + 0.004, 0.2, 0.2 + 2 * 0.004, [-0.03, 0]),
    h.cylinder('lid', 'trim', 'y', 0.073, 0.27, 0.282, [-0.03, 0]),
    h.cylinder('pusher', 'trim', 'y', 0.02, 0.282, 0.3, [-0.03, 0]),
    // Ice inside the hopper, drawn as a pale fill below the lid.
    h.cylinder('ice', 'ice', 'y', 0.06, 0.205, 0.24, [-0.03, 0]),
    // The catch tray.
    vessel('tray', 'clear', [[0, 0.055], [0.035, 0.06]], 0.003, [0, 0.025, 0.035]),
    h.cylinder('snow', 'ice', 'y', 0.04, 0.035, 0.07, [0.035, 0]),
    // The power switch on the front of the tower.
    box('switch', 'trim', [0.055, 0.15, -0.005], [0.075, 0.17, 0.002]),
  ], { body: 'plastic-red', clear: 'plastic-clear', trim: 'plastic-white', dark: 'paint-charcoal', ice: 'chalk-white' }) + { title: 'Shaved ice maker' } + { voxelGrain: 0.004 } + { taxonomy: { category: 'electrical', keywords: ['appliance'], tags: { material: ['plastic'], place: ['kitchen'], setting: ['modern'] } } },

  // A copper pot still 620 mm wide and 560 mm tall: a riveted boiler 300 mm across with a domed shoulder, a column
  // and helmet with a thermometer port, a swan-neck arm running down to a worm tub with a tap at the front.
  h.compound('still', 18, [
    h.turned('boiler', 'copper', 'y', [[0, 0], [0, 0.14], [0.02, 0.15], [0.22, 0.15], [0.27, 0.12], [0.3, 0.07], [0.31, 0.045], [0.31, 0]], [-0.15, 0, 0]),
    h.hollowCylinder('seam', 'brass', 'y', 0.15 - 0.004, 0.15 + 0.004, 0.11, 0.11 + 2 * 0.004, [0, -0.15]),
    h.cylinder('column', 'copper', 'y', 0.04, 0.31, 0.46, [0, -0.15]),
    h.turned('helmet', 'copper', 'y', [[0, 0], [0, 0.05], [0.04, 0.06], [0.08, 0.05], [0.1, 0.02], [0.1, 0]], [-0.15, 0.46, 0]),
    // The thermometer port and its dial, facing the front.
    h.cylinder('port', 'brass', 'z', 0.012, 0.04, 0.07, [-0.15, 0.5]),
    h.cylinder('dial', 'dial', 'z', 0.022, 0.07, 0.078, [-0.15, 0.5]),
    // The lyne arm: one pipe rising out of the helmet and running down into the worm tub.
  ] + h.pipe('arm', 'copper', [[-0.14, 0.5], [-0.08, 0.56], [0.1, 0.46], [0.14, 0.41], [0.14, 0.32]], 0.016) + [
    vessel('tub', 'tub', [[0, 0.11], [0.36, 0.11]], 0.004, [0.2, 0, 0]),
    h.hollowCylinder('tub-hoop-a', 'brass', 'y', 0.11 - 0.004, 0.11 + 0.004, 0.06, 0.06 + 2 * 0.004, [0, 0.2]),
    h.hollowCylinder('tub-hoop-b', 'brass', 'y', 0.11 - 0.004, 0.11 + 0.004, 0.3, 0.3 + 2 * 0.004, [0, 0.2]),
    h.cylinder('water', 'water', 'y', 0.105, 0.004, 0.33, [0, 0.2]),
    // The top turn of the worm coil, showing in the water, and its outlet tap at the front.
    h.hollowCylinder('worm', 'copper', 'y', 0.07 - 0.008, 0.07 + 0.008, 0.31, 0.31 + 2 * 0.008, [0, 0.2]),
    h.cylinder('outlet', 'copper', 'z', 0.008, 0.1, 0.15, [0.2, 0.05]),
    box('tap', 'brass', [0.19, 0.035, 0.14], [0.21, 0.065, 0.16]),
    // Two drop handles on the boiler.
    box('handle-l', 'brass', [-0.315, 0.2, -0.02], [-0.295, 0.24, 0.02]),
    // A drain tap at the boiler's foot.
    h.cylinder('drain', 'brass', 'z', 0.01, 0.14, 0.18, [-0.15, 0.04]),
  ], { copper: 'copper', brass: 'brass', dial: 'paint-white', tub: 'steel-galvanised', water: 'water' }) + { title: 'Still' } + { voxelGrain: 0.004 } + { taxonomy: { category: 'household', tags: { material: ['metal'] } } },

  // A home-made mess kit laid out together, 240 mm across: a steel billy can with a wire bail and a lid, a
  // kerosene burner with a pump, pot supports and a brass burner head, and a glass jar of fuel in front.
  h.compound('makeshift_mess_kit', 1.3, [
    vessel('pot', 'steel', [[0, 0.07], [0.11, 0.07]], 0.002, [-0.05, 0, -0.02]),
    h.cylinder('lid', 'steel', 'y', 0.073, 0.11, 0.116, [-0.02, -0.05]),
    h.cylinder('lid-knob', 'black', 'y', 0.012, 0.116, 0.128, [-0.02, -0.05]),
    // The bail, lifted over the lid.
    box('bail-l', 'wire', [-0.124, 0.09, -0.022], [-0.12, 0.16, -0.018]),
    box('bail-r', 'wire', [0.02, 0.09, -0.022], [0.024, 0.16, -0.018]),
    box('bail-top', 'wire', [-0.124, 0.16, -0.022], [0.024, 0.164, -0.018]),
    // The burner: a sooted fuel tank, a pump plunger, a brass head and three pot supports.
    h.cylinder('tank', 'tank', 'y', 0.045, 0, 0.06, [-0.03, 0.075]),
    h.cylinder('pump', 'brass', 'y', 0.006, 0.06, 0.085, [0.0, 0.045]),
    h.cylinder('riser', 'brass', 'y', 0.008, 0.06, 0.09, [-0.03, 0.075]),
    h.cylinder('head', 'brass', 'y', 0.022, 0.09, 0.1, [-0.03, 0.075]),
    h.cylinder('flame-ring', 'soot', 'y', 0.016, 0.1, 0.102, [-0.03, 0.075]),
  ] + [
    box('support-%d' % i, 'steel', [0.075 + 0.03 * std.sin(i * 2.094) - 0.003, 0.06, -0.03 + 0.03 * std.cos(i * 2.094) - 0.003], [0.075 + 0.03 * std.sin(i * 2.094) + 0.003, 0.108, -0.03 + 0.03 * std.cos(i * 2.094) + 0.003])
    for i in std.range(0, 2)
  ] + [
    // A stoppered glass jar of kerosene.
    vessel('jar', 'glass', [[0, 0.025], [0.07, 0.025]], 0.002, [0.095, 0, 0.07]),
    h.cylinder('fuel', 'fuel', 'y', 0.023, 0.002, 0.05, [0.07, 0.095]),
    h.cylinder('cork', 'cork', 'y', 0.022, 0.07, 0.082, [0.07, 0.095]),
    // A spoon lying in front of the pot.
    box('spoon-handle', 'steel', [-0.115, 0, 0.065], [-0.035, 0.003, 0.073]),
    h.cylinder('spoon-bowl', 'steel', 'y', 0.016, 0, 0.006, [0.069, -0.02]),
  ], { steel: 'steel-stainless', black: 'plastic-black', wire: 'steel-bright', tank: 'steel-grey', brass: 'brass', soot: 'coal-black', glass: 'glass-clear', fuel: 'fuel-amber', cork: 'cork' }) + { title: 'Makeshift mess kit' } + { voxelGrain: 0.002 } + { taxonomy: { category: 'household', keywords: ['camping', 'improvised'], tags: { material: ['metal'] } } },

  // A stainless teapot 120 mm across and 125 mm tall over its knob, 175 mm from the spout tip to the back of the
  // loop handle; spout to +x.
  h.compound('teapot', 0.45, [
    h.turned('body', 'steel', 'y', [[0, 0], [0, 0.05], [0.01, 0.058], [0.05, 0.06], [0.085, 0.052], [0.1, 0.04], [0.1, 0]]),
    h.cylinder('lid', 'steel', 'y', 0.04, 0.1, 0.108),
    h.turned('knob', 'black', 'y', [[0, 0], [0, 0.006], [0.008, 0.01], [0.016, 0.008], [0.017, 0]], [0, 0.108, 0]),
    // The spout, one tapering pipe rising from the belly.
  ] + h.pipe('spout', 'steel', [[0.048, 0.018], [0.112, 0.09]], [0.011, 0.0047]) + [
    // The loop handle at the back, with a black grip.
    box('handle-top', 'steel', [-0.075, 0.084, -0.006], [-0.045, 0.092, 0.006]),
    box('handle-low', 'steel', [-0.075, 0.03, -0.006], [-0.05, 0.038, 0.006]),
    box('grip', 'black', [-0.075, 0.03, -0.007], [-0.065, 0.092, 0.007]),
  ], { steel: 'steel-stainless', black: 'plastic-black' }) + { title: 'Teapot' } + { voxelGrain: 0.002 } + { taxonomy: { category: 'household', keywords: ['cooking'], tags: { material: ['metal'], place: ['kitchen'] } } },

  // A two-slice toaster 270 mm wide, 160 mm deep and 190 mm tall: a brushed metal shell on a black base, two
  // bread slots in the top, and a carriage lever, browning dial and cancel button on the front.
  h.compound('toaster', 1.8, [
    box('base', 'black', [-0.135, 0, -0.08], [0.135, 0.015, 0.08]),
    box('shell', 'metal', [-0.13, 0.015, -0.075], [0.13, 0.182, 0.075]),
    box('top-b', 'metal', [-0.13, 0.182, -0.075], [0.13, 0.19, -0.04]),
    box('top-m', 'metal', [-0.13, 0.182, -0.022], [0.13, 0.19, 0.022]),
    box('top-f', 'metal', [-0.13, 0.182, 0.04], [0.13, 0.19, 0.075]),
    box('top-l', 'metal', [-0.13, 0.182, -0.075], [-0.11, 0.19, 0.075]),
    box('top-r', 'metal', [0.11, 0.182, -0.075], [0.13, 0.19, 0.075]),
    box('slot-a', 'dark', [-0.11, 0.17, -0.04], [0.11, 0.19, -0.022]),
    box('slot-b', 'dark', [-0.11, 0.17, 0.022], [0.11, 0.19, 0.04]),
    // The control strip and its lever, dial and button.
    box('panel', 'black', [0.07, 0.03, 0.075], [0.12, 0.17, 0.078]),
    box('lever', 'black', [0.08, 0.135, 0.078], [0.11, 0.15, 0.1]),
    h.turned('dial', 'black', 'z', [[0, 0], [0, 0.011], [0.012, 0.009], [0.012, 0]], [0.095, 0.075, 0.078]),
    box('button', 'red', [0.088, 0.04, 0.078], [0.102, 0.052, 0.084]),
    box('crumb-tray', 'black', [-0.1, 0.0, 0.08], [0.0, 0.012, 0.083]),
  ], { metal: 'steel-stainless', black: 'plastic-black', dark: 'paint-charcoal', red: 'plastic-red' }) + { title: 'Toaster' } + { voxelGrain: 0.004 } + { taxonomy: { category: 'electrical', keywords: ['appliance', 'cooking'], tags: { material: ['metal', 'plastic'], place: ['kitchen'], setting: ['modern'] } } },

  // A countertop vacuum sealer 350 mm long, 150 mm deep and 80 mm tall: a silver base with a black hinged lid,
  // a latch at each end, a soft-touch button strip along the front and the cutter rail on top.
  h.compound('vacuum_sealer', 2.3, [
    box('base', 'metal', [-0.175, 0, -0.075], [0.175, 0.045, 0.075]),
    box('lid', 'black', [-0.17, 0.045, -0.072], [0.17, 0.075, 0.05]),
    box('lid-front', 'black', [-0.17, 0.045, 0.05], [0.17, 0.065, 0.072]),
    box('panel', 'panel', [-0.1, 0.065, 0.05], [0.1, 0.067, 0.07]),
  ] + [
    box('button-%d' % i, if i == 3 then 'red' else 'white', [-0.085 + i * 0.045, 0.067, 0.055], [-0.065 + i * 0.045, 0.069, 0.065])
    for i in std.range(0, 3)
  ] + [
    box('latch-l', 'grey', [-0.17, 0.05, -0.05], [-0.15, 0.08, 0.05]),
    box('latch-r', 'grey', [0.15, 0.05, -0.05], [0.17, 0.08, 0.05]),
    // The bag cutter rail across the back of the lid.
    box('rail', 'grey', [-0.14, 0.075, -0.06], [0.14, 0.081, -0.045]),
    box('cutter', 'red', [0.06, 0.081, -0.062], [0.075, 0.088, -0.043]),
  ], { metal: 'steel-stainless', black: 'plastic-black', panel: 'screen-black', white: 'plastic-white', red: 'plastic-red', grey: 'plastic-grey' }) + { title: 'Vacuum sealer' } + { voxelGrain: 0.004 } + { taxonomy: { category: 'electrical', keywords: ['appliance'], tags: { material: ['plastic'], place: ['kitchen'], setting: ['modern'] } } },

  // A cast aluminium stovetop waffle iron 300 mm long: a closed round mould 160 mm across and 45 mm thick with a
  // grid cast into its top, hinged at -x, and two long handles with wooden grips running to +x.
  h.compound('waffle_iron', 1.3, [
    h.cylinder('lower', 'alu', 'y', 0.08, 0.0, 0.02, [0, -0.06]),
    h.cylinder('upper', 'alu', 'y', 0.08, 0.022, 0.042, [0, -0.06]),
    h.cylinder('seam', 'dark', 'y', 0.078, 0.02, 0.022, [0, -0.06]),
  ] + [
    box('rib-x-%d' % i, 'rib', [-0.06 - std.sqrt(0.0049 - std.pow(-0.06 + i * 0.02, 2)), 0.042, -0.061 + i * 0.02], [-0.06 + std.sqrt(0.0049 - std.pow(-0.06 + i * 0.02, 2)), 0.046, -0.059 + i * 0.02])
    for i in std.range(0, 6)
  ] + [
    box('rib-z-%d' % i, 'rib', [-0.061 + (-0.06 + i * 0.02), 0.042, -std.sqrt(0.0049 - std.pow(-0.06 + i * 0.02, 2))], [-0.059 + (-0.06 + i * 0.02), 0.046, std.sqrt(0.0049 - std.pow(-0.06 + i * 0.02, 2))])
    for i in std.range(0, 6)
  ] + [
    box('hinge', 'alu', [-0.152, 0.012, -0.02], [-0.138, 0.032, 0.02]),
    box('arm-lower', 'alu', [0.015, 0.006, -0.012], [0.08, 0.014, -0.004]),
    box('arm-upper', 'alu', [0.015, 0.028, 0.004], [0.08, 0.036, 0.012]),
    h.cylinder('grip-lower', 'wood', 'x', 0.008, 0.08, 0.15, [0.01, 0]) + { origin: [0.08, 0.01, -0.008] },
    h.cylinder('grip-upper', 'wood', 'x', 0.008, 0.08, 0.15, [0.032, 0]) + { origin: [0.08, 0.032, 0.008] },
  ], { alu: 'alu-bare', rib: 'steel-grey', dark: 'paint-charcoal', wood: 'wood-walnut' }) + { title: 'Waffle iron' } + { voxelGrain: 0.002 } + { taxonomy: { category: 'household', keywords: ['cooking'], tags: { material: ['metal'], place: ['kitchen'] } } },

  // A slow sand filter in a 20 litre bucket, 300 mm across the rim and 370 mm tall: a white pail filled with sand
  // over gravel, a wire bail handle and a blue drip tap low on the front.
  h.compound('sand_water_filter', 31, [
    vessel('bucket', 'bucket', [[0, 0.13], [0.35, 0.15], [0.37, 0.152]], 0.004),
    h.hollowCylinder('rib-a', 'bucket', 'y', 0.149 - 0.004, 0.149 + 0.004, 0.3, 0.3 + 2 * 0.004),
    h.hollowCylinder('rib-b', 'bucket', 'y', 0.15 - 0.004, 0.15 + 0.004, 0.33, 0.33 + 2 * 0.004),
    // The sand bed, a layer of gravel under it shows only at the floor.
    h.turned('sand', 'sand', 'y', [[0, 0], [0, 0.126], [0.34, 0.145], [0.34, 0]], [0, 0.004, 0]),
    // A ring of washed gravel round the inlet in the middle of the sand.
  ] + [
    h.ball('pebble-%d' % i, 'gravel', 0.012, 0.05 * std.sin(i * 1.047), 0.346, 0.05 * std.cos(i * 1.047), 0.6)
    for i in std.range(0, 5)
  ] + [
    box('ear-l', 'bucket', [-0.158, 0.33, -0.012], [-0.15, 0.36, 0.012]),
    box('ear-r', 'bucket', [0.15, 0.33, -0.012], [0.158, 0.36, 0.012]),
    // The bail handle, folded back behind the rim.
    box('bail-l', 'wire', [-0.162, 0.34, -0.166], [-0.158, 0.345, 0.0]),
    box('bail-r', 'wire', [0.158, 0.34, -0.166], [0.162, 0.345, 0.0]),
    box('bail-back', 'wire', [-0.162, 0.34, -0.166], [0.162, 0.345, -0.162]),
    box('bail-grip', 'tap', [-0.05, 0.338, -0.17], [0.05, 0.347, -0.158]),
    // The drip tap.
    h.cylinder('spigot', 'tap', 'z', 0.01, 0.13, 0.165, [0, 0.04]),
    box('tap-lever', 'tap', [-0.004, 0.05, 0.15], [0.004, 0.075, 0.162]),
    box('tap-nozzle', 'tap', [-0.006, 0.02, 0.155], [0.006, 0.035, 0.167]),
  ], { bucket: 'plastic-white', sand: 'brick-buff', gravel: 'stone-grey', wire: 'steel-bright', tap: 'plastic-blue' }) + { title: 'Sand water filter' } + { voxelGrain: 0.004 } + { taxonomy: { category: 'household', keywords: ['water-purification'], tags: { material: ['plastic'], setting: ['modern'] } } },

  // A battery water purifier 220 mm tall: a grey housing with a lit display and buttons on the front, a clear
  // filter canister on its side, a pump head on top with an outlet nozzle, and an intake hose coiled at its foot.
  h.compound('water_purifier', 1.1, [
    box('housing', 'body', [-0.07, 0, -0.045], [0.04, 0.2, 0.045]),
    box('cap', 'trim', [-0.072, 0.2, -0.047], [0.042, 0.215, 0.047]),
    box('display', 'lcd', [-0.05, 0.13, 0.045], [0.02, 0.17, 0.047]),
  ] + [
    box('button-%d' % i, if i == 0 then 'green' else 'trim', [-0.05 + i * 0.025, 0.1, 0.045], [-0.035 + i * 0.025, 0.112, 0.05])
    for i in std.range(0, 2)
  ] + [
    box('battery-door', 'trim', [-0.055, 0.02, 0.045], [0.025, 0.07, 0.047]),
    // The filter canister clipped to the right side.
    h.cylinder('canister', 'clear', 'y', 0.032, 0.015, 0.19, [0, 0.075]),
    h.cylinder('cartridge', 'filter', 'y', 0.024, 0.02, 0.18, [0, 0.075]),
    h.cylinder('canister-cap', 'trim', 'y', 0.034, 0.19, 0.205, [0, 0.075]),
    h.cylinder('canister-base', 'trim', 'y', 0.034, 0.0, 0.015, [0, 0.075]),
    // The outlet spout on the cap.
    h.cylinder('spout', 'trim', 'z', 0.007, 0.0, 0.04, [-0.02, 0.222]),
    h.cylinder('spout-riser', 'trim', 'y', 0.008, 0.215, 0.23, [0, -0.02]),
    // The intake hose and its strainer, coiled on the ground at the back.
    h.hollowCylinder('hose-a', 'hose', 'y', 0.05 - 0.005, 0.05 + 0.005, 0.0, 0.0 + 2 * 0.005, [-0.1, -0.02]),
    h.hollowCylinder('hose-b', 'hose', 'y', 0.042 - 0.005, 0.042 + 0.005, 0.01, 0.01 + 2 * 0.005, [-0.1, -0.02]),
    h.cylinder('strainer', 'trim', 'x', 0.009, 0.03, 0.06, [0.006, -0.1]),
  ], { body: 'plastic-grey', trim: 'plastic-charcoal', lcd: 'lcd-green', green: 'plastic-green', clear: 'plastic-clear-blue', filter: 'paper-white', hose: 'plastic-frosted' }) + { title: 'Water purifier' } + { voxelGrain: 0.004 } + { taxonomy: { category: 'electrical', keywords: ['water-purification'], tags: { material: ['plastic'], setting: ['modern'] } } },
]
