local h = import 'packages/thing-authoring-tool/compound.libsonnet';
local fit = import 'packages/thing-authoring-tool/worn-fit.libsonnet';
local box = h.box;
// A box from two opposite corners given in any order, for pieces mirrored across x.
local sbox(id, slot, a, b) = box(id, slot, [std.min(a[k], b[k]) for k in [0, 1, 2]], [std.max(a[k], b[k]) for k in [0, 1, 2]]);
local rad(d) = d * std.pi / 180;
local sq(v) = v * v;

// Helmets and helmet attachments, each standing or lying as it is found loose, front on +z.

// A band curved round [0, cz] at radius r, thick t, from angle a0 to a1 (0 points to +z), in segments whose bottom
// and top heights `y0(ang)` and `y1(ang)` follow the angle at each segment's middle: visors.
local wrapBand(prefix, slot, r, t, a0, a1, steps, cz, y0, y1) = std.flattenArrays([
  local ang = a0 + (a1 - a0) * (i + 0.5) / steps;
  h.crescent('%s-%d' % [prefix, i], slot, r - t, r, a0 + (a1 - a0) * i / steps, a0 + (a1 - a0) * (i + 1) / steps, 1, y0(ang), y1(ang), 0, cz)
  for i in std.range(0, steps - 1)
]);
// The [x, z] point at angle `ang` degrees on a circle of radius r round [0, cz].
local onArc(r, ang, cz) = [r * std.sin(rad(ang)), cz + r * std.cos(rad(ang))];


// A clear visor standing on its lower edge with a brow bracket and a slot clip at each end, as batch 130's face
// shields have. Slots: visor, bracket, clip.
local clip(id, x, y, z, s) = [
  sbox(id + '-blade', 'clip', [x - s * 0.003, y - 0.008, z], [x + s * 0.003, y + 0.008, z - 0.03]),
  sbox(id + '-tab', 'clip', [x - s * 0.003, y - 0.012, z - 0.004], [x + s * 0.008, y + 0.012, z + 0.004]),
];
local visorShield(id, mass, r, span, ht, t, fin) =
  local cz = -r;
  h.compound(id, mass, wrapBand('visor', 'visor', r, t, -span, span, 14, cz, function(a) 0.008 * sq(a / span), function(a) ht - 0.008 * sq(a / span))
                       + wrapBand('brow', 'bracket', r + 0.002, 0.006, -span - 2, span + 2, 14, cz, function(a) ht - 0.012 - 0.008 * sq(a / span), function(a) ht + 0.004 - 0.008 * sq(a / span))
                       + std.flattenArrays([
                         local p = onArc(r + 0.003, s * (span + 2), cz);
                         [
                           sbox('arm-%d' % (s + 1), 'bracket', [p[0] - s * 0.006, ht - 0.014, p[1] + 0.006], [p[0] + s * 0.001, ht + 0.002, p[1] - 0.04]),
                         ] + clip('clip-%d' % (s + 1), p[0] - s * 0.004, ht - 0.006, p[1] - 0.04, s)
                         for s in [-1, 1]
                       ]),
             fin)
  + { voxelGrain: 0.004 };

// A close helm standing on its neck, front on +z: a rounded skull with a comb from brow to nape, side and back walls
// narrowing to the neck, a bevor closing the chin and mouth, a bulging visor with an eye slit hinged on a pivot at
// each temple, and gorget lames round the neck. `raised` swings the visor up a quarter turn over the brow, leaving
// the face open between the bevor and the skull; `heavy` adds two more lames, a brow reinforce and rivets
// round the skull. Worn, the eye slit lies over the eyes, raised or not, and the helm is drawn wide and tall enough to
// hold the head there (`fit.headStretch`), its plates at their own gauge. Slots: steel, slit, rivet.
//
// `closeHelmShape` gives the helm's plan and pieces at a stretch, and what it is fitted by; the plan is the lowered
// visor's either way, so the twins share one fit (`closeHelmFits`) and are drawn the same size.
local closeHelmShape(heavy, raised) =
  local yp = 0.19;  // the visor pivots' height; the pivot axis runs along x through z = 0.
  local lames = if heavy then 3 else 1;
  local neckTop = 0.016 * lames + (if heavy then 0 else 0.012);
  // Visor layers [y0, y1, radius at the edges, radius at the middle]: a pointed prow jutting forward round the eye
  // slit, which falls between the 3rd and 4th.
  local visorLayers = [[0.125, 0.145, 0.118, 0.122], [0.145, 0.162, 0.12, 0.138], [0.162, 0.178, 0.122, 0.152], [0.188, 0.205, 0.122, 0.148], [0.205, 0.222, 0.12, 0.134], [0.222, 0.238, 0.118, 0.12]];
  local span = 78, steps = 10, visorT = 0.004;
  local slitY = [0.178, 0.188];
  // The dark gap behind the eye slit: its radii at the edges and the middle, how thick it is and the share of the
  // visor's sweep it spans.
  local slitGap = { rEdge: 0.12, rMid: 0.146, t: 0.006, share: 0.9 };
  // Skull wall layers [y0, y1, radius], round the back and sides from the neck to the dome's rim, and the bevor's
  // round the front, each as thick as its `T` says.
  local wall = [[neckTop, 0.08, 0.1], [0.08, 0.12, 0.107], [0.12, 0.2, 0.11]], wallT = 0.004, wallArc = [60, 300], wallSteps = 12;
  local bevor = [[neckTop, 0.08, 0.106], [0.08, 0.13, 0.116]], bevorT = 0.006, bevorArc = [-75, 75], bevorSteps = 10;
  local skull = { a: 0.11, ht: 0.09, t: 0.004, y0: 0.2 };
  // How far past the dome's rim the comb runs over its sphere, in degrees.
  local combPast = 1.4;
  local grain = 0.004;
  // The helm drawn at stretch f: the plan it encloses at height y, and its pieces.
  local drawn(f) =
    local y = f.y, r = f.r, pivot = y(yp), slit = f.band(slitY);
    // A visor layer's height as drawn: the layers either side of the slit meet it where it is drawn.
    local visorY(v) = if v == slitY[0] then slit[0] else if v == slitY[1] then slit[1] else y(v);
    // The visor's layers as the lowered visor stands, and the slit's dark gap between them: each its heights, its
    // outside's radii at the edges and the middle, how thick it is and the share of the visor's sweep it spans.
    local visorD = [{ y: [visorY(l[0]), visorY(l[1])], rEdge: r(l[2]), rMid: r(l[3]), t: visorT, share: 1 } for l in visorLayers];
    local gapD = slitGap { y: slit, rEdge: r(slitGap.rEdge), rMid: r(slitGap.rMid) };
    // The [x, z] point i of `steps` along a prow layer's outside, its radius running from the edges to the middle,
    // and `inset` in from it.
    local prowPoint(layer, i, inset=0) =
      local rr = layer.rEdge + (layer.rMid - layer.rEdge) * (1 - std.abs(2 * i / steps - 1));
      onArc(rr - inset, layer.share * span * (2 * i / steps - 1), 0);
    // The [x, z] quad of segment j of a prow layer, through its thickness.
    local prowQuad(layer, j) = [prowPoint(layer, j), prowPoint(layer, j + 1), prowPoint(layer, j + 1, layer.t), prowPoint(layer, j, layer.t)];
    // A prow layer lying on its heights, or swung up a quarter turn about the pivot axis when raised: height above the
    // pivot becomes depth behind it, and depth becomes height.
    local prow(prefix, slot, layer) = [
      if raised then h.prism('%s-%d' % [prefix, j], slot, 'z', [[p[0], pivot + p[1]] for p in prowQuad(layer, j)], -(layer.y[1] - pivot), -(layer.y[0] - pivot))
      else h.prism('%s-%d' % [prefix, j], slot, 'y', [[p[1], p[0]] for p in prowQuad(layer, j)], layer.y[0], layer.y[1])
      for j in std.range(0, steps - 1)
    ];
    local dome = { a: r(skull.a), y0: y(skull.y0), ht: y(skull.y0 + skull.ht) - self.y0, R: (self.a * self.a + self.ht * self.ht) / (2 * self.ht) };
    local combReach = std.asin(std.min(1, dome.a / dome.R)) * 180 / std.pi + combPast;
    // Below the dome the head is held by the walls round the back and sides, the bevor and the lowered visor with
    // the slit's gap, each by its inside face. Both twins take the lowered visor, so they are drawn the same size;
    // with the visor raised, the face stays open where it would close.
    local walls = fit.wallsPlan(
      [fit.arcWall(r(l[2]) - wallT, wallArc[0], wallArc[1], wallSteps, y(l[0]), y(l[1])) for l in wall]
      + [fit.arcWall(r(l[2]) - bevorT, bevorArc[0], bevorArc[1], bevorSteps, y(l[0]), y(l[1])) for l in bevor]
      + [fit.wall(l.y, [prowPoint(l, i, l.t) for i in std.range(0, steps)]) for l in visorD + [gapD]]
    );
    {
      inside(v)::
        if v < y(neckTop) then null
        else if v < dome.y0 then walls(v)
        else fit.roundPlan(fit.domeInside(dome.a, dome.ht, skull.t, dome.y0, v)),
      pieces:
        [
          // Gorget lames, each lapping over the one below.
          local inset = 0.006 * i + (if heavy then 0 else 0.008);
          h.hollowCylinder('lame-%d' % i, 'steel', 'y', r(0.118 - inset) - 0.006, r(0.118 - inset), y(0.016 * i), y(0.016 * i + (if heavy then 0.018 else 0.028)))
          for i in std.range(0, lames - 1)
        ]
        + std.flattenArrays([
          h.crescent('wall-%d' % i, 'steel', r(wall[i][2]) - wallT, r(wall[i][2]), wallArc[0], wallArc[1], wallSteps, y(wall[i][0]), y(wall[i][1]))
          for i in std.range(0, std.length(wall) - 1)
        ])
        + [h.dome('skull', 'steel', dome.a, dome.ht, skull.t, 'y', [0, dome.y0, 0], 10)]
        // The comb, a raised ridge from brow to nape over the dome's sphere.
        + [
          local t0 = rad(-combReach + 2 * combReach * i / 12), t1 = rad(-combReach + 2 * combReach * (i + 1) / 12);
          local p(rr, t) = [dome.y0 + dome.ht - dome.R + rr * std.cos(t), rr * std.sin(t)];
          h.prism('comb-%d' % i, 'steel', 'x', [p(dome.R - 0.004, t0), p(dome.R + 0.014, t0), p(dome.R + 0.014, t1), p(dome.R - 0.004, t1)], -0.003, 0.003)
          for i in std.range(0, 11)
        ]
        // The bevor closing the chin and mouth, rounding forward at the chin.
        + std.flattenArrays([
          h.crescent('bevor-%d' % i, 'steel', r(bevor[i][2]) - bevorT, r(bevor[i][2]), bevorArc[0], bevorArc[1], bevorSteps, y(bevor[i][0]), y(bevor[i][1]))
          for i in std.range(0, std.length(bevor) - 1)
        ])
        + std.flattenArrays([prow('visor-%d' % i, 'steel', visorD[i]) for i in std.range(0, std.length(visorD) - 1)])
        // The dark gap behind the eye slit, turned with the visor.
        + prow('slit', 'slit', gapD)
        // The visor pivots at the temples.
        + [
          h.turned('pivot-%d' % (s + 1), 'steel', 'x', [[0, 0], [0, 0.014], [0.008, 0.014], [0.012, 0.006], [0.012, 0]], [s * r(0.112) - (if s < 0 then 0.012 else 0), pivot, 0])
          for s in [-1, 1]
        ]
        + (if heavy then
             // A brow reinforce riveted over the front of the skull, under the visor's top.
             h.crescent('reinforce', 'steel', r(0.116) - 0.006, r(0.116), -62, 62, 8, y(0.2), y(0.2) + 0.018)
             + [
               h.turned('rivet-%d' % i, 'rivet', 'y', [[0, 0], [0, 0.005], [0.003, 0.004], [0.004, 0]], [r(0.113) * std.sin(rad(a)), y(0.13), r(0.113) * std.cos(rad(a))])
               for i in std.range(0, 7)
               for a in [70 + 220 * i / 7]
             ]
           else []),
    };
  { drawn: drawn, seat: fit.sight(slitY), span: [0, skull.y0 + skull.ht], grain: grain };
// The close helms' fits, the plain helm's and the heavy one's, each found once for both its twins.
local closeHelmFits = {
  local fitted(heavy) = local s = closeHelmShape(heavy, false); fit.headStretch(s.seat, function(f) s.drawn(f).inside, s.span, s.grain),
  plain: fitted(false),
  heavy: fitted(true),
};
local closeHelm(id, mass, heavy, raised) =
  local s = closeHelmShape(heavy, raised), f = closeHelmFits[if heavy then 'heavy' else 'plain'];
  h.compound(id, mass, s.drawn(f).pieces, { steel: 'steel-hardened', slit: 'plastic-matte-black', rivet: 'steel-bright' })
  + { anchors: f.anchorAt(id), voxelGrain: s.grain };

[
  // A clear shield visor standing on its lower edge, 260 mm round the curve and 120 mm tall: a thin, short visor on
  // a black brow strip whose ends clip into the slots at each side of a hard hat.
  visorShield('shield_visor', 0.11, 0.11, 68, 0.12, 0.002, { visor: 'plastic-clear', bracket: 'plastic-matte-black', clip: 'plastic-matte-black' }) + { title: 'Shield visor' } + { taxonomy: { category: 'armour', tags: { material: ['plastic'], setting: ['modern'], slot: ['face'] } } },

  // A hard hat sun shield lying flat, 540 mm across and 530 mm from front to back: a wide white plastic brim with a
  // raised collar round an opening that slips over a hard hat's rim, a deep flap at the back for the neck, and four
  // clips inside the collar that grip the rim.
  h.compound('sun_shield', 0.25,
             h.crescent('brim', 'brim', 0.118, 0.215, 0, 360, 24, 0, 0.003)
             + h.crescent('flap', 'brim', 0.214, 0.31, 118, 242, 10, 0, 0.003)
             + h.crescent('flap-hem', 'hem', 0.3, 0.31, 118, 242, 10, 0.003, 0.006)
             + h.crescent('hem', 'hem', 0.207, 0.215, -118, 118, 18, 0.003, 0.006)
             + [h.hollowCylinder('collar', 'brim', 'y', 0.114, 0.118, 0, 0.03)]
             + [
               local p = onArc(0.112, a, 0);
               sbox('clip-%d' % i, 'clip', [p[0] - 0.008, 0.012, p[1] - 0.008], [p[0] + 0.008, 0.026, p[1] + 0.008])
               for i in std.range(0, 3)
               for a in [45 + 90 * i]
             ],
             { brim: 'plastic-white', hem: 'plastic-matte-black', clip: 'plastic-matte-black' }) + { title: 'Sun shield' }
  + { voxelGrain: 0.004 } + { taxonomy: { category: 'clothing', tags: { material: ['plastic'], setting: ['modern'], slot: ['head'] } } },

  // A plastic airsoft helmet, front on +z, 290 mm across and 355 mm tall from its crown to its chin strap: a tan
  // high-cut shell shaped like a military one, with a rail along each side, a mount shroud over the brow,
  // hook-and-loop patches on the crown and back, and a black chin strap from the rails' ends fastened under the chin.
  // Worn, the rim's front lies at the hairline and the shell is drawn wide and tall enough to clear the hair there;
  // the strap is drawn to the head as worn, under the chin.
  local a = 0.12, ht = 0.135, t = 0.005, y0 = 0.02, grain = 0.004;
  // The shell drawn at stretch f: its rim's radius and height and the dome's height, the round it encloses at height
  // y, its outside's radius at height y, and its pieces.
  local airsoftShell(f) =
    local A = f.r(a), Y0 = f.y(y0), HT = f.y(y0 + ht) - Y0;
    local rAt(v) = fit.domeInside(A, HT, 0, Y0, v);
    local shroud = f.band([0.07, 0.108]), shroudSlot = f.band([0.08, 0.098]), patchBack = f.band([0.07, 0.11]);
    local rail = f.band([0.045, 0.075]), railSlot = f.band([0.055, 0.065]);
    local front = rAt(shroud[0]), side = rAt(f.y(0.06));
    {
      inside(v):: if v < Y0 then null else fit.roundPlan(fit.domeInside(A, HT, t, Y0, v)),
      // The shell's side where the rails stand, their ends and their foot, where the chin strap hangs from.
      railSide: side,
      railEnd: f.r(0.06),
      railFoot: rail[0],
      pieces: [
        h.dome('shell', 'shell', A, HT, t, 'y', [0, Y0, 0], 10),
        // The shroud on the brow where a goggle mount slides in.
        sbox('shroud', 'fitting', [-0.022, shroud[0], front - 0.006], [0.022, shroud[1], front + 0.006]),
        sbox('shroud-slot', 'strap', [-0.012, shroudSlot[0], front + 0.006], [0.012, shroudSlot[1], front + 0.007]),
        // Hook-and-loop patches on the crown and the back.
        sbox('patch-top', 'patch', [-0.04, Y0 + HT - 0.006, -0.03], [0.04, Y0 + HT + 0.002, 0.04]),
        sbox('patch-back', 'patch', [-0.04, patchBack[0], -front - 0.004], [0.04, patchBack[1], -front + 0.008]),
      ]
      + std.flattenArrays([
        [
          // A rail along each side, its slots dark, and a strap anchor at each end.
          sbox('rail-%d' % (s + 1), 'fitting', [s * (side - 0.006), rail[0], -f.r(0.07)], [s * (side + 0.008), rail[1], f.r(0.07)]),
        ] + [
          sbox('rail-%d-slot-%d' % [s + 1, i], 'strap', [s * (side + 0.008), railSlot[0], f.r(-0.06 + 0.026 * i)], [s * (side + 0.009), railSlot[1], f.r(-0.06 + 0.026 * i) + 0.012])
          for i in std.range(0, 4)
        ]
        for s in [-1, 1]
      ]),
    };
  local airsoft = fit.headStretch({ y: y0, at: 'brow' }, function(f) airsoftShell(f).inside, [y0, y0 + ht], grain);
  local airsoftDrawn = airsoftShell(airsoft);
  // The strap drops from each end of each rail, past the ear, to a run along the jaw under the chin's height, and a
  // cup joins the two sides under the chin, as the riot helmet's does.
  local x = airsoftDrawn.railSide, end = airsoftDrawn.railEnd, railFoot = airsoftDrawn.railFoot;
  local cupTop = airsoft.underChin, cupBottom = cupTop - 0.008;
  local strap = std.flattenArrays([
    [
      sbox('strap-%d-front' % (s + 1), 'strap', [s * (x + 0.001), cupBottom, end - 0.008], [s * (x + 0.004), railFoot, end + 0.008]),
      sbox('strap-%d-back' % (s + 1), 'strap', [s * (x + 0.001), cupBottom, -end - 0.008], [s * (x + 0.004), railFoot, -end + 0.008]),
      sbox('strap-%d-jaw' % (s + 1), 'strap', [s * (x + 0.001), cupBottom, -end - 0.008], [s * (x + 0.004), cupTop, end + 0.008]),
    ]
    for s in [-1, 1]
  ]) + [
    sbox('chin-cup', 'strap', [-(x + 0.004), cupBottom, end - 0.02], [x + 0.004, cupTop, end + 0.008]),
    sbox('buckle', 'fitting', [-0.018, cupBottom - 0.004, end + 0.008], [0.018, cupTop, end + 0.014]),
  ];
  h.compound('airsoft_helmet', 0.59, airsoftDrawn.pieces + strap,
             { shell: 'polymer-fde', fitting: 'plastic-matte-black', strap: 'webbing-black', patch: 'hook-loop-grey' }) + { title: 'Airsoft helmet' }
  + { anchors: airsoft.anchorAt('airsoft_helmet'), voxelGrain: grain }
  + { taxonomy: { category: 'armour', tags: { material: ['plastic'], setting: ['modern'], slot: ['head'] } } },

  // A hardened steel heavy close helm standing on its neck, front on +z, 296 mm across, 336 mm deep and 388 mm
  // tall: a combed skull, a bevor over the chin, a bulging visor with an eye slit pivoting at the temples, a riveted
  // brow reinforce and three gorget lames.
  closeHelm('hardened_steel_heavy_close_helm', 4.2, true, false) + { title: 'Hardened steel heavy close helm' } + { taxonomy: { category: 'armour', tags: { material: ['metal'], setting: ['medieval'], slot: ['head'] } } },

  // The same heavy close helm with its visor swung up over the brow, the face open between the bevor and the skull:
  // 296 mm across, 296 mm deep and 388 mm tall.
  closeHelm('hardened_steel_heavy_close_helm_visor_up', 4.2, true, true) + { title: 'Hardened steel heavy close helm, visor up' } + { taxonomy: { category: 'armour', tags: { material: ['metal'], setting: ['medieval'], slot: ['head'] } } },

  // A hardened steel close helm standing on its neck, 296 mm across, 336 mm deep and 388 mm tall: the same combed
  // skull, bevor and visor as the heavy helm, on a single neck lame and without the brow reinforce.
  closeHelm('hardened_steel_close_helm', 3.5, false, false) + { title: 'Hardened steel close helm' } + { taxonomy: { category: 'armour', tags: { material: ['metal'], setting: ['medieval'], slot: ['head'] } } },
]
