// A truck's cab and ladder chassis from one measurement spec, so each truck differs by its measures and body.
// `rows` presses the parts at the vehicle origin; `items` and `fittings` take a game's vehicle kit as an argument,
// so this folder imports no game content.
// A spec with `bonnet` gets a bonneted cab with wings; without it the cab sits over the engine with its wheel
// arches in the cab skirts. `crew` gives a second door pair at `[rear, front]`.
local k = import 'kit.libsonnet';
local opening = import 'opening.libsonnet';
local site = import 'site.libsonnet';
local wheelKit = import 'wheel-kit.libsonnet';
local cooling = import 'cooling-kit.libsonnet';
local fuelTank = import 'fuel-tank-kit.libsonnet';
local box = k.box;
local prism = k.prism;
local bothSides = k.bothSides;
local gearboxes = import 'gearboxes.libsonnet';
local driveline = import 'driveline.libsonnet';
// How far the gearbox's base rises above the engine's, and the tallest case that rides there with its top under the
// rail top, where bodies stand on the frame.
local bellhousingRise = 0.12;
local tallestCase = 0.42;
// The exhaust pipe's line under the frame, and its centre outboard of a gearbox case it runs beside.
local pipeZ = 0.2;
local pipeBeside = 0.04;
// How far a crossmember's foot stands clear above the prop shafts that run under it.
local shaftClear = 0.02;
local crossmemberCount = 6;
local crossmemberHalf = 0.05;
// A leaf spring's half length and its width under the rail.
local springHalf = 0.62;
local springWidth = 0.1;
// How far the rear underrun's bar and hangers reach forward from the frame's back end.
local underrunDepth = 0.1;
// How far a cab door opens, in degrees: the stop its swing is checked against.
local doorOpens = 65;
local defaults = {
  bonnet: null,
  crew: null,
  skin: self.side - 0.05,
  glassIn: self.side - 0.1,
  glassOut: self.side - 0.02,
  low: self.r + 0.1,
  archHalf: self.r + 0.1,
  archTop: 2 * self.r + 0.08,
  archChamfer: 0.3,
  frontZ: self.side - self.wheelW / 2 - 0.02,
  rearZ: self.side - self.wheelW / 2 - 0.01,
  rearInnerZ: self.rearZ - (if self.twinRear then self.wheelW else 0),
  railZ: 0.44,
  railFront: if self.bonnet != null then self.bonnet.nose - 0.1 else self.face - 0.1,
  bumperLow: self.r + 0.02,
  bumperTop: self.floor - 0.12,
  bumperPaint: 'paint-charcoal',
  framePaint: 'paint-charcoal',
  doorFront: self.face - 0.16,
  windowTop: self.roof - 0.05,
  // The top of the roof's crown, which roof gear stands on.
  crown: self.roof + 0.15,
  seatX: self.doorRear + 0.62,
  // A truck driver sits high over the wheel, so the seat stands on a riser unless the cab roof is too low for it.
  raisedSeat: true,
  seatY: self.floor + (if self.raisedSeat then 0.2 else 0),
  dashDepth: 0.52,
  // A cab-over's radiator rises through the cab floor under the dash, so the lower dash block stops at it.
  dashLowerBack:
    local back = self.face - std.min(0.34, self.dashDepth - 0.04);
    if self.bonnet == null then std.max(back, self.radiatorX + cooling.front) else back,
  binnacle: self.dashDepth >= 0.45,
  guard: true,
  guardTop: 2 * self.r + 0.06,
  frontAxlePart: 'steered_axle_heavy',
  // The kind of `wheel-kit.libsonnet` brake the wheels carry, 'disc' or 'drum', in place of the drums the axles draw,
  // so the axles are then fitted as their twins drawn without them; null leaves the brakes to the axles.
  wheelBrakes: null,
  // Fits the radiator and fuel tank as one model each, 'fused', or as the parts of `cooling-kit.libsonnet` and
  // `fuel-tank-kit.libsonnet`, 'assembly', so each part is its own loot.
  detail: 'fused',
  frontAxleY: self.r - 0.52,
  rearAxlePart: 'beam_axle_truck',
  rearAxleY: self.r - 0.52,
  // The spring seats each axle's springs stand on, as `driveline.libsonnet`, `axles`, gives them; a truck that draws
  // its own axles gives their seats.
  frontSeat: driveline.axles[self.frontAxlePart].seat,
  rearSeat: driveline.axles[self.rearAxlePart].seat,
  propShaftY: self.railBottom + 0.02,
  // A light truck runs single rear wheels where a heavier one runs twins.
  twinRear: true,
  grille: true,
  tankX: self.cabBack - 0.75,
  tankY: self.railBottom - 0.22,
  batteryX: self.tankX,
  batteryZ: self.side - 0.42,
  engineX: self.frontAxle - 0.25,
  engineY: self.railTop - 0.58,
  gearboxLength: gearboxes[self.gearbox].length,
  gearboxX: self.engineX - self.engineLength / 2 - self.gearboxLength / 2,
  // A taller case sinks so its top stays under the rail top.
  gearboxY: self.engineY + bellhousingRise - std.max(0, gearboxes[self.gearbox].height - tallestCase),
  exhaustX: self.engineX - 3.6,
  exhaustY: self.railBottom - 0.16,
  // A taller case reaches down to the pipe's line, so the pipe runs beside it.
  exhaustZ: if gearboxes[self.gearbox].height > tallestCase then gearboxes[self.gearbox].width / 2 + pipeBeside else pipeZ,
  // A bonnet's radiator stands as far forward as the front crossmember lets it.
  radiatorX: if self.bonnet != null then self.railFront - 2 * crossmemberHalf - cooling.front else self.face - 0.28,
  radiatorY: self.bumperLow + 0.02,
  lampX: if self.bonnet != null then self.front else self.face + 0.02,
  lampY: if self.bonnet != null then self.bumperLow + 0.1 else self.bumperTop + 0.03,
  lampZ: self.side - 0.24,
  markerZ: 0.6,
  frontPanelMass: 22,
  wiper: true,
};
local spec(s) = defaults + s;
// Where a cab door from `rear` to `front` starts, clear of the post behind it as it swings.
local doorTail(s, rear, front) = rear + k.doorTailGap(front - rear, s.side + k.grain - s.skin);
// The crossmembers' middles along x, back to front; the front one stands ahead of the radiator as well as the engine.
local crossmembers(s) =
  k.crossmemberXs(s.rear + 0.12, s.gearboxX - s.gearboxLength / 2, s.railFront, crossmemberCount, crossmemberHalf);
// The near leaf spring under the rail, from the seat of the axle at `x`, whose frame stands at `axleY`, up to the rail.
// `front` and `back` stop its hangers short of whatever stands ahead and behind.
local springZ(s) = [s.railZ - springWidth, s.railZ];
local spring(name, s, x, axleY, seat, front=x + springHalf, back=x - springHalf) =
  local z = springZ(s);
  assert seat.z[0] <= z[0] && seat.z[1] >= z[1] : name + "'s axle seat must span it";
  box(name, 'spring', [std.max(back, x - springHalf), axleY + seat.y[1], z[0]], [std.min(front, x + springHalf), s.railBottom, z[1]]);
// The two corner wedges that make a wheel opening five-sided: straight jambs, two chamfers and a flat head.
local archCorners(name, slot, x0, x1, top, c, inner, outer) = [
  prism(name + '_aft', slot, [[x0, top - c], [x0 + c, top], [x0, top]], [inner, outer]),
  prism(name + '_fore', slot, [[x1, top - c], [x1, top], [x1 - c, top]], [inner, outer]),
];
// Convex pieces hugging a wheel: a flat top and two chamfers, from `inner` to `outer` across z.
local archPieces(name, slot, s, top, y, inner, outer) =
  local x0 = s.frontAxle - s.archHalf;
  local x1 = s.frontAxle + s.archHalf;
  [box(name + '_top', slot, [x0, top, inner], [x1, y, outer])] + archCorners(name, slot, x0, x1, top, s.archChamfer, inner, outer);
// A thin fender over a wheel, flat on top and chamfered down both sides, thick enough to survive the voxel grain.
local fender(name, slot, x, hubY, top, thick, z) =
  local reach = top - hubY;
  local flat = reach * 0.414;
  local shoulder = hubY + flat;
  [
    box(name + '_top', slot, [x - flat, top, z[0]], [x + flat, top + thick, z[1]]),
    prism(name + '_aft', slot, [[x - reach, shoulder], [x - flat, top], [x - flat, top + thick], [x - reach - thick, shoulder]], z),
    prism(name + '_fore', slot, [[x + reach, shoulder], [x + reach + thick, shoulder], [x + flat, top + thick], [x + flat, top]], z),
  ];
local pressings(id, title, s0) = {
  // A compound row of this truck, titled with the truck's title and the part's `label`.
  local part(suffix, label, massKg, pieces, finish, motion=null) = k.compound(id + suffix, massKg, pieces, finish, motion=motion) + { title: title + ' ' + label },
  local s = spec(s0),
  local conventional = s.bonnet != null,
  local a = s.frontAxle,
  local h = s.archHalf,
  local roofFront = s.face - s.lean,
  local paint = { paint: s.paint, trim: 'plastic-black', glass: 'glass-clear', pan: 'paint-charcoal', cloth: 'cloth-seat', frame: s.framePaint, steel: 'steel-grey' },
  local leanAt(y) = (y - s.waist) * s.lean / (s.roof - s.waist),
  local crossmemberXs = crossmembers(s),
  local crossmemberFront = crossmemberXs[crossmemberCount - 1] - crossmemberHalf,
  assert s.radiatorX + cooling.front <= crossmemberFront : id + "'s radiator must stand behind its front crossmember",
  assert s.engineX + s.engineLength / 2 <= crossmemberFront : id + "'s engine must stand behind its front crossmember",
  local frontDrop = std.get(std.get(driveline.axles, s.frontAxlePart, {}), 'drop'),
  assert frontDrop == null || s.engineY > s.frontAxleY + frontDrop.y[1] : id + "'s engine sump must stand over its front axle's dropped beam",
  local springs =
    [spring('spring_0', s, s.frontAxle, s.frontAxleY, s.frontSeat, s.radiatorX - cooling.back(s.radiator))]
    + [spring('spring_' + (i + 1), s, s.rearAxles[i], s.rearAxleY, s.rearSeat, back=s.rear + underrunDepth) for i in std.range(0, std.length(s.rearAxles) - 1)],
  local batteryBoxPieces = local x = s.batteryX; local y = s.tankY; local inner = -s.batteryZ + 0.26; local outer = -s.batteryZ - 0.26; [
    box('battery_bracket', 'frame', [x - 0.34, y - 0.04, outer], [x + 0.34, y, -s.railZ]),
    box('battery_post', 'frame', [x - 0.04, y - 0.04, -s.railZ - 0.06], [x + 0.04, s.railBottom + 0.1, -s.railZ]),
    box('battery_lid', 'frame', [x - 0.34, y + 0.3, outer], [x + 0.34, y + 0.33, inner]),
    box('battery_wall', 'frame', [x - 0.34, y, outer], [x + 0.34, y + 0.3, outer + 0.03]),
    box('battery_fore', 'frame', [x + 0.31, y, outer], [x + 0.34, y + 0.3, inner]),
    box('battery_aft', 'frame', [x - 0.34, y, outer], [x - 0.31, y + 0.3, inner]),
  ],
  // A door hinges on its leading edge, its pins standing on its outer face so no part of it swings forward into the
  // pillar ahead.
  local door(suffix, label, massKg, rear, front, frontTop) =
    local pin(f) = [front, s.floor + f * (s.waist - s.floor), s.side + k.grain];
    local pins = k.hingePins('hinge', 'y', pin(0.2), pin(0.8));
    local tail = doorTail(s, rear, front);
    local glassTop = s.windowTop - k.swingGap;
    part(suffix, label, massKg, [
      box('skin', 'paint', [tail, s.floor + k.swingGap, s.skin + k.swingGap], [front, s.waist, s.side]),
      box('trim', 'trim', [rear + 0.03, s.floor + 0.03, s.skin - 0.03], [front - 0.03, s.waist - 0.03, s.skin]),
      prism('glass', 'glass', [[tail, s.waist], [front, s.waist], [frontTop, glassTop], [tail, glassTop]], [s.skin, s.skin + 0.012]),
      box('handle', 'trim', [rear + 0.08, s.waist - 0.14, s.side], [rear + 0.24, s.waist - 0.09, s.side + 0.02]),
    ] + pins, paint, k.motion.hinge(pins, 'near', doorOpens)),
  local skirts =
    if conventional then [
      box('skirt', 'paint', [s.cabBack, s.low, s.skin], [s.face, s.floor, s.side]),
      box('step_upper', 'frame', [s.doorRear + 0.15, s.floor - 0.34, s.side], [s.doorFront - 0.15, s.floor - 0.28, s.side + 0.1]),
    ] else archPieces('arch', 'paint', s, s.archTop, s.floor, s.skin, s.side) + [
      box('skirt_fore', 'paint', [a + h, s.low, s.skin], [s.face - 0.05, s.floor, s.side]),
      box('skirt_aft', 'paint', [s.cabBack, s.low, s.skin], [a - h, s.floor, s.side]),
      box('step', 'frame', [s.cabBack + 0.04, s.low + 0.14, s.side], [a - h - 0.03, s.low + 0.2, s.side + 0.1]),
      box('step_recess', 'trim', [s.cabBack + 0.08, s.low + 0.42, s.side], [a - h - 0.07, s.low + 0.5, s.side + 0.02]),
      box('well', 'pan', [a - h, s.archTop - 0.03, s.railZ], [a + h, s.archTop, s.skin]),
      box('well_wall', 'pan', [a - h, 2 * s.r - 0.12, s.railZ + 0.0625], [a + h, s.archTop, s.railZ + 0.09375]),
    ] + archCorners('well', 'pan', a - h, a + h, s.archTop, s.archChamfer, s.railZ, s.skin),
  local rows = [
    part('_chassis', 'chassis', s.chassisMass, bothSides(springs) + [
      box('crossmember_' + i, 'frame', [crossmemberXs[i] - crossmemberHalf, s.propShaftY + driveline.propShaftRadius + shaftClear, -s.railZ], [crossmemberXs[i] + crossmemberHalf, s.railTop - 0.02, s.railZ])
      for i in std.range(0, crossmemberCount - 1)
    ] + batteryBoxPieces + bothSides([
      box('rail', 'frame', [s.rear + 0.06, s.railBottom, s.railZ - 0.08], [s.railFront, s.railTop, s.railZ]),
      box('bracket', 'frame', [s.tankX - 0.2, s.tankY - 0.04, s.railZ], [s.tankX + 0.2, s.tankY, s.side - 0.12]),
      box('bracket_post', 'frame', [s.tankX - 0.04, s.tankY - 0.04, s.railZ], [s.tankX + 0.04, s.railBottom + 0.1, s.railZ + 0.06]),
    ]), { frame: s.framePaint, spring: 'steel-grey' }),
    part('_cab', 'cab', s.shellMass, skirts_all + [
      box('floor', 'pan', [s.cabBack, s.floor - 0.05, -s.side], [s.face - 0.05, s.floor, s.side]),
      box('mat', 'trim', [s.cabBack + 0.06, s.floor, -s.skin], [s.face - 0.1, s.floor + 0.012, s.skin]),
      box('tunnel', 'trim', [s.seatX - 0.2, s.floor, -0.24], [s.face - 0.3, s.floor + 0.42, 0.24]),
      box('back_wall', 'paint', [s.cabBack, s.floor - 0.05, -s.side], [s.cabBack + 0.05, s.roof, s.side]),
      prism('roof', 'paint', [[s.cabBack, s.roof], [roofFront + 0.02, s.roof], [roofFront - 0.08, s.roof + 0.11], [s.cabBack, s.roof + 0.11]], [-s.side + 0.02, s.side - 0.02]),
      box('crown', 'paint', [s.cabBack, s.roof + 0.11, -s.side + 0.2], [roofFront - 0.14, s.crown, s.side - 0.2]),
      box('visor', 'trim', [roofFront - 0.02, s.roof - 0.05, -s.glassIn], [roofFront + 0.05, s.roof + 0.02, s.glassIn]),
      box('headliner', 'headliner', [s.cabBack + 0.05, s.roof - 0.02, -s.skin], [roofFront - 0.08, s.roof, s.skin]),
    ] + (if conventional then [
      box('firewall', 'paint', [s.face - 0.05, s.floor - 0.05, -s.side], [s.face, s.waist, s.side]),
    ] else []), paint + { headliner: 'cloth-rag' }),
    part('_windscreen', 'windscreen', 28, [
      prism('glass', 'glass', [[s.face - 0.05, s.waist], [s.face - 0.01, s.waist], [roofFront - 0.01, s.roof], [roofFront - 0.05, s.roof]], [-s.glassIn, s.glassIn]),
    ], { glass: 'glass-clear' }),
    part('_dashboard', 'dashboard', 25, [
      box('lower', 'trim', [s.dashLowerBack, s.floor, -s.skin + 0.04], [s.face - 0.1, s.waist - 0.2, s.skin - 0.04]),
      box('top', 'trim', [s.face - s.dashDepth, s.waist - 0.2, -s.skin + 0.04], [s.face - 0.04, s.waist - 0.04, s.skin - 0.04]),
    ], paint),
    part('_rear_underrun', 'rear underrun', 30, [
      box('bar', 'frame', [s.rear, s.railBottom - 0.24, -s.side + 0.1], [s.rear + underrunDepth, s.railBottom - 0.12, s.side - 0.1]),
    ] + bothSides([
      box('hanger', 'frame', [s.rear + 0.02, s.railBottom - 0.12, s.railZ - 0.08], [s.rear + underrunDepth, s.railBottom + 0.02, s.railZ]),
    ]), { frame: s.framePaint }),
  ] + (if s.guard then [
    local guardZ = [s.rearInnerZ - s.wheelW / 2 - 0.03, s.rearZ + s.wheelW / 2 + 0.01];
    local guardThick = 0.0625;
    local guardReach = s.guardTop - s.r;
    part('_mudguard', 'mudguard', 9, std.flattenArrays([
      fender('guard_' + i, 'guard', s.rearAxles[i], s.r, s.guardTop, guardThick, guardZ) + [
        box('stay_' + i, 'guard', [s.rearAxles[i] - 0.04, std.min(s.railTop - 0.1, s.guardTop), s.railZ], [s.rearAxles[i] + 0.04, s.guardTop + guardThick, guardZ[0]]),
      ]
      for i in std.range(0, std.length(s.rearAxles) - 1)
    ]) + [
      box('flap', 'flap', [std.foldl(std.min, s.rearAxles, s.rearAxles[0]) - guardReach - guardThick, 0.25, guardZ[0]], [std.foldl(std.min, s.rearAxles, s.rearAxles[0]) - guardReach, s.r + guardReach * 0.414, guardZ[1]]),
    ], { guard: 'paint-charcoal', flap: 'rubber-black' }),
  ] else []) + (if conventional then [
    part('_bonnet', 'bonnet', 70, [
      prism('skin', 'paint', [[s.face, s.bonnet.back - 0.2], [s.bonnet.nose, s.bonnet.front - 0.2], [s.bonnet.nose, s.bonnet.front], [s.face, s.bonnet.back]], [-s.bonnet.z, s.bonnet.z]),
      prism('side', 'paint', [[s.face, s.floor], [s.bonnet.nose, s.floor], [s.bonnet.nose, s.bonnet.front], [s.face, s.bonnet.back]], [-s.bonnet.z, s.bonnet.z]),
    ], paint),
    local wingTop = s.archTop + 0.12;
    part('_wing', 'wing', 26, archPieces('arch', 'paint', s, wingTop, wingTop + 0.05, s.bonnet.z, s.side) + [
      box('well_wall', 'pan', [a - h, 2 * s.r - 0.12, s.bonnet.z], [a + h, wingTop, s.bonnet.z + 0.03125]),
      prism('fore', 'paint', [[a + h, wingTop - s.archChamfer], [s.bonnet.nose, wingTop - 0.26], [s.bonnet.nose, wingTop - 0.21], [a + h, wingTop + 0.05]], [s.bonnet.z, s.side]),
      prism('aft', 'paint', [[s.face, s.low + 0.1], [a - h, wingTop - s.archChamfer], [a - h, wingTop + 0.05], [s.face, s.floor]], [s.bonnet.z, s.side]),
    ], paint),
    part('_front_panel', 'front panel', 40, [
      box('surround', 'steel', [s.bonnet.nose, s.bumperTop - 0.04, -s.bonnet.z - 0.02], [s.bonnet.nose + 0.04, s.bonnet.front + 0.03, s.bonnet.z + 0.02]),
      box('core', 'trim', [s.bonnet.nose + 0.03, s.bumperTop + 0.02, -s.bonnet.z + 0.05], [s.bonnet.nose + 0.05, s.bonnet.front - 0.03, s.bonnet.z - 0.05]),
    ] + [
      box('bar_' + i, 'steel', [s.bonnet.nose + 0.05, s.bumperTop + 0.1 + i * (s.bonnet.front - s.bumperTop - 0.15) / 6, -s.bonnet.z + 0.05], [s.bonnet.nose + 0.06, s.bumperTop + 0.13 + i * (s.bonnet.front - s.bumperTop - 0.15) / 6, s.bonnet.z - 0.05])
      for i in std.range(0, 5)
    ], paint + { steel: 'steel-stainless' }),
    part('_front_bumper', 'front bumper', 50, [
      box('bar', 'bar', [s.bonnet.nose - 0.02, s.bumperLow, -s.side], [s.front, s.bumperTop, s.side]),
    ], { bar: s.bumperPaint }),
  ] else [
    part('_front_panel', 'front panel', s.frontPanelMass, [
      box('face', 'paint', [s.face - 0.05, s.bumperTop - 0.02, -s.side], [s.face, s.waist, s.side]),
    ] + (if s.grille then [
      box('grille', 'trim', [s.face, s.floor + 0.02, -s.side + 0.42], [s.face + 0.012, s.waist - 0.2, s.side - 0.42]),
    ] + [
      box('slat_' + i, 'paint', [s.face + 0.012, s.floor + 0.08 + i * 0.13, -s.side + 0.46], [s.face + 0.02, s.floor + 0.12 + i * 0.13, s.side - 0.46])
      for i in std.range(0, std.floor((s.waist - s.floor - 0.34) / 0.13))
    ] else []), paint),
    part('_front_bumper', 'front bumper', 40, [
      box('bar', 'bar', [s.face - 0.06, s.bumperLow, -s.side], [s.front, s.bumperTop, s.side]),
      box('step', 'trim', [s.front - 0.01, s.bumperLow + 0.3, -0.5], [s.front + 0.005, s.bumperLow + 0.36, 0.5]),
    ], { bar: s.bumperPaint, trim: 'plastic-black' }),
  ]) + (if s.crew != null then [
    door('_crew_door', 'crew door', 34, s.crew[0], s.crew[1], s.crew[1]),
  ] else []) + [
    door('_door', 'door', 42, s.doorRear, s.doorFront, s.doorFront - leanAt(s.windowTop)),
  ],
  local jamb(name, rear) = k.doorJamb(name, rear, [s.floor, s.windowTop], s.skin),
  local skirts_all = bothSides(skirts + [
    prism('a_pillar', 'paint', [[s.doorFront, s.waist], [s.face, s.waist], [roofFront, s.roof], [s.doorFront - s.lean, s.roof]], [s.glassIn, s.side]),
    box('corner', 'paint', [s.doorFront, s.floor, s.skin], [s.face - 0.05, s.waist, s.side]),
    box('cant_rail', 'paint', [s.cabBack, s.windowTop, s.glassIn - 0.04], [roofFront, s.roof + 0.01, s.side]),
  ] + (if s.crew == null then [
    box('b_pillar', 'paint', [s.cabBack, s.floor, s.skin], [s.doorRear, s.windowTop, s.side]),
    jamb('b_pillar_jamb', s.doorRear),
  ] else [
    box('centre_pillar', 'paint', [s.crew[1], s.floor, s.skin], [s.doorRear, s.windowTop, s.side]),
    jamb('centre_pillar_jamb', s.doorRear),
    box('crew_rear', 'paint', [s.cabBack, s.floor, s.skin], [s.crew[0], s.windowTop, s.side]),
    jamb('crew_rear_jamb', s.crew[0]),
  ])),
  // A door's doorway stops short of its pins by the door's depth at them, because the door's inner face swings forward
  // into the cutout as it opens, a grain more for the lattice its collision is baked on, and another for the door's own
  // convex collision piece, which stands off the drawn voxels by up to a grain into the cutout at the hinge end. Every
  // door has a jamb at its rear, the b-pillar's, the centre pillar's or the crew cab's rear one, which steps, so its
  // convex piece stands off the same way and the doorway starts a grain further on.
  local doorway(id, rear, front) = opening.doors(id, {
    x: [rear + k.grain, front - (s.side + 3 * k.grain - s.skin)],
    y: [s.floor, s.waist],
    inner: s.skin,
    outer: s.side,
  }, k.grain),
  local doorways = doorway('door', s.doorRear, s.doorFront)
    + (if s.crew != null then doorway('crew_door', s.crew[0], s.crew[1]) else []),
  pressings: opening.fit(rows, id + '_cab', doorways),
}.pressings;
local rows(id, title, s0) = k.unborrowed(id, spec(s0), pressings(id, title, s0));
local items(kit, id, name, s0) =
  local s = spec(s0);
  local parts = [
    ['_chassis', 'chassis', ['structure']],
    ['_cab', 'cab', ['structure', 'protection']],
    ['_windscreen', 'windscreen', ['glazing']],
    ['_dashboard', 'dashboard', ['structure']],
    ['_rear_underrun', 'rear underrun bar', ['protection']],
    ['_door', 'door', ['entry', 'glazing', 'protection']],
    ['_front_panel', 'front panel', ['protection']],
    ['_front_bumper', 'front bumper', ['protection']],
  ] + (if s.guard then [['_mudguard', 'mudguard', ['protection']]] else [])
    + (if s.bonnet != null then [['_bonnet', 'bonnet', ['protection']], ['_wing', 'wing', ['protection']]] else [])
    + (if s.crew != null then [['_crew_door', 'crew door', ['entry', 'glazing', 'protection']]] else []);
  [kit.part(id + p[0], name + ' ' + p[1], kit.pileSize, p[2]) for p in parts if !k.borrows(s, p[0])];
local laid(kit, id, s0) = local s = spec(s0); local fitting = kit.fitting; local pair = kit.pair; local on = kit.on; local origin = kit.origin;
  local part(suffix) = k.partId(id, s, suffix);
  local wheels(site, at, supportedBy, braked=true) = wheelKit.pair(kit, site, s.wheel, at, if braked then s.wheelBrakes else null, supportedBy);
  local axle(part) = wheelKit.axle(part, s.wheelBrakes);
  local rearN = std.length(s.rearAxles);
  local shaftFrom = s.gearboxX - s.gearboxLength / 2;
  local shaftTo = s.rearAxles[0];
  local shaftCount = std.ceil((shaftFrom - shaftTo) / 2.6);
  local shaftStep = (shaftFrom - shaftTo) / shaftCount;
  [
    fitting('chassis', part('_chassis'), origin),
    fitting('front_axle', axle(s.frontAxlePart), [s.frontAxle, s.frontAxleY, 0], ['chassis']),
    fitting('cab', part('_cab'), origin, ['chassis']),
    fitting('windscreen', part('_windscreen'), origin, ['cab']),
    fitting('dashboard', part('_dashboard'), origin, ['cab']),
    fitting('front_panel', part('_front_panel'), origin, if s.bonnet != null then ['chassis'] else ['cab']),
    fitting('front_bumper', part('_front_bumper'), origin, ['chassis']),
    fitting('rear_underrun', part('_rear_underrun'), origin, ['chassis']),
    fitting('engine', s.engine, [s.engineX, s.engineY, 0], ['chassis']),
    fitting('gearbox', s.gearbox, [s.gearboxX, s.gearboxY, 0], ['engine']),
  ] + cooling.sites(s.radiator, [s.radiatorX, s.radiatorY, 0], s.detail, kit=kit, supportedBy=['chassis'])
  + fuelTank.sites('fuel_tank_truck', [s.tankX, s.tankY, s.side - 0.34], s.detail, kit=kit, supportedBy=['chassis']) + [
    fitting('exhaust', 'exhaust_long', [s.exhaustX, s.exhaustY, s.exhaustZ], ['engine', 'chassis']),
    // The driver sits on the far side, away from the kerb, as on the buses.
    fitting('steering_wheel', 'steering_wheel', [s.face - s.dashDepth - 0.03, s.seatY + 0.72, -0.58], ['dashboard']),
    fitting('gear_lever', 'gear_lever', [s.seatX + 0.3, s.floor + 0.42, 0], ['cab']),
    fitting('marker_lamp_mid', 'marker_lamp', [s.face - s.lean - 0.12, s.roof + 0.11, 0], ['cab']),
  ] + [
    fitting('rear_axle_' + i, axle(s.rearAxlePart), [s.rearAxles[i], s.rearAxleY, 0], ['chassis'])
    for i in std.range(0, rearN - 1)
  ] + [
    fitting('prop_shaft_' + i, 'prop_shaft_long', [shaftFrom - shaftStep * (i + 0.5), s.propShaftY, 0], ['chassis'])
    for i in std.range(0, shaftCount - 1)
  ] + (if rearN > 1 then [
    fitting('inter_axle_shaft', 'prop_shaft_short', [(s.rearAxles[0] + s.rearAxles[1]) / 2, s.r + 0.1, 0], ['rear_axle_0', 'rear_axle_1']),
  ] else []) + std.flattenArrays([
    // The outer wheel of a twin shares its inner wheel's brake.
    wheels('rear_wheel_' + i, [s.rearAxles[i], s.r, s.rearZ], on(['rear_axle_' + i]), braked=!s.twinRear)
    + (if s.twinRear then wheels('rear_inner_wheel_' + i, [s.rearAxles[i], s.r, s.rearInnerZ], on(['rear_axle_' + i])) else [])
    for i in std.range(0, rearN - 1)
  ]) + wheels('front_wheel', [s.frontAxle, s.r, s.frontZ], on(['front_axle']))
  + (if s.raisedSeat then pair('seat_riser', 'seat_riser', [s.seatX, s.floor, 0.58], on(['cab'])) + pair('seat', 'front_seat', [s.seatX, s.seatY, 0.58], on([], ['seat_riser']))
     else pair('seat', 'front_seat', [s.seatX, s.seatY, 0.58], on(['cab'])))
  + (if s.binnacle then [fitting('instrument_binnacle', 'instrument_binnacle', [s.face - s.dashDepth + 0.18, s.waist - 0.04, -0.58], ['dashboard'])] else [])
  + pair('door', part('_door'), origin, on(['cab']))
  + pair('mirror', 'door_mirror_large', [s.face - 0.1, s.waist, s.side], on(['cab']))
  + pair('tail_lamp', 'tail_lamp_small', [s.rear - 0.01, s.railBottom - 0.12, std.get(s, 'tailLampZ', s.side - 0.28)], on(['rear_underrun']))
  + kit.headlamps(s.lampX, s.lampY, s.lampZ, ['front_bumper'])
  + pair('marker_lamp', 'marker_lamp', [s.face - s.lean - 0.12, s.roof + 0.11, s.markerZ], on(['cab']))
  + kit.batteryBay('truck_battery_tray', [s.batteryX, s.tankY, -s.batteryZ], ['chassis'])
  + (if s.guard then pair('mudguard', part('_mudguard'), origin, on(['chassis'])) else [])
  + (if s.bonnet != null then [fitting('bonnet', part('_bonnet'), origin, ['chassis'])] + pair('wing', part('_wing'), origin, on(['chassis'])) else [])
  + (if s.crew != null then pair('crew_door', part('_crew_door'), origin, on(['cab'])) else []);
local fittings(kit, id, s0) = k.painted(id, spec(s0), pressings(id, '', s0), laid(kit, id, s0));
// The sites of `fittings`, with each opening the rows frame cut in the cab bound to the door that shuts it: a game's kit
// places no opening, so this is the one place the bindings are given.
local sites(id, s0) =
  local doors = ['door'] + (if spec(s0).crew != null then ['crew_door'] else []);
  site.adjust(fittings(site.kit, id, s0), { cab: { openings: site.doors(doors) } });
// A strip along both cab sides from `y[0]` to `y[1]`, standing a grain proud of the skin and so no further out than the
// door pins. The cab's part holds its lengths between the doors; each door's length is a part of its own that rides
// that door, so the strip opens with it, standing off the skirt below the door that it swings out across.
// `stripeSites` places them.
local stripeDoors(s) = [['_door_stripe', 'door stripe', 'door', [s.doorRear, s.doorFront]]]
  + (if s.crew != null then [['_crew_door_stripe', 'crew door stripe', 'crew_door', s.crew]] else []);
local stripe(id, title, s0, slot, y, massKg, finish) =
  local s = spec(s0);
  local doors = stripeDoors(s);
  local edges = [s.cabBack] + std.sort(std.flattenArrays([d[3] for d in doors])) + [s.face];
  local fixed = [[edges[2 * i], edges[2 * i + 1]] for i in std.range(0, std.length(edges) / 2 - 1)];
  local length(x) = x[1] - x[0];
  local perMetre = massKg / (2 * (s.face - s.cabBack));
  local band(name, x, inner) = box(name, slot, [x[0], y[0], inner], [x[1], y[1], s.side + k.grain]);
  [
    k.compound(id + '_cab_stripe', 2 * perMetre * std.foldl(function(sum, x) sum + length(x), fixed, 0), bothSides([
      band('band_' + i, fixed[i], s.side)
      for i in std.range(0, std.length(fixed) - 1)
    ]), finish) + { title: title + ' cab stripe' },
  ] + [
    local x = [d[3][0] + k.doorTailGap(length(d[3]), k.grain), d[3][1] - k.swingGap];
    k.compound(id + d[0], perMetre * length(x), [band('band', x, s.side + k.swingGap)], finish) + { title: title + ' ' + d[1] }
    for d in doors
  ];
local stripeSites(site, id, s0) = [site.one('cab_stripe', id + '_cab_stripe')] + std.flattenArrays([
  site.pair(std.lstripChars(d[0], '_'), id + d[0], rides=d[2])
  for d in stripeDoors(spec(s0))
]);
// The sites of a truck that its cab and chassis do not lay, so its body can be laid behind another cab.
local bodySites(kit, sites, id, s0) =
  local own = std.set([site.id for site in fittings(kit, id, s0)]);
  [site for site in sites if !std.setMember(site.id, own)];
{
  spec: spec,
  springZ: springZ,
  crossmembers: crossmembers,
  crossmemberHalf: crossmemberHalf,
  spring: spring,
  archCorners: archCorners,
  rows: rows,
  items: items,
  fittings: fittings,
  sites: sites,
  bodySites: bodySites,
  doorTail(s0, rear, front): doorTail(spec(s0), rear, front),
  stripe: stripe,
  stripeSites: stripeSites,
}
