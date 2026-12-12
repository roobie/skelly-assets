// The classic 4x4's own pressings, where it parts from the body `car-body.libsonnet` presses for every car: they stand
// in for that body's rows of the same id, and retire the body's rows listed in `replaced`, which this car presses under
// other ids, so the other cars on it build as before. The front end follows the early two-door's (1970–79): a
// full-width black panel standing on the bumper, its grille of vertical vanes between square bezels that each hold a
// round headlamp, and an amber indicator over a clear sidelamp on each wing's front. Its bonnet
// is a clamshell that laps over the wings' tops down to the panel's top, with a raised castellation at each front
// corner, a row of vents at its back and lettering across its nose; behind its side edges the wings rise to the bonnet's
// top. Its tailgate splits: the glass lifts on pins at the roof's back edge, as the shared body's one-piece gate does,
// and the panel under it, lettered across its back, drops on pins along its foot until it lies flat on the rear bumper,
// level with the load deck. Widths are read off a front photo scaled by the car's 1.781 m width and heights and
// lengths off a side photo scaled by its wheelbase (`changes/`).
local k = import 'kit.libsonnet';
local box = k.box;
local prism = k.prism;
local body = import 'car-body.libsonnet';
local m = import 'classic_4x4.materials.libsonnet';
local fittings = import 'classic_4x4.fittings.libsonnet';
local s = import 'classic_4x4.spec.libsonnet';
local shape = (import 'car-shape.libsonnet')(s);
local grain = shape.grain;
local nose = shape.nose;
local hood = shape.hood;
local thick = shape.bonnetThick;
// The panel is two voxels deep in front of the nose: a black backing, and before it the rails, the posts and the vanes,
// with the headlamps in the bezels between them.
local back = nose;
local face = nose + 2 * grain;
// The front bumper is a slim bar lower than the rear one, so it keeps its own heights here; the spec's bumper heights
// are the rear one's.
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
// The bonnet's side edges run back level with the panel's top to `seam`, where the wing behind them rises to the
// bonnet's top; its nose is flush with the panel's face, its top there a voxel under the falling top's at `nose`, as
// the nose rolls over.
local lap = high;
local seam = 0.96875;
local faceTop = hood(nose) - grain;
// Each castellation is the width of the wing lamp under it and a voxel proud of the bonnet's top.
local castBack = 1.75;
// Three vents side by side across the bonnet's back, the middle one a voxel narrower so it centres on the grain's line
// down the middle; and the lettering's two words of five letters, each letter two voxels wide with a voxel between,
// either side of a gap two voxels wide on the centreline.
local vents = { x: [0.75, 0.84375], z: [[-11 * grain, -4 * grain], [-3 * grain, 3 * grain], [4 * grain, 11 * grain]] };
local letters = std.flattenArrays([[[(1 + 3 * i) * grain, (3 + 3 * i) * grain], [-(3 + 3 * i) * grain, -(1 + 3 * i) * grain]] for i in std.range(0, 4)]);
// The stretches of [from, to] that none of `spans` covers, in order.
local between(from, to, spans) =
  local cuts = [from] + std.flattenArrays(std.sort(spans, function(span) span[0])) + [to];
  [[cuts[2 * i], cuts[2 * i + 1]] for i in std.range(0, std.length(cuts) / 2 - 1) if cuts[2 * i + 1] > cuts[2 * i]];
// The lower tailgate is as thick as the load deck stands over its sill, so it lies open level with the deck. It is two
// voxels deep: the outer one carries the lettering between stretches of paint, in a row four voxels under its top.
local gateThick = s.loadDeck.top - s.rearSill;
local gateOut = s.tailWaist - gateThick;
local letterFoot = s.waist - 4 * grain;
{
  // The shared body's rows this car presses under other ids: its one-piece tailgate, split in two here.
  replaced: ['classic_4x4_tailgate'],
  // Where each headlamp's sealed beam stands, its back on the backing and its axis on voxel lines, so it draws round.
  headlamp: [back + grain, lampLine, 0.59375],
  rows(title):
    // Each part weighs what it draws, of the materials it is made of.
    local part(suffix, label, materials, pieces, finish, motion=null, byPiece={}) = k.compound('classic_4x4' + suffix, k.weigh(pieces, materials, byPiece), pieces, finish, motion=motion) + { title: title + ' ' + label };
    // A bumper's bar from `min` to `max`, weighed as the channel it is pressed as.
    // Each bar carries its number plate (`classic_4x4.fittings.libsonnet`).
    local bumperBar(min, max) = { piece: box('bar', 'bumper', min, max), byPiece: { bar: m.painted(m.bumperChannel(max[0] - min[0], max[1] - min[1])) + { itemsKg: fittings.numberPlate } } };
    local barHalf = s.side - 0.03;
    local crown = s.hoodBack;
    // The front voxel of the bonnet's nose, which carries the lettering between stretches of paint.
    local rim = face - grain;
    local noseGaps = between(-s.side, s.side, letters);
    // The bonnet hinges on its top rear edge, inboard of the wings, as the shared body's does: every other point of it
    // swings forward of the windscreen as it lifts, and its side edges up and forward off the wings' tops.
    local bonnetPins = k.hingePins('hinge', 'z', [s.aPost, hood(s.aPost), 0.7 * s.glassIn], [s.aPost, hood(s.aPost), -0.7 * s.glassIn]);
    [
      // Under its skin a closed box of its inner frame runs along each side, from the wing's edge in to the
      // castellation's, over the flat of its top; the engine's covers and air cleaner stand up to the skin between them,
      // so the frame's cross members are not drawn.
      part('_bonnet', 'bonnet', { paint: m.painted(m.steelPanel), frame: m.frameMember, vent: m.plasticTrim, badge: m.plasticTrim },k.holed(box('skin_back', 'paint', [s.aPost, crown - thick, -s.skin], [seam, crown, s.skin]), [{ x: vents.x, z: z } for z in vents.z]) + [
        box('vent_' + i, 'vent', [vents.x[0], crown - thick, vents.z[i][0]], [vents.x[1], crown, vents.z[i][1]])
        for i in std.range(0, std.length(vents.z) - 1)
      ] + [
        box('skin', 'paint', [seam, crown - thick, -s.side], [s.hoodBreak, crown, s.side]),
        prism('skin_fall', 'paint', [[s.hoodBreak, crown - thick], [rim, hood(rim) - thick], [rim, hood(rim)], [s.hoodBreak, crown]], [-s.side, s.side]),
        box('nose_foot', 'paint', [rim, lap, -s.side], [face, faceTop - grain, s.side]),
      ] + [
        box('nose_' + i, 'paint', [rim, faceTop - grain, noseGaps[i][0]], [face, faceTop, noseGaps[i][1]])
        for i in std.range(0, std.length(noseGaps) - 1)
      ] + [
        box('letter_' + i, 'badge', [rim, faceTop - grain, letters[i][0]], [face, faceTop, letters[i][1]])
        for i in std.range(0, std.length(letters) - 1)
      ] + k.bothSides(shape.stepped([
        box('skirt', 'paint', [seam, lap, s.skin], [s.hoodBreak, crown - thick, s.side]),
        prism('skirt_fall', 'paint', [[s.hoodBreak, lap], [rim, lap], [rim, hood(rim) - thick], [s.hoodBreak, crown - thick]], [s.skin, s.side]),
        prism('castellation', 'paint', [[castBack, lap], [face, lap], [face, hood(face) + grain], [castBack, hood(castBack) + grain]], [panelHalf, s.side]),
      ]) + [
        box('frame', 'frame', [seam, crown - thick - grain, panelHalf], [s.hoodBreak, crown - thick, s.skin]),
      ]) + bonnetPins, { paint: s.paint, frame: s.paint, vent: 'plastic-black', badge: 'plastic-black' }, motion=k.motion.hinge(bonnetPins, 'up', body.opens.bonnet)),
      // The wing stops at the bonnet's side edge, and behind the bonnet rises to its top.
      part('_front_wing', 'front wing', { paint: m.painted(m.alloySkin) }, shape.stepped([
        box('rear', 'paint', [s.aPost, s.sill, s.skin], [s.frontAxle - s.arch, lap, s.side]),
        box('top', 'paint', [s.aPost, lap, s.skin], [seam, hood(seam), s.side]),
        box('arch', 'paint', [s.frontAxle - s.arch, s.archTop, s.skin], [s.frontAxle + s.arch, lap, s.side]),
        box('nose', 'paint', [s.frontAxle + s.arch, 0.35 + s.lift, s.skin], [nose, lap, s.side]),
      ] + shape.aftCorner('corner_aft', 'paint', s.frontAxle, [s.skin, s.side])
      + shape.foreCorner('corner_fore', 'paint', s.frontAxle, [s.skin, s.side])), { paint: s.paint }),
      part('_grille', 'grille', { trim: m.plasticTrim, vane: m.plasticTrim }, [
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
      part('_front_lamp', 'front lamp', { sidelamp: m.plasticTrim, indicator: m.plasticTrim }, [
        box('sidelamp', 'sidelamp', [back, low + grain, panelHalf], [face, lampLine, s.side]),
        box('indicator', 'indicator', [back, lampLine, panelHalf], [face, high, s.side]),
      ], { sidelamp: 'plastic-frosted', indicator: 'plastic-amber' }),
      // A bright bar the car's width, its ends capped round to the wings' corners.
      local frontBar = bumperBar([nose - 0.05, bumperFoot, -barHalf], [s.front, low, barHalf]);
      part('_front_bumper', 'front bumper', { bumper: m.painted(m.bumperSteel) }, [frontBar.piece] + k.bothSides([
        k.yPrism('end_cap', 'bumper', [[barHalf, nose], [s.side, nose], [s.side, s.front - 2 * grain], [barHalf, s.front]], [bumperFoot, low]),
      ]), { bumper: s.bumperPaint }, byPiece=frontBar.byPiece),
      // A black bar at the spec's rear bumper heights, shallow enough to stand mostly behind the rear panel rather than
      // deep in it, its ends capped round to the tail's corners.
      local rearFoot = s.bumperLow + s.lift;
      local rearTop = s.bumperTop + s.lift;
      local rearInner = s.rear + 0.08;
      local rearBar = bumperBar([s.rear, rearFoot, -barHalf], [rearInner, rearTop, barHalf]);
      part('_rear_bumper', 'rear bumper', { bumper: m.painted(m.bumperSteel) }, [rearBar.piece] + k.bothSides([
        k.yPrism('end_cap', 'bumper', [[barHalf, s.rear], [s.side, s.rear + 2 * grain], [s.side, rearInner], [barHalf, rearInner]], [rearFoot, rearTop]),
      ]), { bumper: 'paint-charcoal' }, byPiece=rearBar.byPiece),
      // The glass hinges on the roof's top rear edge, as the shared body's tailgate does: every point of it lies below
      // and behind its pins, so it swings clear of the roof. It spans the opening to the D-pillars' inner faces, leaning
      // in with them.
      local upperPins = k.hingePins('hinge', 'z', [s.tailWaist + s.dLean, s.roof + 0.04, 0.7 * s.hatchSide], [s.tailWaist + s.dLean, s.roof + 0.04, -0.7 * s.hatchSide]);
      part('_tailgate_upper', 'upper tailgate', { glass: m.sealedGlass, paint: m.painted(m.steelPanel) }, shape.across('glass', 'glass', [
        [s.tailWaist - 0.01, s.waist], [s.tailWaist + 0.03, s.waist], [s.tailWaist + 0.03 + s.dLean, s.roof], [s.tailWaist - 0.01 + s.dLean, s.roof],
      ], s.hatchSide) + upperPins, { paint: s.paint, glass: 'glass-clear' }, motion=k.motion.hinge(upperPins, 'rear', body.opens.tailgate)),
      // The panel hinges on its outer foot, on the bumper's top, so all of it stays over the sill as it drops and it lies
      // open on the bumper.
      local lowerPins = k.hingePins('hinge', 'z', [gateOut, s.rearSill, 0.7 * s.hatchSide], [gateOut, s.rearSill, -0.7 * s.hatchSide]);
      local faceGaps = between(-s.hatchSide, s.hatchSide, letters);
      // Its face and the body behind it each weigh as one steel sheet, the gate's outer skin and its inner panel, which
      // carries the gate's seal round its edge.
      part('_tailgate_lower', 'lower tailgate', { paint: m.painted(m.steelPanel), badge: m.plasticTrim }, [
        box('skin', 'paint', [gateOut + grain, s.rearSill, -s.hatchSide], [s.tailWaist, s.waist, s.hatchSide]),
        box('face_low', 'paint', [gateOut, s.rearSill, -s.hatchSide], [gateOut + grain, letterFoot, s.hatchSide]),
        box('face_high', 'paint', [gateOut, letterFoot + grain, -s.hatchSide], [gateOut + grain, s.waist, s.hatchSide]),
      ] + [
        box('face_' + i, 'paint', [gateOut, letterFoot, faceGaps[i][0]], [gateOut + grain, letterFoot + grain, faceGaps[i][1]])
        for i in std.range(0, std.length(faceGaps) - 1)
      ] + [
        box('letter_' + i, 'badge', [gateOut, letterFoot, letters[i][0]], [gateOut + grain, letterFoot + grain, letters[i][1]])
        for i in std.range(0, std.length(letters) - 1)
      ] + lowerPins, { paint: s.paint, badge: 'plastic-black' }, motion=k.motion.hinge(lowerPins, 'rear', body.opens.lowerTailgate), byPiece={ skin: m.steelPanel + m.doorSeal }),
    ],
}
