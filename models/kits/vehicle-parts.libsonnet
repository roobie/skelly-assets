local frame = import 'models/vehicles/frame.libsonnet';
// Vehicle parts in the vehicle frame, models/vehicles/frame.libsonnet.
local kit = import 'models/vehicles/kit.libsonnet';
local exhaustKit = import 'models/vehicles/exhaust-kit.libsonnet';
local exhaustClasses = import 'models/vehicles/exhaust-classes.libsonnet';
local opening = import 'models/vehicles/opening.libsonnet';
local filler = import 'models/vehicles/filler.libsonnet';
local part = kit.part;
local tray(id, massKg, width, height, depth, exportMass) = part(id, 'block', massKg, { width: width, height: height, depth: depth }, { body: 'steel-grey' }, {
  seat: ['body', [0.5, 1, 0.5]],
}, exportMass);

// Compound pieces. A z prism's profile is (x, y); a turned profile is (axial, radial) and closes on itself.
local box(id, slot, min, max) = { id: id, kind: 'box', slot: slot, min: min, max: max };
local prism(id, slot, profile, z) = { id: id, kind: 'prism', slot: slot, axis: 'z', profile: profile, start: z[0], end: z[1] };
local turned(id, slot, axis, profile, origin=[0, 0, 0]) = { id: id, kind: 'turned', slot: slot, axis: axis, profile: profile, origin: origin };
local disc(radius, from, to) = [[from, 0], [from, radius], [to, radius], [to, 0], [from, 0]];
local annulus(inner, outer, from, to) = [[from, inner], [from, outer], [to, outer], [to, inner], [from, inner]];
local compound = kit.compound;
// A welded shell carries both sides: each near-side piece and its reflection across the centre plane.
local reflect(piece) = piece + { id: piece.id + '_far' } + (
  if piece.kind == 'box' then { min: [piece.min[0], piece.min[1], -piece.max[2]], max: [piece.max[0], piece.max[1], -piece.min[2]] }
  else if piece.kind == 'prism' then { start: -piece.end, end: -piece.start }
  else { origin: [piece.origin[0], piece.origin[1], -piece.origin[2]] }
);
local bothSides(pieces) = [piece + { id: piece.id + '_near' } for piece in pieces] + [reflect(piece) for piece in pieces];

// The compact five-door's reference dimensions, in its frame
// (https://github.com/roobie/skelly, `packages/deadvox/docs/vehicles.md`, "Proportions"). Its own panels are pressed for this body, so they are authored where they sit on it and
// fit at the vehicle origin; shared parts have their own frames and the blueprint places them.
local hb = {
  rear: -2.075,
  front: 2.075,
  side: 0.8675,
  skin: 0.8,
  sill: 0.17,
  floor: 0.3,
  waist: 0.97,
  roof: 1.4,
  roofTop: 1.44,
  rearAxle: -1.27,
  frontAxle: 1.24,
  arch: 0.36,
  archTop: 0.68,
  cowl: 0.7,
  aPost: 0.8,
  bRear: -0.36,
  bFront: -0.26,
  rearDoor: -1.14,
  rearDoorArch: self.rearAxle + self.arch,
  archRound: true,
  archChamfer: self.rearDoorArch - self.rearDoor,
  // The windscreen and A-pillars lean back 0.66 m between waist and roof; the tailgate glass leans forward
  // 0.31 m; the rear door frame and C-pillar edge lean forward 0.22 m.
  aLean: 0.66,
  dLean: 0.31,
  cLean: 0.22,
  tailWaist: -1.98,
  cWaist: -1.106,
  hatchSide: 0.62,
  glassIn: 0.74,
  glassOut: 0.82,
  hood(x):: 0.94 - (x - 0.8) * 0.105,
  roofRear:: self.tailWaist + self.dLean,
  roofFront:: self.aPost - self.aLean,
};
// The greenhouse's edges that the door glass closes up to: the cant rail's underside, the A-pillar's back edge at the
// waist and the B-pillar's outer face.
local doorWindowTop = hb.roof - 0.04;
local paneFront = 0.66;
local postFace = hb.glassOut + 0.02;
local paintFinish = { paint: 'paint-oxblood', trim: 'plastic-black', glass: 'glass-clear' };

// The front tangent of the flat crown (hb.rearDoor) locates the well. Both door layers follow the same arch profile.
local bodyShape = (import 'models/vehicles/car-shape.libsonnet')(hb);
// The rear door's free edge lies on the last grain line behind the C-pillar's foot, under the window, and the fixed
// quarter stands off it by less than half a grain: the shut gap then holds no cell centre, so no column falls open.
local rearDoorBack = std.floor(hb.cWaist / kit.grain) * kit.grain;
local cardDepth = 0.03;
local well = {
  aft: hb.rearAxle - hb.arch,
  fore: hb.rearDoorArch,
  returnEnd: self.fore + 0.04,
  inner: 0.59,
  wall: 0.625,  // inside the tyre's inboard face at 0.6475
  lip: hb.skin - cardDepth,
  rise: 2 * kit.grain,
  bottom: hb.archTop - bodyShape.chamfer,
  quarterEnd: rearDoorBack - kit.swingStandOff(hb.bRear - rearDoorBack, hb.side - self.lip),
};
local atRail = (doorWindowTop - hb.waist) / (hb.roof - hb.waist);
// Inside the C-pillar's outer face the rear pane cannot lap it, so its free edge stands off the pillar by the swing of
// its inner corner, taken at the top of the glass, where the leaning pillar comes nearest the pins.
local cPillarTop = hb.cWaist + atRail * hb.cLean;
local rearPaneClear = kit.swingStandOff(hb.bRear - cPillarTop, hb.side - well.lip);
local tail = {
  panelBack: -2.06,
  bumperFront: -1.95,
  bumperBottom: 0.25,
  bumperTop: 0.55,
  floorTop: 0.48,
  threshold: 0.62,
  lensFront: -1.96,
  lensTop: 0.88,
  returnEnd: -1.90,
  trimIn: 0.7,
};
// Fixed moulded trim follows the step between the boot side and the wheel arch.
// A raised outer shoulder locates the loose cover; no attachment to the hatch.
local shelf = {
  aft: -1.875, fore: -1.25, bottom: 0.89, seat: 0.9375,
  inner: 0.53, shoulder: 0.625,
};
local shelfTrim = [
  box('shelf_ledge', 'trim', [shelf.aft, shelf.bottom, shelf.inner], [shelf.fore, shelf.seat, shelf.shoulder]),
  box('shelf_aft', 'trim', [shelf.aft, shelf.bottom, shelf.shoulder], [well.aft, hb.waist, tail.trimIn]),
  box('shelf_fore', 'trim', [well.aft, shelf.bottom, shelf.shoulder], [shelf.fore, hb.waist, well.lip]),
];
local housing = bodyShape.liner('well', 'pan', hb.rearAxle, 0.38, [well.wall, well.lip], [well.inner, well.wall], thick=well.rise) + [
  box('well_aft', 'pan', [well.aft - 0.04, hb.floor, well.inner], [well.aft, 0.38, hb.skin]),
  box('well_fore', 'pan', [well.fore, hb.floor, well.inner], [well.returnEnd, well.bottom + well.rise, well.lip]),
  box('boot_floor', 'pan', [tail.bumperFront, 0.38, well.inner], [well.aft, tail.floorTop, hb.skin]),
  box('boot_side', 'trim', [tail.returnEnd, tail.floorTop, tail.trimIn], [well.aft, hb.waist, hb.skin]),
  // Above the lens, step aft to meet the closed hatch edge without entering its sweep.
  box('lamp_seat', 'paint', [tail.lensFront, tail.threshold, hb.hatchSide], [tail.returnEnd, tail.lensTop, hb.skin]),
  box('lamp_return', 'paint', [hb.tailWaist, tail.lensTop, hb.hatchSide], [tail.returnEnd, hb.waist, hb.skin]),
  box('boot_arch', 'trim', [well.aft, hb.archTop, well.lip], [well.quarterEnd, hb.waist, hb.skin]),
  // Above the dark well liner, back the shut gap with a painted return flush with the inside of the door card. It runs
  // from two cells behind the door's free edge, so its cells back the quarter's end as well as the gap.
  box('door_rebate', 'paint', [rearDoorBack - 2 * kit.grain, hb.archTop + well.rise, well.lip - 0.04], [hb.cWaist, hb.waist, well.lip]),
  box('quarter_lower', 'paint', [tail.bumperFront, hb.floor, hb.skin], [well.aft, tail.bumperTop, hb.side]),
  box('quarter_rear', 'paint', [tail.lensFront, tail.bumperTop, hb.skin], [well.aft, hb.waist, hb.side]),
  box('quarter_arch', 'paint', [well.aft, hb.archTop, hb.skin], [well.quarterEnd, hb.waist, hb.side]),
] + shelfTrim + bodyShape.aftCorner('quarter_curve', 'paint', hb.rearAxle, [hb.skin, hb.side])
  + bodyShape.aftCorner('boot_curve', 'trim', hb.rearAxle, [well.lip, hb.skin]);
local screenTopBack = hb.cowl - hb.aLean;
// Keep the inner jamb at the cowl. Set only the outer strip forward 4 mm for the hinge-side shut line.
local aPostInnerZ = hb.skin - 0.02;
local aPostStepZ = 0.84;
local aPostOuterX = hb.cowl + 0.004;
local aPostSharedX = hb.aPost - aPostOuterX;
local aPostPerimeter = {
  a_post: 2 * (hb.aPost - hb.cowl + aPostStepZ - aPostInnerZ) - aPostSharedX,
  a_post_outer: aPostSharedX + 2 * (hb.side - aPostStepZ),
};
// The lamp stop meets the smooth lens back. Extend it aft over a voxel centre but short of the radiator.
local nose = {
  legEnd: 1.95,
  panelSide: 0.6,
  front: 2.0,
  back: 1.921,
  stop: 1.92875,
  barTop: 0.55,
  seat: 0.625,
  grilleTop: 0.78,
  lipTop: 0.808,
  inner: 0.42,
  upperHeight: self.grilleTop - self.seat,
};
// Stop ahead of the bench cushion. Match the console width: both snap to three cells
// either side, inside even the off-grid front seats' 120 mm inboard edges.
local benchFront = -0.52;
local carpetTop = hb.floor + 0.01;
local tunnelTop = 0.45;
local tunnelSide = 0.1;
local tunnel = box('tunnel', 'carpet', [benchFront + 0.02, carpetTop, -tunnelSide], [hb.cowl, tunnelTop, tunnelSide]);
// Short channels off the chassis legs for the radiator feet, and two longer
// ones off the near tower to carry the removable battery tray over the mount.
local auxiliarySeats = bothSides([
  box('radiator_seat', 'pan', [1.75, 0.3125, 0.4375], [1.875, 0.375, 0.55]),
]) + [
  box('tray_seat_aft', 'pan', [1.4375, 0.5, 0.3125], [1.5, 0.53125, 0.55]),
  box('tray_seat_fore', 'pan', [1.59375, 0.5, 0.3125], [1.65625, 0.53125, 0.55]),
];
// Outboard hat sections close against the tower web. They bring the tray, power
// unit mounts and aft restraint down to the boxed rails without obstructing the
// removable fittings on the other side of the web.
local towerFace = 0.6;
local towerFoot = 0.42;
// The drive line and the knuckle's travel pass through the web between these.
local towerGap = [1.09375, 1.375];
local towerBrace(id, x, top) = box(id, 'pan', [x, towerFoot, towerFace], [x + 2 * kit.grain, top, 0.625]);
local braces = [
  towerBrace('tray_aft_brace_near', 1.4375, 0.53125),
  towerBrace('tray_fore_brace_near', 1.59375, 0.53125),
  reflect(towerBrace('gearbox_brace', 1.4375, 0.46875)),
  reflect(towerBrace('stay_brace', 1, 0.5)),
];
// The front wheelhouse is lined as the rear well is, round the same rounded arch: a roof over the tyre out to the wing,
// inboard of which the damper rises, and a wall on the tower web, split round the damper passing through it. The wall
// stands on the braces; below them the web stays open round the drive line and the knuckle's travel, and the web
// itself is painted the liner's charcoal up to the wall, since a lining there would stand into the tyre's lock.
local damper = { radius: 0.035, z: 0.59 };
local damperFace = damper.z + damper.radius;
local linerLow = std.foldl(std.max, [b.max[1] for b in braces], 0);
local frontLiner = bodyShape.liner('front_liner', 'pan', hb.frontAxle, linerLow,
                                   [damperFace, hb.skin], [towerFace, damperFace], thick=well.rise,
                                   gap=[hb.frontAxle - damper.radius, hb.frontAxle + damper.radius]);
local towerWeb(id, x0, x1) = [
  box(id + '_low', 'web', [x0, towerFoot, 0.55], [x1, linerLow, towerFace]),
  box(id, 'paint', [x0, linerLow, 0.55], [x1, 0.75, towerFace]),
];
// The bonnet hinges on the voxelized cowl face (`cowlFace`) at hood height, inboard of the wings, so every point
// of the smooth and voxel panel moves forward of the bulkhead and A-posts from the start of its 55° sweep.
local cowlFace = std.ceil(hb.aPost / kit.grain) * kit.grain;
local bonnetAxis = [cowlFace, hb.hood(hb.aPost)];
// Stop the bulkhead on the last grain line under the bonnet pins, drawn a grain in radius about that axis, so they
// turn clear of it and share no voxel cell with it; the cowl comes down to meet it and keeps the bay closed.
local bulkheadTop = std.floor((bonnetAxis[1] - kit.grain) / kit.grain) * kit.grain;
// The exhaust's run, laid out here because the floor is pressed up round it. It reaches no lower towards either end of
// the car than the car itself does: in the bay it tucks up under the near half shaft, a grain clear of it; under the
// floor and the rear beam it lies on the sills' line, in a tunnel in the floor; behind the beam it rises to leave
// through the rear bumper at the bumper's foot.
local wheelAxisY = 0.316;
local halfShaftRadius = 0.024;
local exhaustClass = 'light';
local exhaustPipe = exhaustClasses[exhaustClass].pipe;
local exhaustTip = exhaustClasses[exhaustClass].tip;
// The pipe and its tip lie along a cell's centre, so the voxel export draws them, and the cuts round them, symmetric.
local cellCentre(v) = (std.floor(v / kit.grain) + 0.5) * kit.grain;
local exhaustRun = {
  z: 2.5 * kit.grain,
  downpipeX: 1.672,
  bayY: wheelAxisY - halfShaftRadius - kit.grain - exhaustPipe.radius,
  panFrontX: 0.75,
  panY: hb.sill + exhaustPipe.radius,
  beamX: -1.2,
  tailY: cellCentre(tail.bumperBottom + exhaustTip.radius),
  tailX: hb.rear,
};
// A box notched along x from its foot up to `top`, between `z`: the box either side of the notch, and over it.
local notched(p, z, top) = [
  p + { id: p.id + '_far', max: [p.max[0], p.max[1], z[0]] },
  p + { id: p.id + '_near', min: [p.min[0], p.min[1], z[1]] },
  p + { id: p.id + '_over', min: [p.min[0], top, z[0]], max: [p.max[0], p.max[1], z[1]] },
];
// The floor's tunnel and the bumper's notch stand across on the cell lines just outside the pipe and the tip, so that
// they open the voxel export only by the cells the pipe and tip enter. The tunnel's roof stands a grain clear of the pipe.
local cellLinesRound(centre, radius) = [std.floor((centre - radius) / kit.grain) * kit.grain, std.ceil((centre + radius) / kit.grain) * kit.grain];
local floorTunnel = {
  z: cellLinesRound(exhaustRun.z, exhaustPipe.radius),
  roof: exhaustRun.panY + exhaustPipe.radius + kit.grain,
};
local floorPan = notched(box('floor_pan', 'pan', [well.fore, 0.2, -hb.skin], [hb.cowl, hb.floor, hb.skin]), floorTunnel.z, floorTunnel.roof);
local floorStep = notched(box('floor_step', 'pan', [-0.95, 0.2, -well.inner], [well.fore, hb.floor, well.inner]), floorTunnel.z, floorTunnel.roof);
local shellPieces = auxiliarySeats + braces + floorPan + floorStep + [
  box('carpet', 'carpet', [well.fore, hb.floor, -0.76], [hb.cowl, carpetTop, 0.76]),
  box('step_carpet', 'carpet', [-0.95, hb.floor, -well.inner], [well.fore, carpetTop, well.inner]),
  // Between the trailing arm's forward end and the seat base.
  box('riser', 'pan', [-0.96, hb.floor, -well.inner], [-0.95, 0.38, well.inner]),
  tunnel,
  box('rear_floor', 'pan', [tail.bumperFront, 0.38, -well.inner], [-0.95, tail.floorTop, well.inner]),
  box('bulkhead', 'paint', [hb.cowl, hb.floor, -0.78], [hb.aPost, bulkheadTop, 0.78]),
  // Close the cowl opening flush with the windscreen foot while staying clear of the swept bonnet pins.
  box('cowl', 'paint', [hb.cowl, bulkheadTop, -0.78], [hb.cowl + 0.06, hb.waist, 0.78]),
  // Carry both lamps on the fixed panel above the bumper ends, between the wings.
  box('slam_panel', 'paint', [nose.legEnd, 0.35, -nose.panelSide], [nose.front, nose.barTop, nose.panelSide]),
  box('lamp_ledge', 'paint', [nose.back, nose.barTop, -hb.skin], [nose.front, nose.seat, hb.skin]),
  box('slam_upper', 'paint', [nose.back, nose.seat, -nose.inner], [nose.front, nose.grilleTop, nose.inner]),
  // Recess the lip to back the full frontal opening under the sloping bonnet (flush in voxel).
  box('slam_lip', 'paint', [nose.back, nose.grilleTop, -nose.inner], [nose.stop, nose.lipTop, nose.inner]),
  box('rear_panel', 'paint', [tail.panelBack, tail.bumperTop, -hb.skin], [tail.bumperFront, tail.threshold, hb.skin]),
  box('rear_return', 'paint', [tail.bumperFront, tail.floorTop, -hb.skin], [tail.returnEnd, tail.threshold, hb.skin]),
  box('roof', 'paint', [hb.roofRear, hb.roof, -0.7], [hb.roofFront, hb.roofTop, 0.7]),
  // Stop the headliner at the windscreen's upper inner edge so it meets the glass cleanly in smooth and voxel exports.
  box('headliner', 'headliner', [-1.6, hb.roof - 0.02, -0.68], [screenTopBack, hb.roof, 0.68]),
] + bothSides(housing + [
  box('lamp_back', 'paint', [nose.back, nose.seat, nose.inner], [nose.stop, nose.lipTop, hb.skin]),
  box('sill', 'paint', [well.fore, hb.sill, hb.skin - 0.02], [hb.aPost, hb.floor, hb.side]),
  // Open the rails and apron round the drive line. Carry the original bonnet slope
  // on one continuous crown over the damper; its turned-out seat bears on the cap.
  box('chassis_leg_aft', 'pan', [hb.aPost, hb.floor, 0.55], [towerGap[0], towerFoot, 0.62]),
  box('chassis_leg_fore', 'pan', [towerGap[1], hb.floor, 0.55], [nose.legEnd, towerFoot, 0.62]),
] + towerWeb('tower_aft', 0.85, towerGap[0]) + towerWeb('tower_fore', towerGap[1], 1.7) + [
  prism('strut_tower', 'paint', [[0.85, 0.75], [1.7, 0.75], [1.7, 0.8], [1.35, 0.85], [0.85, 0.85]], [0.55, towerFace]),
  box('strut_seat', 'paint', [1.15625, 0.75, towerFace], [1.3125, 0.8125, damperFace]),
] + frontLiner + [
  box('a_post', 'paint', [hb.cowl, hb.floor, aPostInnerZ], [hb.aPost, hb.waist, aPostStepZ]),
  box('a_post_outer', 'paint', [aPostOuterX, hb.floor, aPostStepZ], [hb.aPost, hb.waist, hb.side]),
  prism('a_pillar', 'paint', [[paneFront, hb.waist], [hb.aPost, hb.waist], [hb.aPost - hb.aLean, hb.roof], [paneFront - hb.aLean, hb.roof]], [hb.glassIn - 0.02, hb.glassOut]),
  // Fixed mirror foot. Clip the top forward corner to stay on the sloping pillar;
  // the blueprint seats the shared arm on the 27-grain outboard face.
  prism('mirror_foot', 'trim', [[0.625, 1], [0.6875, 1], [0.6875, 1.042], [0.675, 1.05], [0.625, 1.05]], [hb.glassOut, 27 * kit.grain]),
  box('b_pillar', 'paint', [hb.bRear, hb.floor, hb.skin - 0.02], [hb.bFront, hb.roof - 0.02, postFace]),
  // Relieve only the inner front corner of the cant rail behind the fixed screen, preserving the outer door rail and upper flange.
  box('cant_rail', 'paint', [hb.roofRear, doorWindowTop, 0.66], [screenTopBack, hb.roof + 0.02, hb.glassOut]),
  box('cant_rail_fore', 'paint', [screenTopBack, doorWindowTop, hb.glassIn - 0.02], [hb.roofFront, hb.roof + 0.02, hb.glassOut]),
  box('cant_rail_cap', 'paint', [screenTopBack, hb.roof, 0.7], [hb.roofFront, hb.roof + 0.02, hb.glassIn - 0.02]),
  prism('c_pillar', 'paint', [[hb.tailWaist, hb.waist], [hb.cWaist, hb.waist], [hb.cWaist + hb.cLean, hb.roof], [hb.tailWaist + hb.dLean, hb.roof]], [hb.glassIn, hb.glassOut]),
  // The leaning pillar edge crosses cells, so its gap to the rear pane would let daylight through. Back that gap, as
  // door_rebate backs the shut line below, with a jamb in the pane's cell that stops at the glass's inner face.
  prism('c_rebate', 'paint', [[hb.cWaist, hb.waist], [hb.cWaist + rearPaneClear, hb.waist], [cPillarTop + rearPaneClear, doorWindowTop], [cPillarTop, doorWindowTop]], [hb.glassIn, well.lip]),
  prism('d_pillar', 'paint', [[hb.tailWaist, hb.waist], [tail.returnEnd, hb.waist], [tail.returnEnd + hb.dLean, hb.roof], [hb.tailWaist + hb.dLean, hb.roof]], [hb.hatchSide, hb.glassIn]),
]);

// Estimated gauges, not a kerb-weight allowance. Count the drawn faces of the pressings,
// including the inner skin on doors and quarters. A corner fan's narrow triangles weigh
// by their profile area, not their longest edge times the drawn extrusion.
local steelDensity = 7850;
local alloyDensity = 2700;
local steel(mm) = { kgPerM2: steelDensity * mm / 1000 };
// The body's two sheet gauges: its outer panels and webs, and the floor pan, rails and reinforcements under them.
local skinSteel = steel(1.0);
local panSteel = steel(1.5);
local alloyFill(fraction) = { kgPerM3: alloyDensity * fraction };
local card = { kgPerM2: 1200 * 0.003 };
local carpet = { kgPerM2: 1200 * 0.004 };
// A hollow box: count only the sheets normal to each axis, each with area volume / depth.
local boxSheets(p, material, counts) = {
  kgPerM3: material.kgPerM2 * std.sum([counts[a] / (p.max[a] - p.min[a]) for a in [0, 1, 2]]),
};
local doubleSkin = { kgPerM2: 2 * skinSteel.kgPerM2 };
local face(material, depth) = { kgPerM3: material.kgPerM2 / depth };
// Open pressings: one upright each, plus only the sheet folded off it.
local foldedWeb(area, depth, extraArea) = {
  kgPerM3: skinSteel.kgPerM2 * (area + extraArea) / (area * depth),
};
// Step back to the stop, not across the underside.
local noseWeb(area, returnLength) =
  foldedWeb(area, nose.front - nose.back, returnLength * (nose.front - nose.stop));
local lampWeb(back, height, step=0) =
  local width = hb.skin - hb.hatchSide, depth = tail.returnEnd - back;
  // The hatch jamb turns in to the boot; the quarter edge is a seam, not a second jamb.
  foldedWeb(width * height, depth, height * depth + width * step);
local shellMass = kit.weigh(shellPieces, {
  pan: panSteel, paint: skinSteel, web: skinSteel, trim: card,
  carpet: carpet, headliner: { kgPerM2: 0.8 },
}, {
  [p.id]: boxSheets(p, steel(2), [2, 1, 0]) for p in auxiliarySeats
} + {
  [p.id]: boxSheets(p, steel(2), [2, 0, 1]) for p in braces
} + {
  // Floor carpet already counts the crown in plan. Add the rear end and both rises.
  tunnel: boxSheets(tunnel, carpet, [1, 0, 2]),
} + {
  // This strip is shorter than its drawn depth. Weigh its footprint like the rest of the pan.
  [p.id]: face(panSteel, p.max[1] - p.min[1]) for p in floorStep[:2]
} + {
  // A tunnel's crown weighs with its two sides, from the floor's underside up to it.
  [floor[2].id]: boxSheets(floor[2], panSteel, [0, 1, 2 * (floorTunnel.roof - floor[0].min[1]) / (floor[2].max[1] - floorTunnel.roof)])
  for floor in [floorPan, floorStep]
} + {
  // Two lamp seats, then the sides and top of the grille support.
  lamp_ledge: noseWeb(2 * hb.skin * (nose.seat - nose.barTop), 2 * (hb.skin - nose.inner)),
  slam_upper: noseWeb(2 * nose.inner * nose.upperHeight, 2 * (nose.upperHeight + nose.inner)),
  // Solid black engineering polymer, estimated 1.2 g/cm³, not trim sheet.
  mirror_foot_near: { kgPerM3: 1200 },
  mirror_foot_far: { kgPerM3: 1200 },
  // Full-width valance and top flange. Only the open threshold continues between the lamp seats.
  rear_panel: foldedWeb(2 * hb.skin * (tail.threshold - tail.bumperTop), tail.bumperFront - tail.panelBack,
                        2 * hb.skin * (tail.bumperFront - tail.panelBack)),
  rear_return: foldedWeb(2 * hb.skin * (tail.threshold - tail.floorTop), tail.returnEnd - tail.bumperFront,
                         2 * hb.hatchSide * (tail.returnEnd - tail.bumperFront)),
} + {
  // Open against the existing cards. Two horizontal skins and only the exposed
  // inboard returns; omit end caps, no double wall inside the step.
  [p.id + side]: boxSheets(p, card, [0, 2, if p.id == 'shelf_ledge' then 1 else (hb.waist - shelf.seat) / (hb.waist - shelf.bottom)])
  for p in shelfTrim for side in ['_near', '_far']
} + {
  ['lamp_seat' + side]: lampWeb(tail.lensFront, tail.lensTop - tail.threshold) for side in ['_near', '_far']
} + {
  ['lamp_return' + side]: lampWeb(hb.tailWaist, hb.waist - tail.lensTop, step=tail.lensFront - hb.tailWaist)
  for side in ['_near', '_far']
} + {
  [p.id]: face(doubleSkin, hb.side - hb.skin) for p in shellPieces if std.startsWith(p.id, 'quarter_')
} + {
  [p.id]: face(card, hb.skin - well.lip) for p in shellPieces if std.startsWith(p.id, 'boot_curve')
} + {
  [id + side]: { closedKgPerM2: panSteel.kgPerM2 }
  // Rails are closed round their length, without caps at the cuts.
  for id in ['sill', 'chassis_leg_aft', 'chassis_leg_fore', 'a_pillar', 'b_pillar', 'cant_rail', 'cant_rail_fore', 'c_pillar', 'd_pillar']
  for side in ['_near', '_far']
} + {
  // One horizontal seat under the crown, not a second upright web.
  [p.id]: boxSheets(p, panSteel, [0, 1, 0]) for p in shellPieces if std.startsWith(p.id, 'strut_seat_')
} + {
  // Weigh the split A-post by its exposed xz perimeter per metre of height, excluding the shared interface at aPostStepZ.
  [id + side]: { kgPerM: panSteel.kgPerM2 * aPostPerimeter[id] }
  for id in std.objectFields(aPostPerimeter)
  for side in ['_near', '_far']
});
// A side doorway runs from its door's trailing edge to short of its pins: the door card stands this far inboard of them
// and swings into the cutout, and a grain more clears the door's own convex piece. It stops at the waist, above which
// the shut glass stands inboard of the skin and covers nothing of it.
local doorway(trailing, pins) = { x: [trailing, pins - (hb.side - well.lip) - kit.grain], y: [hb.floor, hb.waist], inner: hb.skin, outer: hb.side };
// The fuel flap on the far quarter panel, the tank's side, behind the wheel arch.
local fuelFlap = filler.disc('filler', [hb.rearAxle - 0.47, 0.83, -hb.side], [0, 0, -1], 3 * kit.grain, 'paint', 'trim');
local shell = compound('hatchback_shell', filler.mass(shellMass, [fuelFlap]), shellPieces + fuelFlap.pieces, {
  pan: 'paint-charcoal', paint: 'paint-oxblood', web: 'paint-charcoal', carpet: 'plastic-black', headliner: 'cloth-rag', trim: 'plastic-black',
}) + { title: 'Hatchback shell' } + opening.ports(
  opening.doors('front_door', doorway(hb.bFront, hb.cowl), kit.grain)
  + opening.doors('rear_door', doorway(hb.rearDoorArch, hb.bRear), kit.grain)
  + [fuelFlap.port]
);

// How far each opening panel opens, in degrees: the design stops a vehicle's swing is checked against.
local opens = { door: 65, bonnet: 55, tailgate: 85 };
// Trim the moving arch and corner to the door's free edge. The arch box weighs at its new width;
// kit.weigh uses the uncut corner profiles, counting the tiny sliver clipped off at the tangent.
local rearDoorCut = kit.plate([rearDoorBack, 0, 0], [rearDoorBack, 1, 0], [rearDoorBack, 0, 1], [well.fore, 0, 0]);
local rearLayer(id, slot, z, inset, top) = [
  box(id, slot, [well.fore, hb.floor + inset, z[0]], [hb.bRear - inset, top, z[1]]),
  box(id + '_arch', slot, [rearDoorBack, hb.archTop, z[0]], [well.fore, top, z[1]]),
] + [kit.clipped(p, [rearDoorCut]) for p in bodyShape.foreCorner(id + '_curve', slot, hb.rearAxle, z)];
// Hinge pins drawn a grain in radius stand for 11 mm steel pins.
local pinMass = { kgPerM3: steelDensity * std.pow(0.0055 / kit.grain, 2) };
local glazedDoorMass(pieces, paint, byPiece={}) =
  kit.weigh(pieces, {
    paint: paint, trim: face(card, cardDepth), glass: { kgPerM2: 2500 * 0.004 },
  }, byPiece + { hinge_a: pinMass, hinge_b: pinMass, handle: { kgPerM3: 1200 * 0.5 } });
// Set the bridge pull forward from the back edge of the flat card, not the rear door's arch extension.
// Start at the lower edge of the first cell whose centre falls inside the card. The feet end on the smooth face.
local doorPull(trim, inset) =
  local voxelStart(v) = std.ceil(v / kit.grain - 0.5) * kit.grain;
  local len = 9 * kit.grain, footLen = 2 * kit.grain, height = 3 * kit.grain;
  local railIn = 22 * kit.grain, railOut = railIn + kit.grain, mountZ = trim.min[2];
  local x0 = voxelStart(trim.min[0]) + inset, x1 = x0 + len;
  local y0 = voxelStart(trim.min[1]) + 11 * kit.grain, y1 = y0 + height;
  assert mountZ == well.lip && railOut < mountZ : 'door pull must bear on the main card inner face';
  assert x0 >= trim.min[0] && x1 <= trim.max[0] && y0 >= trim.min[1] && y1 <= trim.max[1] : 'door pull leaves the flat card backing';
  local rail = box('pull_rail', 'pull', [x0, y0, railIn], [x1, y1, railOut]);
  local rearFoot = box('pull_rear_foot', 'pull', [x0, y0, railOut], [x0 + footLen, y1, mountZ]);
  local frontFoot = box('pull_front_foot', 'pull', [x1 - footLen, y0, railOut], [x1, y1, mountZ]);
  {
    pieces: [rail, rearFoot, frontFoot],
    byPiece: {
      // Hollow card stock: count only the open span of the rail's face towards the door.
      pull_rail: boxSheets(rail, card, [2, 2, 1 + (len - 2 * footLen) / len]),
      // Neither the join to the rail nor the seat on the card adds a wall.
      pull_rear_foot: boxSheets(rearFoot, card, [2, 2, 0]),
      pull_front_foot: boxSheets(frontFoot, card, [2, 2, 0]),
    },
  };
// The black trim round each door window reaches in to catch the pane's inner voxel column.
local channelIn = well.lip - 0.01;
// Locate pins and handles from the pressing, independently of the pane's swing clearance. Both doors glaze in one
// plane, on the card's inner face: inside the greenhouse, so each pane passes under the rail and inside the pillars.
// Each pane is framed at the B-pillar by a black `channel` up its edge and sits on a black belt along the waist that
// runs under the pane and the channel both, so the channel stands on it.
local door(id, front, back, body, glass, channel, pullInset, byPiece={}) =
  local pins = kit.hingePins('hinge', 'y', [front, hb.floor + 0.2 * (hb.waist - hb.floor), hb.side], [front, hb.floor + 0.8 * (hb.waist - hb.floor), hb.side]);
  local trims = [p for p in body if p.id == 'trim'];
  assert std.length(trims) == 1 : id + ' needs one main trim piece to mount its inner pull';
  local pull = doorPull(trims[0], pullInset);
  local beltEnds = [p[0] for p in glass if p[1] == hb.waist] + [channel.min[0], channel.max[0]];
  local belt = box('belt', 'trim', [std.foldl(std.min, beltEnds, beltEnds[0]), hb.waist - kit.grain, channelIn],
                   [std.foldl(std.max, beltEnds, beltEnds[0]), hb.waist, hb.skin]);
  local pieces = body + [
    belt,
    channel,
    prism('glass', 'glass', glass, [well.lip, well.lip + 0.01]),
    box('handle', 'trim', [back + 0.08, 0.86, hb.side], [back + 0.2, 0.89, hb.side + 0.015]),
  ] + pins + pull.pieces;
  local mass = glazedDoorMass(pieces, face(doubleSkin, hb.side - hb.skin), byPiece + pull.byPiece + {
    // Count the belt by its top and the channel by its side face and its return across the door.
    belt: face(card, kit.grain),
    channel: boxSheets(channel, card, [1, 0, 1]),
  });
  compound(id, mass, pieces, paintFinish + { pull: 'plastic-charcoal' }, motion=kit.motion.hinge(pins, 'near', opens.door));
// Seat the front pane against the rear edge of the A-pillar, far enough inboard to swing past the fixed mirror.
// Below the waist relieve the free inner corner by a whole cell; only the outer lip passes over the B-pillar.
// Above it the greenhouse steps in, so the channel goes no further out than the B-pillar's face and, being inside it,
// stands off the pillar by its swing. The B-pillar's face is off the grain, so the stand-off is checked to hold no
// cell centre, which would open a slot between them.
local rebate = hb.bFront + kit.grain;
local paneBack = rebate + kit.grain;
local frontChannel = box('channel', 'trim', [hb.bFront + kit.swingStandOff(hb.cowl - hb.bFront, hb.side - channelIn), hb.waist, channelIn],
                         [paneBack, doorWindowTop, postFace]);
assert std.ceil(hb.bFront / kit.grain - 0.5) > std.floor(frontChannel.min[0] / kit.grain - 0.5)
       : "the front door channel's stand-off from the B-pillar holds a cell centre";
local frontDoor = door('hatchback_front_door', hb.cowl, hb.bFront, [
  box('skin', 'paint', [rebate, hb.floor, hb.skin], [hb.cowl, hb.waist, hb.side]),
  box('lip', 'paint', [hb.bFront, hb.floor, postFace], [rebate, hb.waist, hb.side]),
  box('trim', 'trim', [rebate, hb.floor + 0.02, well.lip], [hb.cowl - 0.02, hb.waist - kit.grain, hb.skin]),
], [
  [paneBack, hb.waist], [paneFront, hb.waist], [paneFront - atRail * hb.aLean, doorWindowTop], [paneBack, doorWindowTop],
], frontChannel, pullInset=4 * kit.grain, byPiece={
  // Count the lip by its side face.
  lip: face(doubleSkin, hb.side - postFace),
}) + { title: 'Hatchback front door' };
// The rear pane's back edge stands off the C-pillar by its swing. The belt's inner corner there sits deeper than the
// pane's but further from the pins, so the pane's stand-off also clears it from door_rebate.
local rearPaneBack = hb.cWaist + rearPaneClear;
assert kit.swingStandOff(hb.bRear - rearPaneBack, hb.side - channelIn) <= rearPaneClear : 'rear belt must swing clear of door_rebate';
// The rear pane stops short of the B-pillar by the front channel's width, and its channel fills that. At the hinge,
// the door's inboard side swings away from the pillar, so the channel stands flush against it.
local rearPaneFront = hb.bRear - (paneBack - hb.bFront);
local rearDoor = door('hatchback_rear_door', hb.bRear, hb.cWaist,
                      rearLayer('skin', 'paint', [hb.skin, hb.side], 0, hb.waist)
                      + rearLayer('trim', 'trim', [well.lip, hb.skin], 0.02, hb.waist - kit.grain),
                      [[rearPaneBack, hb.waist], [rearPaneFront, hb.waist], [rearPaneFront, doorWindowTop], [cPillarTop + rearPaneClear, doorWindowTop]],
                      box('channel', 'trim', [rearPaneFront, hb.waist, channelIn], [hb.bRear, doorWindowTop, postFace]),
                      pullInset=3 * kit.grain) + { title: 'Hatchback rear door' };

// Pivot at the roof's lower rear corner: the glass under the roof swings down as the exposed edge lifts.
local tailgatePins = kit.hingePins('hinge', 'z', [hb.roofRear, hb.roof, 0.7 * hb.hatchSide], [hb.roofRear, hb.roof, -0.7 * hb.hatchSide]);
local tailgatePieces = [
  box('skin', 'paint', [-2.02, tail.threshold, -hb.hatchSide], [hb.tailWaist, hb.waist, hb.hatchSide]),
  prism('glass', 'glass', [[hb.tailWaist - 0.01, hb.waist], [hb.tailWaist + 0.03, hb.waist], [hb.tailWaist + 0.03 + hb.dLean, hb.roof], [hb.tailWaist - 0.01 + hb.dLean, hb.roof]], [-hb.hatchSide + 0.02, hb.hatchSide - 0.02]),
  box('handle', 'trim', [-2.03, 0.75, -0.12], [-2.02, 0.8, 0.12]),
] + tailgatePins;
local tailgate = compound('hatchback_tailgate', glazedDoorMass(tailgatePieces, doubleSkin), tailgatePieces, paintFinish,
                          motion=kit.motion.hinge(tailgatePins, 'rear', opens.tailgate)) + { title: 'Hatchback tailgate' };

local windscreenPieces = [
  prism('glass', 'glass', [[hb.cowl, hb.waist], [hb.cowl + 0.06, hb.waist], [hb.cowl + 0.06 - hb.aLean, hb.roof], [hb.cowl - hb.aLean, hb.roof]], [-(hb.glassIn - 0.02), hb.glassIn - 0.02]),
];
// Estimated laminated windscreen (two 2.1 mm glass plies + 0.76 mm PVB interlayer) with perimeter urethane/rubber seal.
local windscreenMass = kit.weigh(windscreenPieces, {
  glass: { kgPerM2: 2500 * 0.0042 + 1070 * 0.00076, edgeKgPerM: 150e-6 * 1200 },
});
local windscreen = compound('hatchback_windscreen', windscreenMass, windscreenPieces, { glass: 'glass-clear' }) + { title: 'Hatchback windscreen' };
// Full `hb.skin` half-width meets both wings. With a 6 mm drawn section the nose underside reaches 0.808 m
// smooth and 0.8125 m voxel, clearing the headlamps in both exports.
local bonnetThick = 0.006;
local bonnetPins = kit.hingePins('hinge', 'z', bonnetAxis + [0.7 * hb.glassIn], bonnetAxis + [-0.7 * hb.glassIn]);
local bonnetPieces = [
  prism('skin', 'paint', [[hb.aPost, hb.hood(hb.aPost) - bonnetThick], [2.0, hb.hood(2.0) - bonnetThick], [2.0, hb.hood(2.0)], [hb.aPost, hb.hood(hb.aPost)]], [-hb.skin, hb.skin]),
] + bonnetPins;
// Estimated outer skin plus a skeletal inner reinforcement frame of the same gauge over about half its area, and the
// steel hinge pins.
local bonnetMass = kit.weigh(bonnetPieces, { paint: { kgPerM2: 1.5 * skinSteel.kgPerM2 } }, { hinge_a: pinMass, hinge_b: pinMass });
local bonnet = compound('hatchback_bonnet', bonnetMass, bonnetPieces, { paint: 'paint-oxblood' }, motion=kit.motion.hinge(bonnetPins, 'up', opens.bonnet)) + { title: 'Hatchback bonnet' };
// Follow `hb.hood(x)` continuously from the A-post to the nose, and cut out the front bumper bar (x >= 1.95, y <= 0.55).
local frontWingPieces = [
  prism('rear', 'paint', [[hb.aPost, hb.floor], [hb.frontAxle - hb.arch, hb.floor], [hb.frontAxle - hb.arch, hb.hood(hb.frontAxle - hb.arch)], [hb.aPost, hb.hood(hb.aPost)]], [hb.skin, hb.side]),
  prism('arch', 'paint', [[hb.frontAxle - hb.arch, hb.archTop], [hb.frontAxle + hb.arch, hb.archTop], [hb.frontAxle + hb.arch, hb.hood(hb.frontAxle + hb.arch)], [hb.frontAxle - hb.arch, hb.hood(hb.frontAxle - hb.arch)]], [hb.skin, hb.side]),
  box('nose_lower', 'paint', [hb.frontAxle + hb.arch, 0.35, hb.skin], [1.95, 0.55, hb.side]),
  prism('nose_upper', 'paint', [[hb.frontAxle + hb.arch, 0.55], [2.0, 0.55], [2.0, hb.hood(2.0)], [hb.frontAxle + hb.arch, hb.hood(hb.frontAxle + hb.arch)]], [hb.skin, hb.side]),
] + bodyShape.aftCorner('corner_aft', 'paint', hb.frontAxle, [hb.skin, hb.side])
  + bodyShape.foreCorner('corner_fore', 'paint', hb.frontAxle, [hb.skin, hb.side]);
// Single-skin bolt-on outer steel pressing weighed by its drawn side face.
local frontWingMass = kit.weigh(frontWingPieces, { paint: face(skinSteel, hb.side - hb.skin) });
local frontWing = compound('hatchback_front_wing', frontWingMass, frontWingPieces, { paint: 'paint-oxblood' }) + { title: 'Hatchback front wing' };
local frontBumperPieces =
  local bottom = 0.25, grilleSide = 0.4;
  [
    box('bar', 'paint', [nose.front, bottom, -nose.panelSide], [hb.front, nose.barTop, nose.panelSide]),
    box('grille', 'trim', [nose.front, nose.barTop, -grilleSide], [2.03, nose.grilleTop, grilleSide]),
    box('intake', 'trim', [hb.front, 0.3, -grilleSide], [hb.front + 0.01, 0.42, grilleSide]),
  ] + bothSides([
    box('end', 'paint', [nose.legEnd, bottom, nose.panelSide], [hb.front, nose.barTop, hb.side - 0.03]),
  ]);
local bumperSteel = steel(1.5);
local frontBumperMass = kit.weigh(frontBumperPieces, { paint: bumperSteel, trim: card });
local frontBumper = compound('hatchback_front_bumper', frontBumperMass, frontBumperPieces, paintFinish) + { title: 'Hatchback front bumper' };
// The bar is notched at its foot for the exhaust's tip, which leaves through it.
local rearBumperPieces = notched(
  box('bar', 'paint', [hb.rear, tail.bumperBottom, -(hb.side - 0.03)], [tail.bumperFront, tail.bumperTop, hb.side - 0.03]),
  cellLinesRound(exhaustRun.z, exhaustTip.radius),
  cellLinesRound(exhaustRun.tailY, exhaustTip.radius)[1],
);
// Weigh every piece by its bar face: a narrow notch leaves pieces thinner across than the bar is deep.
local rearBumperMass = kit.weigh(rearBumperPieces, { paint: face(bumperSteel, tail.bumperFront - hb.rear) });
local rearBumper = compound('hatchback_rear_bumper', rearBumperMass, rearBumperPieces, paintFinish) + { title: 'Hatchback rear bumper' };
local tailLamp = compound('hatchback_tail_lamp', 1, [
  box('lens', 'lens', [-2.03, tail.threshold, hb.hatchSide], [tail.lensFront, tail.lensTop, 0.84]),
], { lens: 'plastic-red' }) + { title: 'Hatchback tail lamp' };

// Declared ballast stands in for parts the hatchback does not yet draw (D-SUJLSJ5KRKNZAG55).
local ballast =
  local spec = import 'models/vehicles/hatchback.spec.libsonnet';
  local kerb = spec.kerb;
  local weighed = spec.weighed;
  // The front struts take what would set the front axle mid-band if struts and rear axle stood on their axle lines; the
  // rear axle the rest.
  local target = kerb.kg * (kerb.frontShare[0] + kerb.frontShare[1]) / 2;
  // Round each strut to the tenth kit.ballasted exports before assigning the remainder to the rear axle.
  local front = 2 * std.round(10 * (target - weighed.frontKg) / 2) / 10;
  { front: front, rear: kerb.kg - weighed.kg - front, decision: 'D-SUJLSJ5KRKNZAG55' };

// Running gear: MacPherson struts in front, a twist beam behind.
local drive(id, slot, radius, from, to) = turned(id, slot, 'z', disc(radius, from, to), [hb.frontAxle, wheelAxisY, 0]);
local strutPieces = [
  box('lower_arm', 'arm', [1, 0.1875, 0.53125], [1.46875, 0.25, 0.625]),
  box('aft_foot', 'bush', [1, 0.25, 0.5625], [1.0625, hb.floor, 0.62]),
  box('fore_foot', 'bush', [1.40625, 0.25, 0.5625], [1.46875, hb.floor, 0.62]),
  box('knuckle', 'steel', [1.1875, 0.25, 0.5625], [1.28125, 0.40625, 0.65625]),
  box('caliper_lug', 'steel', [1.125, 0.28125, 0.59375], [1.1875, 0.34375, 0.65625]),
  drive('bearing', 'steel', 0.04, 0.65625, 0.6875),
  turned('damper', 'spring', 'y', disc(damper.radius, 0.40625, 0.75), [hb.frontAxle, 0, damper.z]),
];
// Estimated steel fractions: ribbed carrier and lug 40%, bearing races and hub 65%,
// damper (tube, rod and spring together) 30%. One 2.5 mm arm section, open at x ends.
// Each pivot fits below its rail: 13/20 and 41/46 mm steel sleeves, rubber
// between them. The 50 mm high boxes bound the bushes, not solid steel feet.
local steelFill(fraction) = { kgPerM3: 7850 * fraction };
// A steel tube of `wall` drawn as the solid rod of `radius` it wraps.
local pipeFill(radius, wall) = steelFill(1 - std.pow((radius - wall) / radius, 2));
local ringArea(inner, outer) = std.pi * (outer * outer - inner * inner) / 4;
local pivotKgPerM = 7850 * (ringArea(0.013, 0.020) + ringArea(0.041, 0.046)) + 1100 * ringArea(0.020, 0.041);
local strutMass = kit.weigh(strutPieces, {
  arm: { closedKgPerM2: steel(2.5).kgPerM2 }, bush: { kgPerM: pivotKgPerM },
  steel: steelFill(0.4), spring: steelFill(0.3),
}, { bearing: steelFill(0.65) });
// The blueprint fits this strut at both front wheels, so each carries half the front ballast.
local frontStrut = kit.ballasted(compound('hatchback_front_strut', strutMass, strutPieces,
                                          { arm: 'paint-charcoal', bush: 'rubber-black', steel: 'steel-grey', spring: 'paint-charcoal' },
                                          { hub: ['bearing', [0.5, 0.5, 1]] }), ballast.front / 2, ballast.decision)
                   + { title: 'Hatchback front strut' };
// Twist beam between two boxed arms, forward bushes and rear spring seats
// against the raised boot floor. Stubs terminate at the brake backing-plate datum,
// two grains inboard of the wheel centre (z 0.75).
// The beam runs out through the arms, which are welded to it fore and aft, to the arms' outer faces, in line with the
// stubs' inboard faces.
local beamSection = 0.09375;
local beamX = [-1.125, -1.125 + beamSection];
local armZ = [0.46875, 0.59375];
local stubEnd = 0.75 - 2 * kit.grain;
local axlePieces = [
  box('beam', 'beam', [beamX[0], 0.25, -armZ[1]], [beamX[1], 0.25 + beamSection, armZ[1]]),
] + bothSides([
  box('trailing_arm_aft', 'arm', [-1.34375, 0.25, armZ[0]], [beamX[0], 0.34375, armZ[1]]),
  box('trailing_arm_fore', 'arm', [beamX[1], 0.25, armZ[0]], [-1, 0.34375, armZ[1]]),
  box('pivot', 'bush', [-1.09375, 0.34375, 0.5], [-1, 0.38, 0.5625]),
  box('stub', 'hub', [hb.rearAxle - 0.04, wheelAxisY - 0.04, armZ[1]], [hb.rearAxle + 0.04, wheelAxisY + 0.04, stubEnd]),
  turned('spring_seat', 'spring', 'y', disc(0.045, 0.34375, 0.38), [-1.25, 0, 0.53125]),
]);
// 3.5 mm open U beam, 3 mm boxed arms, solid rubber bushes (unlike the front's sleeved bush: the rear
// pivot is drawn too thin, 36.5 mm, for a sleeve), 55% steel hubs,
// 30% steel spring/seat envelopes. No separate brake mass in the axle.
// The arms are weighed by axis, open at their ends, since each fore piece is shorter along x than it is tall or wide.
local axleMass = kit.weigh(axlePieces, {
  beam: { kgPerM: 3 * beamSection * steel(3.5).kgPerM2 },
  bush: { kgPerM3: 1100 }, hub: steelFill(0.55), spring: steelFill(0.30),
}, { [p.id]: boxSheets(p, steel(3), [0, 2, 2]) for p in axlePieces if p.slot == 'arm' });
local rearAxle = kit.ballasted(compound('hatchback_rear_axle', axleMass, axlePieces,
  { beam: 'steel-grey', arm: 'steel-grey', bush: 'rubber-black', hub: 'steel-grey', spring: 'paint-charcoal' }), ballast.rear, ballast.decision)
  + { title: 'Hatchback rear axle' };

// The engine bay: a transverse four with its gearbox on the far side, the radiator ahead of it.
local sump = box('sump', 'casting', [1.32, hb.floor, -0.25], [1.58, 0.38, 0.2]);
local sumpWallMm = 1.2;
local enginePieces = [
  sump,
  box('block', 'casting', [1.3, 0.38, -0.3], [1.62, 0.72, 0.25]),
  box('head', 'casting', [1.33, 0.72, -0.28], [1.62, 0.78125, 0.23]),
  box('cam_cover', 'cover', [1.35, 0.78125, -0.26], [1.55, 0.8125, 0.21]),
  box('intake', 'casting', [1.24, 0.55, -0.25], [1.3, 0.75, 0.2]),
];
// Dry assembly: estimate alloy castings and steel internals as fractions of
// each envelope, the balance void. Open pressed sump and cast covers/duct.
local alloyShell = { kgPerM2: 2700 * 0.003 };
local engineMass = kit.weigh(enginePieces, {}, {
  block: { kgPerM3: 2700 * 0.22 + 7850 * 0.12 },
  head: { kgPerM3: 2700 * 0.4 + 7850 * 0.06 },
} + {
  [p.id]: boxSheets(p, if p.id == 'sump' then steel(sumpWallMm) else alloyShell,
                    if p.id == 'intake' then [1, 2, 2] else [2, 1, 2])
  for p in enginePieces if std.member(['sump', 'cam_cover', 'intake'], p.id)
});
local engine = compound('hatchback_engine', engineMass, enginePieces,
                        { casting: 'steel-grey', cover: 'paint-charcoal' }) + { title: 'Hatchback engine' };
// Step the bottom of the case forward for the final drive, which hangs from
// its aft edge; its transverse output line runs through both wheel axes.
local caseTop = box('case', 'casting', [1.22, 0.40625, -0.52], [1.5, 0.62, -0.3]);
local caseToe = box('lower_case', 'casting', [1.3125, 0.33, -0.52], [1.5, 0.40625, -0.3]);
local finalDrive = box('differential', 'casting', [1.15625, 0.21875, -0.4375], [1.28125, 0.40625, -0.3125]);
local gearPieces = [caseTop, caseToe, finalDrive];
// Estimate 5 mm alloy walls on exposed faces only. Gears and shafts fill
// 18% of the remaining envelope with steel, the rest void (dry assembly).
local caseWallMm = 5;
local gearFill = 0.18;
local caseMass(p, openings) =
  local d = [p.max[a] - p.min[a] for a in [0, 1, 2]];
  local surface = 2 * (d[0] * d[1] + d[0] * d[2] + d[1] * d[2]) - openings;
  local wall = caseWallMm / 1000 * surface / kit.measure(p).volume;
  { kgPerM3: 2700 * wall + 7850 * gearFill * (1 - wall) };
local caseOpening(p) = (p.max[0] - std.max(p.min[0], caseTop.min[0])) * (p.max[2] - p.min[2]);
local gearMass = kit.weigh(gearPieces, {}, {
  case: caseMass(caseTop, caseOpening(caseToe) + caseOpening(finalDrive)),
  lower_case: caseMass(caseToe, caseOpening(caseToe)),
  differential: caseMass(finalDrive, caseOpening(finalDrive)),
});
local gearbox = compound('hatchback_gearbox', gearMass, gearPieces, { casting: 'alu-bare' }) + { title: 'Hatchback gearbox' };

// A 4.5 mm wall inside the 48 mm shaft envelope; joint bands roughly 60% steel.
local halfShaft(side, inner, start, outer, end) =
  local wall = 0.0045;
  local pieces = [
    drive('inner_joint', 'joint', 0.04, std.min(inner, start), std.max(inner, start)),
    drive('shaft', 'tube', halfShaftRadius, std.min(start, outer), std.max(start, outer)),
    drive('outer_joint', 'joint', 0.04, std.min(outer, end), std.max(outer, end)),
  ];
  local mass = kit.weigh(pieces, { joint: steelFill(0.6), tube: pipeFill(halfShaftRadius, wall) });
  compound('hatchback_half_shaft_' + side, mass, pieces, { joint: 'steel-grey', tube: 'paint-charcoal' })
  + { title: 'Hatchback ' + side + ' half shaft' };
local nearShaft = halfShaft('near', finalDrive.max[2], -0.25, 0.53125, 0.5625);
local farShaft = halfShaft('far', finalDrive.min[2], -0.46875, -0.53125, -0.5625);

// Captive elastomer pads (solid, 1.1 g/cc); 3.5 mm boxed steel extensions
// where the power unit stands farther off the rail than one pad.
local powerMount(id, title, pad, arm=[]) =
  local pieces = [pad] + arm;
  local mass = kit.weigh(pieces, { pad: { kgPerM3: 1100 }, bracket: { closedKgPerM2: steel(3.5).kgPerM2 } });
  compound('hatchback_' + id, mass, pieces, { pad: 'rubber-black' } + (if arm == [] then {} else { bracket: 'steel-grey' }))
  + { title: 'Hatchback ' + title };
local engineMount = powerMount('engine_mount', 'engine mount',
  box('pad', 'pad', [1.4375, 0.38, 0.5], [1.5, 0.46875, 0.55]), [
    box('arm', 'bracket', [1.4375, 0.38, 0.25], [1.5, 0.46875, 0.5]),
  ]);
local gearboxMount = powerMount('gearbox_mount', 'gearbox mount',
  box('pad', 'pad', [1.4375, 0.38, -0.55], [1.5, 0.46875, caseTop.min[2]]));
local torqueStay = powerMount('torque_stay', 'rear torque stay',
  box('pad', 'pad', [1, 0.4375, -0.55], [1.0625, 0.5, -0.5]), [
    box('stay', 'bracket', [1, 0.4375, -0.5], [caseTop.min[0], 0.5, -0.4375]),
  ]);
// Leave a lifting slot behind the lamp ledge. Estimate tubes and fins as
// 8% aluminium by volume. The coolant is weighed separately.
local radiatorPieces = [box('core', 'core', [1.78125, 0.375, -0.5], [1.84375, 0.75, 0.5])];
local radiatorMass = kit.weigh(radiatorPieces, { core: alloyFill(0.08) });
local radiator = compound('hatchback_radiator', radiatorMass, radiatorPieces,
                          { core: 'paint-charcoal' }) + { title: 'Hatchback radiator' };
// Local alternative for the existing battery_tray site at [1.54, 0.53125, 0.42].
// One grain from underside to seat: car_battery stays at [1.54, 0.5625, 0.42].
// 2 mm steel deck turned down on all four sides, not a solid billet.
local batteryDeck = box('deck', 'steel', [-0.14, 0, -0.105], [0.14, kit.grain, 0.105]);
local batteryPlatformMass = kit.weigh([batteryDeck], {
  steel: boxSheets(batteryDeck, steel(2), [2, 1, 2]),
});
local batteryPlatform = compound('hatchback_battery_platform', batteryPlatformMass, [batteryDeck],
                                 { steel: 'steel-grey' }, { seat: ['deck', [0.5, 1, 0.5]] })
                        + { title: 'Hatchback battery platform' };
// A shallow moulded tank under the rear footwell, ahead of the wheel well and on the far side of the exhaust.
// Estimate 5 mm polythene walls at 950 kg/m³. The walls and the space for petrol divide the same envelope,
// so neither the corners of the moulding nor the liquid inside are counted twice.
local density = import 'models/vehicles/densities.libsonnet';
local tank = box('tank', 'tank', [-0.90625, 0.12, -0.6875], [0.0625, 0.2, -0.03125]);
local tankInterior =
  local wall = 0.005;
  std.foldl(function(share, axis) share * (1 - 2 * wall / (tank.max[axis] - tank.min[axis])), [0, 1, 2], 1);
local tankMass = kit.weigh([tank], { tank: { kgPerM3: density.polythene * (1 - tankInterior) } });
local fuelTank = compound('hatchback_fuel_tank', tankMass, [tank], { tank: 'polymer-black' })
                 + { title: 'Hatchback fuel tank' };
// DIN fill and estimated petrol density as on the classic 4x4. Both fittings use the vehicle frame.
local fluids = import 'models/vehicles/fluids.libsonnet';
local fuel = fluids.liquid('hatchback_fuel', 'Hatchback fuel', density.petrol, [
  fluids.holder('fuel_tank', fluids.ofRow(fuelTank), ['tank'], [0, 0, 0], 0.9, tankInterior),
]);
// The oil occupies the space below its surface left by the floor and four sides (same sheet areas as the
// dry parts), less the gears' share of the interior. All three boxes are in the vehicle frame.
local oilHolder(id, row, p, top, wallMm, internals=0) =
  local depth = top - p.min[1];
  local level = depth / (p.max[1] - p.min[1]);
  local wall = wallMm / 1000 * (2 / (p.max[0] - p.min[0]) + 1 / depth + 2 / (p.max[2] - p.min[2]));
  fluids.holder(id, fluids.ofRow(row), [p.id], [0, 0, 0], level, (1 - wall) * (1 - internals));
// As on the classic, estimate a quarter of the sump depth and a third of the lower case depth. The
// differential hangs lower and shares the same oil line, below the upper case.
local sumpLine = sump.min[1] + (sump.max[1] - sump.min[1]) / 4;
local gearLine = caseToe.min[1] + (caseToe.max[1] - caseToe.min[1]) / 3;
local engineOil = fluids.liquid('hatchback_engine_oil', 'Hatchback engine oil', density.oil, [
  oilHolder('engine', engine, sump, sumpLine, sumpWallMm),
]);
local gearOil = fluids.liquid('hatchback_gear_oil', 'Hatchback gear oil', density.gearOil, [
  oilHolder('gearbox', gearbox, caseToe, gearLine, caseWallMm, gearFill),
  oilHolder('gearbox', gearbox, finalDrive, gearLine, caseWallMm, gearFill),
]);
// Estimate full passages as on the classic 4x4. The jacket takes 10% of the block alongside 34% metal,
// and the tubes hold 20% of the core alongside 8% metal. This radiator has no separate side tanks.
local coolant = fluids.liquid('hatchback_coolant', 'Hatchback coolant', density.coolant, [
  fluids.holder('engine', fluids.ofRow(engine), ['block'], [0, 0, 0], 1, 0.1),
  fluids.holder('radiator', fluids.ofRow(radiator), ['core'], [0, 0, 0], 1, 0.2),
]);
// The shared car exhaust's pipe, converter, muffler and tip (exhaust-kit.libsonnet) on the run laid out with the
// floor, from a collector on the head. The converter hangs behind the front wheels, where the bay leaves it room. It
// stays one part, weighed by what it draws rather than by the kit's flat masses.
local exhaustRoute = [
  [exhaustRun.downpipeX, 0.72, exhaustRun.z],
  [exhaustRun.downpipeX, exhaustRun.bayY, exhaustRun.z],
  [exhaustRun.panFrontX, exhaustRun.bayY, exhaustRun.z],
  [exhaustRun.panFrontX, exhaustRun.panY, exhaustRun.z],
  [exhaustRun.beamX, exhaustRun.panY, exhaustRun.z],
  [exhaustRun.beamX, exhaustRun.tailY, exhaustRun.z],
  [exhaustRun.tailX, exhaustRun.tailY, exhaustRun.z],
];
// A strap two grains long and the pipe's cell wide from the middle of the pipe, at `pipeY`, up to the floor above it
// at `floorY`.
local exhaustStrap(x, pipeY, floorY) = {
  min: [x, pipeY, exhaustRun.z - kit.grain / 2],
  max: [x + 2 * kit.grain, floorY, exhaustRun.z + kit.grain / 2],
};
local exhaustBack(point) = exhaustKit.backFromTail('hatchback_exhaust', exhaustRoute, point);
local exhaustDrawn = exhaustKit.fused('hatchback_exhaust', {
  class: exhaustClass,
  route: exhaustRoute,
  cat: exhaustBack([1.0, exhaustRun.bayY, exhaustRun.z]),
  muffler: exhaustBack([-1.6, exhaustRun.tailY, exhaustRun.z]),
  brackets: [
    { pipe: 'mid_pipe' } + exhaustStrap(-0.25, exhaustRun.panY, floorTunnel.roof),
    { pipe: 'mid_pipe' } + exhaustStrap(-1.34375, exhaustRun.tailY, 0.38),
    { pipe: 'tailpipe' } + exhaustStrap(-1.90625, exhaustRun.tailY, 0.38),
  ],
});
local exhaustPieces = exhaustDrawn.pieces + [
  box('collector', 'collector', [1.62, 0.72, -0.1875], [1.70225, 0.78125, 0.105]),
];
local exhaustPiece(slot) = local found = [p for p in exhaustPieces if p.slot == slot]; assert std.length(found) == 1 : 'the exhaust draws one ' + slot; found[0];
// Every metal part of it is steel sheet or tube: the pipe and its tip 2 mm, drawn as the solid rods they wrap; the
// muffler a 1.5 mm shell round its oval, closed at both ends, holding two baffles of its section and a perforated pipe
// 50 mm across through its length with half its sheet punched away, as the classic 4x4 weighs the same muffler; the
// converter a 2 mm shell round its can, holding a coated ceramic brick of about 500 kg/m³ through its straight
// length; the collector a hollow casting; and the straps 2.5 mm (all estimates).
local exhaustWall = { pipe: 0.002, muffler: 0.0015, converter: 0.002 };
local exhaustMuffler =
  local can = exhaustPiece('muffler');
  local profile = can.profile;
  local perimeter = std.sum([
    local a = profile[i];
    local b = profile[(i + 1) % std.length(profile)];
    std.sqrt(std.pow(b[0] - a[0], 2) + std.pow(b[1] - a[1], 2))
    for i in std.range(0, std.length(profile) - 1)
  ]);
  local length = can['end'] - can.start;
  local volume = kit.measure(can).volume;
  steelFill((perimeter * length + 4 * volume / length) * exhaustWall.muffler / volume)
  + { itemsKg: 0.5 * std.pi * 0.05 * length * exhaustWall.muffler * steelDensity };
local exhaustConverter =
  local can = exhaustPiece('converter');
  local edges = [[can.profile[i], can.profile[i + 1]] for i in std.range(0, std.length(can.profile) - 2)];
  // The can's skin, by Pappus: each edge of its profile swept round the axis at its middle's radius. Only the edges
  // off the axis are skin; those that reach it close the profile across the open bores the pipe runs into.
  local skin = std.sum([
    2 * std.pi * (e[0][1] + e[1][1]) / 2 * std.sqrt(std.pow(e[1][0] - e[0][0], 2) + std.pow(e[1][1] - e[0][1], 2))
    for e in edges
    if e[0][1] > 0 && e[1][1] > 0
  ]);
  local cat = exhaustClasses[exhaustClass].cat;
  local brick = std.pi * std.pow(cat.radius - exhaustWall.converter, 2) * (cat.length - 2 * cat.taper);
  steelFill(skin * exhaustWall.converter / kit.measure(can).volume) + { itemsKg: brick * 500 };
local exhaustMass = kit.weigh(exhaustPieces, {
  pipe: pipeFill(exhaustPipe.radius, exhaustWall.pipe),
  tip: pipeFill(exhaustTip.radius, exhaustWall.pipe),
  muffler: exhaustMuffler,
  converter: exhaustConverter,
  collector: steelFill(0.25),
}, {
  [p.id]: boxSheets(p, steel(2.5), [2, 0, 0]) for p in exhaustPieces if p.slot == 'bracket'
});
// The tip is tucked into the rear bumper's notch, where only its mouth shows: dark, so the notch reads as one opening.
local exhaust = compound('hatchback_exhaust', exhaustMass, exhaustPieces,
                         exhaustDrawn.finish + { collector: 'steel-heat-tint', tip: 'paint-charcoal' }) + { title: 'Hatchback exhaust' };

// The cabin: the driver sits on the near side.
// The cross-car beam bears on the bulkhead through a short box section at each end. Estimate 1.5 mm
// steel for the square tube and 2 mm for the mounts, each open along its own axis.
local dashTube = box('tube', 'steel', [0.59375, 0.6875, -0.6875], [0.65625, 0.75, 0.6875]);
local dashMounts = bothSides([
  box('mount', 'steel', [dashTube.max[0], dashTube.min[1], dashTube.max[2] - 3 * kit.grain],
      [hb.cowl, dashTube.max[1], dashTube.max[2]]),
]);
local dashBeamPieces = [dashTube] + dashMounts;
local dashBeamMass = kit.weigh(dashBeamPieces, {
  steel: boxSheets(dashTube, steel(1.5), [2, 2, 0]),
}, { [p.id]: boxSheets(p, steel(2), [0, 2, 2]) for p in dashMounts });
local dashBeam = compound('hatchback_dash_beam', dashBeamMass, dashBeamPieces, { steel: 'steel-grey' })
                 + { title: 'Hatchback dashboard beam' };

// Recess the back of the lower fascia for the beam and its mounts. Keep the two ends closed.
local dashLowerX = 0.55;
local dashSide = 0.74;
local dashLower = box('lower', 'trim', [dashLowerX, tunnelTop, -dashSide], [hb.cowl, dashTube.min[1], dashSide]);
// The steering column's two bracket cheeks reach the beam through a slot each in the band, with the cell between them
// left as trim. The cheek on the positive z side straddles two dash cells. Ids name the side of the car by the sign of z.
local bandPiece(id, cells) = box(id, 'trim', [dashLowerX, dashTube.min[1], cells[0] * kit.grain], [dashTube.min[0], dashTube.max[1], cells[1] * kit.grain]);
local dashBands = [
  bandPiece('band_minus_z', [-22, 10]),
  bandPiece('band_between_slots', [11, 12]),
  bandPiece('band_plus_z', [14, 22]),
];
local dashEnds = bothSides([
  box('end', 'trim', [dashLowerX, dashTube.min[1], dashTube.max[2]], [hb.cowl, dashTube.max[1], dashSide]),
]);
local dashUpper = box('upper', 'trim', [dashLowerX, dashTube.max[1], -dashSide], [hb.cowl, 0.8, dashSide]);
// Match the blueprint's instruments site: the board seats on a vehicle-cell boundary.
local fasciaX = 14 * kit.grain;
local dashTop = box('top', 'trim', [fasciaX, 0.8, -dashSide], [hb.cowl, 0.92, dashSide]);
local hood = prism('hood', 'trim', [[0.405, 0.92], [0.59, 0.92], [0.49, 0.97], [0.405, 0.97]], [0.235, 0.505]);
local stack = box('stack', 'surround', [fasciaX, 0.59, -0.13], [dashLowerX, 0.8, 0.13]);
// The radio and vents each get one vehicle cell behind their raised details.
local panelX = 0.414;
local detailX = 0.388;
local vent(id, z) = [
  box(id, 'surround', [panelX, 0.817, z - 0.054], [fasciaX, 0.903, z + 0.054]),
  box(id + '_bar', 'trim', [detailX, 0.85, z - 0.05], [panelX, 0.87, z + 0.05]),
];
local console = box('console', 'trim', [0.1, tunnelTop, -tunnelSide], [dashLowerX, 0.55, tunnelSide]);
local dashPieces = [dashLower, dashUpper] + dashBands + dashEnds + [
  dashTop, console,
  hood, stack,
  box('radio', 'trim', [panelX, 0.71, -0.117], [fasciaX, 0.787, 0.117]),
  box('display', 'face', [detailX, 0.73, -0.038], [panelX, 0.76, 0.038]),
  turned('volume', 'face', 'x', disc(0.021, detailX, panelX), [0, 0.745, -0.082]),
  turned('tuning', 'face', 'x', disc(0.021, detailX, panelX), [0, 0.745, 0.082]),
] + [
  turned('heater_' + i, 'trim', 'x', disc(0.032, 0.405, fasciaX), [0, 0.65, (i - 1) * 0.086])
  for i in [0, 1, 2]
] + vent('centre_right', 0.07) + vent('centre_left', -0.07)
  + vent('driver_vent', 0.64) + vent('passenger_vent', -0.64);
// Estimate door-card stock, open against the bulkhead. Only the overhang has a soffit.
// The lower fascia backs the console and its underside rests on the shell's carpet.
// The console has no bottom or forward wall.
local overhangFraction = (dashLowerX - dashTop.min[0]) / (hb.cowl - dashTop.min[0]);
// The hood's two smallest faces are its ends. Add them back to the wrap, then
// subtract only the base resting on the dash: the lip aft of fasciaX keeps its underside.
local hoodSection = kit.measure(hood);
local hoodSpan = hood.end - hood.start;
local hoodSkin = hoodSection.round + 2 * hoodSection.volume / hoodSpan - (hood.profile[1][0] - fasciaX) * hoodSpan;
// The stack has no top or forward wall: the soffit and lower fascia already back it.
// Estimate the radio, vents, knobs and instrument carrier at a fifth solid plastic.
// Count only the mouldings, not unseen mechanisms or electronics.
local moulded = { kgPerM3: 1200 };
local controlStock = { kgPerM3: moulded.kgPerM3 * 0.2 };
local dashMass = kit.weigh(dashPieces, { trim: controlStock, surround: controlStock, face: controlStock }, {
  hood: { kgPerM3: card.kgPerM2 * hoodSkin / hoodSection.volume },
  stack: boxSheets(stack, card, [1, 1, 2]),
  // The split adds no partitions. Count the cabin face and outer ends throughout, the bottom only once.
  lower: boxSheets(dashLower, card, [1, 1, 2]),
  upper: boxSheets(dashUpper, card, [1, 0, 2]),
  top: boxSheets(dashTop, card, [1, 1 + overhangFraction, 2]),
  console: boxSheets(console, card, [1, 1, 2]),
} + { [p.id]: boxSheets(p, card, [1, 0, 1]) for p in dashEnds }
  + { [p.id]: boxSheets(p, card, [1, 0, 0]) for p in dashBands });
local dashboard = compound('hatchback_dashboard', dashMass, dashPieces, {
  trim: 'plastic-black', surround: 'plastic-charcoal', face: 'plastic-grey',
}) + { title: 'Hatchback dashboard' };

// One board, relieved above the column. Its back is local x = 0: the 4 mm lattice
// starts on the fascia, not at the car origin. Leave one face layer under the hands.
local voxels = import 'models/voxel-grains.libsonnet';
local instrumentGrain = 2 * voxels.detailGrain;
local boardX = -0.048;
local gauge(id, z) =
  local y = 0.842;
  local faceX = boardX - instrumentGrain;
  local handX = faceX - instrumentGrain;
  [
    turned(id + '_bezel', 'bezel', 'x', annulus(0.0295, 0.0355, handX, boardX), [0, y, z]) + { sides: 24 },
    turned(id, 'face', 'x', disc(0.0295, faceX, boardX), [0, y, z]) + { sides: 24 },
    kit.xPrism(id + '_needle', 'pointer', [
      [y - 0.016, z - 0.019], [y - 0.012, z - 0.022],
      [y + 0.003, z - 0.002], [y - 0.003, z + 0.002],
    ], [handX, faceX]),
  ] + [
    local markY = y + (if i == 0 then 0.024 else 0.016);
    local markZ = z + i * 0.02;
    box(id + '_tick_' + i, 'pointer', [handX, markY - 0.002, markZ - 0.002], [faceX, markY + 0.002, markZ + 0.002])
    for i in [-1, 0, 1]
  ];
local instrumentPieces = [
  box('board', 'board', [boardX, 0.828, 0.256], [0, 0.884, 0.484]),
  box('speed_foot', 'board', [boardX, 0.816, 0.256], [0, 0.828, 0.328]),
  box('revs_foot', 'board', [boardX, 0.816, 0.412], [0, 0.828, 0.484]),
] + gauge('speed', 0.298) + gauge('revs', 0.442);
// The rings, faces, hands and graduations are solid.
local instrumentMass = kit.weigh(instrumentPieces, { board: controlStock, bezel: moulded, face: moulded, pointer: moulded });
local instruments = compound('hatchback_instruments', instrumentMass, instrumentPieces, {
  board: 'plastic-charcoal', bezel: 'plastic-black', face: 'plastic-grey', pointer: 'plastic-white',
}) + { title: 'Hatchback instruments', voxelGrain: instrumentGrain };
// The upper column uses a 10 mm grain. Its axis lies on the y and z lattice lines and the bracket meets
// the beam on an x boundary. The shaft starts at the smooth hub face and the shroud clears the baked hub.
// The cheeks leave 60 mm for a joint just ahead of the bearing. A later lower shaft will need relief in
// the middle trim tab, the band between the slots and the lower fascia.
local columnGrain = 5 * voxels.detailGrain;
local columnAxisY = 0.78;
local wheelHubEndX = 0.3 + 0.05; // the steering wheel's site and its hub's length
local columnX = dashTube.min[0] - 24 * columnGrain;
local columnShaftRadius = 0.0125;
local columnBearingRadius = 3 * columnGrain;
local columnSeatX = wheelHubEndX - columnX;
local columnBeamX = dashTube.min[0] - columnX;
local columnFasciaX = fasciaX - columnX;
// Convex: it falls from the shroud's top to clear the dash top and then the upper's underside, ending against the beam.
local columnDashRise = dashTop.min[1] - columnAxisY;
local columnUpperRise = dashTube.max[1] - columnAxisY;
// Split the sloping cheeks where they meet the underside of the upper fascia. This keeps the broad
// collision box at the wheel end from extending into the fascia at the beam end.
local columnSplitX = dashLowerX - columnX;
local columnSlope = (columnUpperRise - columnDashRise) / (columnSplitX - columnFasciaX);
local columnCheekTop(x) = columnDashRise + columnSlope * (x - columnFasciaX);
local columnCheekBottomAft = -4 * columnGrain;
local columnCheekBottomFore = -8 * columnGrain;
local columnCheekBottom(x) = columnCheekBottomAft
                             + (columnCheekBottomFore - columnCheekBottomAft) * (x - 2 * columnGrain) / (columnBeamX - 2 * columnGrain);
local columnCheek(id, z) = [
  prism(id + '_wheel_side', 'steel', [
    [2 * columnGrain, columnCheekBottomAft],
    [columnSplitX, columnCheekBottom(columnSplitX)],
    [columnSplitX, columnCheekTop(columnSplitX)],
    [columnFasciaX, columnDashRise],
    [2 * columnGrain, columnBearingRadius],
  ], z),
  prism(id + '_beam_side', 'steel', [
    [columnSplitX, columnCheekBottom(columnSplitX)],
    [columnBeamX, columnCheekBottomFore],
    [columnBeamX, columnCheekTop(columnBeamX)],
    [columnSplitX, columnCheekTop(columnSplitX)],
  ], z),
];
// A trim tab on the cabin side of the band hides the beam showing through its slots beside the cheeks. Its sides, in
// grains across the column, touch the cheek plates: the outer tabs their outer faces, the middle one their inner faces.
local columnTab(id, low, high) =
  box(id, 'trim', [columnSplitX - columnGrain, -9 * columnGrain, low * columnGrain], [columnSplitX, -3 * columnGrain, high * columnGrain]);
local columnPieces = [
  turned('shaft', 'steel', 'x', disc(columnShaftRadius, columnSeatX, 4 * columnGrain)) + { sides: 24 },
  turned('bearing', 'steel', 'x', annulus(columnShaftRadius, columnBearingRadius, 2 * columnGrain, 4 * columnGrain)) + { sides: 24 },
  box('seat', 'steel', [2 * columnGrain, -4 * columnGrain, -columnBearingRadius], [4 * columnGrain, -columnBearingRadius, columnBearingRadius]),
]
+ columnCheek('cheek_plus_z', [columnBearingRadius, 4 * columnGrain])
+ columnCheek('cheek_minus_z', [-4 * columnGrain, -columnBearingRadius])
+ [
  columnTab('tab_outside_minus_z', -6, -4),
  columnTab('tab_between_cheeks', -3, 3),
  columnTab('tab_outside_plus_z', 4, 7),
]
+ [
  box('shroud_top', 'trim', [columnGrain, columnBearingRadius, -4 * columnGrain], [8 * columnGrain, 4 * columnGrain, 4 * columnGrain]),
  box('shroud_plus_z', 'trim', [columnGrain, -columnBearingRadius, columnBearingRadius], [2 * columnGrain, columnBearingRadius, 4 * columnGrain]),
  box('shroud_minus_z', 'trim', [columnGrain, -columnBearingRadius, -4 * columnGrain], [2 * columnGrain, columnBearingRadius, -columnBearingRadius]),
];
// Estimated: the shaft and bearing sleeve solid steel, the bracket 2 mm pressed steel, the shroud 3 mm card.
local columnMass = kit.weigh(columnPieces, {
  steel: face(steel(2), columnGrain),
  trim: face(card, columnGrain),
}, { shaft: steelFill(1), bearing: steelFill(1) });
local steeringColumn = compound('hatchback_steering_column', columnMass, columnPieces, {
  steel: 'steel-grey', trim: 'plastic-black',
}, { wheel: ['shaft', [0, 0.5, 0.5]], output: ['shaft', [1, 0.5, 0.5]] })
                        + { title: 'Hatchback steering column', voxelGrain: columnGrain };
// Keep the full bench width ahead of the well returns and above their crowns. Only the
// centre reaches back between the wells, with the cushion stepped onto the boot floor.
local benchSide = 0.68;
local benchRake = 0.17 / (1.2 - 0.53);
local benchBack(id, low, z) =
  local x = -1.05 - (low - 0.53) * benchRake;
  prism(id, 'cloth', [[x, low], [x + 0.1, low], [-1.12, 1.2], [-1.22, 1.2]], z);
local benchPieces = [
  box('base', 'frame', [-0.95, hb.floor, -well.inner], [-0.55, 0.44, well.inner]),
  box('cushion', 'cloth', [-0.95, 0.44, -well.inner], [benchFront, 0.55, well.inner]),
  box('cushion_rear', 'cloth', [-1.0, 0.48, -well.inner], [-0.95, 0.55, well.inner]),
  benchBack('back', 0.53, [-well.inner, well.inner]),
] + bothSides([
  box('base_side', 'frame', [well.returnEnd, hb.floor, well.inner], [-0.55, 0.44, benchSide]),
  box('cushion_side', 'cloth', [well.returnEnd, 0.44, well.inner], [benchFront, 0.55, benchSide]),
  benchBack('back_side', hb.archTop + well.rise, [well.inner, benchSide]),
]);
// Estimated hollow steel pan, foam and cloth over the seating faces. The back carries
// a steel backing sheet over its inclined face, at the same rake on all three strips.
local padding(depth, backing=0) = { kgPerM3: 45 + (0.5 + backing) / depth };
local benchMass = kit.weigh(benchPieces, {
  frame: face(steel(1.2), 0.44 - hb.floor), cloth: padding(0.55 - 0.44),
}, {
  [p.id]: padding(0.1 / std.sqrt(1 + benchRake * benchRake), steel(0.8).kgPerM2)
  for p in benchPieces if std.startsWith(p.id, 'back')
} + { cushion_rear: padding(0.55 - 0.48) });
local rearSeat = compound('hatchback_rear_seat', benchMass, benchPieces, { frame: 'steel-grey', cloth: 'cloth-seat' }) + { title: 'Hatchback rear seat' };

// Estimated sandwich: two 1 mm PP skins, 21 mm light cellular core and
// 300 g/m² felt each side (allow 2 mm total loft); neglect edge binding.
local boardHalfWidth = 0.59;
local shelfPieces = [
  box('board', 'felt', [-1.91, shelf.seat, -boardHalfWidth], [-1.22, shelf.seat + 0.025, boardHalfWidth]),
];
local shelfMass = kit.weigh(shelfPieces, { felt: { kgPerM2: 2 * 0.001 * 900 + 0.021 * 45 + 2 * 0.3 } });
local parcelShelf = compound('hatchback_parcel_shelf', shelfMass, shelfPieces, { felt: 'felt-charcoal' }) + { title: 'Hatchback parcel shelf' };

// Load bodies, authored where they sit on their host and fitted at its origin. Floor edges lie on the 0.1 m
// inventory cell lattice, so cargo spaces can cover the whole floor.
local bed = { rear: -2.2, front: -0.1, side: 0.8, floor: 0.85, top: 1.22 };
local bedFloor = compound('pickup_bed_floor', 45, [
  box('deck', 'deck', [bed.rear, bed.floor - 0.05, -bed.side], [bed.front, bed.floor, bed.side]),
  box('bearers', 'steel', [bed.rear, 0.55, -0.45], [bed.front, bed.floor - 0.05, 0.45]),
], { deck: 'paint-charcoal', steel: 'steel-grey' }) + { title: 'Pickup bed floor' };
// A 4WD's wheel tub rises through the bed floor's edge, leaving the widest cargo space between the tubs.
local bedSide = compound('pickup_bed_side', 24, [
  box('panel', 'paint', [bed.rear, 0.62, bed.side], [bed.front, bed.top, bed.side + 0.06]),
  box('wheel_tub', 'paint', [-1.7, 0.55, 0.6], [-0.7, bed.floor + 0.1, bed.side]),
], { paint: 'paint-terracotta' }) + { title: 'Pickup bed side' };
local bedFront = compound('pickup_bed_front', 10, [
  box('headboard', 'paint', [bed.front, bed.floor - 0.05, -bed.side - 0.06], [bed.front + 0.06, bed.top, bed.side + 0.06]),
], { paint: 'paint-terracotta' }) + { title: 'Pickup bed front' };
local van = { rear: -3.0, front: 1.2, side: 1.0, floor: 1.0, roof: 3.0, skin: 0.06 };
local vanFloor = compound('box_van_floor', 180, [
  box('deck', 'deck', [van.rear, van.floor - 0.03, -van.side], [van.front, van.floor, van.side]),
  box('subframe', 'steel', [van.rear, 0.72, -0.45], [van.front, van.floor - 0.03, 0.45]),
], { deck: 'paint-charcoal', steel: 'steel-grey' }) + { title: 'Box van floor' };
local vanSide = compound('box_van_side', 70, [
  box('panel', 'paint', [van.rear, van.floor - 0.1, van.side], [van.front, van.roof, van.side + van.skin]),
], { paint: 'plastic-white' }) + { title: 'Box van side' };
local vanFront = compound('box_van_front', 45, [
  box('panel', 'paint', [van.front, van.floor, -van.side - van.skin], [van.front + van.skin, van.roof, van.side + van.skin]),
], { paint: 'plastic-white' }) + { title: 'Box van front' };
local vanRoof = compound('box_van_roof', 40, [
  box('panel', 'paint', [van.rear, van.roof, -van.side - van.skin], [van.front + van.skin, van.roof + van.skin, van.side + van.skin]),
], { paint: 'plastic-white' }) + { title: 'Box van roof' };

// Parts real cars share: each has its own frame, about its mount or centre, so any host can place it.
local frontSeat = compound('front_seat', 16, [
  box('base', 'frame', [-0.25, 0, -0.24], [0.25, 0.1, 0.24]),
  box('cushion', 'cloth', [-0.26, 0.1, -0.25], [0.24, 0.24, 0.25]),
  prism('back', 'cloth', [[-0.3, 0.2], [-0.18, 0.2], [-0.3, 0.84], [-0.42, 0.84]], [-0.25, 0.25]),
  box('headrest', 'cloth', [-0.45, 0.9, -0.13], [-0.35, 1.04, 0.13]),
  box('post_near', 'frame', [-0.42, 0.82, 0.05], [-0.38, 0.92, 0.09]),
  box('post_far', 'frame', [-0.42, 0.82, -0.09], [-0.38, 0.92, -0.05]),
], { frame: 'steel-grey', cloth: 'cloth-seat' }, { hips: ['cushion', [0.4, 1, 0.5]] }) + { title: 'Front seat' };
local doorMirror = compound('door_mirror', 1, [
  box('arm', 'housing', [-0.03, 0.02, 0], [0.03, 0.06, 0.06]),
  box('housing', 'housing', [-0.04, 0, 0.06], [0.04, 0.12, 0.2]),
  box('glass', 'glass', [-0.05, 0.01, 0.07], [-0.04, 0.11, 0.19]),
], { housing: 'polymer-black', glass: 'glass-grey' }, { mount: ['arm', [0.5, 0.5, 0]] }) + { title: 'Door mirror' };
local steeringWheel = compound('steering_wheel', 2, [
  turned('rim', 'grip', 'x', annulus(0.17, 0.19, 0, 0.03)),
  turned('hub', 'hub', 'x', disc(0.06, 0, 0.05)),
  box('spoke', 'hub', [0.01, -0.17, -0.02], [0.03, 0, 0.02]),
], { grip: 'polymer-black', hub: 'plastic-black' }, { column: ['hub', [1, 0.5, 0.5]] }) + { title: 'Steering wheel' };
local gearLever = compound('gear_lever', 1, [
  box('gaiter', 'gaiter', [-0.05, 0, -0.05], [0.05, 0.03, 0.05]),
  turned('stick', 'stick', 'y', disc(0.008, 0, 0.22)),
  turned('knob', 'knob', 'y', [[0, 0], [0, 0.02], [0.03, 0.025], [0.05, 0.015], [0.055, 0], [0, 0]], [0, 0.2, 0]),
], { gaiter: 'rubber-black', stick: 'steel-grey', knob: 'polymer-black' }) + { title: 'Gear lever' };

// The crane truck keeps the 1/32 m grid its look was approved on: pieces are grid points with the rear
// underrun at x 0, the ground at y 0 and the centre plane at z 32; `ht.at` turns one into metres.
local ht = { at(p):: [(p[0] - 96) / 32, p[1] / 32, (p[2] - 32) / 32] };
local pi = 3.141592653589793;
local hbox(id, slot, min, max) = box(id, slot, ht.at(min), ht.at(max));
local hprism(id, slot, profile, z) = prism(id, slot, [[(p[0] - 96) / 32, p[1] / 32] for p in profile], [(z[0] - 32) / 32, (z[1] - 32) / 32]);
// A disc or ring about `axis` through `centre`, spanning `span` along that axis.
local hdisc(id, slot, axis, centre, radius, span, inner=0) =
  local i = { x: 0, y: 1, z: 2 }[axis];
  local mid = (span[0] + span[1]) / 2;
  local half = (span[1] - span[0]) / 2 / 32;
  turned(id, slot, axis, if inner == 0 then disc(radius / 32, -half, half) else annulus(inner / 32, radius / 32, -half, half),
         ht.at([if j == i then mid else centre[j] for j in [0, 1, 2]]));
// A straight member of full `width` from `a` to `b` in the side view.
local htube(id, slot, a, b, width, z) =
  local len = std.sqrt(std.pow(b[0] - a[0], 2) + std.pow(b[1] - a[1], 2));
  local n = [-(b[1] - a[1]) * width / 2 / len, (b[0] - a[0]) * width / 2 / len];
  hprism(id, slot, [[a[0] - n[0], a[1] - n[1]], [b[0] - n[0], b[1] - n[1]], [b[0] + n[0], b[1] + n[1]], [a[0] + n[0], a[1] + n[1]]], z);
local harc(id, slot, centre, inner, outer, from, to, segments, z) = [
  local a = from + (to - from) * i / segments;
  local b = from + (to - from) * (i + 1) / segments;
  local at(r, t) = [centre[0] + r * std.cos(t), centre[1] + r * std.sin(t)];
  hprism(id + '_' + i, slot, [at(inner, a), at(outer, a), at(outer, b), at(inner, b)], z)
  for i in std.range(0, segments - 1)
];
local hoistFinish = {
  chassis: 'paint-charcoal',
  radiator: 'paint-charcoal',
  trim: 'plastic-black',
  dash: 'plastic-black',
  grille: 'plastic-black',
  chrome: 'steel-stainless',
  badge: 'steel-stainless',
  engine: 'steel-grey',
  hub: 'steel-grey',
  alloy: 'steel',
  tank: 'polymer-od-green',
  tail: 'plastic-red',
  amber: 'plastic-yellow',
  carpet: 'rubber-black',
  headliner: 'cloth-rag',
  seat: 'cloth-seat',
  card: 'cloth-seat',
  load: 'wood-birch',
  glass: 'glass-clear',
  crane: 'paint-crane-yellow',
  paint: 'paint-cream',
  plate: 'plastic-white',
  dial: 'plastic-white',
};
local hpart(id, massKg, pieces, anchors={}, motion=null) = compound(id, massKg, pieces, hoistFinish, anchors, motion);

local hoistFrameRail = hpart('hoist_frame_rail', 110, [hbox('rail', 'chassis', [4, 13, 46], [188, 17, 50])]) + { title: 'Hoist truck frame rail' };
local hoistCrossmember = hpart('hoist_crossmember', 15, [box('beam', 'chassis', [0, 0, 0], [4 / 32, 3 / 32, 28 / 32])]) + { title: 'Hoist truck crossmember' };
local hoistWheel = compound('hoist_wheel', 30, [
  turned('tyre', 'tyre', 'z', annulus(6.5 / 32, 12 / 32, -3.5 / 32, 3.5 / 32)),
  turned('rim', 'rim', 'z', disc(6.5 / 32, -3 / 32, 3 / 32)),
], { tyre: 'rubber-black', rim: 'steel-grey' }, { hub: ['rim', [0.5, 0.5, 0.5]] }) + { title: 'Hoist truck wheel' };
local hoistAxle(id, x) = hpart(id, 140, [
  hbox('beam', 'chassis', [x - 2, 10, 14], [x + 2, 13, 50]),
  hbox('diff', 'chassis', [x - 4, 6, 25], [x + 5, 13, 35]),
  hdisc('hub_near', 'hub', 'z', [x, 12, 0], 4.5, [50, 51]),
  hdisc('hub_far', 'hub', 'z', [x, 12, 0], 4.5, [13, 14]),
]);
local hoistFrontAxle = hoistAxle('hoist_front_axle', 157) + { title: 'Hoist truck front axle' };
local hoistRearAxle = hoistAxle('hoist_rear_axle', 48) + { title: 'Hoist truck rear axle' };
// The alloy top is ringed by the block rather than sunk into it, so no two finishes share a face.
local hoistEngine = hpart('hoist_engine', 280, [
  hbox('block', 'engine', [140, 17, 22], [168, 26, 42]),
  hbox('block_far', 'engine', [140, 26, 22], [168, 29, 24]),
  hbox('block_near', 'engine', [140, 26, 40], [168, 29, 42]),
  hbox('block_rear', 'engine', [140, 26, 24], [142, 29, 40]),
  hbox('block_front', 'engine', [166, 26, 24], [168, 29, 40]),
  hbox('top', 'alloy', [142, 26, 24], [166, 29, 40]),
  hbox('sump', 'engine', [144, 14, 26], [164, 17, 38]),
  hbox('mount_far', 'chassis', [148, 15, 18], [152, 17, 22]),
  hbox('mount_near', 'chassis', [148, 15, 42], [152, 17, 46]),
  hdisc('fan', 'trim', 'x', [0, 23, 32], 5.5, [168, 170]),
]) + { title: 'Hoist truck engine' };
local hoistGearbox = hpart('hoist_gearbox', 70, [
  hbox('case', 'engine', [118, 17, 27], [140, 25, 37]),
  hbox('transfer', 'engine', [126, 12, 28], [136, 17, 36]),
]) + { title: 'Hoist truck gearbox' };
local hoistPropShaft = hpart('hoist_prop_shaft', 18, [htube('shaft', 'chassis', [53, 11], [118, 20], 3, [31, 34])]) + { title: 'Hoist truck prop shaft' };
// The fuel cap on the tank's outer face.
local hoistFuelCap = filler.disc('filler', [-0.35, 0.41, -0.875], [0, 0, -1], 3 * kit.grain, 'chrome', 'trim');
local hoistFuelTank = hpart('hoist_fuel_tank', 55, [hbox('tank', 'tank', [70, 8, 4], [100, 17, 14])] + hoistFuelCap.pieces)
                      + { title: 'Hoist truck fuel tank' } + opening.ports([hoistFuelCap.port]);
local hoistExhaust = hpart('hoist_exhaust', 18, [
  hdisc('pipe', 'engine', 'x', [0, 14, 52], 1.6, [104, 128]),
  hbox('silencer', 'engine', [84, 10, 50], [104, 16, 58]),
  hdisc('tailpipe', 'engine', 'x', [0, 12, 54], 1.6, [70, 84]),
]) + { title: 'Hoist truck exhaust' };
local hoistRadiator = hpart('hoist_radiator', 15, [hbox('core', 'radiator', [182, 16, 20], [186, 29, 44])]) + { title: 'Hoist truck radiator' };

// The cab door's outline on the truck's grid, which the door is drawn to and its doorways are declared from: `card` is
// the inner face of its card, `skin` to `face` the cab's wall, and its hinge pins stand at `hinge` on that face.
local cabDoor = { rear: 138, hinge: 183, sill: 32, waist: 46, head: 67, card: 56, skin: 57, face: 61 };
// The door's slab is flat to its head, so its doorway runs the whole way up, a grid step short of the floor and the roof
// whose convex pieces stand off that far. The card stands `face - card` inboard of the pins and swings into the cutout,
// and a grid step more clears the door's own convex piece.
local cabDoorway = {
  local at(x, y, z) = ht.at([x, y, z]),
  local low = at(cabDoor.rear, cabDoor.sill + 1, cabDoor.skin),
  local high = at(cabDoor.hinge - (cabDoor.face - cabDoor.card) - 1, cabDoor.head - 1, cabDoor.face),
  x: [low[0], high[0]],
  y: [low[1], high[1]],
  inner: low[2],
  outer: high[2],
};
// The cab tilts over the engine, so its floor carries the cab and sits on four mounts. It is the one part both doorways
// share and the cab cannot stand without, so it declares them.
local hoistCabFloor = hpart('hoist_cab_floor', 80, [
  hbox('floor', 'chassis', [132, 30, 3], [188, 32, 61]),
  hbox('carpet', 'carpet', [135, 32, 8], [178, 33, 56]),
] + [
  hbox('mount_' + x + '_' + z, 'chassis', [x, 17, z], [x + 4, 30, z + 4])
  for x in [134, 178]
  for z in [14, 46]
]) + { title: 'Hoist truck cab floor' } + opening.ports(opening.doors('door', cabDoorway, kit.grain));
// The step below the door follows the front wheel arch in strips, since a compound cannot cut a hole.
local hoistCabSkirt = hpart('hoist_cab_skirt', 10, [
  hbox('rear', 'paint', [132, 18, 57], [143.5, 30, 61]),
  hbox('front', 'paint', [170.5, 18, 57], [188, 30, 61]),
] + [
  local x0 = 143.5 + 1.5 * i;
  local dx = std.max(0, std.max(x0 - 157, 157 - (x0 + 1.5)));
  hbox('strip_' + i, 'paint', [x0, std.max(18, 12 + std.sqrt(13.5 * 13.5 - dx * dx)), 57], [x0 + 1.5, 30, 61])
  for i in std.range(0, 17)
] + harc('arch', 'trim', [157, 12], 13.5, 15.5, 0, pi, 8, [61, 62])) + { title: 'Hoist truck cab skirt' };
local hoistCabBack = hpart('hoist_cab_back', 35, [
  hbox('wall_low', 'paint', [132, 32, 3], [135, 48, 61]),
  hbox('wall_high', 'paint', [132, 58, 3], [135, 67, 61]),
  hbox('wall_far', 'paint', [132, 48, 3], [135, 58, 14]),
  hbox('wall_near', 'paint', [132, 48, 50], [135, 58, 61]),
  hbox('glass', 'glass', [132, 48, 14], [135, 58, 50]),
  hbox('pillar_near', 'paint', [135, 32, 57], [138, 67, 61]),
  hbox('pillar_far', 'paint', [135, 32, 3], [138, 67, 7]),
]) + { title: 'Hoist truck cab back' };
local hoistFrontPanel = hpart('hoist_front_panel', 20, [
  hbox('face', 'paint', [185, 32, 7], [188, 46, 57]),
  hbox('corner_near', 'paint', [183, 32, 57], [188, 46, 61]),
  hbox('corner_far', 'paint', [183, 32, 3], [188, 46, 7]),
  hbox('grille', 'grille', [188, 34, 18], [188.5, 42, 46]),
  hbox('badge', 'badge', [188, 43, 28], [188.5, 45, 36]),
]) + { title: 'Hoist truck front panel' };
local hoistAPost = hpart('hoist_a_post', 6, [hbox('post', 'paint', [183, 46, 57], [188, 67, 61])]) + { title: 'Hoist truck A-post' };
local hoistWindscreen = hpart('hoist_windscreen', 14, [hbox('glass', 'glass', [186, 46, 7], [187, 67, 57])]) + { title: 'Hoist truck windscreen' };
local hoistRoof = hpart('hoist_roof', 30, [
  hprism('skin', 'paint', [[132, 67], [188, 67], [185, 70], [132, 70]], [3, 61]),
  hbox('headliner', 'headliner', [135, 66, 8], [183, 67, 56]),
]) + { title: 'Hoist truck roof' };
// The door hinges on pins at the outer corner of its leading edge, against the A-post.
local hoistDoorPins =
  local at(share) = ht.at([cabDoor.hinge, cabDoor.sill + share * (cabDoor.waist - cabDoor.sill), cabDoor.face]);
  kit.hingePins('hinge', 'y', at(0.2), at(0.8));
local hoistDoor = hpart('hoist_door', 30, [
  hbox('skin', 'paint', [cabDoor.rear, cabDoor.sill, cabDoor.skin], [cabDoor.hinge, cabDoor.waist, cabDoor.face]),
  hbox('card', 'card', [cabDoor.rear, cabDoor.sill, cabDoor.card], [cabDoor.hinge, cabDoor.waist, cabDoor.skin]),
  hbox('frame_low', 'trim', [cabDoor.rear, cabDoor.waist, cabDoor.skin], [cabDoor.hinge, 47, cabDoor.face]),
  hbox('frame_high', 'trim', [cabDoor.rear, 65, cabDoor.skin], [cabDoor.hinge, cabDoor.head, cabDoor.face]),
  hbox('frame_rear', 'trim', [cabDoor.rear, 47, cabDoor.skin], [140, 65, cabDoor.face]),
  hbox('frame_front', 'trim', [181, 47, cabDoor.skin], [cabDoor.hinge, 65, cabDoor.face]),
  hbox('glass', 'glass', [140, 47, cabDoor.skin], [181, 65, cabDoor.face]),
  hbox('handle', 'chrome', [140, 40, 61], [145, 41, 62]),
] + hoistDoorPins, motion=kit.motion.hinge(hoistDoorPins, 'near', opens.door)) + { title: 'Hoist truck door' };
local hoistFrontBumper = hpart('hoist_front_bumper', 20, [
  hbox('bar', 'trim', [188, 18, 3], [191, 26, 61]),
  hbox('bracket_far', 'chassis', [188, 13, 14], [190, 18, 18]),
  hbox('bracket_near', 'chassis', [188, 13, 46], [190, 18, 50]),
  hbox('plate', 'plate', [191, 20, 26], [192, 24, 38]),
]) + { title: 'Hoist truck front bumper' };
local hoistDashboard = hpart('hoist_dashboard', 18, [
  hbox('lower', 'dash', [178, 32, 8], [185, 46, 56]),
  hbox('binnacle', 'dash', [178, 46, 43], [183, 53, 54]),
  hbox('dial', 'dial', [177.5, 49, 44], [178, 52, 53]),
]) + { title: 'Hoist truck dashboard' };
local hoistEngineCover = hpart('hoist_engine_cover', 12, [hbox('cover', 'trim', [150, 33, 24], [176, 40, 40])]) + { title: 'Hoist truck engine cover' };
local hoistBench = hpart('hoist_bench', 30, [
  hbox('cushion', 'seat', [138, 33, 9], [150, 44, 55]),
  hbox('back', 'seat', [135, 44, 9], [138, 62, 55]),
], { hips: ['cushion', [0.4, 1, 0.5]] }) + { title: 'Hoist truck bench' };

local hoistDeckFloor = hpart('hoist_deck_floor', 120, [
  hbox('floor', 'load', [4, 28, 3], [110, 30, 61]),
  hbox('bearer_far', 'chassis', [4, 17, 14], [110, 28, 18]),
  hbox('bearer_near', 'chassis', [4, 17, 46], [110, 28, 50]),
]) + { title: 'Hoist truck deck floor' };
local hoistHeadboard = hpart('hoist_headboard', 15, [hbox('board', 'paint', [108, 30, 3], [110, 40, 61])]) + { title: 'Hoist truck headboard' };
local hoistMudguard = hpart('hoist_mudguard', 4, harc('guard', 'trim', [48, 12], 13.5, 16.5, std.asin(4 / 13.5), pi - std.asin(4 / 13.5), 8, [51, 59])) + { title: 'Hoist truck mudguard' };
local hoistRearUnderrun = hpart('hoist_rear_underrun', 20, [
  hbox('leg_far', 'chassis', [0, 12, 14], [4, 17, 18]),
  hbox('leg_near', 'chassis', [0, 12, 46], [4, 17, 50]),
  hbox('bar', 'trim', [0, 8, 6], [3, 12, 58]),
  hbox('lamp_bracket_far', 'chassis', [0, 17, 6], [2, 18, 18]),
  hbox('lamp_bracket_near', 'chassis', [0, 17, 46], [2, 18, 58]),
  hbox('plate', 'plate', [0, 12, 26], [1, 16, 38]),
]) + { title: 'Hoist truck rear underrun' };
local hoistTailLamp = hpart('hoist_tail_lamp', 1, [
  hbox('indicator', 'amber', [0, 18, 50], [2, 20, 58]),
  hbox('lens', 'tail', [0, 20, 50], [2, 23, 58]),
]) + { title: 'Hoist truck tail lamp' };

local hoistCraneBase = hpart('hoist_crane_base', 180, [
  hbox('sill_far', 'crane', [112, 17, 14], [130, 26, 18]),
  hbox('sill_near', 'crane', [112, 17, 46], [130, 26, 50]),
  hbox('plate', 'crane', [112, 26, 14], [130, 30, 50]),
]) + { title: 'Hoist truck crane base' };
local hoistStabiliser = hpart('hoist_stabiliser', 45, [
  hbox('beam', 'crane', [116, 22, 50], [126, 26, 60]),
  hbox('leg', 'crane', [118, 12, 56], [124, 22, 60]),
  hbox('foot', 'trim', [116, 10, 55], [126, 12, 61]),
]) + { title: 'Hoist truck stabiliser' };
local hoistCraneColumn = hpart('hoist_crane_column', 140, [
  hdisc('slew_ring', 'chassis', 'y', [121, 0, 32], 7, [30, 34]),
  hbox('post', 'crane', [117, 34, 28], [125, 56, 36]),
  hbox('cheek_far', 'crane', [116, 52, 25], [126, 64, 28]),
  hbox('cheek_near', 'crane', [116, 52, 36], [126, 64, 39]),
  hdisc('pin_far', 'chrome', 'z', [121, 60, 0], 2, [24, 25]),
  hdisc('pin_near', 'chrome', 'z', [121, 60, 0], 2, [39, 40]),
]) + { title: 'Hoist truck crane column' };
local hoistBoom = hpart('hoist_boom', 90, [htube('boom', 'crane', [122, 60], [68, 52], 6, [28, 36])]) + { title: 'Hoist truck boom' };
local hoistBoomExtension = hpart('hoist_boom_extension', 70, [htube('extension', 'crane', [75, 53], [14, 44], 4.5, [29, 35])]) + { title: 'Hoist truck boom extension' };
local hoistLuffRam = hpart('hoist_luff_ram', 35, [htube('ram', 'chrome', [116.8, 40], [92, 50.5], 3, [30, 34])]) + { title: 'Hoist truck luffing ram' };
local hoistWinch = hpart('hoist_winch', 45, [
  hdisc('drum', 'chassis', 'z', [128, 44, 0], 3.5, [27, 37]),
  hdisc('flange_far', 'crane', 'z', [128, 44, 0], 4.5, [26, 27]),
  hdisc('flange_near', 'crane', 'z', [128, 44, 0], 4.5, [37, 38]),
]) + { title: 'Hoist truck winch' };
local hoistHookBlock = hpart('hoist_hook_block', 15, [
  hbox('block', 'amber', [12, 37, 30], [18, 42, 34]),
  hbox('hook', 'chrome', [14, 34, 31], [16, 37, 33]),
]) + { title: 'Hoist truck hook block' };
local hoistBoomRest = hpart('hoist_boom_rest', 8, [hbox('rest', 'crane', [22, 30, 29], [26, 42, 35])]) + { title: 'Hoist truck boom rest' };

local rows = [
  part('car_battery', 'carton', 14, {
    width: 0.24, height: 0.17, depth: 0.175, lidHeight: 0.02, bandHeight: 0.06, bandInset: 0.0005,
    handleHeight: 0, handleWidth: 0.12, handleDepth: 0.04, handleWall: 0.006,
  }, { body: 'plastic-black', label: 'plastic-red', cap: 'plastic-black' }, {
    base: ['body', [0.5, 0, 0.5]],
    // Off the centre plane, so reflecting the battery moves its terminal to the other side.
    terminal_positive: ['lid', [0.8, 1, 0.2]],
  }, exportMass='parts') + { title: 'Car battery' },
  part('car_headlamp', 'block', 1.2, { width: 0.08, height: 0.16, depth: 0.22 }, { body: 'glass-grey' }, {
    mount: ['body', [0, 0.5, 0.15]],
    beam: ['body', [1, 0.5, 0.5]],
  }, exportMass='parts') + { title: 'Car headlamp' },
  tray('battery_tray', 1.5, 0.28, 0.02, 0.21, exportMass='parts') + { title: 'Battery tray' },
  tray('pickup_battery_tray', 2.2, 0.32, 0.03, 0.24, exportMass='parts') + { title: 'Pickup battery tray' },
  // One inventory cell; a fitting scales it to the cargo space's size. The space weighs next to nothing: its
  // load is its contents.
  part('cargo_space', 'block', 0.2, { width: 0.1, height: 0.1, depth: 0.1 }, { body: 'plastic-green' }, {}, exportMass='parts') + { title: 'Cargo space' },
  part('mounting_plate', 'block', 12, { width: 0.5, height: 0.006, depth: 0.5 }, { body: 'steel-grey' }, {}, exportMass='parts') + { title: 'Mounting plate' },
  bedFloor,
  bedSide,
  bedFront,
  vanFloor,
  vanSide,
  vanFront,
  vanRoof,
  frontSeat,
  doorMirror,
  steeringWheel,
  gearLever,
  shell,
  frontDoor,
  rearDoor,
  tailgate,
  windscreen,
  bonnet,
  frontWing,
  frontBumper,
  rearBumper,
  tailLamp,
  frontStrut,
  rearAxle,
  engine,
  gearbox,
  engineMount,
  gearboxMount,
  torqueStay,
  nearShaft,
  farShaft,
  radiator,
  batteryPlatform,
  fuelTank,
  fuel,
  engineOil,
  gearOil,
  coolant,
  exhaust,
  dashBeam,
  dashboard,
  instruments,
  steeringColumn,
  rearSeat,
  parcelShelf,
  hoistFrameRail,
  hoistCrossmember,
  hoistWheel,
  hoistFrontAxle,
  hoistRearAxle,
  hoistEngine,
  hoistGearbox,
  hoistPropShaft,
  hoistFuelTank,
  hoistExhaust,
  hoistRadiator,
  hoistCabFloor,
  hoistCabSkirt,
  hoistCabBack,
  hoistFrontPanel,
  hoistAPost,
  hoistWindscreen,
  hoistRoof,
  hoistDoor,
  hoistFrontBumper,
  hoistDashboard,
  hoistEngineCover,
  hoistBench,
  hoistDeckFloor,
  hoistHeadboard,
  hoistMudguard,
  hoistRearUnderrun,
  hoistTailLamp,
  hoistCraneBase,
  hoistStabiliser,
  hoistCraneColumn,
  hoistBoom,
  hoistBoomExtension,
  hoistLuffRam,
  hoistWinch,
  hoistHookBlock,
  hoistBoomRest,
];

// Each part is tagged with the vehicle it belongs to, named by the id prefix its blueprint gives it. The loose
// fittings (wheel, seat, battery) fit any vehicle and name no body.
local vehicles = [
  { prefix: 'hatchback_', tags: { 'vehicle-body': ['car'] } },
  { prefix: 'pickup_', tags: { 'vehicle-body': ['car'] } },
  { prefix: 'box_van_', tags: { 'vehicle-body': ['van'] } },
  { prefix: 'hoist_', tags: { 'vehicle-body': ['truck'], 'vehicle-role': ['construction'] } },
];
local vehicleOf(row) = [v for v in vehicles if std.startsWith(row.id, v.prefix)];
frame.vehicleRows({}, [
  row + (
    local own = vehicleOf(row);
    if std.length(own) > 0 then { taxonomy: { tags: own[0].tags } } else {}
  )
  for row in rows
])
