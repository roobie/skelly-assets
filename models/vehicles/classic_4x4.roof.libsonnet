// What the classic 4x4 draws under the shared body's roof skin (`car-body.libsonnet`, `s.partPieces`): a header across
// its front edge over the windscreen and one across its rear edge over the tailgate, and bows across between them,
// each running between the cant rails inside the roof's thickness. The roof is only two voxels thick, so they share its
// voxels and the headliner's, which the shell gives its own pieces, and none shows. The headers are closed boxes of the
// frame's steel and the bows a pressed hat section of it, 40 mm across its crown with 20 mm sides and 12 mm flanges,
// about 125 mm² of 1.2 mm steel; their number and sections are estimates, as no source gives the early two-door's.
//
// Under the headliner hang the two sun visors, folded up against it, their inner ends clipped into a bracket between
// them, as the early two-door's trim has one between both visors (`changes/`), and the interior mirror on that bracket.
// Each is drawn on the instruments' grain, since at the car's a visor would be a voxel thick and the mirror's stem
// none. Their sizes, the mirror's mounting on the bracket rather than the glass, and what they are made of are
// estimates for the period's padded visors and dipping mirror, as no source gives the early two-door's.
local k = import 'kit.libsonnet';
local box = k.box;
local m = import 'classic_4x4.materials.libsonnet';
local s = import 'classic_4x4.spec.libsonnet';
local body = import 'car-body.libsonnet';
local grain = (import 'classic_4x4.dash.libsonnet').instrumentGrain;
local bows = 3;
local width = 0.05;
local inset = 0.005;
// The headliner's face as the car's grain draws it, which the visors and the bracket stand against, and the pivots' and
// the bracket's mouldings under it. They reach the first plane of their own lattice at or above that face, so they sink
// under a fine grain into it, which counts as contact, rather than leaving a gap. Every x below stands behind the
// windscreen's inner face where it passes.
local headliner = std.ceil(k.drawnUnderside(body.inside(s).headliner) / grain) * grain;
local mount = [headliner - 0.012, headliner];
// The bracket between both visors, which their rods clip into and the mirror hangs from.
local bracket = { x: [0.344, 0.392], z: 0.06 };
// A visor folded up: a padded board, its rod along its front edge, out of its outer end into the pivot screwed to the
// roof. Drawn on the near side, from the bracket at the centre outward.
local visor = {
  x: [0.236, 0.388],
  z: [0.064, 0.464],
  y: [headliner - 0.016, headliner],
  // The board inside the pad, the rest latex foam under a vinyl cover over both faces.
  boardMm: 3,
  rod: { x: [0.376, 0.384], y: [mount[0], headliner - 0.004] },
  pivot: { x: [0.368, 0.392], z: [0.476, 0.5] },
  // How far the pad's corners are cut off, back and front, so it reads rounded as the period's visors do.
  corner: { back: 0.032, front: 0.012 },
};
// The mirror hangs on a stem from the bracket, its glass facing back to the driver, tipped by a tab under its case.
local mirror = {
  bracket: bracket,
  stem: { x: [0.364, 0.376], half: 0.006 },
  case: { x: [0.352, 0.376], y: [1.616, 1.676], half: 0.1, corner: 0.016 },
  glass: { x: [0.348, 0.352], inset: 0.004, corner: 0.012 },
  tab: { x: [0.356, 0.372], y: [1.604, 1.616], half: 0.012 },
};
// A rectangle over `a` by `b` in a plane, its corners cut `back` at the low end of `a` and `front` at its high end.
local cutCorners(a, b, back, front) = [
  [a[0] + back, b[0]], [a[1] - front, b[0]], [a[1], b[0] + front], [a[1], b[1] - front],
  [a[1] - front, b[1]], [a[0] + back, b[1]], [a[0], b[1] - back], [a[0], b[0] + back],
];
// The visors are covered to match the headliner.
local finish = { pad: 'cloth-rag', rod: 'steel-bright', trim: 'plastic-black', case: 'plastic-black', stem: 'steel-spall-black', glass: 'glass-grey' };
{
  // How far the fittings reach above the headliner's authored face, to its face as drawn.
  headlinerSink: headliner - body.inside(s).headliner,
  pieces(drawn):
    local of(id) = k.bounds([p for p in drawn if p.id == id][0]);
    local roof = of('roof');
    local rail = of('cant_rail_near');
    local y = [roof.min[1] + inset, roof.max[1] - inset];
    local across(id, x) = box(id, 'pan', [x, y[0], -rail.min[2]], [x + width, y[1], rail.min[2]]);
    local front = roof.max[0] - width;
    local back = roof.min[0];
    [across('roof_header_front', front), across('roof_header_rear', back)]
    + [across('roof_bow_' + i, back + (front - back) * (i + 1) / (bows + 1)) for i in std.range(0, bows - 1)],
  materials: {
    roof_header_front: m.frameMember,
    roof_header_rear: m.frameMember,
  } + { ['roof_bow_' + i]: m.steelRun(125) for i in std.range(0, bows - 1) },
  rows(title):
    // Each part weighs what it draws, of the materials it is made of.
    local part(suffix, label, materials, pieces) = k.compound('classic_4x4' + suffix, k.weigh(pieces, materials), pieces, finish) + { title: title + ' ' + label, voxelGrain: grain };
    local halfSolid = { kgPerM3: m.moulded.kgPerM3 / 2 };
    [
      // The pad's board and cover weigh by its broad face and its foam by what the board leaves of it; the rod is a steel
      // rod 6 mm across, and the pivot's moulding half solid.
      part('_sun_visor', 'sun visor', {
        pad: { kgPerM2: m.plasticTrim.kgPerM2 + 2 * m.upholstery.kgPerM2, kgPerM3: m.upholstery.kgPerM3 * (1 - visor.boardMm / 1000 / (visor.y[1] - visor.y[0])) },
        rod: m.roundBar(6, visor.rod.x[1] - visor.rod.x[0]),
        trim: halfSolid,
      }, [
        // The profile runs (z, x), so swapping the outline's axes turns it the other way round.
        k.yPrism('pad', 'pad', std.reverse([[p[1], p[0]] for p in cutCorners(visor.x, visor.z, visor.corner.back, visor.corner.front)]), visor.y),
        box('rod', 'rod', [visor.rod.x[0], visor.rod.y[0], bracket.z], [visor.rod.x[1], visor.rod.y[1], visor.pivot.z[0]]),
        box('pivot', 'trim', [visor.pivot.x[0], mount[0], visor.pivot.z[0]], [visor.pivot.x[1], mount[1], visor.pivot.z[1]]),
      ]),
      // The bracket's moulding is half solid, the case a 2 mm moulding round its glass, the glass 4 mm thick and the stem a
      // steel rod 10 mm across.
      local case = mirror.case;
      local inset = mirror.glass.inset;
      part('_interior_mirror', 'interior mirror', {
        trim: halfSolid,
        case: m.plasticShell([case.x[1] - case.x[0], case.y[1] - case.y[0], 2 * case.half], 2),
        stem: m.roundBar(10, 2 * mirror.stem.half),
        glass: { kgPerM3: m.density.glass },
      }, [
        box('bracket', 'trim', [mirror.bracket.x[0], mount[0], -mirror.bracket.z], [mirror.bracket.x[1], mount[1], mirror.bracket.z]),
        box('stem', 'stem', [mirror.stem.x[0], case.y[1], -mirror.stem.half], [mirror.stem.x[1], mount[0], mirror.stem.half]),
        // Both profiles run (y, z).
        k.xPrism('case', 'case', cutCorners(case.y, [-case.half, case.half], case.corner, case.corner), case.x),
        k.xPrism('glass', 'glass', cutCorners([case.y[0] + inset, case.y[1] - inset], [inset - case.half, case.half - inset], mirror.glass.corner, mirror.glass.corner), mirror.glass.x),
        box('tab', 'trim', [mirror.tab.x[0], mirror.tab.y[0], -mirror.tab.half], [mirror.tab.x[1], mirror.tab.y[1], mirror.tab.half]),
      ]),
    ],
}
