local frame = import 'frame.libsonnet';
local k = import 'kit.libsonnet';
local m = import 'machine-kit.libsonnet';
local s = import 'road_roller.spec.libsonnet';
local densities = import 'densities.libsonnet';
local radiators = import 'radiators.libsonnet';
local box = k.box;
local prism = k.prism;
local bothSides = k.bothSides;
local grain = k.grain;
// The engine hood is sheet-metal panels round an open bay, so the engine and radiator stand inside it rather than in a solid block.
local hood = {
  skin: 0.03,
  half: 0.62,
  front: -0.68,
  rear: -2.02,
  profile: [[$.rear, 1.28], [$.front, 1.28], [$.front, s.hoodTop], [-1.84, s.hoodTop], [$.rear, s.hoodTop - 0.16]],
  // Pressed steel sheet 2 mm thick (an estimate), so the hood weighs what it draws.
  steel: { kgPerM2: 0.002 * densities.steel },
};
// The fan behind the radiator draws air in through the hood's front wall and blows it back over the engine and out
// through its rear wall, so the front wall is slotted across the radiator's face and the rear wall through the same
// window, as high as it reaches. Slats and slots are each one voxel tall, the least pitch the vehicle grain keeps
// apart, and the window's edges lie on the lattice, so every slot exports open.
local radiator = radiators[s.radiator.part];
local window = {
  half: std.ceil(radiator.width / 2 / grain) * grain,
  foot: std.floor(s.radiator.foot / grain) * grain,
  // Enough slats to reach the radiator's top, or as many as a wall `top` high holds with a slot under its rim.
  slats(top):
    local cover = std.ceil(((s.radiator.foot + radiator.height - self.foot) / grain - 1) / 2);
    std.min(cover, std.floor(((top - self.foot) / grain - 1) / 2)),
};
// A wall from x[0] to x[1] and y[0] to y[1], across the hood, slotted through `window`.
local slotted(id, x, y) =
  local slats = window.slats(y[1]);
  local top = window.foot + (2 * slats + 1) * grain;
  assert slats >= 1 : 'the hood\'s ' + id + ' wall is too low to hold a slat';
  assert window.foot > y[0] : 'the hood\'s ' + id + ' window starts at or below the wall\'s foot';
  assert top < y[1] : 'the hood\'s ' + id + ' window leaves no rim under the wall\'s top';
  assert window.half < hood.half - hood.skin : 'the hood\'s ' + id + ' window is wider than the walls between its sides';
  [
    box(id + '_foot', 'paint', [x[0], y[0], -hood.half], [x[1], window.foot, hood.half]),
    box(id + '_head', 'paint', [x[0], top, -hood.half], [x[1], y[1], hood.half]),
  ] + bothSides([
    box(id + '_cheek', 'paint', [x[0], window.foot, window.half], [x[1], top, hood.half]),
  ]) + [
    local y0 = window.foot + (2 * i + 1) * grain;
    box(id + '_slat_' + i, 'paint', [x[0], y0, -window.half], [x[1], y0 + grain, window.half])
    for i in std.range(0, slats - 1)
  ];
local hoodPieces = [
  prism('side_near', 'paint', hood.profile, [hood.half - hood.skin, hood.half]),
  prism('side_far', 'paint', hood.profile, [-hood.half, -hood.half + hood.skin]),
  box('top', 'paint', [-1.84, s.hoodTop - hood.skin, -hood.half], [hood.front, s.hoodTop, hood.half]),
  prism('slope', 'paint', [[hood.rear, s.hoodTop - 0.16 - hood.skin], [-1.84, s.hoodTop - hood.skin], [-1.84, s.hoodTop], [hood.rear, s.hoodTop - 0.16]], [-hood.half, hood.half]),
] + slotted('rear', [hood.rear, hood.rear + hood.skin], [1.28, s.hoodTop - 0.16])
  + slotted('front', [hood.front - hood.skin, hood.front], [1.28, s.hoodTop])
  + bothSides([
    box('vent_a', 'dark', [-1.7, 1.4, hood.half], [-0.9, 1.44, hood.half + 0.01]),
    box('vent_b', 'dark', [-1.7, 1.5, hood.half], [-0.9, 1.54, hood.half + 0.01]),
  ]);
local yoke(id, x, back) = k.compound(id, 240, [
  box('head', 'paint', [x - 0.42, 1.18, -s.drumHalf - 0.08], [x + 0.42, 1.28, s.drumHalf + 0.08]),
  box('neck', 'paint', [back - 0.02, 0.88, -0.28], [x - 0.3 * std.sign(x), 1.2, 0.28]),
  box('scraper', 'dark', [x + std.sign(x) * 0.63 - 0.03, 0.74, -s.drumHalf + 0.03], [x + std.sign(x) * 0.63 + 0.03, 1.3, s.drumHalf - 0.03]),
] + bothSides([
  prism('cheek', 'paint', [[x - 0.13, s.drumRadius - 0.12], [x + 0.13, s.drumRadius - 0.12], [x + 0.4, 1.2], [x - 0.4, 1.2]], [s.drumHalf + 0.02, s.drumHalf + 0.08]),
  m.axleDisc('bearing', 'dark', x, s.drumRadius, 0.14, [s.drumHalf + 0.02, s.drumHalf + 0.14], 12),
]), { paint: s.paint, dark: 'paint-charcoal' });
frame.vehicleRows({ tags: { 'vehicle-body': ['plant'] } }, [
  k.compound('road_roller_drum', 1500, [
    m.axleDisc('roll', 'steel', 0, 0, s.drumRadius, [-s.drumHalf, s.drumHalf], 32),
  ] + bothSides([
    m.axleDisc('end_plate', 'dark', 0, 0, s.drumRadius - 0.07, [s.drumHalf - 0.02, s.drumHalf + 0.03], 24),
    m.axleDisc('hub', 'dark', 0, 0, 0.14, [s.drumHalf - 0.02, s.drumHalf + 0.07], 12),
  ]), { steel: 'steel-grey', dark: 'paint-charcoal' }, { hub: ['roll', [0.5, 0.5, 0.5]] }) + { title: 'Road roller drum' },
  yoke('road_roller_front_yoke', s.frontAxle, 0.6) + { title: 'Road roller front yoke' },
  yoke('road_roller_rear_yoke', s.rearAxle, -1.08) + { title: 'Road roller rear yoke' },
  k.compound('road_roller_platform', s.shellMass, [
    box('spine', 'dark', [-1.1, 0.76, -0.36], [0.72, s.deck - 0.03, 0.36]),
    box('floor', 'mat', [-0.68, s.deck - 0.03, -s.side - 0.1], [0.68, s.deck, s.side + 0.1]),
    box('floor_frame', 'dark', [-0.68, s.deck - 0.1, -s.side - 0.1], [0.68, s.deck - 0.03, s.side + 0.1]),
    box('console', 'paint', [0.42, s.deck, -0.3], [0.68, 1.5, 0.3]),
    box('console_top', 'dark', [0.38, 1.5, -0.34], [0.7, 1.56, 0.34]),
    box('seat_pedestal', 'dark', [-0.26, s.deck, -0.2], [0.14, s.deck + 0.26, 0.2]),
  ] + bothSides([
    box('guard_rail', 'dark', [-0.68, 1.56, s.side + 0.06], [-0.2, 1.6, s.side + 0.1]),
    box('guard_post_front', 'dark', [-0.24, s.deck, s.side + 0.06], [-0.2, 1.6, s.side + 0.1]),
    box('guard_post_rear', 'dark', [-0.68, s.deck, s.side + 0.06], [-0.64, 1.6, s.side + 0.1]),
  ]), { dark: 'paint-charcoal', mat: 'rubber-black', paint: s.paint }) + { title: 'Road roller platform' },
  // The side vents are louvre strips fixed over the side sheet, of the same steel.
  k.compound('road_roller_engine_hood', k.weigh(hoodPieces, { paint: hood.steel, dark: hood.steel }), hoodPieces,
             { paint: s.paint, dark: 'paint-charcoal' }) + { title: 'Road roller engine hood' },
  k.compound('road_roller_water_tank', 90, [
    prism('tank', 'paint', [[0.68, 1.28], [2.0, 1.28], [2.0, 1.5], [1.86, 1.62], [0.68, 1.62]], [-0.62, 0.62]),
    k.turned('filler', 'dark', 'y', k.disc(0.09, 1.62, 1.68), [1.3, 0, 0]) + { sides: 12 },
  ], { paint: s.paint, dark: 'paint-charcoal' }) + { title: 'Road roller water tank' },
  k.compound('road_roller_canopy', 85, [
    box('roof', 'paint', [-0.92, s.canopy - 0.06, -0.78], [0.92, s.canopy, 0.78]),
    box('roof_rim', 'dark', [-0.86, s.canopy - 0.1, -0.72], [0.86, s.canopy - 0.06, 0.72]),
  ] + bothSides([
    box('post_rear', 'dark', [-0.72, s.hoodTop - 0.04, 0.5], [-0.66, s.canopy - 0.06, 0.56]),
    box('post_front', 'dark', [0.62, s.deck, 0.5], [0.68, s.canopy - 0.06, 0.56]),
  ]), { paint: s.paint, dark: 'paint-charcoal' }) + { title: 'Road roller canopy' },
  m.step('road_roller_step', 10, [-0.12, 0.5], 0.56, [s.side + 0.1, s.side + 0.28]) + { title: 'Road roller step' },
  k.compound('road_roller_step_hanger', 6, [
    box('hanger_a', 'dark', [-0.12, 0.5, s.side + 0.1], [-0.06, s.deck - 0.03, s.side + 0.14]),
    box('hanger_b', 'dark', [0.44, 0.5, s.side + 0.1], [0.5, s.deck - 0.03, s.side + 0.14]),
  ], { dark: 'paint-charcoal' }) + { title: 'Road roller step hanger' },
  k.compound('road_roller_exhaust', 8, [
    k.turned('pipe', 'steel', 'y', k.disc(0.04, 0, 0.5)) + { sides: 12 },
    box('rain_cap', 'steel', [-0.06, 0.5, -0.05], [0.06, 0.53, 0.05]),
  ], { steel: 'steel-spall-black' }) + { title: 'Road roller exhaust' },
])
