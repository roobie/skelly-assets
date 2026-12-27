local frame = import 'frame.libsonnet';
local k = import 'kit.libsonnet';
local m = import 'military-kit.libsonnet';
local opening = import 'opening.libsonnet';
local filler = import 'filler.libsonnet';
local t = import 'truck-cab.libsonnet';
local s = import 'light_tactical_vehicle.spec.libsonnet';
local box = k.box;
local prism = k.prism;
local bothSides = k.bothSides;
local id = 'light_tactical_vehicle';
local vehicle = import 'light_tactical_vehicle.placements.libsonnet';
// A compound row of this vehicle, titled with its title and the part's `label`.
local part(suffix, label, massKg, pieces, finish, anchors={}, motion=null) = k.compound(id + suffix, massKg, pieces, finish, anchors, motion) + { title: vehicle.title + ' ' + label };
local finish = { paint: 'paint-sand', frame: 'steel-parkerized', dark: 'steel-spall-black', trim: 'paint-charcoal', glass: 'glass-clear' };
// The frame's crossmembers, each arched over the drive line's tunnel so the prop shafts pass under it.
local crossX = [-2.46, -2.3, -1.5, -0.55, 0.5, 1.2, 2.18];
local tunnel = 0.26;
local crossmember(name, x) = [
  box(name, 'frame', [x - 0.04, s.railTop - 0.03, -tunnel], [x + 0.04, s.railTop, tunnel]),
  box(name + '_near', 'frame', [x - 0.04, s.railLow, tunnel], [x + 0.04, s.railTop, s.railZ]),
  box(name + '_far', 'frame', [x - 0.04, s.railLow, -s.railZ], [x + 0.04, s.railTop, -tunnel]),
];
// A flat-headed wheel opening with straight jambs and two chamfered top corners, the class's mark, where the other 4x4s have round arches.
local bandWide = 0.05;
local shoulder = s.archTop - s.archChamfer;
local crown = s.archBase - s.archChamfer;
local chamferFore(c, w) = [[c + s.archBase, shoulder], [c + s.archBase + w, shoulder], [c + crown + w, s.archTop], [c + crown, s.archTop]];
local chamferAft(c, w) = [[c - s.archBase - w, shoulder], [c - s.archBase, shoulder], [c - crown, s.archTop], [c - crown - w, s.archTop]];
local sidePanel(name, c, x0, x1) = [
  box(name + '_aft', 'paint', [x0, s.panelLow, s.panelIn], [c - s.archBase, s.archTop, s.panel]),
  box(name + '_fore', 'paint', [c + s.archBase, s.panelLow, s.panelIn], [x1, s.archTop, s.panel]),
] + t.archCorners(name + '_corner', 'paint', c - s.archBase, c + s.archBase, s.archTop, s.archChamfer, s.panelIn, s.panel);
local rim(name, slot, c, w, z) = [
  box(name + '_head', slot, [c - crown - w, s.archTop, z[0]], [c + crown + w, s.archTop + w, z[1]]),
  box(name + '_jamb_aft', slot, [c - s.archBase - w, s.panelLow, z[0]], [c - s.archBase, shoulder, z[1]]),
  box(name + '_jamb_fore', slot, [c + s.archBase, s.panelLow, z[0]], [c + s.archBase + w, shoulder, z[1]]),
  prism(name + '_chamfer_aft', slot, chamferAft(c, w), z),
  prism(name + '_chamfer_fore', slot, chamferFore(c, w), z),
];
local flare(name, c) = rim(name + '_flare', 'paint', c, bandWide, [s.panel, s.flare]);
// The wall's outer face sits behind the opening, so its liner shows only through the five sides.
local well(name, c, top=s.archTop + 0.04) = [
  box(name + '_liner', 'trim', [c - s.archBase - 0.04, s.panelLow, s.bedZ], [c + s.archBase + 0.04, top, s.wellIn]),
] + rim(name + '_well', 'trim', c, 0.04, [s.wellIn, s.panelIn]);
// A door turns on pins at its leaves' outer fore corners, so no part of it reaches past the axis into the body ahead.
local leafOut = s.lowerSkin + 0.0625;
// Each door's hinge line and the latch edge it closes on; their distance is the radius its rear edge swings on.
local frontDoor = { hinge: s.cabFront, latch: s.bPost + 0.02 };
local rearDoor = { hinge: s.bPost - 0.02, latch: s.cabBack + 0.1 };
// How far inside its swing circle a door's rear edge stays, and so how near the post it ever comes.
local doorClearance = 0.001;
// The shut line between a door and the post behind it follows the swing circle's chord across the door's depth. The
// door's rear edge stands the clearance inside the chord and the post's face lies on the parallel tangent, so every
// point of the door stays inside the circle and every point of the post outside it. The seam this leaves is narrower
// than a voxel, yet the door's lower skin is one voxel deep, so a cell centre inside the seam would leave a see-through
// column: the fill still rests on these sizes keeping every cell centre out of it.
local shutLine(edge) =
  local radius = edge.hinge - edge.latch;
  local arc(z) = edge.hinge - std.sqrt(std.pow(radius, 2) - std.pow(leafOut - z, 2));
  local slope = (arc(s.lowerSkin) - arc(s.upperIn)) / (s.lowerSkin - s.upperIn);
  {
    door(z):: arc(s.lowerSkin) + slope * (z - s.lowerSkin) + doorClearance,
    post(z):: edge.hinge - slope * (leafOut - z) - radius * std.sqrt(1 + slope * slope),
  };
// A piece between a rear and a fore face, each giving its x at a depth, so either may slope across the depths `z`.
local strip(id, slot, rear, fore, y, z) = k.yPrism(id, slot, [[z[0], rear(z[0])], [z[1], rear(z[1])], [z[1], fore(z[1])], [z[0], fore(z[0])]], y);
local at(x) = function(z) x;
local door(suffix, label, edge, topFront, winA, winB) =
  local shut = shutLine(edge).door;
  local hinge = at(edge.hinge);
  local x0 = shut(s.upperIn);
  local pins = k.hingePins('hinge', 'y', [edge.hinge, s.waist - 0.16, leafOut], [edge.hinge, s.floor + 0.16, leafOut], 'dark');
  part(suffix, label, 48, [
    strip('skin', 'paint', shut, hinge, [s.floor, s.waist], [s.lowerIn, s.lowerSkin]),
    strip('waist', 'paint', shut, hinge, [s.waist - 0.04, s.waist], [s.upperIn, s.lowerSkin]),
    box('plate', 'paint', [x0 + 0.07, s.floor + 0.07, s.lowerSkin], [edge.hinge - 0.07, s.waist - 0.12, s.lowerSkin + 0.03125]),
    strip('window_sill', 'paint', shut, at(topFront), [s.waist, s.waist + 0.12], [s.upperIn, s.upperSkin]),
    strip('window_head', 'paint', shut, at(topFront), [s.roof - 0.12, s.roof - 0.04], [s.upperIn, s.upperSkin]),
    strip('stile_rear', 'paint', shut, at(winA), [s.waist + 0.12, s.roof - 0.12], [s.upperIn, s.upperSkin]),
    box('stile_front', 'paint', [winB, s.waist + 0.12, s.upperIn], [topFront, s.roof - 0.12, s.upperSkin]),
    box('glass', 'glass', [winA, s.waist + 0.12, s.upperIn + 0.005], [winB, s.roof - 0.12, s.upperSkin - 0.005]),
    box('handle', 'dark', [x0 + 0.1, s.waist - 0.22, s.lowerSkin + 0.03125], [x0 + 0.26, s.waist - 0.16, s.lowerSkin + 0.0625]),
    box('hinge_top', 'dark', [edge.hinge - 0.1, s.waist - 0.2, s.lowerSkin], [edge.hinge, s.waist - 0.12, leafOut]),
    box('hinge_low', 'dark', [edge.hinge - 0.1, s.floor + 0.12, s.lowerSkin], [edge.hinge, s.floor + 0.2, leafOut]),
  ] + pins, finish, motion=k.motion.hinge(pins, 'near', s.doorOpens));
local lugCount = 20;
local lugs = [
  local a = 2 * std.pi * i / lugCount;
  local d = 0.04 / 0.47;
  local at(r, t) = [r * std.cos(t), r * std.sin(t)];
  prism('lug_' + i, 'tyre', [at(0.43, a - d), at(0.47, a - d), at(0.47, a + d), at(0.43, a + d)], if i % 2 == 0 then [-0.01, 0.15] else [-0.15, 0.01])
  for i in std.range(0, lugCount - 1)
];
local rakeTop = s.roof - 0.06;
// A door's doorway, from the shut line's furthest forward face to the hinge less the door's depth at its pins, because
// the door's inner face swings forward into the cutout as it opens. The volume runs a grain deeper than the lower skin
// so it spans a collision lattice plane.
local doorway(name, edge) =
  local inner = s.lowerIn - k.grain;
  local trailing = std.max(shutLine(edge).door(s.lowerSkin), shutLine(edge).door(inner));
  opening.doors(name, { x: [trailing, edge.hinge - (leafOut - inner)], y: [s.floor, s.waist], inner: inner, outer: s.lowerSkin }, k.grain);
// The fuel cap high on the near side of the bed, above the rear wheel arch's flare and ahead of it.
local fuelCap = filler.disc('filler', [-1.48, 1.16, s.panel], [0, 0, 1], 3 * k.grain, 'paint', 'dark');
// One hole cuts the roof and the rim on it, so the two stay in line.
local hatchHole = k.hatchHole(s.ring, 0, s.hatch.radius);
local hatchRim = k.yPrism('hatch_rim', 'frame', [
  local a = 2 * std.pi * i / 24;
  [s.rimRadius * std.cos(a), s.ring + s.rimRadius * std.sin(a)]
  for i in std.range(0, 23)
], [s.roofTop, s.rimTop]);
local hatch = k.hatch(s.hatch.radius, s.hatch.thickness, s.hatch.open);
local hatchAt = [s.ring, s.rimTop, 0];
// The gate hangs from the bed floor's underside, so it drops level with the floor.
local tailgatePins = k.hingePins('hinge', 'z', [s.rear, s.bedUnder, k.grain - s.bedZ], [s.rear, s.bedUnder, s.bedZ - k.grain], 'dark');
// The pins stand outboard of the louvres, inboard of the windscreen's posts.
local bonnetPins = k.hingePins('hinge', 'z', s.bonnetPin + [-s.bonnetPinZ], s.bonnetPin + [s.bonnetPinZ], 'dark');
// The engine stands as high as the lid's panel, so the panel is open over it and the raised crown alone covers it. The
// crown's foot laps the opening; its roof starts where the engine ends.
local engineHole = { x: s.engineHole.x, z: [-s.engineHole.halfZ, s.engineHole.halfZ] };
local crown(name, y) = box(name, 'paint', [s.crown.x[0], y[0], -s.crown.halfZ], [s.crown.x[1], y[1], s.crown.halfZ]);
// The top of the cowl's lip is notched round each pin, whose lower half turns where the lip would be. A turning pin's
// drawn corner still dips under the notch; a deeper notch would open the lip right through.
local pinSocket(side) = {
  x: [s.lidBack - k.grain, s.lidBack + k.grain],
  z: std.sort([side * (s.bonnetPinZ - k.grain), side * (s.bonnetPinZ + k.grain)]),
};
local cowlLip(name, y) = box(name, 'paint', [s.cabFront, y[0], -s.panel], [s.lidBack, y[1], s.panel]);
frame.vehicleRows({ tags: { 'vehicle-body': ['car'] } }, opening.fit([
  part('_wheel', 'wheel', 55, [
    k.turned('tyre', 'tyre', 'z', [[-0.16, 0.21], [-0.16, 0.4], [-0.128, 0.445], [0.128, 0.445], [0.16, 0.4], [0.16, 0.21], [-0.16, 0.21]]) + { sides: 24 },
    k.turned('rim', 'rim', 'z', k.disc(0.21, -0.12, 0.12)) + { sides: 24 },
    k.turned('boss', 'boss', 'z', k.disc(0.09, -0.15, 0.15)) + { sides: 12 },
  ] + lugs, { tyre: 'rubber-black', rim: 'paint-sand', boss: 'steel-spall-black' }, { hub: ['rim', [0.5, 0.5, 0.5]] }),
  // The hub stands below the half shaft in a drop box, which is what lifts the belly so high off the ground.
  part('_portal_axle', 'portal axle', 120, [
    box('diff', 'steel', [-0.12, 0.42, -0.16], [0.12, 0.74, 0.16]),
    box('half_shaft', 'steel', [-0.04, 0.58, -0.62], [0.04, 0.66, 0.62]),
  ] + bothSides([
    box('portal', 'steel', [-0.1, 0.34, 0.62], [0.1, 0.68, s.wellIn]),
    box('lower_arm', 'steel', [-0.12, 0.42, 0.16], [0.12, 0.46, 0.62]),
    box('upper_arm', 'steel', [-0.1, 0.6, 0.44], [0.1, 0.64, 0.62]),
  ]), { steel: 'steel-grey' }),
  part('_rear_prop_shaft', 'rear prop shaft', 18, [k.turned('tube', 'steel', 'x', k.disc(0.04, -1.08, 1.08))], { steel: 'steel-grey' }),
  part('_frame', 'frame', s.frameMass, [
    piece
    for i in std.range(0, std.length(crossX) - 1)
    for piece in crossmember('cross_' + i, crossX[i])
  ] + [
    box('bearer_aft', 'frame', [-2.12, s.railTop, -s.railZ], [-2.06, s.bedUnder, s.railZ]),
    box('bearer_fore', 'frame', [-1.5, s.railTop, -s.railZ], [-1.44, s.bedUnder, s.railZ]),
    box('rear_bar', 'paint', [s.rear - 0.02, s.railTop, -0.9], [s.rear + 0.04, s.railTop + 0.1, 0.9]),
  ] + bothSides([
    box('rail', 'frame', [s.rear + 0.02, s.railLow, s.railZ - 0.08], [s.nose, s.railTop, s.railZ]),
    box('sill_bracket_aft', 'frame', [-0.8, s.railLow, s.railZ], [-0.7, 0.58, 0.92]),
    box('sill_bracket_fore', 'frame', [0.4, s.railLow, s.railZ], [0.5, 0.58, 0.92]),
  ]), finish),
  part('_hull', 'hull', s.hullMass, bothSides(
    sidePanel('rear_panel', s.rearAxle, s.rear, s.cabBack)
    + flare('rear', s.rearAxle)
    + well('rear', s.rearAxle)
    // Any higher and the front liner's fore corner pokes through the bonnet's nose slope.
    + well('front', s.frontAxle, s.archTop)
    + [
      prism('rear_panel_upper', 'paint', [[s.rear, s.archTop], [s.cabBack, s.archTop], [s.cabBack, 1.3], [s.rear, 1.14]], [s.panelIn, s.panel]),
      prism('gunwale', 'paint', [[s.rear, 1.12], [s.cabBack, 1.28], [s.cabBack, 1.32], [s.rear, 1.16]], [s.bedZ, s.panel]),
      prism('bed_wall', 'trim', [[s.bedRear, s.bedUnder], [s.cabBack, s.bedUnder], [s.cabBack, 1.29], [s.bedRear, 1.13]], [s.bedZ, s.wellIn]),
      box('tail_corner', 'paint', [s.rear, s.railTop + 0.1, s.bedZ], [s.rear + 0.04, 1.13, s.panel]),
      box('sill', 'dark', [s.rearAxle + s.archBase, 0.5, 0.88], [s.frontAxle - s.archBase, s.floor, 1.0]),
      strip('c_post', 'paint', at(s.cabBack), shutLine(rearDoor).post, [s.floor, s.waist], [s.lowerIn, s.lowerSkin]),
      strip('c_post_upper', 'paint', at(s.cabBack), shutLine(rearDoor).post, [s.waist, s.roof], [s.upperIn, s.upperSkin]),
      strip('b_post', 'paint', at(s.bPost - 0.02), shutLine(frontDoor).post, [s.floor, s.waist], [s.lowerIn, s.lowerSkin]),
      strip('b_post_upper', 'paint', at(s.bPost - 0.02), shutLine(frontDoor).post, [s.waist, s.roof], [s.upperIn, s.upperSkin]),
      prism('a_post', 'paint', [[s.topFront, s.waist], [s.cabFront + 0.01, s.waist], [s.cabFront - 0.06, s.roof], [s.topFront, s.roof]], [0.86, s.upperSkin]),
      box('cant_rail', 'paint', [s.cabBack, s.roof - 0.04, s.upperIn], [s.topFront, s.roof, s.upperSkin]),
      box('back_side', 'paint', [s.cabBack, s.waist, 0.68], [s.cabBack + 0.04, s.roof, s.upperSkin]),
    ]
  ) + [
    box('floor', 'trim', [s.cabBack, s.railTop, -s.lowerIn], [s.cabFront, s.floor, s.lowerIn]),
    box('tunnel', 'trim', [s.cabBack + 0.04, s.floor, -0.28], [s.cabFront - 0.02, 1.0, 0.28]),
    box('firewall', 'paint', [s.cabFront - 0.02, s.railTop, -s.lowerIn], [s.cabFront + 0.02, s.bonnetUnder, s.lowerIn]),
    box('back_lower', 'paint', [s.cabBack, s.railTop, -s.lowerSkin], [s.cabBack + 0.04, s.waist + 0.14, s.lowerSkin]),
    box('back_head', 'paint', [s.cabBack, s.roof - 0.14, -s.upperSkin], [s.cabBack + 0.04, s.roof, s.upperSkin]),
    box('back_post', 'paint', [s.cabBack, s.waist + 0.14, -0.1], [s.cabBack + 0.04, s.roof - 0.14, 0.1]),
    box('tail_sill', 'paint', [s.rear, s.railTop + 0.1, -s.bedZ], [s.bedRear, s.bedUnder, s.bedZ]),
    box('windscreen_head', 'paint', [s.topFront - 0.02, s.roof - 0.06, -s.upperSkin], [s.cabFront - 0.06, s.roof, s.upperSkin]),
    prism('windscreen_post', 'paint', [[s.cabFront - 0.04, s.waist], [s.cabFront + 0.01, s.waist], [s.cabFront - 0.05, rakeTop], [s.cabFront - 0.1, rakeTop]], [-0.04, 0.04]),
    prism('rear_deck', 'trim', [[s.deckFoot, s.bedTop - 0.01], [s.cabBack + 0.04, s.bedTop - 0.01], [s.cabBack + 0.04, 1.3], [s.cabBack, 1.3]], [-s.bedZ, s.bedZ]),
  ] + k.holed(box('roof', 'paint', [s.cabBack - 0.02, s.roof, -0.95], [s.cabFront - 0.06, s.roofTop, 0.95]), [hatchHole])
  + k.holed(hatchRim, [hatchHole]) + k.hingeCheeks(hatch, hatchAt, 'frame') + fuelCap.pieces, finish),
  part('_bed_floor', 'bed floor', 55, [
    box('floor', 'dark', [s.bedRear, s.bedUnder, -s.bedZ], [s.cabBack + 0.04, s.bedTop, s.bedZ]),
  ], finish),
  part('_tailgate', 'tailgate', 35, [
    box('gate', 'paint', [s.rear, s.bedUnder, -s.bedZ], [s.bedRear, 1.1, s.bedZ]),
  ] + bothSides([
    box('rib', 'trim', [s.rear - 0.02, s.bedUnder + 0.04, 0.3], [s.rear, 1.06, 0.36]),
  ]) + tailgatePins, finish, motion=k.motion.hinge(tailgatePins, 'rear', 90)),
  part('_bonnet', 'bonnet', 61, k.holed(box('top', 'paint', [s.lidBack, s.bonnetUnder, -s.panel], [s.bonnetFlat, s.waist, s.panel]), [engineHole])
  + [
    prism('nose_slope', 'paint', [[s.bonnetFlat, s.bonnetUnder], [s.nose, s.noseUnder], [s.nose, s.noseTop], [s.bonnetFlat, s.waist]], [-s.panel, s.panel]),
  ] + k.holed(crown('crown_foot', [s.waist, s.crown.y[0]]), [engineHole]) + [crown('crown', s.crown.y)] + bothSides(
    m.slats('louvre', 'dark', 1.0, 1.75, 7, function(id, slot, x) box(id, slot, [x, s.waist, 0.32], [x + 0.0625, s.waist + 0.03125, 0.8]))
  ) + bonnetPins, finish, motion=k.motion.hinge(bonnetPins, 'up', s.bonnetOpens)),
  // What stays when the lid lifts: the face, the sides and the cowl the lid hinges behind.
  part('_front_body', 'front body', 34, [
    // Behind the cab's front the cowl keeps inboard of the doors, whose waists stand at its height.
    box('cowl', 'paint', [s.bonnetBack, s.bonnetUnder, -s.upperIn], [s.cabFront, s.waist, s.upperIn]),
    cowlLip('cowl_lip', [s.bonnetUnder, s.pinUnder]),
  ] + k.holed(cowlLip('cowl_lip_top', [s.pinUnder, s.waist]), [pinSocket(-1), pinSocket(1)]) + [
    box('face_top', 'paint', [s.nose - 0.04, 1.0, -0.54], [s.nose, s.faceTop, 0.54]),
    box('face_foot', 'paint', [s.nose - 0.04, s.panelLow, -0.54], [s.nose, 0.7, 0.54]),
  ] + bothSides(
    // The side stops at the face, whose lower top the lid's nose slope passes over.
    sidePanel('side', s.frontAxle, s.cabFront, s.nose - 0.04)
    + flare('front', s.frontAxle)
    + [
      box('side_upper', 'paint', [s.cabFront, s.archTop, s.panelIn], [s.bonnetFlat, s.bonnetUnder, s.panel]),
      prism('side_nose', 'paint', [[s.bonnetFlat, s.archTop], [s.nose - 0.04, s.archTop], [s.bonnetFlat, s.bonnetUnder]], [s.panelIn, s.panel]),
      box('face_side', 'paint', [s.nose - 0.04, s.panelLow, 0.54], [s.nose, s.faceTop, s.panel]),
    ]
  ), finish),
  part('_grille', 'grille', 16, [
    box('backing', 'dark', [s.nose - 0.07, 0.68, -0.54], [s.nose - 0.04, 1.02, 0.54]),
  ] + m.slats('bar', 'paint', -0.5, 0.5, 9, function(id, slot, z) box(id, slot, [s.nose - 0.04, 0.7, z - 0.03125], [s.nose, 1.0, z + 0.03125])), finish),
  part('_headlamp', 'headlamp', 1.5, [
    box('pod', 'dark', [0, -0.11, -0.11], [0.03125, 0.11, 0.11]),
    k.turned('lens', 'lens', 'x', k.disc(0.08, 0.03125, 0.0625)) + { sides: 16 },
  ], { dark: 'steel-spall-black', lens: 'plastic-frosted' }),
  part('_brush_guard', 'brush guard', 48, [
    box('bumper', 'paint', [s.nose, 0.58, -s.panel], [s.front, 0.76, s.panel]),
    box('top_bar', 'frame', [s.front - 0.05, 1.04, -0.98], [s.front - 0.01, 1.08, 0.98]),
  ] + bothSides([
    box('upright_' + i, 'frame', [s.front - 0.05, 0.76, [0.3, 0.56, 0.94][i]], [s.front - 0.01, 1.08, [0.3, 0.56, 0.94][i] + 0.04])
    for i in std.range(0, 2)
  ] + [
    box('stay', 'frame', [s.nose, 0.98, 0.56], [s.front - 0.05, 1.02, 0.6]),
    box('stay_outer', 'frame', [s.nose, 0.98, 0.94], [s.front - 0.05, 1.02, 0.98]),
    box('tow_eye', 'dark', [s.front, 0.62, 0.7], [s.front + 0.03125, 0.72, 0.76]),
  ]), finish),
  door('_front_door', 'front door', frontDoor, s.topFront, s.bPost + 0.12, 0.56),
  door('_rear_door', 'rear door', rearDoor, rearDoor.hinge, s.cabBack + 0.26, s.bPost - 0.24),
  part('_windscreen', 'windscreen', 26, [
    prism('pane_' + side.n, 'glass', [[s.cabFront - 0.03, s.waist], [s.cabFront, s.waist], [s.cabFront - 0.06, rakeTop], [s.cabFront - 0.09, rakeTop]], side.z)
    for side in [{ n: 'near', z: [0.04, 0.86] }, { n: 'far', z: [-0.86, -0.04] }]
  ] + bothSides([
    box('back_glass', 'glass', [s.cabBack + 0.01, s.waist + 0.14, 0.1], [s.cabBack + 0.03, s.roof - 0.14, 0.68]),
  ]), finish),
  part('_dashboard', 'dashboard', 14, [
    box('panel', 'trim', [s.cabFront - 0.2, 1.02, -s.upperIn], [s.cabFront - 0.02, s.waist, s.upperIn]),
    box('column', 'dark', [0.56, 1.3, -s.seatZ - 0.03], [0.72, 1.34, -s.seatZ + 0.03]),
    box('column_foot', 'dark', [0.66, s.waist, -s.seatZ - 0.03], [0.72, 1.3, -s.seatZ + 0.03]),
  ], finish),
  part('_roof_hatch', 'roof hatch', s.hatch.massKg, [k.moved(piece, hatchAt) for piece in hatch.pieces], finish + { steel: finish.frame }, motion=hatch.motion),
  part('_steering_box', 'steering box', 13, [
    box('box', 'dark', [1.08, 0.62, -s.railZ + 0.08], [1.22, 0.74, -0.32]),
    box('drag_link', 'frame', [1.22, 0.62, -0.41], [1.56, 0.65, -0.38]),
  ], finish),
], id + '_hull', doorway('front_door', frontDoor) + doorway('rear_door', rearDoor)
                + [opening.bakedHatch('roof_hatch', hatchHole, s.rimTop, s.roof, [1, 0, 0], k.grain), fuelCap.port]))
