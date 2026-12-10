// The classic 4x4's own pressings, where it parts from the body `car-body.libsonnet` presses for every car: they stand
// in for that body's rows of the same id, so the other cars on it build as before. The front end follows the early
// two-door's (1970–79): a full-width black panel standing on the bumper, its grille of vertical vanes between square
// bezels that each hold a round headlamp, and an amber indicator over a clear sidelamp on each wing's front. Widths
// are read off a front photo scaled by the car's 1.781 m width and heights off a side photo (`changes/`).
local k = import 'kit.libsonnet';
local box = k.box;
local s = import 'classic_4x4.spec.libsonnet';
local shape = (import 'car-shape.libsonnet')(s);
local grain = shape.grain;
local nose = shape.nose;
// The panel is two voxels deep in front of the nose: a black backing, and before it the rails, the posts and the vanes,
// with the headlamps in the bezels between them.
local back = nose;
local face = nose + 2 * grain;
// The front bumper is a slim bar lower than the shared body's, so it keeps its own heights here: the rear one, which
// the shared heights also set, stands higher on the car and is left to them.
local bumperFoot = 0.59;
local low = 0.75;
local high = 1.0;
// The headlamps' axis, which the wing lamp's indicator stands over and its sidelamp under.
local lampLine = 0.875;
local panelHalf = 0.75;
local grilleHalf = 0.46875;
// The vanes stand one voxel wide with a voxel between, so each exports apart from the next: the least pitch the grain
// keeps, a little over the reference's. The grain has a line on the centreline, so the middle slot is two voxels wide.
local vaneCount = std.floor(grilleHalf / (2 * grain));
local vaneZ(i) = (2 * i + 1) * grain;
{
  // Where each headlamp's sealed beam stands, its back on the backing and its axis on voxel lines, so it draws round.
  headlamp: [back + grain, lampLine, 0.59375],
  rows(title):
    local part(suffix, label, massKg, pieces, finish) = k.compound('classic_4x4' + suffix, massKg, pieces, finish) + { title: title + ' ' + label };
    local barHalf = s.side - 0.03;
    [
      part('_grille', 'grille', 3, [
        box('backing', 'trim', [back, low, -panelHalf], [back + grain, high, panelHalf]),
        box('rail_top', 'trim', [back + grain, high - grain, -panelHalf], [face, high, panelHalf]),
        box('rail_foot', 'trim', [back + grain, low, -panelHalf], [face, low + grain, panelHalf]),
      ] + k.bothSides([
        box('post_inner', 'trim', [back + grain, low + grain, grilleHalf], [face, high - grain, grilleHalf + grain]),
        box('post_outer', 'trim', [back + grain, low + grain, panelHalf - grain], [face, high - grain, panelHalf]),
      ] + [
        box('vane_' + i, 'vane', [back + grain, low + grain, vaneZ(i)], [face, high - grain, vaneZ(i) + grain])
        for i in std.range(0, vaneCount - 1)
      ]), { trim: 'plastic-black', vane: 'plastic-charcoal' }),
      // The near side's lamp unit, on the wing's front outboard of the panel; its far twin mirrors it.
      part('_front_lamp', 'front lamp', 0.5, [
        box('sidelamp', 'sidelamp', [back, low + grain, panelHalf], [face, lampLine, s.side]),
        box('indicator', 'indicator', [back, lampLine, panelHalf], [face, high, s.side]),
      ], { sidelamp: 'plastic-frosted', indicator: 'plastic-amber' }),
      // A bright bar the car's width, its ends capped round to the wings' corners.
      part('_front_bumper', 'front bumper', 7, [
        box('bar', 'bumper', [nose - 0.05, bumperFoot, -barHalf], [s.front, low, barHalf]),
      ] + k.bothSides([
        k.yPrism('end_cap', 'bumper', [[barHalf, nose], [s.side, nose], [s.side, s.front - 2 * grain], [barHalf, s.front]], [bumperFoot, low]),
      ]), { bumper: s.bumperPaint }),
    ],
}
