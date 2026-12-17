// The heavy blue armour set: the trooper's fitted worn shells in a cobalt livery, with over-the-top pieces added per
// slot: huge round pauldrons, a broad chest plate over a dark belt, bulky cuisses, greaves and vambraces, oversized
// gauntlets and a chunky helm. Worn shells only (no ground models).
local armour = import 'models/armour.libsonnet';
local fit = import 'packages/thing-authoring-tool/worn-fit.libsonnet';
local h = import 'packages/thing-authoring-tool/compound.libsonnet';
local bust = import 'models/measures/bust.libsonnet';
local arm = import 'models/measures/arm.libsonnet';
local leg = import 'models/measures/leg.libsonnet';
local oct = fit.oct;
local g = fit.layers.cloak;

// Cobalt paint over navy fittings and belt, pale blue edging and dark gunmetal rivets.
local livery = { plate: 'paint-armour-blue', trim: 'paint-armour-navy', strap: 'paint-armour-navy', rivet: 'steel-parkerized', insignia: 'paint-armour-sky' };
// The gauntlet's palm and fingers are a black leather glove under its cuff and plate, as the trooper's are.
local gauntlet = livery + { hand: 'leather-black' };
local bootFinish = { upper: 'paint-armour-navy', toe: 'paint-armour-blue', sole: 'rubber-tread', collar: 'paint-armour-sky', laces: 'webbing-olive-dark' };

// A fitted row with its pieces filtered and added to: drops the pieces `drop` names, appends `add`.
local remake(row, drop, add, grain=0.004) =
  local pieces = std.parseJson(row.parts[0].params.pieces);
  fit.refit(row, [p for p in pieces if !drop(p.id)] + add, grain);
local starts(prefixes) = function(id) std.length([1 for p in prefixes if std.startsWith(id, p)]) > 0;
local round(piece) = piece + { sides: 16 };
local find(row, id) = [p for p in std.parseJson(row.parts[0].params.pieces) if p.id == id][0];

// Body: a wide chest plate with a small panel, over wide navy belt and buckle. Heights from the bust measures.
local waistTop = bust.pelvisHeight + bust.waistHeight;
local ribTop = waistTop + bust.ribHeight;
local chestTop = ribTop + bust.chestHeight;
local beltY = waistTop - 0.1;
local lowW = bust.pelvisWidth + 2 * g, lowD = bust.pelvisDepth + 2 * g;
// The plate stands wide and deep off the chest, and its slab and rivets keep their places on it from the chest's side.
local chestDepth = bust.chestDepth + 0.09;
local chestSide = bust.chestWidth / 2;
// The chest plate and its front slab are cut to the shoulders' slope under the trooper's deltoid caps, which this set
// keeps.
local shoulderRise = fit.trooperChestRise;
// The chest lies over the girdle, so its share past the neck's foot rides the clavicles.
local girdle = fit.girdleShares('armor_heavy', [
  oct('chest', 'plate', ribTop - 0.04, chestTop + shoulderRise, bust.chestWidth + 0.1, chestDepth, 0.1) + { clip: fit.trapezius(shoulderRise) },
]);
local bodyAdd = girdle.trunk + [
  h.prism('slab', 'plate', 'z', [[-(chestSide + 0.01), ribTop - 0.03], [chestSide + 0.01, ribTop - 0.03], [chestSide + 0.04, chestTop - 0.02], [-(chestSide + 0.04), chestTop - 0.02]],
          chestDepth / 2 - 0.006, chestDepth / 2 + 0.03) + { clip: fit.trapezius(shoulderRise) },
  h.box('panel-frame', 'trim', [-0.065, ribTop + 0.025, chestDepth / 2 + 0.03], [0.065, ribTop + 0.105, chestDepth / 2 + 0.036]),
  h.box('panel', 'insignia', [-0.045, ribTop + 0.04, chestDepth / 2 + 0.036], [0.045, ribTop + 0.09, chestDepth / 2 + 0.042]),
  oct('belt', 'strap', beltY, beltY + 0.085, lowW + 0.06, lowD + 0.06, bust.torsoChamfer / 2),
  h.box('buckle', 'insignia', [-0.055, beltY + 0.01, (lowD + 0.06) / 2], [0.055, beltY + 0.075, (lowD + 0.06) / 2 + 0.014]),
] + [
  h.box('rivet-%d-%d' % [i, k], 'rivet', [[-chestSide, chestSide - 0.03][k], ribTop - 0.01 + i * 0.1, chestDepth / 2 + 0.03], [[-(chestSide - 0.03), chestSide][k], ribTop + 0.02 + i * 0.1, chestDepth / 2 + 0.036])
  for i in [0, 1]
  for k in [0, 1]
];

// Upper arm: a round pauldron turned about the shoulder, its rim and two lames under it, a fat arm guard.
local uw = arm.upperWidth + 2 * g, ud = arm.upperDepth + 2 * g;
// The pauldron pieces are scaled together about the shoulder joint by `pauldronScale` (1.25: a quarter bigger).
local pauldronScale = 1.25;
local ps = pauldronScale;
local upperAdd = [
  round(h.dome('pauldron', 'plate', 0.19 * ps, 0.12 * ps, 0.028 * ps, 'y', [0, -0.03 * ps, 0])),
  round(h.cylinder('pauldron-rim', 'insignia', 'y', 0.198 * ps, -0.05 * ps, -0.025 * ps)),
  round(h.cylinder('pauldron-lame-1', 'plate', 'y', 0.17 * ps, -0.09 * ps, -0.045 * ps)),
  round(h.cylinder('pauldron-lame-2', 'trim', 'y', 0.14 * ps, -0.125 * ps, -0.085 * ps)),
  h.box('comb', 'trim', [-0.012 * ps, 0.08 * ps, -0.12 * ps], [0.012 * ps, 0.108 * ps, 0.12 * ps]),
  oct('rerebrace', 'plate', -arm.upperLength - arm.seamOverlap, -0.14, uw + 0.05, ud + 0.05, 0.03),
];

// Forearm: a big elbow cop and a thick ribbed vambrace.
local fw = arm.foreWidth + 2 * g, fd = arm.upperDepth + 2 * g;
local foreAdd = [
  oct('couter', 'plate', -0.065, 0.06, fw + 0.06, fd + 0.06, 0.04),
  round(h.turned('couter-boss', 'trim', 'z', [[0, 0], [0, 0.045], [0.012, 0.036], [0.022, 0]], [0, 0, -(fd + 0.06) / 2 - 0.006])),
  oct('vambrace', 'plate', -arm.foreLength + 0.012, -0.06, fw + 0.05, fd + 0.05, 0.03),
] + [
  oct('vambrace-rib-%d' % i, 'trim', -0.1 - i * 0.05, -0.086 - i * 0.05, fw + 0.062, fd + 0.062, 0.03)
  for i in [0, 1, 2]
];

// Gauntlet: a flared cuff (from `hands`), plus a plate over the back of the hand.
local palmX = arm.palmThickness / 2 + fit.layers.normal, palmZ = arm.palmWidth / 2 + fit.layers.normal;
local palmAdd = [
  h.box('back-plate', 'plate', [-palmX - 0.03, -arm.palmLength + 0.005, -palmZ - 0.012], [-palmX, -0.012, palmZ + 0.012]),
  h.box('knuckle-bar', 'trim', [-palmX - 0.04, -arm.palmLength - 0.01, -palmZ - 0.016], [-palmX - 0.02, -arm.palmLength + 0.02, palmZ + 0.016]),
];

// Thigh: a thick cuisse with a big front plate. Bulk goes front and back, as the legs stand close together and the
// hand hangs beside them.
local tw = leg.thighWidth + 2 * g, td = leg.thighDepth + 2 * g;
local thighAdd = fit.onThigh([
  fit.besideHand('cuisse', 'plate', -leg.thighLength + 0.02, fit.crotch - 0.02, tw + 0.045, td + 0.07, leg.thighChamfer / 2 + 0.03),
  h.box('cuisse-plate', 'plate', [-tw * 0.45, -leg.thighLength + 0.06, (td + 0.07) / 2 - 0.004], [tw * 0.45, fit.crotch - 0.055, (td + 0.07) / 2 + 0.02]),
  fit.besideHand('cuisse-rim', 'insignia', fit.crotch - 0.05, fit.crotch - 0.02, tw + 0.055, td + 0.08, leg.thighChamfer / 2 + 0.03),
] + [
  fit.besideHand('strap-%d' % i, 'strap', y, y + 0.03, tw + 0.055, td + 0.08, leg.thighChamfer / 2 + 0.03)
  for i in [0, 1]
  for y in [fit.downThigh([0.4, 0.75][i])]
]);

// Shin: a big knee cop over a bulky greave.
local shinLength = leg.length - leg.thighLength - leg.shoeHeight;
local sw = leg.shinWidth + 2 * g, sd = leg.shinDepth + 2 * g;
local kneeD = sd + 0.06;
local shinAdd = fit.onShin([
  oct('knee', 'plate', -0.08, 0.075, sw + 0.075, kneeD, 0.035),
  h.box('knee-guard', 'plate', [-0.07, -0.085, kneeD / 2 - 0.004], [0.07, 0.09, kneeD / 2 + 0.024]),
  round(h.dome('knee-cop', 'trim', 0.045, 0.024, 0.008, 'z', [0, 0, kneeD / 2 + 0.024])),
  oct('greave', 'plate', -shinLength - leg.ankleOverlap, -0.065, sw + 0.05, sd + 0.05, leg.shinChamfer / 2 + 0.02),
  h.prism('greave-ridge', 'trim', 'y', [[(sd + 0.05) / 2 - 0.002, -0.02], [(sd + 0.05) / 2 + 0.018, 0], [(sd + 0.05) / 2 - 0.002, 0.02]],
          -shinLength + 0.03, -0.1),
  oct('greave-rim', 'insignia', -shinLength - leg.ankleOverlap, -shinLength + 0.012, sw + 0.06, sd + 0.06, leg.shinChamfer / 2 + 0.02),
]);

// The helm: wider and deeper than the trooper's, a moulded shell sloping in to a chamfered, domed crown under a tall
// crest, a skirt flared out over the nape, cheek guards, ear discs and a heavy peaked brow. Worn, the visor lies over
// the eyes and the helm is drawn as little bigger than authored as holds the head there (`fit.headStretch`), each
// fitting standing on the face of the shell or the edge of the visor it meets, as the trooper's do
// (models/kits/trooper.libsonnet).
local slit = [0.155, 0.19];
local grain = 0.006;
// The shell's bounds as found.
local shellMin = [-0.145, 0.016, -0.162], shellMax = [0.145, 0.314, 0.162];
// The helm drawn at stretch f: the solids that hold the head, and its pieces.
local drawn(f) =
  local y = f.y, r = f.r, sight = f.band(slit);
  local side = r(shellMax[0]), front = r(shellMax[2]), back = r(shellMin[2]);
  local foot = y(shellMin[1]), top = y(shellMax[1]);
  local skirt = h.taperedBlock('skirt', 'trim', [-(side + 0.013), foot - 0.035, back - 0.03],
                               [side + 0.013, foot + 0.005, front + 0.015], 0.05, [0.012, 0.012, 0.03], 0);
  local shell = h.taperedBlock('shell', 'plate', [-side, foot, back], [side, top, front], 0.035, [0.022, 0.012, 0.022],
                               0.05);
  {
    holding: [skirt, shell],
    pieces: [
      skirt,
      shell,
      round(h.dome('crown', 'plate', 0.07, 0.03, 0.012, 'y', [0, top - 0.005, -0.005])),
      h.prism('crest', 'insignia', 'x',
              [[top - 0.03, 0.125], [top + 0.035, 0.08], [top + 0.05, -0.07], [top - 0.03, -0.12]], -0.016, 0.016),
      h.prism('brow', 'trim', 'x', [
        [sight[1] - 0.004, front - 0.017],
        [sight[1], front + 0.017],
        [sight[1] + 0.02, front + 0.029],
        [sight[1] + 0.036, front - 0.01],
      ], -r(0.08), r(0.08)),
      h.box('visor', 'lens', [-r(0.085), sight[0], front - 0.01], [r(0.085), sight[1], front + 0.007]),
      h.prism('faceplate', 'plate', 'x', [
        [foot + 0.005, front - 0.005],
        [sight[0] + 0.015, front - 0.005],
        [sight[0] - 0.01, front + 0.035],
        [foot + 0.025, front + 0.041],
      ], -r(0.085), r(0.085)),
    ] + [
      h.box('grille-%d' % i, 'grille', [-r(0.055), foot + 0.035 + i * 0.022, front + 0.03],
            [r(0.055), foot + 0.046 + i * 0.022, front + 0.045])
      for i in [0, 1, 2]
    ] + [
      h.box('cheek-%d' % i, 'plate', [[-(side + 0.027), side - 0.02][i], foot + 0.015, r(-0.04)],
            [[-(side - 0.02), side + 0.027][i], y(0.2), front - 0.015])
      for i in [0, 1]
    ] + [
      round(h.cylinder('ear-%d' % i, 'trim', 'x', 0.055, [-(side + 0.055), side + 0.025][i],
                       [-(side + 0.025), side + 0.055][i], [y(0.13), 0]))
      for i in [0, 1]
    ] + [
      local z = f.planBand([0.1, 0.12]);
      h.box('bolt-%d' % i, 'rivet', [[-(side + 0.03), side][i], foot + 0.025, z[0]],
            [[-side, side + 0.03][i], foot + 0.05, z[1]])
      for i in [0, 1]
    ] + [
      round(h.cylinder('filter', 'trim', 'x', 0.03, -(side + 0.09), -(side + 0.03), [foot + 0.045, r(0.09)])),
    ],
  };
local f = fit.headStretch(fit.sight(slit), function(f) fit.solidsPlan(drawn(f).holding),
                          [shellMin[1] - 0.035, shellMax[1] + 0.05], grain);

local body = fit.trooper('armor_heavy', livery, title='Heavy body armour');
local legs = fit.trooperLegs('legguard_heavy', livery, title='Heavy leg guards');
local gloves = fit.hands('gloves_heavy', gauntlet, {
  layer: 'normal', cuff: 0.13, flare: 0.07, hem: 0.02, backRidges: 0,
  slots: { hand: 'hand', cuff: 'plate', hem: 'insignia', ridge: 'rivet' },
}, 'Heavy gauntlets');
local boots = fit.feet('boots_heavy', bootFinish,
                       { room: 0.07, w: 0.15, s: 0.045, toe: 0.13, instep: 0.065, top: 0.19, laces: 0 }, { covers: ['foot'] }, title='Heavy boots');
local shaftGuard(row) =
  local shaft = find(row, 'shaft');
  fit.onShin([oct('shaft-guard', 'toe', shaft.start + 0.015, shaft.end - 0.01, 0.185, 0.175, 0.03)])[0];

local forArmour = {
  body: function(r) remake(r, starts(['chest', 'slab', 'chevron', 'rivet', 'belt', 'buckle']), bodyAdd),
  clavicle: function(r) remake(r, starts(['chest']), girdle.clavicle),
  upper: function(r) remake(r, starts(['pauldron', 'comb', 'rerebrace']), upperAdd, 0.012),  // a coarser voxel grain (a multiple of 0.002) as the pauldron grew, so the triangle count holds
  fore: function(r) remake(r, starts(['couter', 'vambrace']), foreAdd),
  palm: function(r) remake(r, starts([]), palmAdd),
  thigh: function(r) remake(r, starts(['cuisse', 'strap']), thighAdd),
  shin: function(r) remake(r, starts(['knee', 'greave']), shinAdd),
  shaft: function(r) remake(r, starts([]), [shaftGuard(r)]),
};
// Each item's rows, in item order.
local worn = { armor_heavy: body, legguard_heavy: legs, gloves_heavy: gloves, boots_heavy: boots };
local heavy(r) = local seg = std.split(r.id, '_worn_')[1]; if std.objectHas(forArmour, seg) then forArmour[seg](r) else r;
local items = { [k]: armour.of(null, [heavy(r) for r in worn[k].rows]) for k in std.objectFields(worn) } + {
  local finish = livery + { lens: 'glass-lens-amber', grille: 'rubber-black' },
  helmet_heavy: armour.of(null, [h.compound('helmet_heavy', 3.2, drawn(f).pieces, finish) + {
    title: 'Heavy helmet',
    voxelGrain: grain,
    anchors: f.anchorAt('helmet_heavy'),
  }]),
};
[(import 'packages/thing-authoring-tool/paintable.libsonnet').compound(row, ['plate', 'trim', 'insignia'])
 for row in std.flattenArrays(std.objectValues(items))]
