local h = import 'packages/thing-authoring-tool/compound.libsonnet';
local box = h.box;
local turned = h.turned;
local cylinder = h.cylinder;
// A flat ring standing on y at height y0, inner radius r0, outer r1, t thick.
// A knob turned along z, its back face at z0.
// A mains cord leaving the back (−z) at (x, y), with a plug block at its end.
local cord(prefix, x, y, z0, length) = [
  h.cylinder(prefix + '-cord', 'cord', 'z', 0.003, z0 - length, z0 - length + length, [x, y]),
  box(prefix + '-plug', 'cord', [x - 0.014, y - 0.01, z0 - length - 0.03], [x + 0.014, y + 0.01, z0 - length]),
];
// A wide-mouth glass jar of something fermenting, 100 mm across and 132 mm tall, with a cloth tied over
// its mouth in place of a lid; `fill` lists the pieces inside.
local fermentJar(id, mass, fill, finishes) = h.compound(id, mass, [
  turned('jar', 'glass', 'y', [[0, 0], [0, 0.046], [0.006, 0.05], [0.105, 0.05], [0.115, 0.04], [0.122, 0.04], [0.122, 0.036], [0.112, 0.036], [0.104, 0.046], [0.008, 0.046], [0.004, 0.042], [0.004, 0], [0, 0]]),
  cylinder('brine', 'brine', 'y', 0.046, 0.004, 0.1),
  turned('cloth', 'cloth', 'y', [[0, 0], [0, 0.046], [0.012, 0.046], [0.014, 0.03], [0.016, 0]], [0, 0.12, 0]),
  h.hollowCylinder('skirt', 'cloth', 'y', 0.04, 0.047, 0.1, 0.122),
  h.hollowCylinder('tie', 'tie', 'y', 0.047, 0.049, 0.112, 0.118),
] + fill, { glass: 'glass-clear', cloth: 'cloth-cotton', tie: 'cord-cotton' } + finishes)
                                            + h.inHand(id, 'jar') + { voxelGrain: 0.002 };
[
  // A single-burner electric hotplate, 280 mm wide, 210 mm deep and 75 mm tall: a bare aluminium case
  // on rubber feet, a white top with a chrome drip bowl under a spiral heating coil, a temperature knob
  // and a red pilot lamp on the front, and a short mains cord out the back.
  h.compound('hotplate', 1.4, [
    box('foot-a', 'foot', [-0.13, 0, -0.095], [-0.11, 0.008, -0.075]),
    box('foot-b', 'foot', [0.11, 0, -0.095], [0.13, 0.008, -0.075]),
    box('foot-c', 'foot', [-0.13, 0, 0.075], [-0.11, 0.008, 0.095]),
    box('foot-d', 'foot', [0.11, 0, 0.075], [0.13, 0.008, 0.095]),
    box('case', 'case', [-0.14, 0.008, -0.105], [0.14, 0.066, 0.105]),
    box('top', 'top', [-0.14, 0.066, -0.105], [0.14, 0.07, 0.105]),
    cylinder('bowl', 'bowl', 'y', 0.088, 0.07, 0.073, [-0.005, -0.03]),
    cylinder('hub', 'coil', 'y', 0.012, 0.073, 0.079, [-0.005, -0.03]),
  ] + [
    h.hollowCylinder('coil-%d' % i, 'coil', 'y', 0.022 + i * 0.016, 0.028 + i * 0.016, 0.073, 0.079, [-0.005, -0.03])
    for i in std.range(0, 3)
  ] + [
    box('spoke', 'coil', [-0.031, 0.073, -0.005], [0.054, 0.079, 0.001]),
    box('terminal', 'block', [0.055, 0.07, -0.015], [0.075, 0.08, 0.009]),
    h.cylinder('knob', 'knob', 'z', 0.018, 0.105, 0.125, [0.1, 0.035]),
    h.cylinder('pointer', 'pointer', 'z', 0.003, 0.125, 0.128, [0.1, 0.045]),
    h.cylinder('lamp', 'lamp', 'z', 0.005, 0.105, 0.109, [0.1, 0.06]),
  ] + cord('mains', 0.1, 0.03, -0.105, 0.06), {
    foot: 'rubber-black',
    case: 'alu-bare',
    top: 'enamel-white',
    bowl: 'steel-stainless',
    coil: 'iron-cast',
    block: 'ceramic-white',
    knob: 'plastic-black',
    pointer: 'paint-white',
    lamp: 'plastic-clear-red',
    cord: 'plastic-black',
  }) + { title: 'Hotplate' }
  + { voxelGrain: 0.004 } + { taxonomy: { category: 'electrical', tags: { material: ['metal', 'plastic'], place: ['kitchen'], setting: ['modern'] }, keywords: ['appliance', 'cooking'] } },

  // An induction hotplate, 290 mm wide, 350 mm deep and 60 mm tall: a grey plastic case under a black glass
  // top marked with one cooking ring, a sloped control strip along the front with a green display and
  // touch buttons, and a mains cord out the back.
  h.compound('induction_hotplate', 2.5, [
    box('case', 'case', [-0.145, 0.004, -0.175], [0.145, 0.05, 0.175]),
    box('skid', 'foot', [-0.135, 0, -0.165], [0.135, 0.004, 0.165]),
    box('glass', 'glass', [-0.142, 0.05, -0.172], [0.142, 0.056, 0.11]),
    h.hollowCylinder('zone', 'mark', 'y', 0.085, 0.09, 0.056, 0.057, [-0.03, 0]),
    h.hollowCylinder('zone-in', 'mark', 'y', 0.05, 0.053, 0.056, 0.057, [-0.03, 0]),
    h.prism('panel', 'panel', 'x', [[0.05, 0.11], [0.03, 0.175], [0.05, 0.175], [0.056, 0.11]], -0.145, 0.145),
    box('display', 'display', [-0.03, 0.048, 0.13], [0.03, 0.052, 0.15]),
  ] + [
    box('button-%d' % i, 'button', [-0.12 + i * 0.05 + (if i >= 2 then 0.1 else 0), 0.048, 0.135], [-0.105 + i * 0.05 + (if i >= 2 then 0.1 else 0), 0.052, 0.15])
    for i in std.range(0, 3)
  ] + cord('mains', 0.1, 0.025, -0.175, 0.06), {
    case: 'plastic-grey',
    foot: 'rubber-black',
    glass: 'screen-black',
    mark: 'plastic-white',
    panel: 'plastic-black',
    display: 'lcd-green',
    button: 'plastic-white',
    cord: 'plastic-black',
  }) + { title: 'Induction hotplate' }
  + { voxelGrain: 0.004 } + { taxonomy: { category: 'electrical', tags: { material: ['plastic', 'glass'], place: ['kitchen'], setting: ['modern'] }, keywords: ['appliance', 'cooking'] } },

  // A homemade vacuum sealer, 350 mm long, 150 mm deep and 120 mm tall: a pine board carrying a hinged
  // aluminium press bar over a heating strip, a small aquarium air pump wired to the board, a clear hose
  // running from the pump to a nozzle beside the bar, and the wiring held down with grey tape.
  h.compound('makeshift_sealer', 1.2, [
    box('board', 'board', [-0.175, 0, -0.075], [0.175, 0.018, 0.075]),
    box('anvil', 'bar', [-0.16, 0.018, 0.03], [0.06, 0.04, 0.06]),
    box('strip', 'strip', [-0.155, 0.04, 0.04], [0.055, 0.043, 0.05]),
    box('post', 'bar', [-0.175, 0.018, 0.03], [-0.16, 0.05, 0.06]),
    h.cylinder('pivot', 'grip', 'z', 0.006, 0.027, 0.063, [-0.168, 0.05]),
    box('arm', 'bar', [-0.175, 0.05, 0.032], [0.07, 0.06, 0.058]),
    box('pad', 'pad', [-0.155, 0.045, 0.036], [0.055, 0.05, 0.054]),
    h.cylinder('grip', 'grip', 'x', 0.012, 0.02, 0.07, [0.064, 0.045]),
    box('pump', 'pump', [0.06, 0.018, -0.07], [0.165, 0.075, -0.005]),
    box('pump-foot', 'foot', [0.065, 0.018, -0.065], [0.16, 0.022, -0.01]),
    h.cylinder('spigot', 'hose', 'z', 0.004, -0.005, 0.007, [0.14, 0.05]),
    h.cylinder('hose-a', 'hose', 'z', 0.005, 0.007, 0.027, [0.14, 0.05]),
    h.cylinder('hose-b', 'hose', 'x', 0.005, 0.065, 0.14, [0.05, 0.022]),
    h.cylinder('nozzle', 'nozzle', 'x', 0.003, 0.045, 0.065, [0.05, 0.022]),
    box('switch', 'switch', [-0.12, 0.018, -0.06], [-0.08, 0.04, -0.035]),
    box('wire-a', 'wire', [-0.08, 0.018, -0.05], [0.06, 0.022, -0.045]),
    box('wire-b', 'wire', [-0.105, 0.018, -0.035], [-0.1, 0.022, 0.03]),
    box('tape-a', 'tape', [0, 0.018, -0.06], [0.02, 0.024, -0.035]),
    box('tape-b', 'tape', [-0.115, 0.018, -0.01], [-0.09, 0.024, 0.01]),
  ] + cord('mains', -0.1, 0.01, -0.075, 0.05), {
    board: 'wood-pine',
    bar: 'alu-bare',
    strip: 'paint-charcoal',
    pad: 'silicone-black',
    grip: 'plastic-black',
    pump: 'plastic-blue',
    foot: 'rubber-black',
    hose: 'plastic-clear',
    nozzle: 'steel-stainless',
    switch: 'plastic-red',
    wire: 'plastic-red',
    tape: 'tape-grey',
    cord: 'plastic-black',
  }) + { title: 'Makeshift sealer' }
  + { voxelGrain: 0.004 } + { taxonomy: { category: 'electrical', tags: { material: ['wood', 'metal'] }, keywords: ['improvised'] } },

  // A camping mess kit, 150 mm across and 110 mm tall: an aluminium pot with a frying-pan lid seated
  // upside down on it, the pan's folding handle swung over the top and the pot's wire bail folded down
  // against its side, with a small cup nested under the lid.
  h.compound('mess_kit', 0.4, [
    turned('pot', 'pot', 'y', [[0, 0], [0, 0.066], [0.004, 0.07], [0.085, 0.07], [0.085, 0.067], [0.006, 0.067], [0.006, 0], [0, 0]]),
    h.hollowCylinder('rim', 'rim', 'y', 0.07, 0.072, 0.081, 0.085),
    turned('pan', 'pot', 'y', [[0, 0], [0, 0.074], [0.022, 0.074], [0.024, 0.07], [0.024, 0], [0, 0]], [0, 0.085, 0]),
    cylinder('pan-base', 'base', 'y', 0.06, 0.109, 0.11),
    box('hinge-a', 'hinge', [0.07, 0.09, -0.012], [0.082, 0.104, -0.008]),
    box('hinge-b', 'hinge', [0.07, 0.09, 0.008], [0.082, 0.104, 0.012]),
    box('handle-a', 'handle', [-0.06, 0.11, -0.012], [0.082, 0.114, -0.008]),
    box('handle-b', 'handle', [-0.06, 0.11, 0.008], [0.082, 0.114, 0.012]),
    box('handle-end', 'handle', [-0.064, 0.11, -0.012], [-0.06, 0.114, 0.012]),
    box('grip', 'grip', [-0.055, 0.112, -0.01], [0.02, 0.118, 0.01]),
    box('ear-a', 'hinge', [-0.074, 0.06, -0.006], [-0.07, 0.072, 0.006]),
    box('ear-b', 'hinge', [0.07, 0.06, -0.006], [0.074, 0.072, 0.006]),
    h.hollowCylinder('bail', 'handle', 'z', 0.069, 0.072, -0.0015, 0.0015, [0, 0.066]),
  ], { pot: 'alu-bare', rim: 'steel-grey', base: 'paint-charcoal', hinge: 'steel-grey', handle: 'steel-grey', grip: 'rubber-black' }) + { title: 'Mess kit' }
  + h.inHand('mess_kit', 'pot') + { voxelGrain: 0.002 } + { taxonomy: { category: 'household', tags: { material: ['metal'] }, keywords: ['camping', 'military'] } },

  // A compact countertop microwave, 400 mm wide, 230 mm tall and 300 mm deep: a white steel case on
  // feet, a black door with a dark window and a bar handle, and a control panel on the right with a
  // green display, a dial and a pad of buttons.
  h.compound('microwave', 11, [
    box('foot-a', 'foot', [-0.18, 0, -0.13], [-0.16, 0.01, -0.11]),
    box('foot-b', 'foot', [0.16, 0, -0.13], [0.18, 0.01, -0.11]),
    box('foot-c', 'foot', [-0.18, 0, 0.11], [-0.16, 0.01, 0.13]),
    box('foot-d', 'foot', [0.16, 0, 0.11], [0.18, 0.01, 0.13]),
    box('case', 'case', [-0.2, 0.01, -0.15], [0.2, 0.23, 0.14]),
    box('door', 'door', [-0.198, 0.012, 0.14], [0.09, 0.228, 0.152]),
    box('window', 'window', [-0.17, 0.04, 0.152], [0.04, 0.2, 0.154]),
    box('handle', 'handle', [0.058, 0.05, 0.152], [0.074, 0.19, 0.17]),
    box('panel', 'panel', [0.09, 0.012, 0.14], [0.198, 0.228, 0.15]),
    box('display', 'display', [0.105, 0.19, 0.15], [0.183, 0.212, 0.152]),
    h.cylinder('dial', 'knob', 'z', 0.022, 0.15, 0.168, [0.144, 0.05]),
  ] + [
    box('vent-%d' % i, 'vent', [-0.16, 0.23, -0.12 + i * 0.016], [0.0, 0.2315, -0.112 + i * 0.016])
    for i in std.range(0, 5)
  ] + [
    box('key-%d-%d' % [r, c], 'key', [0.106 + c * 0.026, 0.09 + r * 0.022, 0.15], [0.124 + c * 0.026, 0.104 + r * 0.022, 0.153])
    for r in std.range(0, 3)
    for c in std.range(0, 2)
  ] + cord('mains', 0.16, 0.06, -0.15, 0.02), {
    foot: 'rubber-black',
    case: 'paint-white',
    vent: 'plastic-grey',
    door: 'plastic-black',
    window: 'screen-black',
    handle: 'plastic-grey',
    panel: 'plastic-charcoal',
    display: 'lcd-green',
    knob: 'plastic-grey',
    key: 'plastic-white',
    cord: 'plastic-black',
  }) + { title: 'Microwave oven' }
  + { voxelGrain: 0.006 } + { taxonomy: { category: 'electrical', tags: { material: ['metal', 'plastic'], place: ['kitchen'], setting: ['modern'] }, keywords: ['appliance', 'cooking'] } },

  // A granite mortar 120 mm across and 70 mm tall with a deep round bowl, and a club-shaped stone
  // pestle 120 mm long resting across its rim.
  h.compound('mortar_pestle', 1.1, [
    turned('mortar', 'mortar', 'y', [[0, 0], [0, 0.05], [0.012, 0.06], [0.07, 0.06], [0.07, 0.047], [0.055, 0.044], [0.04, 0.036], [0.028, 0.02], [0.022, 0]]),
    turned('pestle', 'pestle', 'x', [[0, 0], [0, 0.017], [0.012, 0.02], [0.03, 0.017], [0.09, 0.011], [0.115, 0.013], [0.12, 0]], [-0.05, 0.08, 0.012]),
  ], { mortar: 'stone-grey', pestle: 'stone-whet' }) + { title: 'Mortar and pestle' }
  + h.inHand('mortar_pestle', 'mortar') + { voxelGrain: 0.002 } + { taxonomy: { category: 'household', tags: { material: ['stone'], place: ['kitchen'] }, keywords: ['cooking'] } },

  // An electric multi-cooker, 250 mm wide, 245 mm tall and 245 mm deep: a stainless steel pot body on a
  // black base, a black locking lid with a steam valve and a float pin, two side handles and a sloped
  // control panel on the front with a display and a row of buttons; its cord socket on the back is empty.
  h.compound('multi_cooker', 5, [
    turned('base', 'plastic', 'y', [[0, 0], [0, 0.1], [0.02, 0.11], [0.02, 0]]),
    h.cylinder('body', 'body', 'y', 0.11, 0.02, 0.19),
    turned('lid', 'plastic', 'y', [[0, 0], [0, 0.114], [0.02, 0.114], [0.04, 0.09], [0.05, 0.04], [0.05, 0]], [0, 0.19, 0]),
    cylinder('valve', 'valve', 'y', 0.014, 0.24, 0.255, [-0.03, -0.03]),
    cylinder('pin', 'pin', 'y', 0.005, 0.233, 0.24, [0.01, 0.04]),
    box('ear-l', 'plastic', [-0.118, 0.15, -0.025], [-0.105, 0.175, 0.025]),
    box('ear-r', 'plastic', [0.105, 0.15, -0.025], [0.118, 0.175, 0.025]),
    h.prism('panel', 'plastic', 'x', [[0.06, 0.095], [0.06, 0.122], [0.15, 0.122], [0.15, 0.105]], -0.07, 0.07),
    box('display', 'display', [-0.03, 0.115, 0.12], [0.03, 0.137, 0.123]),
  ] + [
    box('key-%d' % i, 'key', [-0.06 + i * 0.03, 0.075, 0.121], [-0.04 + i * 0.03, 0.088, 0.124])
    for i in std.range(0, 4)
  ] + [
    box('socket', 'valve', [-0.02, 0.03, -0.114], [0.02, 0.055, -0.108]),
  ], {
    plastic: 'plastic-black',
    body: 'steel-stainless',
    valve: 'plastic-grey',
    pin: 'steel-grey',
    display: 'screen-black',
    key: 'plastic-grey',
    cord: 'plastic-black',
  }) + { title: 'Multi-cooker' }
  + { voxelGrain: 0.004 } + { taxonomy: { category: 'electrical', tags: { material: ['metal', 'plastic'], place: ['kitchen'], setting: ['modern'] }, keywords: ['appliance', 'cooking'] } },

  // A kerosene pressure stove, 150 mm across and 170 mm tall: a squat round steel fuel tank with a filler
  // cap and a hand pump on its side, a brass riser to a burner head, and four pot supports on uprights
  // clipped to the tank's shoulder.
  h.compound('oil_cooker', 1.2, [
    turned('tank', 'tank', 'y', [[0, 0], [0, 0.058], [0.04, 0.06], [0.06, 0.05], [0.07, 0.02], [0.072, 0]]),
    cylinder('cap', 'cap', 'y', 0.01, 0.06, 0.072, [0.02, -0.035]),
    h.cylinder('pump', 'pump', 'z', 0.008, 0.05, 0.08, [0.02, 0.03]),
    h.cylinder('pump-knob', 'pump-knob', 'z', 0.012, 0.08, 0.092, [0.02, 0.03]),
    h.cylinder('valve', 'brass', 'z', 0.004, 0.045, 0.075, [-0.03, 0.05]),
    h.cylinder('valve-knob', 'pump-knob', 'z', 0.009, 0.075, 0.083, [-0.03, 0.05]),
    cylinder('riser', 'brass', 'y', 0.008, 0.07, 0.12),
    turned('burner', 'brass', 'y', [[0, 0], [0, 0.015], [0.015, 0.03], [0.022, 0.03], [0.022, 0]], [0, 0.12, 0]),
    cylinder('cap-plate', 'burner-cap', 'y', 0.018, 0.142, 0.146),
  ] + std.flattenArrays([
    local c = [1, 0, -1, 0][i];
    local s = [0, 1, 0, -1][i];
    local lo(v, a, b) = std.min(v * a, v * b) - 0.004;
    local hi(v, a, b) = std.max(v * a, v * b) + 0.004;
    [
      box('leg-%d' % i, 'support', [lo(c, 0.07, 0.07), 0.02, lo(s, 0.07, 0.07)], [hi(c, 0.07, 0.07), 0.17, hi(s, 0.07, 0.07)]),
      box('arm-%d' % i, 'support', [lo(c, 0.03, 0.074), 0.164, lo(s, 0.03, 0.074)], [hi(c, 0.03, 0.074), 0.17, hi(s, 0.03, 0.074)]),
    ]
    for i in std.range(0, 3)
  ]), {
    tank: 'steel-grey',
    cap: 'brass',
    pump: 'steel-stainless',
    'pump-knob': 'plastic-black',
    brass: 'brass',
    'burner-cap': 'iron-cast',
    support: 'steel-parkerized',
  }) + { title: 'Oil cooker' }
  + { voxelGrain: 0.004 } + { taxonomy: { category: 'household', tags: { material: ['metal'] }, keywords: ['cooking'] } },

  // A hand-cranked screw oil press, 200 mm long and 150 mm tall: a horizontal steel barrel on a clamp
  // bracket, a funnel hopper on top for seeds, a crank arm with a wooden knob at one end, a press-cake
  // nozzle at the other, an oil spout under the barrel and a small burner cup below it to warm the press.
  h.compound('manual_oil_press', 1.9, [
    box('clamp-top', 'bracket', [-0.03, 0.04, -0.03], [0.03, 0.05, 0.03]),
    box('clamp-back', 'bracket', [-0.03, -0.0, -0.03], [0.03, 0.05, -0.02]),
    box('clamp-jaw', 'bracket', [-0.03, 0, -0.03], [0.03, 0.008, 0.02]),
    h.cylinder('clamp-screw', 'screw', 'y', 0.004, 0.005, 0.04, [0.0, 0]),
    box('saddle', 'bracket', [-0.02, 0.05, -0.012], [0.02, 0.075, 0.012]),
    h.cylinder('barrel', 'barrel', 'x', 0.022, -0.07, 0.06, [0.095, 0]),
    turned('nozzle', 'barrel', 'x', [[0, 0.022], [0.02, 0.012], [0.03, 0.01], [0.03, 0]], [0.06, 0.095, 0]),
    turned('hopper', 'hopper', 'y', [[0, 0], [0, 0.012], [0.04, 0.032], [0.045, 0.032], [0.045, 0]], [-0.045, 0.11, 0]),
    h.cylinder('spout', 'barrel', 'y', 0.005, 0.058, 0.078, [0, 0.035]),
    cylinder('burner', 'burner', 'y', 0.016, 0.05, 0.065, [0, 0.06]),
    cylinder('wick', 'wick', 'y', 0.004, 0.065, 0.071, [0, 0.06]),
    h.cylinder('shaft', 'screw', 'x', 0.006, -0.09, -0.07, [0.095, 0]),
    box('crank', 'crank', [-0.1, 0.085, -0.006], [-0.09, 0.165, 0.006]),
    turned('knob', 'knob', 'x', [[0, 0], [0, 0.01], [0.035, 0.009], [0.035, 0]], [-0.135, 0.155, 0]),
  ], {
    bracket: 'steel-grey',
    screw: 'steel-stainless',
    barrel: 'steel-stainless',
    hopper: 'steel-grey',
    burner: 'brass',
    wick: 'cloth-cream',
    crank: 'steel-grey',
    knob: 'wood-birch',
  }) + { title: 'Manual oil press' }
  + { voxelGrain: 0.004 } + { taxonomy: { category: 'machinery', tags: { material: ['metal', 'wood'] } } },

  // A cast-iron pasta extruder, 100 mm across and 230 mm tall: a vertical barrel clamped to a bench by a
  // foot and thumbscrew, a shaped die plate at its mouth, and a threaded plunger driven down by a T-crank
  // through a bridge over the barrel.
  h.compound('pasta_extruder', 2, [
    h.hollowCylinder('barrel', 'iron', 'y', 0.03, 0.036, 0.04, 0.16),
    cylinder('die', 'die', 'y', 0.034, 0.034, 0.04),
    cylinder('die-mark', 'die-mark', 'y', 0.016, 0.032, 0.034),
    box('foot', 'iron', [-0.01, 0.04, -0.07], [0.01, 0.07, -0.034]),
    box('clamp', 'iron', [-0.01, 0.0, -0.07], [0.01, 0.008, -0.04]),
    box('clamp-up', 'iron', [-0.01, 0.0, -0.07], [0.01, 0.07, -0.062]),
    h.cylinder('thumbscrew', 'screw', 'y', 0.004, -0.022, 0.008, [-0.052, 0]),
    box('thumb', 'screw', [-0.012, -0.026, -0.054], [0.012, -0.02, -0.05]),
    box('post-l', 'iron', [-0.045, 0.16, -0.006], [-0.035, 0.205, 0.006]),
    box('post-r', 'iron', [0.035, 0.16, -0.006], [0.045, 0.205, 0.006]),
    box('bridge', 'iron', [-0.045, 0.205, -0.01], [0.045, 0.215, 0.01]),
    cylinder('rod', 'screw', 'y', 0.006, 0.12, 0.235),
    cylinder('plunger', 'plunger', 'y', 0.029, 0.115, 0.13),
    box('t-bar', 'iron', [-0.05, 0.228, -0.004], [0.05, 0.236, 0.004]),
    cylinder('t-knob-l', 'knob', 'y', 0.008, 0.236, 0.26, [0, -0.045]),
    cylinder('t-knob-r', 'knob', 'y', 0.008, 0.236, 0.26, [0, 0.045]),
  ], { iron: 'iron-cast', die: 'steel-grey', 'die-mark': 'paint-charcoal', screw: 'steel-stainless', plunger: 'steel-grey', knob: 'wood-walnut' }) + { title: 'Pasta extruder' }
  + { voxelGrain: 0.004 } + { taxonomy: { category: 'household', tags: { material: ['metal'], place: ['kitchen'] }, keywords: ['cooking'] } },

  // A jar of cucumbers fermenting in brine, cloth tied over the mouth.
  fermentJar('fermenting_pickles', 1.1, [
    cylinder('cuke-%d' % i, 'pickle', 'y', 0.011, 0.006, 0.09, [[-0.01, -0.024, 0.006, 0.022, 0.02, -0.02][i], [-0.022, 0, 0.022, -0.011, 0.012, 0.03][i]])
    for i in std.range(0, 5)
  ] + [
    cylinder('dill', 'dill', 'y', 0.003, 0.09, 0.11, [0.012, -0.03]),
  ], { brine: 'syrup-green', pickle: 'leaf-green', dill: 'plant-dried' }) + { title: 'Fermenting pickles' } + { taxonomy: { category: 'food', tags: { material: ['glass'] } } },

  // A soda-can alcohol stove kit, 140 mm across and 200 mm tall: a short double-walled stove cut from two
  // cans with a ring of jet holes round its top, a simmer ring with a tab handle resting on it, and the 500 ml
  // plastic fuel bottle with its cap.
  h.compound('soda_can_stove', 0.045, [
    turned('stove', 'can', 'y', [[0, 0], [0, 0.031], [0.004, 0.033], [0.034, 0.033], [0.038, 0.03], [0.038, 0]], [-0.045, 0, 0]),
    h.hollowCylinder('jets', 'jets', 'y', 0.022, 0.026, 0.038, 0.04, [0, -0.045]),
    cylinder('well', 'well', 'y', 0.012, 0.038, 0.039, [0, -0.045]),
    h.hollowCylinder('simmer', 'simmer', 'y', 0.028, 0.036, 0.04, 0.043, [0, -0.045]),
    box('tab', 'simmer', [-0.05, 0.04, 0.034], [-0.04, 0.043, 0.052]),
    turned('bottle', 'bottle', 'y', [[0, 0], [0, 0.031], [0.16, 0.031], [0.18, 0.014], [0.188, 0.012], [0.188, 0]], [0.03, 0, 0]),
    h.cylinder('label', 'label', 'y', 0.0315, 0.05, 0.11, [0, 0.03]),
    cylinder('cap', 'cap', 'y', 0.014, 0.188, 0.205, [0, 0.03]),
  ], { can: 'alu-bare', jets: 'paint-charcoal', well: 'paint-charcoal', simmer: 'alu-bare', bottle: 'plastic-clear', label: 'paper-white', cap: 'plastic-blue' }) + { title: 'Soda can stove' }
  + h.inHand('soda_can_stove', 'bottle') + { voxelGrain: 0.002 } + { taxonomy: { category: 'household', tags: { material: ['metal'] }, keywords: ['cooking', 'improvised'] } },

  // A single-burner propane stove, 230 mm wide, 180 mm deep and 110 mm tall: a green steel bowl on three
  // wire legs carrying a ported burner head and four pot supports, with a brass regulator and
  // control knob reaching out to the side where the cylinder screws in.
  h.compound('propane_cooker', 1, [
    turned('bowl', 'bowl', 'y', [[0, 0], [0, 0.04], [0.035, 0.07], [0.04, 0.07], [0.04, 0]], [0, 0.045, 0]),
    cylinder('burner', 'burner', 'y', 0.035, 0.07, 0.085),
    cylinder('burner-cap', 'cap', 'y', 0.026, 0.085, 0.09),
    h.hollowCylinder('ports', 'ports', 'y', 0.028, 0.0355, 0.08, 0.084),
    cylinder('stem', 'brass', 'y', 0.01, 0.045, 0.07),
    h.cylinder('regulator', 'brass', 'x', 0.012, 0, 0.07, [0.04, 0]),
    h.cylinder('coupler', 'brass', 'x', 0.018, 0.07, 0.1, [0.04, 0]),
    h.cylinder('knob', 'knob', 'z', 0.016, 0.012, 0.032, [0.05, 0.04]),
  ] + std.flattenArrays([
    local c = [0, 1, 0, -1][i];
    local s = [1, 0, -1, 0][i];
    [
      box('support-%d' % i, 'support', [std.min(0.045 * c, 0.085 * c) - 0.004, 0.088, std.min(0.045 * s, 0.085 * s) - 0.004], [std.max(0.045 * c, 0.085 * c) + 0.004, 0.098, std.max(0.045 * s, 0.085 * s) + 0.004]),
    ]
    for i in std.range(0, 3)
  ]) + [
    box('leg-%d' % i, 'support', [0.07 * std.cos(i * 2 * std.pi / 3 + 0.5) - 0.004, 0, 0.07 * std.sin(i * 2 * std.pi / 3 + 0.5) - 0.004], [0.07 * std.cos(i * 2 * std.pi / 3 + 0.5) + 0.004, 0.06, 0.07 * std.sin(i * 2 * std.pi / 3 + 0.5) + 0.004])
    for i in std.range(0, 2)
  ], {
    bowl: 'paint-green',
    burner: 'steel-stainless',
    cap: 'iron-cast',
    ports: 'paint-charcoal',
    brass: 'brass',
    knob: 'plastic-black',
    support: 'steel-parkerized',
  }) + { title: 'Propane cooker' }
  + { voxelGrain: 0.004 } + { taxonomy: { category: 'household', tags: { material: ['metal'] }, keywords: ['camping', 'cooking'] } },

  // A hand quern, 300 mm across and 230 mm tall to the top of its handle: a thick lower millstone with a
  // spout lip where the flour spills, a thinner runner stone on top with a dark feed hole in its centre
  // and an upright oak handle set near its edge.
  h.compound('rock_quern', 25, [
    turned('bed', 'stone', 'y', [[0, 0], [0, 0.145], [0.01, 0.15], [0.09, 0.15], [0.1, 0.14], [0.1, 0]]),
    box('lip', 'stone', [-0.03, 0.06, 0.13], [0.03, 0.09, 0.17]),
    box('groove', 'flour', [-0.012, 0.088, 0.13], [0.012, 0.0905, 0.17]),
    turned('runner', 'runner', 'y', [[0, 0.025], [0, 0.14], [0.055, 0.14], [0.06, 0.13], [0.06, 0.025], [0, 0.025]], [0, 0.1, 0]),
    cylinder('eye', 'eye', 'y', 0.025, 0.1, 0.161),
    h.hollowCylinder('flour', 'flour', 'y', 0.14, 0.15, 0.1, 0.1015),
    cylinder('peg', 'handle', 'y', 0.016, 0.16, 0.23, [0, 0.1]),
    cylinder('peg-cap', 'handle', 'y', 0.019, 0.22, 0.235, [0, 0.1]),
  ], { stone: 'stone-grey', runner: 'stone-whet', eye: 'paint-charcoal', flour: 'chalk-white', handle: 'wood-oak' }) + { title: 'Rock quern' }
  + { voxelGrain: 0.006 } + { taxonomy: { category: 'household', tags: { material: ['stone', 'wood'], setting: ['ancient'] } } },

  // A jar of shredded cabbage fermenting in its own brine under a stone weight, cloth tied over the mouth.
  fermentJar('fermenting_sauerkraut', 1.5, [
    cylinder('kraut', 'kraut', 'y', 0.045, 0.004, 0.085),
    cylinder('weight', 'weight', 'y', 0.03, 0.085, 0.098),
  ], { brine: 'jelly-pale', kraut: 'straw-pale', weight: 'stone-grey' }) + { title: 'Fermenting sauerkraut' } + { taxonomy: { category: 'food', tags: { material: ['glass'] } } },
]
