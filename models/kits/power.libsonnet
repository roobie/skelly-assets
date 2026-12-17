// The power armour set: the trooper's fitted worn shells remade as powered exo-armour. Hard angular gunmetal panels over
// dark graphite, with teal energy-shield light: a chest core, light lines on the arms, thighs and shins, a visor slit, and
// a power pack with glowing windows on the back. Hydraulic pistons run along the thighs, shins and forearms; the
// shoulder plates are slanted slabs, not domes. Worn shells only. Slot `glow` is the set's own light: the game lights
// the material (a game's glow colour, arpg1: data/art.gd POWER_GLOW).
local armour = import 'models/armour.libsonnet';
local fit = import 'packages/thing-authoring-tool/worn-fit.libsonnet';
local h = import 'packages/thing-authoring-tool/compound.libsonnet';
local bust = import 'models/measures/bust.libsonnet';
local arm = import 'models/measures/arm.libsonnet';
local leg = import 'models/measures/leg.libsonnet';
local oct = fit.oct;
local g = fit.layers.cloak;

// Graphite panels, gunmetal fittings and pistons, black straps, teal light (`insignia` is the light of the trooper frames).
local livery = { plate: 'steel-gunmetal', trim: 'paint-graphite', strap: 'rubber-offblack', rivet: 'paint-graphite', insignia: 'cell-glow-teal', glow: 'cell-glow-teal' };
// The gauntlet's palm and fingers are a stretch under-glove, so the hand stays free to grip inside the plate and cuff.
local gauntlet = livery + { hand: 'lycra-black' };
local bootFinish = { upper: 'steel-gunmetal', toe: 'paint-graphite', sole: 'rubber-tread', collar: 'cell-glow-teal', laces: 'rubber-offblack' };

local remake(row, drop, add, grain=0.004) =
  local pieces = std.parseJson(row.parts[0].params.pieces);
  fit.refit(row, [p for p in pieces if !drop(p.id)] + add, grain);
local starts(prefixes) = function(id) std.length([1 for p in prefixes if std.startsWith(id, p)]) > 0;
local find(row, id) = [p for p in std.parseJson(row.parts[0].params.pieces) if p.id == id][0];
local round(piece) = piece + { sides: 12 };
// A piston along y from y0 to y1 at (x, z): a thin dark rod with a thicker gunmetal sleeve over its lower half.
local piston(id, x, z, y0, y1) = [
  round(h.cylinder(id + '-rod', 'strap', 'y', 0.009, y0, y1, [x, z])),
  round(h.cylinder(id + '-sleeve', 'trim', 'y', 0.016, y0, (y0 + y1) / 2 + 0.01, [x, z])),
];

// Body: a tapering angular chest with a glowing core in a frame, light strips, a pack with glowing windows on the back.
local waistTop = bust.pelvisHeight + bust.waistHeight;
local ribTop = waistTop + bust.ribHeight;
local chestTop = ribTop + bust.chestHeight;
local beltY = waistTop - 0.1;
local lowD = bust.pelvisDepth + 2 * g;
local chestD = bust.chestDepth + 2 * g + 0.03;
local front = chestD / 2 + 0.012, back = -chestD / 2;
// The breast, its light strips and the pack's vents keep their places from the chest's side.
local chestSide = bust.chestWidth / 2;
// The chest and its breast plate are cut to the shoulders' slope under the trooper's deltoid caps, which this set
// keeps.
local shoulderRise = fit.trooperChestRise;
// The chest lies over the girdle, so its share past the neck's foot rides the clavicles.
local girdle = fit.girdleShares('armor_power', [
  oct('chest', 'plate', ribTop - 0.03, chestTop + shoulderRise, bust.chestWidth + 0.03, chestD, bust.chestBackCut) + { clip: fit.trapezius(shoulderRise) },
]);
local bodyAdd = girdle.trunk + [
  // Angular breast plate: a wedge that juts forward at the bottom of the chest.
  h.prism('breast', 'plate', 'x', [[ribTop - 0.03, front - 0.01], [ribTop - 0.03, front + 0.04], [chestTop - 0.045, front + 0.012], [chestTop - 0.02, front - 0.01]], -(chestSide - 0.01), chestSide - 0.01)
  + { clip: fit.trapezius(shoulderRise) },
  h.prism('breast-lower', 'trim', 'x', [[ribTop - 0.07, front - 0.01], [ribTop - 0.07, front + 0.03], [ribTop - 0.025, front + 0.045], [ribTop - 0.03, front - 0.01]], -0.12, 0.12),
  // The core: a dark frame round a glowing diamond.
  h.prism('core-frame', 'trim', 'z', [[0, ribTop + 0.0], [0.07, ribTop + 0.065], [0, ribTop + 0.13], [-0.07, ribTop + 0.065]], front + 0.03, front + 0.05),
  h.prism('core', 'glow', 'z', [[0, ribTop + 0.025], [0.045, ribTop + 0.065], [0, ribTop + 0.105], [-0.045, ribTop + 0.065]], front + 0.05, front + 0.062),
  h.box('breast-line-l', 'glow', [-(chestSide - 0.035), ribTop + 0.0, front + 0.036], [-(chestSide - 0.05), chestTop - 0.05, front + 0.046]),
  h.box('breast-line-r', 'glow', [chestSide - 0.05, ribTop + 0.0, front + 0.036], [chestSide - 0.035, chestTop - 0.05, front + 0.046]),
  h.box('belt-line', 'glow', [-0.15, beltY + 0.03, lowD / 2 + 0.014], [0.15, beltY + 0.042, lowD / 2 + 0.022]),
  oct('belt', 'strap', beltY, beltY + 0.07, bust.pelvisWidth + 2 * g + 0.03, lowD + 0.03, 0.05),
  h.box('buckle', 'trim', [-0.05, beltY + 0.005, lowD / 2 + 0.012], [0.05, beltY + 0.065, lowD / 2 + 0.03]),
  // Pack: angular side vents, two glowing windows and exhaust vanes up past the shoulders.
  h.box('pack-vent-l', 'trim', [-(chestSide - 0.05), ribTop + 0.0, back - 0.09], [-(chestSide - 0.07), chestTop - 0.02, back + 0.0]),
  h.box('pack-vent-r', 'trim', [chestSide - 0.07, ribTop + 0.0, back - 0.09], [chestSide - 0.05, chestTop - 0.02, back + 0.0]),
] + [
  h.box('pack-cell-%d' % i, 'glow', [-0.09 + i * 0.1, ribTop + 0.02, back - 0.121], [-0.02 + i * 0.1, chestTop - 0.04, back - 0.109])
  for i in [0, 1]
] + [
  h.prism('vane-%d' % i, 'trim', 'z', [[[-0.11, 0.07][i], chestTop - 0.02], [[-0.07, 0.11][i], chestTop - 0.02], [[-0.095, 0.095][i], chestTop + 0.11], [[-0.11, 0.08][i], chestTop + 0.1]], back - 0.07, back - 0.045)
  for i in [0, 1]
];

// Upper arm: a slanted slab pauldron with a glowing edge, a step plate under it, a rerebrace with a light line.
local uw = arm.upperWidth + 2 * g, ud = arm.upperDepth + 2 * g;
local upperAdd = [
  h.prism('pauldron', 'plate', 'z', [[-0.19, -0.11], [-0.17, -0.03], [-0.11, 0.07], [0.11, 0.07], [0.17, -0.03], [0.19, -0.11]], -0.12, 0.12),
  h.prism('pauldron-top', 'trim', 'z', [[-0.08, 0.07], [-0.05, 0.11], [0.05, 0.11], [0.08, 0.07]], -0.095, 0.095),
  h.box('pauldron-edge', 'glow', [-0.16, -0.065, 0.12], [0.16, -0.05, 0.13]),
  h.prism('pauldron-lame', 'plate', 'z', [[-0.18, -0.115], [0.18, -0.115], [0.15, -0.16], [-0.15, -0.16]], -0.105, 0.105),
  oct('rerebrace', 'plate', -arm.upperLength - arm.seamOverlap, -0.16, uw + 0.04, ud + 0.04, 0.025),
  h.box('rerebrace-line', 'glow', [-0.012, -arm.upperLength + 0.03, (ud + 0.04) / 2], [0.012, -0.19, (ud + 0.04) / 2 + 0.008]),
];

// Forearm: an angular elbow, a vambrace with light lines and a piston along its back.
local fw = arm.foreWidth + 2 * g, fd = arm.upperDepth + 2 * g;
local foreAdd = [
  oct('couter', 'plate', -0.05, 0.055, fw + 0.05, fd + 0.05, 0.04),
  h.prism('couter-spike', 'trim', 'z', [[-0.03, 0.0], [0.03, 0.0], [0.0, -0.05]], -(fd + 0.05) / 2 - 0.025, -(fd + 0.05) / 2),
  oct('vambrace', 'plate', -arm.foreLength + 0.012, -0.06, fw + 0.04, fd + 0.03, 0.03),
  h.box('vambrace-line-f', 'glow', [-0.012, -arm.foreLength + 0.05, (fd + 0.03) / 2], [0.012, -0.11, (fd + 0.03) / 2 + 0.008]),
  h.box('vambrace-line-b', 'glow', [-0.012, -arm.foreLength + 0.05, -(fd + 0.03) / 2 - 0.008], [0.012, -0.11, -(fd + 0.03) / 2]),
  oct('vambrace-cuff', 'trim', -arm.foreLength + 0.012, -arm.foreLength + 0.04, fw + 0.05, fd + 0.04, 0.03),
] + piston('fore-piston', 0, -(fd + 0.03) / 2 - 0.02, -arm.foreLength + 0.06, -0.07);

// Gauntlet: a ribbed cuff (from `hands`) and a gunmetal plate over the back of the hand with a glowing bar.
local palmX = arm.palmThickness / 2 + fit.layers.normal, palmZ = arm.palmWidth / 2 + fit.layers.normal;
local palmAdd = [
  h.box('back-plate', 'plate', [-palmX - 0.026, -arm.palmLength + 0.005, -palmZ - 0.01], [-palmX, -0.012, palmZ + 0.01]),
  h.box('back-line', 'glow', [-palmX - 0.032, -arm.palmLength + 0.02, -0.012], [-palmX - 0.026, -0.03, 0.012]),
  h.box('knuckle-bar', 'trim', [-palmX - 0.036, -arm.palmLength - 0.008, -palmZ - 0.012], [-palmX - 0.018, -arm.palmLength + 0.016, palmZ + 0.012]),
];

// Thigh: a faceted cuisse with a glowing line down the front and hydraulic pistons at the sides. The hand hangs beside
// the thigh's outer side at rest, its fingertips reaching down the thigh, so the plates stop short of it there and the
// outer piston runs only below the fingertips.
local tw = leg.thighWidth + 2 * g, td = leg.thighDepth + 2 * g;
local belowFingertips = fit.fingertips - 0.02;
local thighAdd = fit.onThigh([
  fit.besideHand('cuisse', 'plate', -leg.thighLength + 0.02, fit.crotch - 0.02, tw + 0.03, td + 0.04, leg.thighChamfer / 2 + 0.02),
  h.prism('cuisse-ridge', 'trim', 'y', [[(td + 0.04) / 2 - 0.002, -0.03], [(td + 0.04) / 2 + 0.03, 0], [(td + 0.04) / 2 - 0.002, 0.03]], -leg.thighLength + 0.06, fit.crotch - 0.05),
  h.box('cuisse-line', 'glow', [-0.008, -leg.thighLength + 0.09, (td + 0.04) / 2 + 0.028], [0.008, fit.crotch - 0.08, (td + 0.04) / 2 + 0.034]),
  fit.besideHand('cuisse-hip', 'trim', fit.crotch - 0.055, fit.crotch - 0.02, tw + 0.045, td + 0.05, leg.thighChamfer / 2 + 0.02),
] + piston('thigh-piston-l', -tw / 2 - 0.022, 0.02, -leg.thighLength + 0.03, belowFingertips)
  + piston('thigh-piston-r', tw / 2 + 0.022, 0.02, -leg.thighLength + 0.03, fit.crotch - 0.07));

// Shin: an angular knee guard, a greave with a front blade, a light line and a piston behind the calf.
local shinLength = leg.length - leg.thighLength - leg.shoeHeight;
local sw = leg.shinWidth + 2 * g, sd = leg.shinDepth + 2 * g;
local kneeD = sd + 0.05;
local shinAdd = fit.onShin([
  oct('knee', 'plate', -0.075, 0.07, sw + 0.05, kneeD, 0.03),
  h.prism('knee-guard', 'trim', 'x', [[-0.075, kneeD / 2 - 0.004], [0.0, kneeD / 2 + 0.05], [0.075, kneeD / 2 - 0.004]], -0.06, 0.06),
  oct('greave', 'plate', -shinLength - leg.ankleOverlap, -0.07, sw + 0.04, sd + 0.04, leg.shinChamfer / 2 + 0.02),
  h.prism('greave-ridge', 'trim', 'y', [[(sd + 0.04) / 2 - 0.002, -0.025], [(sd + 0.04) / 2 + 0.025, 0], [(sd + 0.04) / 2 - 0.002, 0.025]], -shinLength + 0.03, -0.11),
  h.box('greave-line', 'glow', [-0.008, -shinLength + 0.07, (sd + 0.04) / 2 + 0.022], [0.008, -0.12, (sd + 0.04) / 2 + 0.028]),
  oct('greave-rim', 'glow', -shinLength - leg.ankleOverlap, -shinLength + 0.01, sw + 0.05, sd + 0.05, leg.shinChamfer / 2 + 0.02),
] + piston('shin-piston', 0, -(sd + 0.04) / 2 - 0.02, -shinLength + 0.03, -0.09));

// The helm: an angular shell sloping in to a swept crown chamfered along its sides, a skirt flared out over the nape, a
// glowing visor slit under a peaked brow, vents, light strips on the cheeks and a rear fin. Worn, the visor slit lies
// over the eyes and the helm is drawn as little bigger than authored as holds the head there (`fit.headStretch`), the
// shell stopping short of the hair's top, which the crown closes over, and each fitting standing on the face of the
// shell or the edge of the slit it meets, as the trooper's do (models/kits/trooper.libsonnet).
local slit = [0.155, 0.185];
local grain = 0.004;
// The shell's bounds as found.
local shellMin = [-0.125, 0.011, -0.147], shellMax = [0.125, 0.264, 0.147];
// The helm drawn at stretch f: the solids that hold the head, and its pieces.
local drawn(f) =
  local y = f.y, r = f.r, sight = f.band(slit);
  local side = r(shellMax[0]), front = r(shellMax[2]), back = r(shellMin[2]);
  local foot = y(shellMin[1]), top = y(shellMax[1]);
  local skirt = h.taperedBlock('skirt', 'trim', [-(side + 0.01), foot - 0.03, back - 0.025],
                               [side + 0.01, foot + 0.005, front + 0.01], 0.04, [0.01, 0.01, 0.025], 0);
  local shell = h.taperedBlock('shell', 'plate', [-side, foot, back], [side, top, front], 0.03, [0.015, 0.008, 0.015],
                               0);
  // The crown carries on the shell's own faces, so it reads as one moulding with it: the shell's sloped sides and cut
  // corners, and its 45-degree cuts in from the top's outline at the sides and front. Its back rises sheer from the
  // shell's to carry the fin, so the shell's back chamfers (the 45-degree planes facing -z) stay off it.
  local backChamfer(plane) = plane.normal[1] == 1 && plane.normal[2] < 0;
  local crown = h.prism('crown', 'plate', 'x', [
    [top, back],
    [top, front],
    [top + 0.04, r(0.07)],
    [top + 0.06, r(-0.06)],
    [top + 0.04, back],
  ], -(side - 0.01), side - 0.01) + { clip: [plane for plane in shell.clip if !backChamfer(plane)] };
  {
    holding: [skirt, shell, crown],
    pieces: [
      skirt,
      shell,
      crown,
      h.prism('brow', 'trim', 'x', [
        [sight[1] + 0.005, front - 0.02],
        [sight[1] + 0.04, front - 0.04],
        [sight[1] + 0.05, front + 0.03],
        [sight[1] + 0.015, front + 0.03],
      ], -r(0.075), r(0.075)),
      h.box('visor', 'glow', [-r(0.08), sight[0], front - 0.005], [r(0.08), sight[1], front + 0.01]),
      h.prism('jaw', 'plate', 'x', [
        [foot + 0.005, front - 0.02],
        [sight[0] - 0.005, front - 0.01],
        [sight[0] - 0.005, front + 0.035],
        [foot + 0.02, front + 0.03],
      ], -r(0.075), r(0.075)),
      h.prism('fin', 'trim', 'x',
              [[top + 0.03, back + 0.02], [top + 0.09, back + 0.04], [top + 0.12, back], [top + 0.02, back]],
              -0.012, 0.012),
    ] + [
      h.box('vent-%d' % i, 'strap', [-r(0.04), foot + 0.04 + i * 0.022, front + 0.03],
            [r(0.04), foot + 0.051 + i * 0.022, front + 0.04])
      for i in [0, 1, 2]
    ] + [
      h.box('cheek-%d' % i, 'trim', [[-(side + 0.015), side - 0.015][i], foot + 0.03, r(-0.06)],
            [[-(side - 0.015), side + 0.015][i], y(0.2), r(0.12)])
      for i in [0, 1]
    ] + [
      local band = f.band([0.1, 0.16]);
      h.box('cheek-light-%d' % i, 'glow', [[-(side + 0.021), side + 0.015][i], band[0], 0.0],
            [[-(side + 0.015), side + 0.021][i], band[1], r(0.1)])
      for i in [0, 1]
    ],
  };
local f = fit.headStretch(fit.sight(slit), function(f) fit.solidsPlan(drawn(f).holding),
                          [shellMin[1] - 0.03, shellMax[1] + 0.06], grain);

local body = fit.trooper('armor_power', livery, title='Power body armour');
local legs = fit.trooperLegs('legguard_power', livery, title='Power leg guards');
local gloves = fit.hands('gloves_power', gauntlet, {
  layer: 'normal', cuff: 0.13, flare: 0.05, hem: 0.018, backRidges: 0,
  slots: { hand: 'hand', cuff: 'plate', hem: 'insignia', ridge: 'rivet' },
}, 'Power gauntlets');
local boots = fit.feet('boots_power', bootFinish,
                       { room: 0.06, w: 0.135, s: 0.04, toe: 0.115, instep: 0.05, top: 0.185, laces: 0 }, { covers: ['foot'] }, title='Power boots');
local shaftGuard(row) =
  local shaft = find(row, 'shaft');
  fit.onShin([h.prism('shaft-guard', 'toe', 'z', [[-0.07, shaft.start + 0.015], [0.07, shaft.start + 0.015], [0.08, shaft.end - 0.01], [-0.08, shaft.end - 0.01]], 0.065, 0.085)])[0];

local forArmour = {
  body: function(r) remake(r, starts(['chest', 'slab', 'chevron', 'rivet', 'belt', 'buckle', 'stack', 'pouch']), bodyAdd),
  clavicle: function(r) remake(r, starts(['chest']), girdle.clavicle),
  upper: function(r) remake(r, starts(['pauldron', 'comb', 'rerebrace']), upperAdd, 0.004),
  fore: function(r) remake(r, starts(['couter', 'vambrace']), foreAdd),
  palm: function(r) remake(r, starts([]), palmAdd),
  thigh: function(r) remake(r, starts(['cuisse', 'strap']), thighAdd),
  shin: function(r) remake(r, starts(['knee', 'greave']), shinAdd),
  shaft: function(r) remake(r, starts([]), [shaftGuard(r)]),
};
// Each item's rows, in item order.
local worn = { armor_power: body, legguard_power: legs, gloves_power: gloves, boots_power: boots };
local powered(r) = local seg = std.split(r.id, '_worn_')[1]; if std.objectHas(forArmour, seg) then forArmour[seg](r) else r;
local items = { [k]: armour.of('sci-fi', [powered(r) for r in worn[k].rows]) for k in std.objectFields(worn) } + {
  local finish = livery + { lens: 'cell-glow-teal', grille: 'rubber-black' },
  helmet_power: armour.of('sci-fi', [h.compound('helmet_power', 3.0, drawn(f).pieces, finish) + {
    title: 'Power helmet',
    voxelGrain: grain,
    anchors: f.anchorAt('helmet_power'),
  }]),
};
[(import 'packages/thing-authoring-tool/paintable.libsonnet').compound(row, ['plate', 'trim', 'insignia'])
 for row in std.flattenArrays(std.objectValues(items))]
