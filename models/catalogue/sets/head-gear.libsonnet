// Head gear in the worn frame: origin at the centre of deadvox's head region, y up, the face toward +z, the wearer's
// left at +x. Clearances are measured against the player bust's head (`avatar.libsonnet`, `bust`).
local band = import 'models/head-band.libsonnet';
local bust = import 'models/measures/bust.libsonnet';
local fit = import 'packages/thing-authoring-tool/worn-fit.libsonnet';
local compound = import 'packages/thing-authoring-tool/compound.libsonnet';
local params(values) = { [key]: std.toString(values[key]) for key in std.objectFields(values) };
local box(id, slot, min, max) = { id: id, kind: 'box', slot: slot, min: min, max: max };
local turned(id, slot, axis, profile, origin) = { id: id, kind: 'turned', slot: slot, axis: axis, profile: profile, origin: origin };
local disc(radius, length) = [[0, 0], [0, radius], [length, radius], [length, 0], [0, 0]];
// A ring sector between two bearings, in degrees from the face toward the left, as y prisms; a y prism's profile is
// (z, x), so a point at bearing b and radius r is [r cos b, r sin b] and rising bearings wind counterclockwise.
local rad(degrees) = degrees * std.pi / 180;
local at(r, b, z0) = [z0 + r * std.cos(rad(b)), r * std.sin(rad(b))];
local arc(id, slot, radii, bearings, step, heights, z0) = [
  {
    id: '%s_%d' % [id, i],
    kind: 'prism',
    slot: slot,
    axis: 'y',
    profile: [at(radii[1], a, z0), at(radii[1], a + step, z0), at(radii[0], a + step, z0), at(radii[0], a, z0)],
    start: heights[0],
    end: heights[1],
  }
  for i in std.range(0, std.floor((bearings[1] - bearings[0]) / step) - 1)
  for a in [bearings[0] + i * step]
];

// The riot helmet as found, in the head frame: heights, plan radii and bearings, in degrees from the face toward the
// left. Worn, its dome's rim lies at the hairline, and it is drawn as little bigger than authored as keeps clear of the
// head there (`fit.headStretch`), its shell, visor and curtain at their own gauge.
local found = {
  // The grain the helmet is drawn at.
  grain: 0.01,
  // The shell's inside, the padding's room off the hair within it, and its gauge.
  inner: 0.136,
  wall: 0.013,
  // The face opening's top edge, above the eyes.
  brow: 0.056,
  // The dome rises from the hairline, where the hair begins to round over, `crown` high inside.
  domeBase: 0.0785,
  crown: 0.094,
  skirtBottom: -0.03,
  // The face opening's half-width, either side of the face.
  opening: 70,
  pivotBearing: 100,
  pivotHeight: 0.038,
  // The visor clears the band it hinges from, and reaches below the chin, so a blow from the front meets it rather
  // than the jaw.
  visorGap: 0.009,
  visorWall: 0.006,
  visorBottom: -0.1495,
  visorTop: 0.042,
  // The curtain flares out just above the chin and falls past it, so it covers the nape.
  curtainFlare: -0.0945,
  curtainBottom: -0.1445,
  // The chin strap's inside, either side of the jaw, its span front to back, in front of the ear lobe, the strap's
  // top and the tab joining it to the shell.
  strapX: 0.088,
  strapZ: [0, 0.02],
  strapTop: -0.025,
  strapTab: [-0.035, -0.02],
};
// The dome is turned in the shell's ten-degree facets, so its rim meets the skirt's and the forehead's.
local domeSides = 36;
local domeSteps = 8;
// The helmet's sizes drawn at stretch f, its chin cup's top at the room it keeps under the chin.
local sized(f) = {
  local y = f.y,
  local r = f.r,
  inner: r(found.inner),
  outer: self.inner + found.wall,
  brow: y(found.brow),
  domeBase: y(found.domeBase),
  crownInner: y(found.domeBase + found.crown) - self.domeBase,
  crownOuter: self.crownInner + found.wall,
  skirtBottom: y(found.skirtBottom),
  pivotHeight: y(found.pivotHeight),
  visorInner: self.outer + found.visorGap,
  visorOuter: self.visorInner + found.visorWall,
  visorBottom: y(found.visorBottom),
  visorTop: y(found.visorTop),
  curtainFlare: y(found.curtainFlare),
  curtainBottom: y(found.curtainBottom),
  strapX: r(found.strapX),
  strapZ: [r(found.strapZ[0]), r(found.strapZ[0]) + found.strapZ[1] - found.strapZ[0]],
  strapTop: y(found.strapTop),
  strapTab: f.band(found.strapTab),
};
// A squared dome, a superellipse of exponent four: a round dome low enough to look right would cut the hair's crown.
// Its inside, [height, radius] points up from its rim, then the whole section.
local domePoint(r, height, i) = [height * std.sqrt(std.sin(rad(90 * i / domeSteps))), r * std.sqrt(std.cos(rad(90 * i / domeSteps)))];
local domeInside(s) = [domePoint(s.inner, s.crownInner, i) for i in std.range(0, domeSteps)];
local dome(s) =
  // Material lies left of travel: in along the rim, up the inside, then down the outside.
  domeInside(s)
  + [domePoint(s.outer, s.crownOuter, domeSteps - i) for i in std.range(0, domeSteps)]
  + [domePoint(s.inner, s.crownInner, 0)];
// What keeps clear of the head: the dome's inside over the hairline, and below it the nearest of the walls round the
// head, the face left open between them. The chin straps run down to the chin cup, which lies under the room under the
// chin, so below the head they may be taken to run on as far as the helmet reaches.
local clearPlan(s) =
  local o = found.opening, p = found.pivotBearing;
  local walls = [
    fit.arcWall(s.inner, o, 360 - o, (360 - 2 * o) / 10, s.skirtBottom, s.domeBase),
    fit.arcWall(s.inner, -o, o, 2 * o / 10, s.brow, s.domeBase),
    fit.arcWall(s.outer + 0.004, -p, p, 2 * p / 10, s.pivotHeight - 0.014, s.brow),
    fit.arcWall(s.visorInner, -90, 90, 18, s.visorBottom, s.visorTop),
    fit.arcWall(s.inner + 0.005, p, 360 - p, (360 - 2 * p) / 20, s.curtainFlare, s.skirtBottom + 0.005),
    fit.arcWall(s.outer - 0.002, p, 360 - p, (360 - 2 * p) / 20, s.curtainBottom, s.curtainFlare),
  ] + [
    fit.wall([s.visorBottom, s.strapTab[1]], [[side * s.strapX, s.strapZ[0]], [side * s.strapX, s.strapZ[1]]])
    for side in [-1, 1]
  ];
  local below = fit.wallsPlan(walls, open=true);
  local above = fit.profilePlan([[q[0], fit.chord(360, domeSides) * q[1]] for q in domeInside(s)], s.domeBase);
  function(v) if v >= s.domeBase then above(v) else below(v);
local riotFit = fit.headStretch({ y: found.domeBase, at: 'brow' }, function(f) clearPlan(sized(f)), [found.visorBottom, found.domeBase + found.crown + found.wall], found.grain);
// The helmet's frame stays the head frame however it is stretched, so a seat that places it there holds.
local riotRise = -(riotFit.base + bust.headFrameRise);
// The chin cup's top keeps the room under the chin.
local riot = sized(riotFit) { cupTop: riotFit.underChin, cupBottom: self.cupTop - 0.013 };
local pivotZ = (riot.visorInner - 0.01) * std.cos(rad(found.pivotBearing));
local pivot(side) = [
  turned('pivot_%s' % side, 'shell', 'x', disc(0.022, 0.022), [if side == 'left' then riot.outer - 0.004 else -(riot.outer - 0.004) - 0.022, riot.pivotHeight, pivotZ]),
  turned('pivot_knob_%s' % side, 'metal', 'x', disc(0.009, 0.008), [if side == 'left' then riot.outer + 0.018 else -(riot.outer + 0.018) - 0.008, riot.pivotHeight, pivotZ]),
];
local strap(sign) = [
  box('chin_strap_%d' % (if sign > 0 then 1 else 2), 'strap', [std.min(sign * riot.strapX, sign * (riot.strapX + 0.01)), riot.cupBottom, riot.strapZ[0]], [std.max(sign * riot.strapX, sign * (riot.strapX + 0.01)), riot.strapTop, riot.strapZ[1]]),
  box('strap_tab_%d' % (if sign > 0 then 1 else 2), 'strap', [std.min(sign * riot.strapX, sign * (riot.inner + 0.005)), riot.strapTab[0], riot.strapZ[0]], [std.max(sign * riot.strapX, sign * (riot.inner + 0.005)), riot.strapTab[1], riot.strapZ[1]]),
];
local o = found.opening, p = found.pivotBearing;
local pieces = compound.moved(
  [turned('dome', 'shell', 'y', dome(riot), [0, riot.domeBase, 0]) + { sides: domeSides }]
  + arc('skirt', 'shell', [riot.inner, riot.outer], [o, 360 - o], 10, [riot.skirtBottom, riot.domeBase], 0)
  + arc('forehead', 'shell', [riot.inner, riot.outer], [-o, o], 10, [riot.brow, riot.domeBase], 0)
  // The rubber edge runs along the shell's front, from one side of the face opening to the other.
  + arc('edge', 'trim', [riot.outer - 0.004, riot.outer + 0.006], [-o, o], 10, [riot.brow - 0.005, riot.brow + 0.007], 0)
  // The visor's frame band crosses the brow from pivot to pivot.
  + arc('band', 'shell', [riot.outer + 0.004, riot.visorInner], [-p, p], 10, [riot.pivotHeight - 0.014, riot.brow], 0)
  + arc('visor', 'visor', [riot.visorInner, riot.visorOuter], [-90, 90], 10, [riot.visorBottom, riot.visorTop], 0)
  // The curtain hangs from the skirt round the back and flares as it falls, to keep a blow off the neck.
  + arc('curtain_upper', 'curtain', [riot.inner + 0.005, riot.outer + 0.004], [p, 360 - p], 20, [riot.curtainFlare, riot.skirtBottom + 0.005], 0)
  + arc('curtain_lower', 'curtain', [riot.outer - 0.002, riot.outer + 0.012], [p, 360 - p], 20, [riot.curtainBottom, riot.curtainFlare], 0)
  + pivot('left') + pivot('right')
  + strap(1) + strap(-1)
  + [box('chin_cup', 'strap', [-0.098, riot.cupBottom, riot.strapZ[0]], [0.098, riot.cupTop, 0.06])],
  [0, riotRise, 0],
);
local g = {
  eyeSpacing: 0.076,
  tubeRadius: 0.023,
  tubeBack: 0.102,
  tubeFront: 0.178,
  lensDepth: 0.004,
  strapWall: 0.004,
  voxelGrain: 0.002,
};
local goggleStrap = band.strap('night_vision_goggles', g.voxelGrain, g.strapWall);
local optic(side) = [
  turned('tube_%s' % side, 'body', 'z', disc(g.tubeRadius, g.tubeFront - g.tubeBack),
         [if side == 'left' then g.eyeSpacing / 2 else -g.eyeSpacing / 2, 0, g.tubeBack]),
  turned('lens_%s' % side, 'lens', 'z', disc(g.tubeRadius * 0.85, g.lensDepth),
         [if side == 'left' then g.eyeSpacing / 2 else -g.eyeSpacing / 2, 0, g.tubeFront]),
];
local goggleAnchor(solid, fraction) = { part: 'goggles', solid: solid, fraction: fraction };
[
  {
    id: 'riot_helmet',
    title: 'Riot helmet',
    exportMass: 'parts',
    voxelGrain: found.grain,
    taxonomy: { category: 'armour', keywords: ['police'], tags: { slot: ['head', 'face'], material: ['plastic'], setting: ['modern'] } },
    parts: [{
      id: 'helmet',
      family: 'compound',
      massKg: 1.4,
      params: params({ pieces: pieces }),
      finish: { shell: 'paint-police-blue', trim: 'rubber-black', visor: 'glass-clear', curtain: 'polymer-black', strap: 'polymer-black', metal: 'steel-grey' },
      ports: [],
    }],
    connections: [],
    handling: { part: 'helmet', solid: 'dome', fraction: [0.5, 0.5, 0.5], turn: [0, -90, -90], hold: 'upright', roll: 0 },
    anchors: { brow: { part: 'helmet', at: [riotFit.brow[0], riotFit.brow[1] + riotRise, riotFit.brow[2]] } },
  },
  {
    id: 'night_vision_goggles',
    title: 'Night vision goggles',
    exportMass: 'parts',
    voxelGrain: g.voxelGrain,
    parts: [{
      id: 'goggles', family: 'compound', massKg: 0.55,
      params: params({ pieces: [box(piece.id, 'strap', piece.min, piece.max) for piece in goggleStrap.pieces] + optic('left') + optic('right') + [
        box('bridge', 'body', [-0.064, 0.014, 0.103], [0.064, 0.034, 0.125]),
      ] }),
      finish: { body: 'polymer-od-green', strap: 'rubber-black', lens: 'glass-lens-green' },
      ports: [],
    }],
    connections: [],
    handling: { part: 'goggles', solid: 'bridge', fraction: [0.5, 0.5, 0.5], turn: [0, -90, -90], hold: 'upright', roll: 0 },
    anchors: {
      eye_left: goggleAnchor('tube_left', [0.5, 0.5, 0]),
      eye_right: goggleAnchor('tube_right', [0.5, 0.5, 0]),
      lens_left: goggleAnchor('lens_left', [0.5, 0.5, 1]),
      lens_right: goggleAnchor('lens_right', [0.5, 0.5, 1]),
      lens_left_edge: goggleAnchor('lens_left', [1, 0.5, 1]),
      lens_right_edge: goggleAnchor('lens_right', [1, 0.5, 1]),
    } + { [name]: { part: 'goggles' } + goggleStrap.anchors[name] for name in std.objectFields(goggleStrap.anchors) },
  } + { taxonomy: { category: 'electrical', tags: { slot: ['face'] } } },
]
