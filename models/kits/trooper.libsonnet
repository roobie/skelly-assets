// The trooper armour set: fitted worn shells (template and measures in tools/packages) with a ground model each, in an
// olive field livery.
local armour = import 'models/armour.libsonnet';
local fit = import 'packages/thing-authoring-tool/worn-fit.libsonnet';
local h = import 'packages/thing-authoring-tool/compound.libsonnet';
// Olive paint over parkerized fittings, brass rivets and a yellow chevron and edging.
local livery = { plate: 'paint-olive', trim: 'steel-parkerized', strap: 'webbing-olive-dark', rivet: 'brass', insignia: 'paint-crane-yellow' };
// The gauntlet's palm and fingers are a black leather glove under its cuff, as a soldier's are.
local gauntlet = livery + { hand: 'leather-black' };
local trooperBoot = { upper: 'leather-black', toe: 'paint-olive', sole: 'rubber-tread', collar: 'paint-crane-yellow', laces: 'webbing-olive-dark' };
// A worn template's own ground shells as the item's ground model.
local suit(id, title, massKg, worn) = worn + { rows: [h.compound(id, massKg, worn.ground, worn.rows[0].parts[0].finish) + { title: title, voxelGrain: 0.004 }] + worn.rows };
// The trooper helm, base at the neck and face towards +z, the wearer's front: a skirt flared out over the nape, a
// moulded shell sloping in to a chamfered crown with a low dome and a yellow crest, an amber visor slit under a peaked
// brow, a wedge faceplate with grille slats and a filter canister on the left cheek. Worn, the visor slit lies over the
// eyes and the helm is drawn as little bigger than authored as holds the head there (`fit.headStretch`), each fitting
// standing on the face of the shell or the edge of the slit it meets.
local slit = [0.155, 0.19];
local grain = 0.004;
// The shell's bounds as found. Its top stands 2 mm above where a box round the hair would put it: the chamfered top
// edge would otherwise cut the hair's upper layers, which the small crown dome cannot hold, and a shell stretched
// taller to clear them comes out the same height at twenty times the solve.
local shellMin = [-0.12, 0.011, -0.142], shellMax = [0.12, 0.311, 0.142];
// The helm drawn at stretch f: the solids that hold the head, and its pieces.
local drawn(f) =
  local y = f.y, r = f.r, sight = f.band(slit);
  local side = r(shellMax[0]), front = r(shellMax[2]), back = r(shellMin[2]);
  local foot = y(shellMin[1]), top = y(shellMax[1]);
  local skirt = h.taperedBlock('skirt', 'trim', [-(side + 0.012), foot - 0.03, back - 0.03],
                               [side + 0.012, foot + 0.005, front + 0.015], 0.05, [0.012, 0.012, 0.03], 0);
  local shell = h.taperedBlock('shell', 'plate', [-side, foot, back], [side, top, front], 0.03, [0.02, 0.01, 0.02],
                               0.042);
  {
    holding: [skirt, shell],
    pieces: [
      skirt,
      shell,
      h.dome('crown', 'plate', 0.06, 0.025, 0.01, 'y', [0, top - 0.005, -0.005]),
      h.prism('crest', 'insignia', 'x',
              [[top - 0.025, 0.105], [top + 0.03, 0.065], [top + 0.04, -0.055], [top - 0.025, -0.1]], -0.012, 0.012),
      h.prism('brow', 'trim', 'x', [
        [sight[1] - 0.002, front - 0.017],
        [sight[1], front + 0.011],
        [sight[1] + 0.016, front + 0.021],
        [sight[1] + 0.028, front - 0.011],
      ], -r(0.075), r(0.075)),
      h.box('visor', 'lens', [-r(0.07), sight[0], front - 0.015], [r(0.07), sight[1], front + 0.003]),
      h.prism('faceplate', 'plate', 'x', [
        [foot + 0.01, front - 0.005],
        [sight[0], front - 0.005],
        [sight[0] - 0.02, front + 0.033],
        [foot + 0.03, front + 0.039],
      ], -r(0.065), r(0.065)),
    ] + [
      h.box('grille-%d' % i, 'grille', [-r(0.045), foot + 0.04 + i * 0.02, front + 0.03],
            [r(0.045), foot + 0.05 + i * 0.02, front + 0.046])
      for i in [0, 1, 2]
    ] + [
      local band = f.band([0.12, 0.14]), z = f.planBand([0.02, 0.04]);
      h.box('bolt-%d' % i, 'rivet', [[-(side + 0.005), side - 0.01][i], band[0], z[0]],
            [[-(side - 0.01), side + 0.005][i], band[1], z[1]])
      for i in [0, 1]
    ] + [
      h.cylinder('filter', 'trim', 'x', 0.026, -(side + 0.045), -(side - 0.005), [foot + 0.05, r(0.07)]),
    ],
  };
local f = fit.headStretch(fit.sight(slit), function(f) fit.solidsPlan(drawn(f).holding),
                          [shellMin[1] - 0.03, shellMax[1] + 0.04], grain);
local set = {
  armor_trooper: suit('armor_trooper', 'Trooper body armour', 16.0, fit.trooper('armor_trooper', livery, title='Trooper body armour')),
  helmet_trooper: {
    local finish = livery + { lens: 'glass-lens-amber', grille: 'rubber-black' },
    rows: [h.compound('helmet_trooper', 2.8, drawn(f).pieces, finish) + {
      title: 'Trooper helmet',
      voxelGrain: grain,
      anchors: f.anchorAt('helmet_trooper'),
    }],
  },
  gloves_trooper: suit('gloves_trooper', 'Trooper gauntlets', 1.2, fit.hands('gloves_trooper', gauntlet, {
    layer: 'normal', cuff: 0.13, flare: 0.03, hem: 0.016, backRidges: 4,
    slots: { hand: 'hand', cuff: 'plate', hem: 'insignia', ridge: 'rivet' },
  }, 'Trooper gauntlets')),
  boots_trooper: suit('boots_trooper', 'Trooper boots', 2.6, fit.feet('boots_trooper', trooperBoot,
                                                    { room: 0.05, w: 0.125, s: 0.035, toe: 0.105, instep: 0.04, top: 0.18, laces: 0 }, { covers: ['sole'] }, title='Trooper boots')),
  legguard_trooper: suit('legguard_trooper', 'Trooper leg guards', 6.5, fit.trooperLegs('legguard_trooper', livery, title='Trooper leg guards')),
};
[(import 'packages/thing-authoring-tool/paintable.libsonnet').compound(row, ['plate', 'trim', 'insignia'])
 for row in std.flattenArrays([armour.of(null, set[k].rows) for k in std.objectFields(set)])]
