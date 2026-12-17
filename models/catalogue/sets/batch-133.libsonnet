local h = import 'packages/thing-authoring-tool/compound.libsonnet';
local fit = import 'packages/thing-authoring-tool/worn-fit.libsonnet';
local box = h.box;
local rad(d) = d * std.pi / 180;

// A hollow shell turned about y from an outside path of [y, r] points running from the rim up to the crown (ending on
// the axis), returned down the inside `t` lower and in, so the helmet stays open underneath.
local shell(id, slot, outside, t, origin=null) =
  local n = std.length(outside);
  local inside = [[outside[n - 1 - i][0] - t, std.max(0, outside[n - 1 - i][1] - (if outside[n - 1 - i][1] == 0 then 0 else t))] for i in std.range(0, n - 1)];
  h.turned(id, slot, 'y', outside + inside + [outside[0]], origin);
// The radius of an outside path of [y, r] points at height y, by straight runs between its points.
local radiusAt(path, y) =
  local n = std.length(path);
  local seg = [i for i in std.range(0, n - 2) if path[i][0] <= y && y <= path[i + 1][0]];
  if std.length(seg) == 0 then (if y < path[0][0] then path[0][1] else path[n - 1][1])
  else
    local i = seg[0], a = path[i], b = path[i + 1];
    a[1] + (b[1] - a[1]) * (y - a[0]) / (b[0] - a[0]);
// The outside radius an arc shell (`arcShell`) draws run i of a [y, r] path at: its ends' mean.
local runRadius(path, i) = (path[i][1] + path[i + 1][1]) / 2;
// A part-round shell between bearings a0 and a1 (0 is +z, the front), stacked from flat arcs, one per run of a [y, r]
// path, `t` thick inward and centred on [0, cz]: visors, bevors, neck guards and ear guards.
local arcShell(prefix, slot, path, t, a0, a1, steps, cz=0) = std.flattenArrays([
  local r = runRadius(path, i);
  h.crescent('%s-%d' % [prefix, i], slot, r - t, r, a0, a1, steps, path[i][0], path[i + 1][0], 0, cz)
  for i in std.range(0, std.length(path) - 2)
]);
// The outside of a sphere centred at height cy, radius R, from bearing-free height y0 to its top, as a [y, r] path.
local spherePath(cy, R, y0, n=8) =
  local p0 = std.asin(std.max(-1, std.min(1, (y0 - cy) / R)));
  [[cy + R * std.sin(p0 + (std.pi / 2 - p0) * i / n), R * std.cos(p0 + (std.pi / 2 - p0) * i / n)] for i in std.range(0, n)];
// A raised strip `t` proud and `w` wide laid over a [y, r] path in the front-back plane (plane 'z') or the side plane
// (plane 'x'), on one side (`sign`): combs, crossing bands and ribs.
local rib(prefix, slot, path, t, w, plane, sign, cz=0) = [
  local a = path[i], b = path[i + 1];
  local pts = [[a[0], a[1]], [b[0], b[1]], [b[0], b[1] + t], [a[0], a[1] + t]];
  if plane == 'z' then h.prism('%s-%d' % [prefix, i], slot, 'x', [[p[0], cz + sign * p[1]] for p in pts], -w / 2, w / 2)
  else h.prism('%s-%d' % [prefix, i], slot, 'z', [[sign * p[1], p[0]] for p in pts], cz - w / 2, cz + w / 2)
  for i in std.range(0, std.length(path) - 2)
];
// A comb standing `ht` proud of a sphere of radius R centred at height cy, in the front-back plane, from bearing a0 to
// a1 degrees (0 is straight up, positive toward +z), `w` wide. Over a sphere drawn taller than it is long, its radii
// up are `rise` longer than its radii along z.
local comb(prefix, slot, cy, R, ht, a0, a1, w, steps=10, rise=0) = [
  local p(r, k) = local a = rad(a0 + (a1 - a0) * k / steps); [cy + (r + rise) * std.cos(a), r * std.sin(a)];
  h.prism('%s-%d' % [prefix, i], slot, 'x', [p(R - 0.003, i), p(R + ht, i), p(R + ht, i + 1), p(R - 0.003, i + 1)], -w / 2, w / 2)
  for i in std.range(0, steps - 1)
];
// A rivet head on the outside of a round shell at bearing `b` and height y, radius r from the axis.
local rivet(id, slot, r, b, y, s=0.007, cz=0) =
  local x = r * std.sin(rad(b)), z = cz + r * std.cos(rad(b));
  box(id, slot, [x - s / 2, y - s / 2, z - s / 2], [x + s / 2, y + s / 2, z + s / 2]);
// A pivot boss on each side at height y, `r` across and standing out from x = ±x0.
local bosses(slot, x0, y, r=0.012, len=0.008) = [
  local from = if i == 0 then x0 else -x0 - len;
  h.cylinder('boss-%d' % i, slot, 'x', r, from, from + len, [y, 0])
  for i in [0, 1]
];

// A close helm standing on its gorget edge, face on +z: a round skull with a comb, a neck guard round the back, a
// bevor over the chin and a two-part visor with an eye slit between them, pivoting on bosses at the temples. Sizes:
// 'light' is plain and close-fitting, 'heavy' has a tall comb, a brow reinforce and a second gorget lame. A raised
// visor lies up over the brow and leaves the face open between the bevor and the skull. Worn, the eye slit lies over
// the eyes, raised or not, and the helm is drawn wide and tall enough to hold the head there (`fit.headStretch`), its
// plates at their own gauge.
//
// `closeHelmShape` gives the helm's plan and pieces at a stretch, and what it is fitted by; the plan is the lowered
// visor's either way, so the helms of one weight share one fit (`closeHelmFits`) and are drawn the same size.
local closeHelmShape(weight, raised) =
  local heavy = weight == 'heavy', light = weight == 'light';
  local R = if light then 0.105 else 0.11, cy = 0.22, t = if heavy then 0.006 else 0.005;
  local back = [[0.0, R + 0.012], [0.02, R + 0.002], [0.05, R - 0.022], [0.1, R - 0.022], [0.16, R - 0.008], [cy, R]];
  local bevor = [[0.0, R + 0.01], [0.02, R], [0.06, R - 0.01], [0.1, R + 0.002], [0.13, R + 0.008]];
  local slitY = [0.208, 0.226];
  // How far either way of the front the slit lies open; the skull's inside starts at its top, so nothing stands behind
  // it but the face.
  local slitOpen = 68;
  // The neck guard's bearings and its flat sides; the bevor's and the lowered visor's, and how far forward of the
  // axis each is centred; the lowered visor's upper plate's, centred on the axis; the brim's, joining the neck guard
  // to the skull round the back.
  local neckArc = [92, 268], neckSteps = 14, brimArc = [slitOpen, 360 - slitOpen], brimSteps = 16;
  // How far the brim laps over the neck guard below and the skull above, and how far it stands proud of the skull,
  // as drawn.
  local brimLap = 0.004, brimProud = 0.002;
  local frontArc = [-106, 106], frontSteps = 16, bevorCz = 0.008, visorCz = 0.014, upperArc = [-100, 100], upperSteps = 14;
  local combH = if heavy then 0.03 else if light then 0.008 else 0.018;
  local grain = 0.004;
  // The helm drawn at stretch f: the plan it encloses at height y, and its pieces.
  local drawn(f) =
    local y = f.y, r = f.r;
    local slit = f.band(slitY);
    // The skull's outside, from where its inside, `t` lower, starts at the slit's top.
    local skull = f.path(spherePath(cy, R, f.unY(slit[1] + t))), backD = f.path(back), bevorD = f.path(bevor);
    local vr = r(R + 0.012), cz = r(visorCz), brim = [y(cy) - brimLap, skull[0][0] + brimLap];
    // The lowered visor's runs below, across and above the slit.
    local visorLow = [[y(0.13), vr - 0.004], [y(0.17), vr], [slit[0], vr]], visorSlit = [[slit[0], vr], [slit[1], vr]];
    local visorHigh = [[slit[1], vr], [y(0.245), vr - 0.004], [y(0.265), r(R) - 0.002]];
    local visorDown = arcShell('visor-low', 'steel', visorLow, t, frontArc[0], frontArc[1], frontSteps, cz)
                      + arcShell('slit-l', 'steel', visorSlit, t, frontArc[0], -slitOpen, 4, cz)
                      + arcShell('slit-r', 'steel', visorSlit, t, slitOpen, frontArc[1], 4, cz)
                      + arcShell('visor-up', 'steel', visorHigh, t, upperArc[0], upperArc[1], upperSteps)
                      + local lift = f.band([0.16, 0.168]); [box('lift', 'rivet', [0.03, lift[0], vr + 0.004], [0.05, lift[1], vr + 0.016])];
    // Raised, the visor lies over the brow a little proud of the skull, its slit edge at the top.
    local over(v) = r(std.sqrt(std.max(0, R * R - (v - cy) * (v - cy)))) + 0.012;
    local visorUp = arcShell('visor-raised', 'steel', [[y(v), over(v)] for v in [0.228, 0.245, 0.262, 0.28, 0.296]], t, -84, 84, 14)
                    + local lift = f.band([0.232, 0.24]); [box('lift', 'rivet', [0.03, lift[0], over(0.232) - 0.004], [0.05, lift[1], over(0.232) + 0.008])];
    // The inside faces of an arc shell's runs (`arcShell`).
    local arcWalls(path, a0, a1, steps, cz=0) = [
      fit.arcWall(runRadius(path, i) - t, a0, a1, steps, path[i][0], path[i + 1][0], cz)
      for i in std.range(0, std.length(path) - 2)
    ];
    // Below the skull the head is held by the neck guard, the brim, the bevor and the lowered visor, its slit closed as
    // the visor's own round, each by its inside face. Both twins take the lowered visor, so they are drawn the same size.
    local walls = fit.wallsPlan(
      arcWalls(backD, neckArc[0], neckArc[1], neckSteps)
      + [fit.arcWall(r(R) - t, brimArc[0], brimArc[1], brimSteps, brim[0], brim[1])]
      + arcWalls(bevorD, frontArc[0], frontArc[1], frontSteps, r(bevorCz))
      + arcWalls(visorLow + visorSlit[1:], frontArc[0], frontArc[1], frontSteps, cz)
      + arcWalls(visorHigh, upperArc[0], upperArc[1], upperSteps)
    );
    // The skull's inside: its outside moved `t` down and in.
    local skullIn = [[q[0] - t, std.max(0, q[1] - t)] for q in skull];
    {
      // Inside the walls, then inside the skull.
      inside(v)::
        if v < y(0) then null
        else if v < skullIn[0][0] then walls(v)
        else fit.profilePlan(skullIn)(v),
      pieces:
        [shell('skull', 'steel', skull, t)]
        + h.crescent('skull-brim', 'steel', r(R) - t, r(R) + brimProud, brimArc[0], brimArc[1], brimSteps, brim[0], brim[1])
        + arcShell('neck', 'steel', backD, t, neckArc[0], neckArc[1], neckSteps)
        + arcShell('bevor', 'steel', bevorD, t, frontArc[0], frontArc[1], frontSteps, r(bevorCz))
        + (if raised then visorUp else visorDown)
        + bosses('rivet', r(R) + (if raised then 0.008 else 0.012), brim[0])
        + comb('comb', 'steel', y(cy), r(R), combH, -100, if raised then 40 else 72, 0.006, 12, rise=y(cy + R) - y(cy) - r(R))
        + [h.prism('keel', 'steel', 'x', [[y(0.03), r(R)], [y(0.03), r(R) + 0.016], [y(0.13), r(R) + 0.044]] + (if raised then [[y(0.13), r(R)]] else [[y(0.195), r(R) + 0.058], [y(0.206), r(R) + 0.05], [y(0.206), r(R)]]), -0.007, 0.007)]
        + [rivet('rivet-n-%d' % b, 'rivet', r(R) + 0.006, b, y(0.08), 0.006) for b in [130, 180, 230]]
        + (if heavy then
             arcShell('brow', 'steel', [[skull[0][0], r(R) + 0.004], [y(cy + 0.035), r(std.sqrt(R * R - 0.035 * 0.035)) + 0.004]], 0.006, -70, 70, 10)
             + [h.hollowCylinder('lame', 'steel', 'y', r(R) - 0.002, r(R) + 0.016, y(0), y(0) + 0.022)]
           else [])
        + (if light then [] else [rivet('rivet-b-%d' % b, 'rivet', r(R) + 0.008, b, y(0.03), 0.006, r(0.004)) for b in [-60, -30, 30, 60]]),
    };
  { drawn: drawn, seat: fit.sight(slitY), span: [0, cy + R], grain: grain };
// The close helms' fits by weight, each found once for every helm of that weight.
local closeHelmFits = {
  [weight]: local s = closeHelmShape(weight, false); fit.headStretch(s.seat, function(f) s.drawn(f).inside, s.span, s.grain)
  for weight in ['light', 'standard', 'heavy']
};
local closeHelm(id, mass, steel, weight, raised) =
  local s = closeHelmShape(weight, raised), f = closeHelmFits[weight];
  h.compound(id, mass, s.drawn(f).pieces, { steel: steel, rivet: 'steel-bright' })
  + { anchors: f.anchorAt(id), voxelGrain: s.grain };

// Shapes shared by the open helmets.
local nasalPath = [[0.05, 0.1], [0.09, 0.101], [0.14, 0.09], [0.19, 0.06], [0.23, 0.026], [0.248, 0]];
local turbanPath = [[0.07, 0.104], [0.11, 0.111], [0.15, 0.104], [0.19, 0.084], [0.23, 0.052], [0.26, 0.022], [0.275, 0]];
local sheetPath = [[0, 0.106], [0.06, 0.108], [0.11, 0.1], [0.15, 0.078], [0.18, 0.044], [0.192, 0]];

[
  // A close helm of hardened steel with its visor raised, standing on its gorget edge, 336 mm across, 364 mm front
  // to back and 408 mm tall: the visor lies up over the brow and the face shows open above the bevor.
  closeHelm('hardened_steel_close_helm_visor_up', 3.5, 'steel-hardened', 'standard', true) + { title: 'Hardened steel close helm, visor up' } + { taxonomy: { category: 'armour', tags: { material: ['metal'], setting: ['medieval'], slot: ['head'] } } },
  // A plain light close helm of hardened steel, visor down, 344 mm across, 376 mm front to back and 396 mm tall.
  closeHelm('hardened_steel_light_close_helm', 3.1, 'steel-hardened', 'light', false) + { title: 'Hardened steel light close helm' } + { taxonomy: { category: 'armour', tags: { material: ['metal'], setting: ['medieval'], slot: ['head'] } } },
  // The light close helm with its visor raised, 336 mm across, 360 mm front to back and 396 mm tall.
  closeHelm('hardened_steel_light_close_helm_visor_up', 3.1, 'steel-hardened', 'light', true) + { title: 'Hardened steel light close helm, visor up' } + { taxonomy: { category: 'armour', tags: { material: ['metal'], setting: ['medieval'], slot: ['head'] } } },
  // A close helm of high-carbon steel, visor down, 344 mm across, 376 mm front to back and 408 mm tall.
  closeHelm('high_carbon_steel_close_helm', 3.6, 'steel-blued', 'standard', false) + { title: 'High-carbon steel close helm' } + { taxonomy: { category: 'armour', tags: { material: ['metal'], setting: ['medieval'], slot: ['head'] } } },
  // A heavy close helm of high-carbon steel, visor down: a tall comb, a brow reinforce and a second gorget lame,
  // 344 mm across, 388 mm front to back and 424 mm tall.
  closeHelm('high_carbon_steel_heavy_close_helm', 4.6, 'steel-blued', 'heavy', false) + { title: 'High-carbon steel heavy close helm' } + { taxonomy: { category: 'armour', tags: { material: ['metal'], setting: ['medieval'], slot: ['head'] } } },
  // The heavy close helm with its visor raised, 336 mm across, 376 mm front to back and 424 mm tall.
  closeHelm('high_carbon_steel_heavy_close_helm_visor_up', 4.4, 'steel-blued', 'heavy', true) + { title: 'High-carbon steel heavy close helm, visor up' } + { taxonomy: { category: 'armour', tags: { material: ['metal'], setting: ['medieval'], slot: ['head'] } } },

  // A conical nasal helm of hardened steel set level on its nasal bar and leather chin straps, 216 mm across and
  // 248 mm tall: a pointed bowl with a riveted rim band, crossing bands over the crown and a bar down over the nose.
  h.compound('hardened_steel_nasal_helm', 1.6,
             [
               shell('bowl', 'steel', nasalPath, 0.003),
               h.hollowCylinder('rim', 'steel', 'y', 0.098, 0.106, 0.05, 0.072),
               h.hollowCylinder('liner', 'leather', 'y', 0.09, 0.097, 0.052, 0.082),
               box('nasal', 'steel', [-0.013, 0, 0.1], [0.013, 0.075, 0.108]),
               box('nasal-tip', 'steel', [-0.009, 0, 0.1], [0.009, 0.01, 0.111]),
             ]
             + std.flattenArrays([rib('band-%s' % n[0], 'steel', [[p[0], p[1]] for p in nasalPath[1:]], 0.005, 0.02, n[1], n[2]) for n in [['f', 'z', 1], ['b', 'z', -1], ['l', 'x', 1], ['r', 'x', -1]]])
             + [rivet('rivet-%d' % b, 'rivet', 0.108, b, 0.061, 0.006) for b in [15 + 30 * k for k in std.range(0, 11)]]
             + [box('strap-%d' % i, 'leather', [s * 0.093 - 0.002, 0, -0.012], [s * 0.093 + 0.002, 0.06, 0.012]) for i in [0, 1] for s in [[1, -1][i]]],
             { steel: 'steel-hardened', rivet: 'steel-bright', leather: 'leather-brown' }) + { title: 'Hardened steel nasal helm' }
  + { voxelGrain: 0.004 } + { taxonomy: { category: 'armour', tags: { material: ['metal'], setting: ['medieval'], slot: ['head'] } } },

  // A fluted turban helmet of hardened steel standing on its ear guards and nasal bar, 232 mm across and 312 mm tall:
  // a tall onion-shaped bowl twisted with spiral flutes, a spike finial, a banded rim, a sliding nasal bar in a
  // bracket over the brow and a curved guard over each ear.
  h.compound('hardened_steel_turban_helmet', 2.1,
             [
               shell('bowl', 'steel', turbanPath, 0.003),
               h.hollowCylinder('rim', 'steel', 'y', 0.104, 0.112, 0.07, 0.1),
               h.turned('finial', 'steel', 'y', [[0, 0], [0, 0.016], [0.012, 0.012], [0.04, 0.003], [0.05, 0]], [0, 0.268, 0]),
               box('nasal', 'steel', [-0.008, 0.0, 0.113], [0.008, 0.16, 0.12]),
               box('bracket', 'rivet', [-0.016, 0.1, 0.11], [0.016, 0.118, 0.124]),
               box('nasal-stop', 'steel', [-0.012, 0.16, 0.113], [0.012, 0.168, 0.122]),
             ]
             + arcShell('ear-l', 'steel', [[0.0, 0.112], [0.04, 0.11], [0.08, 0.108]], 0.004, 62, 118, 6)
             + arcShell('ear-r', 'steel', [[0.0, 0.112], [0.04, 0.11], [0.08, 0.108]], 0.004, 242, 298, 6)
             // Twelve flutes climb from the rim to the crown, each turning 50 degrees on the way up.
             + std.flattenArrays([
               [
                 local y = 0.1 + 0.15 * i / 10, r = radiusAt(turbanPath, y + 0.0075);
                 h.crescent('flute-%d-%d' % [k, i], 'steel', r - 0.003, r + 0.005, k * 30 + 5 * i, k * 30 + 5 * i + 8, 1, y, y + 0.015)[0]
                 for i in std.range(0, 9)
               ]
               for k in std.range(0, 11)
             ]),
             { steel: 'steel-hardened', rivet: 'steel-bright' }) + { title: 'Hardened steel turban helmet' }
  + { voxelGrain: 0.004 } + { taxonomy: { category: 'armour', tags: { material: ['metal'], setting: ['medieval'], slot: ['head'] } } },

  // A crude open-faced helmet hammered from hardened sheet steel, sitting on its rim, 240 mm across and 196 mm tall:
  // a deep bowl crossed by two riveted straps, a riveted brow band and a padded cotton lining showing at the rim.
  h.compound('hardened_sheet_steel_helmet', 2.1,
             [
               shell('bowl', 'steel', sheetPath, 0.004),
               h.hollowCylinder('band', 'steel', 'y', 0.104, 0.113, 0, 0.03),
               h.hollowCylinder('lining', 'cloth', 'y', 0.088, 0.103, 0.004, 0.054),
               h.hollowCylinder('lining-roll', 'cloth', 'y', 0.086, 0.106, 0, 0.012),
             ]
             + std.flattenArrays([rib('strap-%s' % n[0], 'steel', sheetPath[1:], 0.005, 0.03, n[1], n[2]) for n in [['f', 'z', 1], ['b', 'z', -1], ['l', 'x', 1], ['r', 'x', -1]]])
             + [rivet('rivet-band-%d' % b, 'rivet', 0.114, b, 0.015, 0.008) for b in [20, 70, 110, 160, 200, 250, 290, 340]]
             + [rivet('rivet-strap-%d-%d' % [b, k], 'rivet', radiusAt(sheetPath, [0.06, 0.12][k]) + 0.006, b, [0.06, 0.12][k], 0.008) for b in [0, 90, 180, 270] for k in [0, 1]],
             { steel: 'steel-hardened', rivet: 'steel-bright', cloth: 'cloth-canvas' }) + { title: 'Hardened sheet steel helmet' }
  + { voxelGrain: 0.004 } + { taxonomy: { category: 'armour', tags: { material: ['metal'], setting: ['medieval'], slot: ['head'] } } },

  // A flat-topped great helm of hardened sheet steel, the bucket kind, standing on its rim, 288 mm across and 348 mm
  // tall: a straight drum riveted at a seam, a shallow domed lid, two eye slits either side of a centre strap that
  // runs down the face as a cross, breathing holes low on the wearer's right and a cotton lining at the rim. Worn, the
  // eye slits lie over the eyes, and the helm is drawn large enough to hold the head there.
  local gr = 0.118, gt = 0.006, slitY = [0.19, 0.206], lid = { y0: 0.27, ht: 0.03, t: 0.004 }, drumSteps = 48, greatGrain = 0.004;
  // The helm drawn at stretch f: the round it encloses at height y, and its pieces.
  local greatHelm(f) =
    local y = f.y, R = f.r(gr), foot = y(0), slit = f.band(slitY), breaths = f.band([0.09, 0.104]);
    local lidY0 = y(lid.y0), lidHt = y(lid.y0 + lid.ht) - lidY0, lidRim = f.band([0.262, 0.274]);
    local wall(prefix, y0, y1, a0, a1, n) = arcShell(prefix, 'steel', [[y0, R], [y1, R]], gt, a0, a1, n);
    {
      // Inside the drum, its flat sides in from the round they are drawn on, then inside the lid.
      inside(v)::
        if v < foot then null
        else fit.roundPlan(if v < lidY0 then (R - gt) * fit.chord(360, drumSteps) else fit.domeInside(R, lidHt, lid.t, lidY0, v)),
      pieces:
        wall('wall-low', foot, breaths[0], 0, 360, drumSteps)
        // Breathing holes low on the wearer's right, at bearings -50 to -14.
        + wall('breath-row', breaths[0], breaths[1], -14, 310, 40) + wall('breath-a', breaths[0], breaths[1], -44, -38, 1)
        + wall('breath-b', breaths[0], breaths[1], -32, -26, 1) + wall('breath-c', breaths[0], breaths[1], -20, -14, 1)
        + wall('wall-mid', breaths[1], slit[0], 0, 360, drumSteps)
        + wall('slit-back', slit[0], slit[1], 62, 298, 32) + wall('slit-bar', slit[0], slit[1], -7, 7, 1)
        + wall('wall-top', slit[1], lidY0, 0, 360, drumSteps)
        + [
          h.dome('lid', 'steel', R, lidHt, lid.t, 'y', [0, lidY0, 0]),
          h.hollowCylinder('lid-rim', 'steel', 'y', R - 0.002, R + 0.004, lidRim[0], lidRim[1]),
          h.hollowCylinder('foot', 'steel', 'y', R - 0.002, R + 0.004, foot, foot + 0.016),
          box('cross-v', 'steel', [-0.014, foot + 0.016, R - 0.002], [0.014, lidRim[0], R + 0.005]),
          box('seam', 'steel', [-0.008, foot + 0.016, -R - 0.005], [0.008, lidRim[0], -R + 0.002]),
          h.hollowCylinder('lining', 'cloth', 'y', R - 0.016, R - 0.003, foot + 0.004, foot + 0.044),
        ]
        + arcShell('brow', 'steel', [[slit[1], R + 0.006], [slit[1] + 0.02, R + 0.006]], 0.008, -62, 62, 10)
        + [rivet('rivet-v-%d' % i, 'rivet', R + 0.006, 0, y(0.04 + 0.05 * i), 0.007) for i in [0, 1, 2]]
        + [rivet('rivet-s-%d' % i, 'rivet', R + 0.006, 180, y(0.04 + 0.05 * i), 0.007) for i in [0, 1, 2, 3, 4]]
        + [rivet('rivet-brow-%d' % b, 'rivet', R + 0.01, b, slit[1] + 0.01, 0.006) for b in [-50, -25, 25, 50]],
    };
  local greatFit = fit.headStretch(fit.sight(slitY), function(f) greatHelm(f).inside, [0, lid.y0 + lid.ht], greatGrain);
  h.compound('hardened_sheet_steel_great_helm', 3.2, greatHelm(greatFit).pieces,
             { steel: 'steel-hardened', rivet: 'steel-bright', cloth: 'cloth-canvas' }) + { title: 'Hardened sheet steel great helm' }
  + { anchors: greatFit.anchorAt('hardened_sheet_steel_great_helm'), voxelGrain: greatGrain }
  + { taxonomy: { category: 'armour', tags: { material: ['metal'], setting: ['medieval'], slot: ['head'] } } },

  // A traditional firefighter's helmet sitting on its brim, 304 mm front to back, 312 mm across and 196 mm tall: a
  // red domed crown with a ridge and side ribs, a brim short at the front and long and sloping at the back to shed
  // water, a brass edge, a brass holder on the brow and a black leather front shield with a white number plate.
  local cz = -0.02, crown = [[0.03, 0.102], [0.08, 0.1], [0.12, 0.086], [0.15, 0.06], [0.168, 0.03], [0.172, 0]];
  local brimR(b) = 0.12 + 0.06 * (1 - std.cos(rad(b))) / 2, brimY(b) = 0.026 * (1 + std.cos(rad(b))) / 2;
  h.compound('firefighter_helmet', 1.2,
             [shell('crown', 'shell', crown, 0.005, [0, 0, cz])]
             + std.flattenArrays([
               local b = 15 * i, r = brimR(b + 7.5), y = brimY(b + 7.5);
               h.crescent('brim-%d' % i, 'shell', 0.096, r, b, b + 15, 1, y, y + 0.008, 0, cz)
               + h.crescent('edge-%d' % i, 'trim', r - 0.006, r + 0.002, b, b + 15, 1, y, y + 0.012, 0, cz)
               for i in std.range(0, 23)
             ])
             + rib('ridge-f', 'shell', crown[1:], 0.01, 0.014, 'z', 1, cz) + rib('ridge-b', 'shell', crown[1:], 0.01, 0.014, 'z', -1, cz)
             + rib('rib-l', 'shell', crown[1:5], 0.006, 0.01, 'x', 1, cz) + rib('rib-r', 'shell', crown[1:5], 0.006, 0.01, 'x', -1, cz)
             + [
               h.prism('shield', 'leather', 'z', [[-0.055, 0.03], [0.055, 0.03], [0.062, 0.13], [0.04, 0.17], [-0.04, 0.17], [-0.062, 0.13]], 0.086, 0.094),
               box('plate', 'plate', [-0.03, 0.08, 0.094], [0.03, 0.12, 0.098]),
               box('holder', 'trim', [-0.014, 0.15, 0.056], [0.014, 0.19, 0.094]),
               box('holder-head', 'trim', [-0.022, 0.175, 0.07], [0.022, 0.195, 0.096]),
             ],
             { shell: 'plastic-red', trim: 'brass-dull', leather: 'leather-black', plate: 'paint-white' }) + { title: 'Firefighter helmet' }
  + { voxelGrain: 0.004 } + { taxonomy: { category: 'armour', keywords: ['firefighting'], tags: { material: ['plastic', 'metal'], setting: ['modern'], slot: ['head'] } } },
]
