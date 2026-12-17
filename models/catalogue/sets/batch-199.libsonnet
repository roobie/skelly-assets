local h = import 'packages/thing-authoring-tool/compound.libsonnet';
local g = import 'packages/thing-authoring-tool/garments.libsonnet';
local fit = import 'packages/thing-authoring-tool/worn-fit.libsonnet';
local box = h.box;
local rad(d) = d * std.pi / 180;

// Black dragonhide and dragonscale gear, in the finishes batch 198 gave its dragonhide boots, packs and gauntlets:
// hide in `hide-dragon-black` with red-brown `leather-chestnut` trim and bone buckles, scales in glossy `chitin-black`.

// The oversized sizes, cut to fit strange bodies, are the same pieces made larger.
local scaled = h.scaled;

// ---- Gloves ----

// Hide gloves: short cuffs bound in red-brown leather, a red-brown knuckle strip and a bone-buttoned strap round each wrist.
local hideGlove = { t: 0.016, cuff: 0.06, flare: 0.054, binding: 'trim', knuckle: 'trim' };
local wristStrap(p, cx, s) = [
  g.sbox(p + 'strap', 'trim', [cx - 0.05, 0, -0.04], [cx + 0.05, 0.018, -0.026]),
  h.cylinder(p + 'button', 'button', 'y', 0.006, 0.018, 0.022, [cx + s * 0.035, -0.033]),
];
local hideGloves = g.glovePair(hideGlove, 0.07, wristStrap);
local hideGloveFinish = { glove: 'hide-dragon-black', cuff: 'hide-dragon-black', trim: 'leather-chestnut', button: 'bone' };
// Batch 198's dragonscale gauntlets, so the oversized pair matches them.
local scaleGlove = { t: 0.02, cuff: 0.11, flare: 0.07, mail: 'scale', binding: 'trim', knuckle: 'scale' };
local scaleGloveFinish = { glove: 'hide-dragon-black', cuff: 'hide-dragon-black', scale: 'chitin-black', trim: 'leather-chestnut' };

// ---- Helmets ----

// A helmet standing upright, front on +z: a turned skull of radius r with straight walls to yw and a dome hd high.
local skullSide(r, yw, hd) = [[0, r], [yw, r]] + [[yw + hd * std.sin(rad(90 * i / 8)), r * std.cos(rad(90 * i / 8))] for i in std.range(1, 8)];
local skullPath(r, yw, hd) = [[0, 0]] + skullSide(r, yw, hd);
local helmetGrain = 0.004;
local domeR(r, yw, hd, y) = if y <= yw then r else r * std.sqrt(std.max(0, 1 - std.pow((y - yw) / hd, 2)));
// A helmet cut `size` times as large as authored, as an oversized one is, drawn at a head piece's stretch f
// (`fit.stretch`): its plan sizes (`r`) and heights (`y`, `band`) made larger, then stretched, and its thicknesses and
// details' sizes (`t`) made larger alone.
local cut(f, size) = {
  r(v):: f.r(size * v),
  y(v):: f.y(size * v),
  band(ys):: f.band([size * ys[0], size * ys[1]]),
  t(v):: size * v,
};
// A helmet round a turned skull of radius r with straight walls to yw and a dome hd high, cut `size` times as large
// as authored, whose pieces `draw(c)` draws at cut c. Worn, it is seated as `seat` says, and drawn wide and tall
// enough to hold the head there (`fit.headStretch`); a `closed` one reaches under the chin.
local helmet(id, mass, draw, skull, seat, closed, finish, size=1) =
  local r = skull.r, top = skull.yw + skull.hd;
  local side(c) = [[c.y(p[0]), c.r(p[1])] for p in skullSide(r, skull.yw, skull.hd)];
  local f = fit.headStretch(seat { y: size * seat.y }, function(st) fit.profilePlan(side(cut(st, size)), closed=closed), [0, size * top], helmetGrain);
  local c = cut(f, size);
  h.compound(id, mass, [h.turned('skull', 'hide', 'y', [[c.y(0), 0]] + side(c))] + draw(c), finish)
  + { anchors: f.anchorAt(id), voxelGrain: helmetGrain };
// A keel `out` proud of the dome from front to back, `w` thick, from angle a0 to a1 (90 is the crown), at cut c.
local keel(c, id, slot, r, yw, hd, out, w, a0, a1, n=12) =
  local y0 = c.y(yw), ht = c.y(yw + hd) - y0, rr = c.r(r), o = c.t(out);
  h.prism(id, slot, 'x', [[y0 + (ht + o) * std.sin(rad(a0 + (a1 - a0) * i / n)), (rr + o) * std.cos(rad(a0 + (a1 - a0) * i / n))] for i in std.range(0, n)], -c.t(w) / 2, c.t(w) / 2);
// A boss on each side of the skull at cut c, standing on radius `rr` at height `y` and depth `z` as drawn: visor
// pivots and chin-strap rivets.
local bosses(c, prefix, slot, rr, y, z, br) = [
  local from = if s > 0 then rr - c.t(0.004) else -rr - c.t(0.008);
  h.cylinder('%s-%d' % [prefix, s + 1], slot, 'x', c.t(br), from, from + c.t(0.012), [y, z])
  for s in [-1, 1]
];
// Rows of overlapping scales round the skull at cut c from y0 up, each row a ring of separate curved tabs offset half
// a tab from the row below, leaving out the front `skip` degrees either side where a visor or face opening sits.
local scaleRows(c, prefix, r, yw, hd, y0, rows, step, skip) = std.flattenArrays([
  local y = y0 + j * step, rr = c.r(domeR(r, yw, hd, y + step)), ys = [c.y(y), c.y(y + step) - c.t(step * 0.08)];
  local n = std.max(8, std.floor(18 * domeR(r, yw, hd, y + step) / r)), da = 360 / n, off = (j % 2) * da / 2;
  std.flattenArrays([
    h.crescent('%s-%d-%d' % [prefix, j, k], 'scale', rr - c.t(0.004), rr + c.t(0.004 + (j % 2) * 0.002), a, a + da * 0.78, 1, ys[0], ys[1])
    for k in std.range(0, n - 1)
    for a in [off + k * da]
    if std.abs(std.mod(a + da * 0.43 + 180, 360) - 180) > skip
  ])
  for j in std.range(0, rows - 1)
]);

// The open-faced hide helmet: a black hide skull with a red-brown brow band, a raised red-brown keel, stitched side
// seams, a rolled lower edge and a bone-riveted chin strap. The face opening is drawn flush in the dark inside,
// framed in red-brown so it reads against the black hide. Worn, the face opening's top lies at the hairline.
local hideSkull = { r: 0.1, yw: 0.15, hd: 0.11 }, hideFaceTop = 0.125;
local hideHelmet(c) =
  local s = hideSkull, rr = c.r(s.r), rimTop = c.y(0) + c.t(0.012), browBand = c.band([0.13, 0.15]);
  [
    keel(c, 'keel', 'trim', s.r, s.yw, s.hd, 0.008, 0.016, 15, 165),
    h.hollowCylinder('brow', 'trim', 'y', rr - c.t(0.002), rr + c.t(0.005), browBand[0], browBand[1]),
    h.hollowCylinder('rim', 'trim', 'y', rr - c.t(0.002), rr + c.t(0.005), c.y(0), rimTop),
  ]
  + g.wrapBand('face', 'inside', rr + c.t(0.003), c.t(0.004), -50, 50, 10, 0, function(a) rimTop, function(a) c.y(hideFaceTop) - c.t(0.035) * std.pow(a / 50, 2))
  + g.wrapBand('face-edge-l', 'trim', rr + c.t(0.006), c.t(0.004), -56, -50, 1, 0, function(a) rimTop, function(a) browBand[0])
  + g.wrapBand('face-edge-r', 'trim', rr + c.t(0.006), c.t(0.004), 50, 56, 1, 0, function(a) rimTop, function(a) browBand[0])
  + std.flattenArrays([
    g.wrapBand('seam-%d' % i, 'trim', rr + c.t(0.003), c.t(0.004), a - 2, a + 2, 1, 0, function(x) rimTop, function(x) browBand[0])
    for i in [0, 1, 2]
    for a in [[110, 180, 250][i]]
  ])
  + bosses(c, 'rivet', 'button', rr, c.y(0.06), c.r(-0.01), 0.01)
  + [
    box('chin-strap-%d' % (s + 1), 'trim', [if s > 0 then rr + c.t(0.006) else -rr - c.t(0.012), c.y(0), c.r(-0.022)], [if s > 0 then rr + c.t(0.012) else -rr - c.t(0.006), c.y(0.055), c.r(0.002)])
    for s in [-1, 1]
  ];
local hideHelmetFinish = { hide: 'hide-dragon-black', trim: 'leather-chestnut', inside: 'screen-black', button: 'bone' };

// A band of the lowered visor, as g.wrapBand draws it round the skull, swung up about the x axis through the visor
// pivots at height `pivotY` by `visorLift` degrees, so the raised visor stands over the brow and its sides stay on
// the pivot bosses. Built as thin slices along x, each a prism whose [y, z] outline is the turned cross-section.
local visorLift = 75;
local raisedBand(prefix, slot, r, t, a0, a1, steps, y0, y1, pivotY) = [
  local cl = std.cos(rad(visorLift)), sn = std.sin(rad(visorLift));
  local liftYZ(y, z) = [pivotY + (y - pivotY) * cl + z * sn, -(y - pivotY) * sn + z * cl];
  local aa = a0 + (a1 - a0) * i / steps, ab = a0 + (a1 - a0) * (i + 1) / steps, am = (aa + ab) / 2;
  local zin = (r - t) * std.min(std.cos(rad(aa)), std.cos(rad(ab))), zout = r * std.max(std.cos(rad(aa)), std.cos(rad(ab)));
  local ya = y0(am), yb = y1(am);
  h.prism('%s-%d' % [prefix, i], slot, 'x', [liftYZ(ya, zin), liftYZ(ya, zout), liftYZ(yb, zout), liftYZ(yb, zin)], r * std.sin(rad(aa)), r * std.sin(rad(ab)))
  for i in std.range(0, steps - 1)
];

// The dragonscale helmet: a closed skull covered in rows of scales, a crest of scale fins down the middle and a visor
// hinged on bone bosses at the temples. `raised` swings the visor up over the brow and bares the face opening;
// lowered, it covers the face but for a thin eye slit. Worn, the slit lies over the eyes, raised or not.
local scaleSkull = { r: 0.104, yw: 0.16, hd: 0.115 }, scaleSlit = [0.114, 0.124];
local scaleHelmet(raised) = function(c)
  local s = scaleSkull, rr = c.r(s.r), vr = rr + c.t(0.014), slit = c.band(scaleSlit), pivotY = c.y(0.145);
  local slitBrow = c.band([0.124, 0.134]), slitCheek = c.band([0.104, 0.114]), foot = c.y(0.01), edge = foot + c.t(0.01);
  local visorTop(a) = c.y(0.168) - c.t(0.01) * std.pow(a / 64, 2);
  scaleRows(c, 'wall', s.r, s.yw, s.hd, 0.004, 9, 0.024, 64)
  + scaleRows(c, 'crown', s.r, s.yw, s.hd, 0.22, 2, 0.024, 0)
  + [
    local a = 30 + i * 22, y = c.y(s.yw + s.hd * std.sin(rad(a))), z = c.r(s.r * std.cos(rad(a)));
    h.prism('fin-%d' % i, 'scale', 'x', [[y - c.t(0.01), z + c.t(0.03)], [y + c.t(0.04 - i * 0.004), z - c.t(0.015)], [y - c.t(0.01), z - c.t(0.03)]], -c.t(0.004), c.t(0.004))
    for i in [0, 1, 2, 3, 4, 5]
  ]
  + bosses(c, 'pivot', 'button', vr - c.t(0.002), pivotY, 0, 0.016)
  + (if raised then
       g.wrapBand('face', 'inside', rr + c.t(0.003), c.t(0.004), -50, 50, 10, 0, function(a) c.y(0.02), function(a) c.y(0.135))
       + raisedBand('visor', 'visor', vr + c.t(0.008), c.t(0.008), -64, 64, 14, function(a) foot, visorTop, pivotY)
       + raisedBand('slit', 'inside', vr + c.t(0.009), c.t(0.002), -48, 48, 10, function(a) slit[0], function(a) slit[1], pivotY)
       + raisedBand('slit-brow', 'trim', vr + c.t(0.01), c.t(0.004), -52, 52, 10, function(a) slitBrow[0], function(a) slitBrow[1], pivotY)
       + raisedBand('slit-cheek', 'trim', vr + c.t(0.01), c.t(0.004), -52, 52, 10, function(a) slitCheek[0], function(a) slitCheek[1], pivotY)
       + raisedBand('visor-edge', 'trim', vr + c.t(0.009), c.t(0.004), -64, 64, 14, function(a) foot, function(a) edge, pivotY)
       + raisedBand('snout', 'visor', vr + c.t(0.016), c.t(0.01), -2.5, 2.5, 1, function(a) foot, function(a) c.y(0.11), pivotY)
     else
       g.wrapBand('visor', 'visor', vr, c.t(0.008), -64, 64, 14, 0, function(a) foot, visorTop)
       + g.wrapBand('slit', 'inside', vr + c.t(0.001), c.t(0.002), -48, 48, 10, 0, function(a) slit[0], function(a) slit[1])
       + g.wrapBand('slit-brow', 'trim', vr + c.t(0.002), c.t(0.004), -52, 52, 10, 0, function(a) slitBrow[0], function(a) slitBrow[1])
       + g.wrapBand('slit-cheek', 'trim', vr + c.t(0.002), c.t(0.004), -52, 52, 10, 0, function(a) slitCheek[0], function(a) slitCheek[1])
       + g.wrapBand('visor-edge', 'trim', vr + c.t(0.001), c.t(0.004), -64, 64, 14, 0, function(a) foot, function(a) edge)
       + [
         box('snout', 'visor', [-c.t(0.005), foot, vr - c.t(0.002)], [c.t(0.005), c.y(0.11), vr + c.t(0.008)]),
       ]
       + [
         local a = rad(s * 12 * k);
         h.cylinder('vent-%d-%d' % [s + 1, k], 'inside', 'z', c.t(0.0035), vr * std.cos(a) - c.t(0.001), vr * std.cos(a) + c.t(0.003), [vr * std.sin(a), c.y(0.05)])
         for s in [-1, 1]
         for k in [1, 2, 3]
       ]);
// The rows of each helmet: as authored, or cut `size` times as large.
local hide(id, mass, size=1) = helmet(id, mass, hideHelmet, hideSkull, { y: hideFaceTop, at: 'brow' }, false, hideHelmetFinish, size);
local scaleHelmetFinish = { hide: 'leather-charcoal', scale: 'chitin-black', visor: 'chitin-black', trim: 'leather-chestnut', inside: 'screen-black', button: 'bone' };
local scale(id, mass, raised, size=1) = helmet(id, mass, scaleHelmet(raised), scaleSkull, fit.sight(scaleSlit), true, scaleHelmetFinish, size);

// ---- Suits ----

// A whole suit laid out flat, front up, neck towards -z: a body panel, sleeves angled out from the shoulders and
// legs down to the ankles, with a red-brown collar, cuffs and belt and a bone buckle. `scales` covers it in rows of
// overlapping pointed scales; without them it is plain hide with red-brown pads at the shoulders, elbows and knees and
// a laced front. Slots: hide, trim, scale, buckle.
local quad(id, slot, c, u, n, sw, sl, y, t) =
  g.flat(id, slot, [
    [c[0] - n[0] * sw / 2 - u[0] * sl / 2, c[1] - n[1] * sw / 2 - u[1] * sl / 2],
    [c[0] + n[0] * sw / 2 - u[0] * sl / 2, c[1] + n[1] * sw / 2 - u[1] * sl / 2],
    [c[0] + n[0] * sw / 2 + u[0] * sl * 0.2, c[1] + n[1] * sw / 2 + u[1] * sl * 0.2],
    [c[0] + u[0] * sl / 2, c[1] + u[1] * sl / 2],
    [c[0] - n[0] * sw / 2 + u[0] * sl * 0.2, c[1] - n[1] * sw / 2 + u[1] * sl * 0.2],
  ], y, t);
// Pointed scales in rows across a strip `w` wide from a to b lying on a face at y, tips towards b.
local scaleStrip(prefix, a, b, w, y, across) =
  local dx = b[0] - a[0], dz = b[1] - a[1], len = std.sqrt(dx * dx + dz * dz), u = [dx / len, dz / len], n = [-u[1], u[0]];
  local sw = w / across, sl = 0.04, step = 0.03;
  [
    local d = 0.02 + j * step, off = (if j % 2 == 0 then 0 else 0.5) - across / 2 + 0.5 + k;
    local c = [a[0] + u[0] * d + n[0] * off * sw, a[1] + u[1] * d + n[1] * off * sw];
    quad('%s-%d-%d' % [prefix, j, k], 'scale', c, u, n, sw * 0.96, sl, y + (j % 2) * 0.002, 0.004)
    for j in std.range(0, std.floor((len - 0.04) / step))
    for k in std.range(0, across - (if j % 2 == 0 then 1 else 2))
  ];
local suit(scales) =
  local t = 0.02;
  local sleeve(s) = [[s * 0.18, -0.56], [s * 0.44, -0.04]];
  local leg(s) = [[s * 0.1, -0.02], [s * 0.13, 0.72]];
  [
    g.flat('body', 'hide', [[-0.21, -0.6], [0.21, -0.6], [0.2, 0.03], [-0.2, 0.03]], 0, t),
    g.strip('belt', 'trim', [-0.2, -0.04], [0.2, -0.04], t, 0.045, 0.006),
    box('buckle', 'buckle', [-0.03, t + 0.006, -0.066], [0.03, t + 0.012, -0.014]),
  ]
  + h.crescent('collar', 'trim', 0.06, 0.09, -110, 110, 10, t, t + 0.01, 0, -0.545)
  + [h.cylinder('neck', 'inside', 'y', 0.06, t, t + 0.002, [0, -0.545])]
  + std.flattenArrays([
    local sl = sleeve(s), lg = leg(s), su = side == 'l';
    [
      g.strip('sleeve-' + side, 'hide', sl[0], sl[1], 0, 0.13, t * 0.9),
      g.strip('cuff-' + side, 'trim', [sl[1][0] - s * 0.02 * 0.45, sl[1][1] - 0.04], sl[1], t * 0.9, 0.14, 0.006),
      g.strip('leg-' + side, 'hide', lg[0], lg[1], 0, 0.17, t * 0.9),
      g.strip('ankle-' + side, 'trim', [lg[1][0] - s * 0.002, lg[1][1] - 0.045], lg[1], t * 0.9, 0.18, 0.006),
    ]
    + (if scales then
         scaleStrip('scale-arm-' + side, [s * 0.2, -0.53], [s * 0.42, -0.1], 0.12, t * 0.9, 3)
         + scaleStrip('scale-leg-' + side, [s * 0.1, 0.02], [s * 0.13, 0.66], 0.16, t * 0.9, 4)
       else [
         g.flat('shoulder-' + side, 'trim', [[s * 0.12, -0.6], [s * 0.22, -0.6], [s * 0.25, -0.5], [s * 0.15, -0.48]], t, 0.008),
         g.flat('elbow-' + side, 'trim', [[s * 0.28, -0.33], [s * 0.35, -0.36], [s * 0.38, -0.27], [s * 0.31, -0.24]], t * 0.9, 0.006),
         g.flat('knee-' + side, 'trim', [[s * 0.06, 0.3], [s * 0.15, 0.3], [s * 0.17, 0.4], [s * 0.07, 0.4]], t * 0.9, 0.008),
         g.strip('side-seam-' + side, 'trim', [s * 0.205, -0.5], [s * 0.198, -0.07], t, 0.008, 0.002),
       ])
    for side in ['l', 'r']
    for s in [if side == 'l' then -1 else 1]
  ])
  + (if scales then
       scaleStrip('scale-body', [0, -0.5], [0, -0.07], 0.38, t, 9)
       + [h.prism('gorget', 'scale', 'y', [[-0.6, -0.1], [-0.6, 0.1], [-0.5, 0.12], [-0.47, 0], [-0.5, -0.12]], t + 0.002, t + 0.008)]
     else
       [g.strip('placket', 'trim', [0, -0.5], [0, -0.07], t, 0.03, 0.004)]
       + [h.cylinder('toggle-%d' % i, 'buckle', 'y', 0.007, t + 0.004, t + 0.009, [0, -0.46 + i * 0.09]) for i in [0, 1, 2, 3]]);
local suitFinish = { hide: 'hide-dragon-black', trim: 'leather-chestnut', scale: 'chitin-black', buckle: 'bone', inside: 'screen-black' };
// Under the scales the hide is charcoal, so the black scales stand out from it.
local scaleSuitFinish = suitFinish { hide: 'leather-charcoal' };

[
  // The oversized pair of batch 198's dragonscale gauntlets, 360 mm from cuff to fingertip, laid flat side by side,
  // backs up: hide gloves scaled over the backs and fingers, with wide flared cuffs.
  h.compound('oversized_dragonscale_gauntlets', 0.63, scaled(g.glovePair(scaleGlove, 0.085), 1.2), scaleGloveFinish) + { title: 'Oversized dragonscale gauntlets' }
  + { voxelGrain: 0.004 } + { taxonomy: { category: 'armour', tags: { material: ['leather'], setting: ['fantasy'], slot: ['hands'] } } },

  // A pair of black dragonhide gloves laid flat side by side, backs up, 250 mm from cuff to fingertip, with a
  // red-brown knuckle strip and a bone-buttoned wrist strap.
  h.compound('dragonhide_gloves', 0.27, hideGloves, hideGloveFinish) + { title: 'Dragonhide gloves' }
  + { voxelGrain: 0.004 } + { taxonomy: { category: 'armour', tags: { material: ['leather'], setting: ['fantasy'], slot: ['hands'] } } },

  // The oversized dragonhide gloves, 300 mm from cuff to fingertip.
  h.compound('oversized_dragonhide_gloves', 0.46, scaled(hideGloves, 1.2), hideGloveFinish) + { title: 'Oversized dragonhide gloves' }
  + { voxelGrain: 0.004 } + { taxonomy: { category: 'armour', tags: { material: ['leather'], setting: ['fantasy'], slot: ['hands'] } } },

  // An open-faced black dragonhide helmet 270 mm tall and 265 mm across the skull, standing upright.
  hide('dragonhide_helmet', 0.92) + { title: 'Dragonhide helmet' }
  + { taxonomy: { category: 'armour', tags: { material: ['leather'], setting: ['fantasy'], slot: ['head'] } } },

  // A closed black dragonscale helmet 350 mm tall to its crest and 300 mm across the visor, its visor down.
  scale('dragonscale_helmet', 1.4, false) + { title: 'Dragonscale helmet' }
  + { taxonomy: { category: 'armour', tags: { material: ['leather'], setting: ['fantasy'], slot: ['head'] } } },

  // The same helmet with its visor swung up over the brow, 350 mm tall.
  scale('dragonscale_helmet_visor_up', 1.6, true) + { title: 'Dragonscale helmet, visor up' }
  + { taxonomy: { category: 'armour', tags: { material: ['leather'], setting: ['fantasy'], slot: ['head'] } } },

  // The oversized dragonhide helmet, 320 mm tall and 260 mm across the skull.
  hide('oversized_dragonhide_helmet', 1.6, 1.2) + { title: 'Oversized dragonhide helmet' }
  + { taxonomy: { category: 'armour', tags: { material: ['leather'], setting: ['fantasy'], slot: ['head'] } } },

  // The oversized dragonscale helmet, 385 mm tall to its crest, visor down.
  scale('oversized_dragonscale_helmet', 2.4, false, 1.2) + { title: 'Oversized dragonscale helmet' }
  + { taxonomy: { category: 'armour', tags: { material: ['leather'], setting: ['fantasy'], slot: ['head'] } } },

  // The oversized dragonscale helmet with its visor raised.
  scale('oversized_dragonscale_helmet_visor_up', 1.8, true, 1.2) +{ title: 'Oversized dragonscale helmet with visor raised' }
  + { taxonomy: { category: 'armour', tags: { material: ['leather'], setting: ['fantasy'], slot: ['head'] } } },

  // A one-piece black dragonhide suit laid out flat, 1390 mm from collar to ankle and 1020 mm across the sleeves.
  h.compound('dragonhide_suit', 4.5, suit(false), suitFinish) + { title: 'Dragonhide suit' } + { taxonomy: { category: 'armour', tags: { material: ['leather'], setting: ['fantasy'], slot: ['torso', 'arms', 'legs'] } } },

  // The black dragonscale suit laid out flat, the same cut covered in rows of overlapping scales.
  h.compound('dragonscale_suit', 6, suit(true), scaleSuitFinish) + { title: 'Dragonscale suit' } + { taxonomy: { category: 'armour', tags: { material: ['leather'], setting: ['fantasy'], slot: ['torso', 'arms', 'legs'] } } },

  // The oversized dragonhide suit, 1670 mm from collar to ankle.
  h.compound('oversized_dragonhide_suit', 6, scaled(suit(false), 1.2), suitFinish) + { title: 'Oversized dragonhide suit' } + { taxonomy: { category: 'armour', tags: { material: ['leather'], setting: ['fantasy'], slot: ['torso', 'arms', 'legs'] } } },

  // The oversized dragonscale suit, 1670 mm from collar to ankle.
  h.compound('oversized_dragonscale_suit', 8, scaled(suit(true), 1.2), scaleSuitFinish) + { title: 'Oversized dragonscale suit' } + { taxonomy: { category: 'armour', tags: { material: ['leather'], setting: ['fantasy'], slot: ['torso', 'arms', 'legs'] } } },
]
