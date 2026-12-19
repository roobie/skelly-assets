// The plate armet of the plate kit (models/kits/plate.libsonnet): a rounded skull with a low comb, a neck flange, and a
// pointed visor over a vision slit with breaths below, solid round the head. Worn, the slit lies over the eyes and the
// armet is drawn as little bigger than authored as holds the head there (worn-fit.libsonnet, `headStretch`), each
// fitting standing on the face of the skull it meets. It is drawn here rather than in its kit so that a figure wearing
// it without the doll, such as the warrior statue, seats it where its stretch puts it: `base`, the height of its frame
// in the bust's head frame.
local fit = import 'packages/thing-authoring-tool/worn-fit.libsonnet';
local h = import 'packages/thing-authoring-tool/compound.libsonnet';
local slit = [0.178, 0.192];
local grain = 0.006;
local sides = 16;
local round(piece) = piece + { sides: sides };
// The skull's radius and its foot's and top's heights as found; the crown rises `crown` over the top.
local radius = 0.141, foot = 0.011, top = 0.284, crown = 0.085;
// The armet drawn at stretch f: the section of its solid at height v, which is what holds the head, and its pieces.
local drawn(f) =
  local y = f.y, r = f.r(radius), base = y(foot), rim = y(top), crownBase = y(top - 0.005);
  local crownHt = y(top - 0.005 + crown) - crownBase, sight = f.band(slit);
  {
    plan(v):: fit.roundPlan(fit.chord(360, sides) * (
      if v < base - 0.03 then 0
      else if v < base + 0.004 then r + 0.015
      else if v < rim - 0.015 then r
      else if v <= rim then r + 0.007
      else fit.domeInside(r, crownHt, 0, crownBase, v)
    )),
    pieces: [
      round(h.cylinder('flange', 'trim', 'y', r + 0.015, base - 0.03, base + 0.004)),
      round(h.cylinder('shell', 'plate', 'y', r, base, rim)),
      round(h.dome('crown', 'plate', r, crownHt, 0.014, 'y', [0, crownBase, 0])),
      round(h.cylinder('brim', 'trim', 'y', r + 0.007, rim - 0.015, rim)),
      h.box('comb', 'trim', [-0.012, rim, -(r - 0.015)], [0.012, rim + 0.055, r - 0.025]),
      // Pointed visor, hinged at the sides, over the eye slit, finished rubber-black.
      h.prism('visor', 'plate', 'x', [
        [y(0.15), r - 0.02],
        [y(0.25), r - 0.02],
        [y(0.255), r + 0.005],
        [y(0.215), r + 0.05],
        [y(0.15), r + 0.035],
      ], -f.r(0.1), f.r(0.1)),
      h.prism('bevor', 'plate', 'x', [
        [base, r - 0.02],
        [y(0.15), r - 0.02],
        [y(0.15), r + 0.03],
        [base + 0.07, r + 0.07],
        [base + 0.01, r + 0.035],
      ], -f.r(0.09), f.r(0.09)),
      h.box('slit', 'lens', [-f.r(0.085), sight[0], r - 0.023], [f.r(0.085), sight[1], r - 0.013]),
      h.box('visor-ridge', 'trim', [-0.01, y(0.15), r + 0.035], [0.01, y(0.245), r + 0.055]),
    ] + [
      local x = 0.02 + (i % 2) * 0.03, row = (i - i % 2) * 0.017;
      h.box('breath-%d' % i, 'lens', [x - 0.014, base + 0.035 + row, r + 0.05],
            [x - 0.004, base + 0.043 + row, r + 0.065])
      for i in [0, 1, 2, 3]
    ] + [
      round(h.cylinder('pivot-%d' % i, 'rivet', 'x', 0.02, [-(r + 0.03), r + 0.003][i], [-(r + 0.003), r + 0.03][i],
                       [y(0.18), 0]))
      for i in [0, 1]
    ],
  };
local f = fit.headStretch(fit.sight(slit), function(f) drawn(f).plan, [foot - 0.03, top - 0.005 + crown], grain);
{
  grain: grain,
  pieces: drawn(f).pieces,
  anchorAt(id):: f.anchorAt(id),
  base: -f.base,
}
