// The medieval plate set: a bright steel harness in the fitted worn frames of the trooper and heavy looks. A breastplate
// over a plackart with a keel, three fauld lames and tassets, a lamed gorget, rounded pauldrons with stepped lames,
// rerebraces, couters with a wing, vambraces, steel gauntlets, cuisses, poleyns, greaves, pointed sabatons and an armet
// with a pointed visor. Worn shells only.
local armour = import 'models/armour.libsonnet';
local fit = import 'packages/thing-authoring-tool/worn-fit.libsonnet';
local h = import 'packages/thing-authoring-tool/compound.libsonnet';
local arm = import 'models/measures/arm.libsonnet';
local leg = import 'models/measures/leg.libsonnet';
local armet = import 'models/armet.libsonnet';
local oct = fit.oct;
local g = fit.layers.over;

// Hardened steel plate, bright rims and bosses, black leather straps, brass rivets.
local livery = { plate: 'steel-plate', trim: 'steel-bright', strap: 'leather-black', rivet: 'brass-polished', insignia: 'steel-bright' };
// The gauntlet's fingers are steel: a piece on each phalanx is the lame a fingered gauntlet rivets over each joint.
local gauntlet = livery + { hand: 'steel-plate' };
local sabaton = { upper: 'steel-plate', toe: 'steel-bright', sole: 'leather-black', collar: 'steel-bright', laces: 'leather-black' };

local round(piece) = piece + { sides: 16 };
// The grain a row is voxelised at unless it names a coarser one.
local fineGrain = 0.004;
local row(id, pieces, grain=fineGrain) = h.compound(id, 0.1, pieces, livery) + { voxelGrain: grain };
// A fitted row with `add` appended to its pieces.
local extend(r, add, grain=fineGrain) = fit.refit(r, std.parseJson(r.parts[0].params.pieces) + add, grain);

// The harness's body, its pieces over the girdle shared with the clavicles.
local harness = import 'models/kits/plate-harness.libsonnet';
local girdle = fit.girdleShares('armor_plate', harness.over);

// Upper arm: a rounded pauldron turned about the shoulder with three lames stepping down, and a rerebrace.
local uw = arm.upperWidth + 2 * g, ud = arm.upperDepth + 2 * g;
local upper = [
  round(h.dome('pauldron', 'plate', 0.165, 0.095, 0.022, 'y', [0, -0.03, 0])),
  round(h.cylinder('pauldron-rim', 'trim', 'y', 0.17, -0.045, -0.03)),
  round(h.cylinder('pauldron-lame-1', 'plate', 'y', 0.152, -0.085, -0.04)),
  round(h.cylinder('pauldron-lame-2', 'plate', 'y', 0.136, -0.12, -0.08)),
  round(h.cylinder('pauldron-lame-3', 'plate', 'y', 0.12, -0.155, -0.115)),
  oct('rerebrace', 'plate', -arm.upperLength - arm.seamOverlap, -0.17, uw + 0.03, ud + 0.03, 0.025),
  oct('rerebrace-rim', 'trim', -0.185, -0.17, uw + 0.04, ud + 0.04, 0.025),
  oct('rerebrace-low', 'trim', -arm.upperLength - arm.seamOverlap, -arm.upperLength + 0.004, uw + 0.04, ud + 0.04, 0.025),
];

// Forearm: a couter at the elbow with a round wing on the outside, a vambrace, and a rim at the wrist.
local fw = arm.foreWidth + 2 * g, fd = arm.upperDepth + 2 * g;
local fore = [
  oct('couter', 'plate', -0.045, 0.05, fw + 0.05, fd + 0.05, 0.035),
  round(h.turned('couter-wing', 'trim', 'z', [[0, 0], [0, 0.058], [0.008, 0.048], [0.016, 0]], [0, 0, -(fd + 0.05) / 2 - 0.012])),
  oct('couter-rim', 'trim', -0.05, -0.04, fw + 0.058, fd + 0.058, 0.035),
  oct('vambrace', 'plate', -arm.foreLength + 0.012, -0.05, fw + 0.024, fd + 0.02, 0.025),
  oct('vambrace-rim', 'trim', -arm.foreLength + 0.012, -arm.foreLength + 0.03, fw + 0.034, fd + 0.03, 0.025),
  oct('vambrace-rib', 'trim', -0.12, -0.108, fw + 0.032, fd + 0.028, 0.025),
];

// Thigh: a cuisse with a rim at the hip and a strap or two. Bulk goes front and back, as the legs stand close together.
local tw = leg.thighWidth + 2 * g, td = leg.thighDepth + 2 * g;
local thigh = fit.onThigh([
  oct('cuisse', 'plate', -leg.thighLength + 0.02, fit.crotch - 0.03, tw + 0.02, td + 0.03, leg.thighChamfer / 2 + 0.015),
  oct('cuisse-rim', 'trim', fit.crotch - 0.045, fit.crotch - 0.03, tw + 0.03, td + 0.04, leg.thighChamfer / 2 + 0.015),
  oct('cuisse-hem', 'trim', -leg.thighLength + 0.02, -leg.thighLength + 0.034, tw + 0.03, td + 0.04, leg.thighChamfer / 2 + 0.015),
  h.prism('cuisse-ridge', 'trim', 'y', [[(td + 0.03) / 2 - 0.002, -0.016], [(td + 0.03) / 2 + 0.014, 0], [(td + 0.03) / 2 - 0.002, 0.016]], -leg.thighLength + 0.06, fit.crotch - 0.06),
] + [
  oct('strap-%d' % i, 'strap', y, y + 0.022, tw + 0.032, td + 0.042, leg.thighChamfer / 2 + 0.015)
  for i in [0, 1]
  for y in [fit.downThigh([0.45, 0.7][i])]
]);

// Shin: a poleyn (knee cop with a fan) over a greave with a front ridge.
local shinLength = leg.length - leg.thighLength - leg.shoeHeight;
local sw = leg.shinWidth + 2 * g, sd = leg.shinDepth + 2 * g;
local kneeD = sd + 0.04;
local shin = fit.onShin([
  oct('poleyn', 'plate', -0.07, 0.065, sw + 0.05, kneeD, 0.03),
  round(h.dome('poleyn-cop', 'trim', 0.058, 0.032, 0.009, 'z', [0, 0, kneeD / 2 - 0.004])),
  round(h.turned('poleyn-fan', 'trim', 'x', [[0, 0], [0, 0.05], [0.008, 0.042], [0.016, 0]], [sw / 2 + 0.014, 0, 0])),
  oct('greave', 'plate', -shinLength - leg.ankleOverlap, -0.06, sw + 0.03, sd + 0.025, leg.shinChamfer / 2 + 0.015),
  h.prism('greave-ridge', 'trim', 'y', [[(sd + 0.025) / 2 - 0.002, -0.016], [(sd + 0.025) / 2 + 0.014, 0], [(sd + 0.025) / 2 - 0.002, 0.016]], -shinLength + 0.03, -0.1),
  oct('greave-rim', 'trim', -shinLength - leg.ankleOverlap, -shinLength + 0.012, sw + 0.04, sd + 0.035, leg.shinChamfer / 2 + 0.015),
  oct('greave-top', 'trim', -0.075, -0.062, sw + 0.04, sd + 0.035, leg.shinChamfer / 2 + 0.015),
]);

// Gauntlet: a flared steel cuff (from `hands`) and a plate with a knuckle bar over the back of the hand.
local palmX = arm.palmThickness / 2 + fit.layers.normal, palmZ = arm.palmWidth / 2 + fit.layers.normal;
local palmAdd = [
  h.box('back-plate', 'plate', [-palmX - 0.024, -arm.palmLength + 0.005, -palmZ - 0.01], [-palmX, -0.012, palmZ + 0.01]),
  h.box('knuckle-bar', 'trim', [-palmX - 0.034, -arm.palmLength - 0.008, -palmZ - 0.012], [-palmX - 0.016, -arm.palmLength + 0.018, palmZ + 0.012]),
];

// Sabaton shaft: lames up the ankle.
local shaftAdd(r) =
  local shaft = [p for p in std.parseJson(r.parts[0].params.pieces) if p.id == 'shaft'][0];
  fit.onShin([oct('lame-%d' % i, 'collar', shaft.start + 0.04 + i * 0.045, shaft.start + 0.07 + i * 0.045, 0.14, 0.14, 0.03) for i in [0, 1]]);

local gloves = fit.hands('gauntlet_plate', gauntlet, {
  layer: 'normal', cuff: 0.13, flare: 0.04, hem: 0.02, backRidges: 0,
  slots: { hand: 'hand', cuff: 'plate', hem: 'trim', ridge: 'rivet' },
}, 'Plate gauntlets');
local boots = fit.feet('sabaton_plate', sabaton,
                       { room: 0.08, w: 0.13, s: 0.04, toe: 0.115, instep: 0.065, top: 0.19, laces: 0 }, { covers: ['foot'] }, title='Plate sabatons');

// Each item's rows, in item order. The breastplate encloses the trunk and the greave the shin, so each hides that skin;
// the shoulders stay drawn under the pauldrons, which ride the upper arm, and so do the arms and thighs, whose plates
// leave a joint's cap bare.
local fitted(r) = local seg = std.split(r.id, '_worn_')[1]; if seg == 'palm' then extend(r, palmAdd) else if seg == 'shaft' then extend(r, shaftAdd(r)) else r;
local set = {
  armor_plate: { rows: [
    row('armor_plate_worn_body', harness.pieces + girdle.trunk) + { title: 'Plate body armour', covers: ['trunk'] },
    row('armor_plate_worn_clavicle', girdle.clavicle) + { title: 'Plate shoulder armour' },
    row('armor_plate_worn_upper', upper, 0.008) + { title: 'Plate upper arm armour' },
    row('armor_plate_worn_fore', fore) + { title: 'Plate forearm armour' },
  ] },
  legguard_plate: { rows: [
    row('legguard_plate_worn_thigh', thigh) + { title: 'Plate thigh guard' },
    row('legguard_plate_worn_shin', shin) + { title: 'Plate shin guard', covers: ['shin'] },
  ] },
  gauntlet_plate: gloves + { rows: [fitted(r) for r in gloves.rows] },
  sabaton_plate: boots + { rows: [fitted(r) for r in boots.rows] },
  helmet_plate_armet: {
    rows: [h.compound('helmet_plate_armet', 3.0, armet.pieces, livery + { lens: 'rubber-black' }) + {
      title: 'Plate armet',
      voxelGrain: armet.grain,
      anchors: armet.anchorAt('helmet_plate_armet'),
    }],
  },
};
[(import 'packages/thing-authoring-tool/paintable.libsonnet').compound(row, ['plate', 'trim', 'insignia'])
 for row in std.flattenArrays([armour.of('medieval', set[k].rows) for k in std.objectFields(set)])]
