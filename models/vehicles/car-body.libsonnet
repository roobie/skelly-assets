// Welded-shell car panels from one measurement spec, so a new car body differs by its measures and each part
// stays pressed for its body and fitted at the vehicle origin. `s.boot` gives a fixed rear screen and a boot lid
// in place of a tailgate; `s.twoDoor` drops the rear doors, so a long front door and a fixed quarter light stand
// ahead of a solid rear quarter. `s.rearDoorFront` stops the rear door short of the B-pillar, for a stretch section
// its own vehicle presses between them. `s.slidingRearDoor` marks a rear door that slides on a track rather than swinging,
// so it carries no hinge pins and does not move yet (sliding it is backlog work). `s.sideGlass` tints all but the windscreen. `s.open` leaves a windscreen and its header over a waist-high body, side glass wound down, for a hood its own vehicle presses. `s.cab` ends the body at a back wall at `s.tailWaist`, for a load bed that its
// own vehicle presses behind it. `s.lift` raises everything the measures do not name, for a tall body.
local k = import 'kit.libsonnet';
local box = k.box;
local prism = k.prism;
local bothSides = k.bothSides;
local carShape = import 'car-shape.libsonnet';
local opening = import 'opening.libsonnet';
local filler = import 'filler.libsonnet';
local site = import 'site.libsonnet';
// How far each opening panel opens, in degrees: the design stops a vehicle's swing is checked against. A split
// tailgate's lower half drops until it lies flat.
local opens = { door: 65, bonnet: 55, bootLid: 75, tailgate: 85, lowerTailgate: 90 };
// The faces inside a body that its own vehicle fits seats and stowage against: the wheel well's inner side, where the
// floors stop over each arch and its liner's wall stands; the inner face of the load bay's side trim, which the boot lid
// closes between; the floor behind the seats, which `s.bootFloor` raises over an engine under it; and the headliner's
// face, which a car hangs its visors and mirror from.
local inside(s) = {
  headliner: s.roof - 0.02,
  well: s.skin - 0.26,
  loadSide: s.glassIn - 0.04,
  bootFloor: std.get(s, 'bootFloor', 0.48 + std.get(s, 'lift', 0)),
};
// The near leg that carries the body's front, from the bulkhead to the nose beside the engine. A body on a ladder chassis
// (`s.ladderChassis`) draws none, since its chassis's front rails stand there instead.
local chassisLeg(s) = box('chassis_leg', 'pan', [s.aPost, s.floor, std.get(s, 'railHalf', 0.55)], [carShape(s).nose, 0.42 + std.get(s, 'lift', 0), std.get(s, 'legOuter', 0.62)]);
// The side doors a car's shell frames a doorway for. A two-door has no rear one, and a sliding rear door does not move yet, so
// no closure shuts its opening.
local doorIds(s) = ['front_door'] + (if std.get(s, 'twoDoor', false) || std.get(s, 'slidingRearDoor', false) then [] else ['rear_door']);
local pressings(id, title, s) = {
  // `s.filler` is the fuel flap on the shell's flank: its centre `at` as [x, y], its `side` (1 near, -1 far), and for a
  // cap in another finish than the paint and trim, the `face` and `rim` slots and their `finish`.
  local caps = if std.get(s, 'filler') != null then [
    local f = { face: 'paint', rim: 'trim', finish: {} } + s.filler;
    filler.disc('filler', [f.at[0], f.at[1], f.side * s.side], [0, 0, f.side], 3 * k.grain, f.face, f.rim) + { finish: f.finish },
  ] else [],
  // A compound row of this car, titled with the car's title and the part's `label`. `s.partMaterials` weighs the parts
  // it names by suffix from their own pieces in place of `massKg`, each its `slots` and `pieces` materials
  // (`kit.libsonnet`, `weigh`). `s.partPieces` adds, to the parts it names by suffix, the pieces a function of what the
  // part draws gives, for what a car fits inside a shared panel, such as a door's hardware. They come first: a voxel two
  // pieces fill takes the later piece's slot, so a fitting that shares a voxel layer with the panel it hides in, as a
  // roof bow does with a roof only two voxels thick, would otherwise show through the panel's face.
  local part(suffix, label, massKg, drawn, finish, anchors={}, motion=null) =
    local pieces = std.get(std.get(s, 'partPieces', {}), suffix, function(drawn) [])(drawn) + drawn;
    local materials = std.get(std.get(s, 'partMaterials', {}), suffix);
    local massOf = if materials == null then massKg else k.weigh(pieces, materials.slots, std.get(materials, 'pieces', {}));
    local own = if suffix == '_shell' then caps else [];
    k.compound(id + suffix, filler.mass(massOf, own), pieces + std.flattenArrays([cap.pieces for cap in own]),
               std.foldl(function(slots, cap) slots + cap.finish, own, finish), anchors, motion) + { title: title + ' ' + label },
  local shape = carShape(s),
  local lean = shape.tumble,
  local grain = shape.grain,
  local continuousCabin = shape.continuousCabin,
  // A 2 mm glazing clearance, so no pane end face lies in the same plane as a frame face and the smooth copy does not
  // z-fight there. It is far below the grain, yet it still moves a few voxel cells where a boundary sat on a cell
  // centre: glass cells at the quarter light and the windscreen foot, and a few door cells. On the city car, where it
  // was measured, none of them opened a hole; that is a result there, not a guarantee. Where the panes lean or rake
  // past cell centres, as a car whose glasshouse stands on voxel lines has them, the gap opens a hole in the voxel copy
  // wherever a centre falls in it, so such a car closes it with `s.glazingEdgeGap`.
  local glazingEdgeGap = std.get(s, 'glazingEdgeGap', if continuousCabin then 0.002 else 0),
  local glazedTop = s.roof - glazingEdgeGap,
  local glazedRise = (glazedTop - s.waist) / (s.roof - s.waist),
  // These glazing quadrilaterals have a horizontal foot at the waist panel's top. Trim that contact too, sliding each
  // foot corner up its own sloped edge so moving the foot does not change the pane's rake. The foot is found, not
  // assumed, so the corners may come in any order.
  local clearWaist(profile) = if glazingEdgeGap == 0 then profile else
    local n = std.length(profile);
    local footY = std.foldl(std.min, [p[1] for p in profile], profile[0][1]);
    local onFoot(i) = profile[i % n][1] == footY;
    assert n == 4 && std.length([i for i in std.range(0, n - 1) if onFoot(i) && onFoot(i + 1)]) == 1
           && std.length([i for i in std.range(0, n - 1) if onFoot(i)]) == 2 :
           'a pane cleared off the waist must be a quadrilateral with one horizontal foot edge';
    local lift(a, b) = [a[0] + (b[0] - a[0]) * glazingEdgeGap / (b[1] - a[1]), a[1] + glazingEdgeGap];
    local edgeTop(i) = profile[if onFoot(i + 1) then (i + n - 1) % n else (i + 1) % n];
    [if onFoot(i) then lift(profile[i], edgeTop(i)) else profile[i] for i in std.range(0, n - 1)],
  local roofHalf = s.glassOut - 0.09 - lean,
  local hood = shape.hood,
  local nose = shape.nose,
  local bonnetThick = shape.bonnetThick,
  // One whole grain under the bonnet top: voxelised level with it, the two tops fight along the nose.
  local noseShut = (std.round(hood(nose) / grain) - 1) * grain,
  local roofRear = s.tailWaist + s.dLean,
  local roofFront = s.aPost - s.aLean,
  local roofThick = 0.04,
  local open = std.get(s, 'open', false),
  local windowTop = if open then s.waist + 0.06 else s.roof - 0.03,
  // `s.aPillarBack` sets where the A-pillar's trailing edge stands at the waist, for a car whose pillar is slimmer than
  // the body's.
  local pillarBack = std.get(s, 'aPillarBack', if open then s.cowl - 0.04 else s.cowl - 0.14),
  local roofBack = if open then pillarBack - s.aLean else roofRear,
  local twoDoor = std.get(s, 'twoDoor', false),
  local boot = std.get(s, 'boot', false),
  local cab = std.get(s, 'cab', false),
  local slidingRearDoor = std.get(s, 'slidingRearDoor', false),
  local lift = std.get(s, 'lift', 0),
  local grille = std.get(s, 'grilleHalf', 0.42),
  // `s.blankNose` closes the grille in body paint for a car with no radiator to feed; `s.grilleShut` closes that fraction
  // of it from the top. `s.noseAccent` runs a coloured strip along where the closure meets the opening.
  local blankNose = std.get(s, 'blankNose', false),
  local accent = std.get(s, 'noseAccent', null),
  local grilleLow = std.get(s, 'grilleLow', 0.58 + lift),
  local grilleTop = noseShut,
  local grilleSplit = if blankNose then (grilleLow + grilleTop) / 2 else grilleTop - std.get(s, 'grilleShut', 0) * (grilleTop - grilleLow),
  local slam = std.get(s, 'slamHalf', 0.6),
  local slamTop = std.get(s, 'slamTop', 0.8 + lift),
  local rail = std.get(s, 'railHalf', 0.55),
  local bumperLow = std.get(s, 'bumperLow', 0.3) + lift,
  local bumperTop = std.get(s, 'bumperTop', 0.55) + lift,
  local tailTop = if boot then s.deck else s.waist,
  // A bumper in its own colour or in chrome takes its own slot, so a repaint of the body leaves it as authored.
  local bumperSlot = if std.objectHas(s, 'bumperPaint') then 'bumper' else 'paint',
  local barHalf = std.get(s, 'barHalf', s.side - 0.03),
  local doorPaint = std.get(s, 'doorPaint', s.paint),
  local stripe = std.get(s, 'stripe', null),
  local roofPaint = std.get(s, 'roofPaint', null),
  local rearDoorFront = std.get(s, 'rearDoorFront', s.bRear),
  local stripes(top, from, to) = if stripe == null then [] else [
    box('stripe_' + from, 'stripe', [from, top, 0.09], [to, top + 0.012, 0.27]),
    box('stripe_' + from + '_far', 'stripe', [from, top, -0.27], [to, top + 0.012, -0.09]),
  ],
  local sideGlass = std.get(s, 'sideGlass', 'glass-clear'),
  local paint = { paint: s.paint, trim: 'plastic-black', glass: sideGlass },
  local bumperFinish = paint + (if bumperSlot == 'bumper' then { bumper: s.bumperPaint } else {}),
  local doorFinish = paint + { paint: doorPaint },
  local rearPanelTop = s.rearSill,
  local floorBack = if boot then s.rear + 0.1 else s.tailWaist,
  local loadSide = inside(s).loadSide,
  local bootFloor = inside(s).bootFloor,
  // `s.loadDeck` raises the load space's floor behind the seats, from the back of the body to its `front`, to its `top`:
  // where a tailgate drops open level with it, the floor is at the tailgate's sill rather than under it.
  local loadDeck = std.get(s, 'loadDeck', null),
  // `s.engineBayBack` opens the floor behind the seats from its front back to there, over a mid-mounted engine and its
  // gearbox, which stand taller than the space under a floor.
  local bootFloorFront = std.get(s, 'engineBayBack', s.rearFloorFront),
  // `s.towerFront` stops the strut towers short of a nose too short for them.
  local towerFront = std.get(s, 'towerFront', s.frontAxle + 0.45),
  // The floors stop at the well over each arch, so the wheel turns in an opening, not in them.
  local well = inside(s).well,
  local linerTop = s.archTop - shape.chamfer + 0.0625,
  // Closes the arch fore and aft, because a look down past the wheel otherwise leaves through the open underside of the
  // wing. `inner` is where the ends stop toward the middle.
  local archEnds(name, axle, inner=well) = [
    box(name + '_liner_fore', 'trim', [axle + s.arch, 0.2 + lift, inner], [axle + s.arch + 0.04, linerTop, s.skin]),
    box(name + '_liner_aft', 'trim', [axle - s.arch - 0.04, 0.2 + lift, inner], [axle - s.arch, linerTop, s.skin]),
  ],
  local archLiner(name, axle) = shape.liner(name + '_liner', 'trim', axle, 0.2 + lift, [well, s.skin], [well, well + 0.04]) + archEnds(name, axle),
  // `s.frontWell` steps the front liner's wall in where a steered wheel's tyre swings at full lock: its face stands at
  // `face` up to `top`, over the tyre, where a shelf carries it back out to the usual wall, clear of what stands beside
  // the arch higher up.
  local frontLiner =
    local step = std.get(s, 'frontWell', null);
    local x0 = s.frontAxle - s.arch;
    local x1 = s.frontAxle + s.arch;
    if step == null then archLiner('front', s.frontAxle) else
      shape.liner('front_liner', 'trim', s.frontAxle, 0.2 + lift, [well, s.skin], null) + archEnds('front', s.frontAxle, step.face) + [
        box('front_liner_wall_low', 'trim', [x0, 0.2 + lift, step.face - 0.04], [x1, step.top + 0.04, step.face]),
        box('front_liner_shelf', 'trim', [x0, step.top, step.face], [x1, step.top + 0.04, well]),
        box('front_liner_wall', 'trim', [x0, step.top, well], [x1, s.archTop + 0.0625, well + 0.04]),
      ],
  // Open under the tunnel (`car-shape.libsonnet`, `tunnel`), the floor pan and bulkhead stand either side of it. The pan
  // hangs down to the body's underbody line unless `s.floorPanFoot` stands it higher, over a frame drawn under it.
  local tunnel =
    local t = shape.tunnel;
    local inner = t.half - t.wall;
    local panFoot = std.get(s, 'floorPanFoot', 0.2 + lift);
    (if t.back > s.rearFloorFront then [
      box('floor_pan', 'pan', [s.rearFloorFront, panFoot, -s.skin], [t.back, s.floor, s.skin]),
      box('carpet', 'carpet', [s.rearFloorFront, s.floor, -s.skin + 0.04], [t.back, s.floor + 0.01, s.skin - 0.04]),
    ] else []) + [
      box('tunnel', 'carpet', [t.back, t.top - t.wall, -t.half], [s.cowl, t.top, t.half]),
      box('bulkhead_over_tunnel', 'paint', [s.cowl, t.top - t.wall, -t.half], [s.aPost, s.waist - 0.04, t.half]),
    ] + bothSides([
      box('floor_pan', 'pan', [t.back, panFoot, inner], [s.cowl, s.floor, s.skin]),
      box('carpet', 'carpet', [t.back, s.floor, t.half], [s.cowl, s.floor + 0.01, s.skin - 0.04]),
      box('tunnel_side', 'carpet', [t.back, s.floor, inner], [s.cowl, t.top - t.wall, t.half]),
      box('bulkhead', 'paint', [s.cowl, s.floor, t.half], [s.aPost, s.waist - 0.04, s.skin - 0.02]),
    ]),
  // A box of the body at the rear arch's side, from `from` to `to` along x, kept clear of the wheel: fore and aft of the
  // arch it stands whole, and over it only above the liner's crown.
  local aroundArch(id, slot, from, to, low, high, z) =
    local aft = s.rearAxle - s.arch;
    local fore = s.rearAxle + s.arch;
    local over = std.max(low, s.archTop + 0.0625);
    // An arch's edge can meet the box's end to within rounding, which would leave a sliver with no width.
    local beyond(a, b) = a - b > 1e-6;
    if !beyond(to, aft) || !beyond(fore, from) then [box(id, slot, [from, low, z[0]], [to, high, z[1]])]
    else (if beyond(aft, from) then [box(id + '_aft', slot, [from, low, z[0]], [aft, high, z[1]])] else [])
      + (if beyond(to, fore) then [box(id + '_fore', slot, [fore, low, z[0]], [to, high, z[1]])] else [])
      + (if high > over then [box(id + '_over', slot, [std.max(aft, from), over, z[0]], [std.min(fore, to), high, z[1]])] else []),
  // The floor behind the seats, whole between the wells and cut round the rear arch outside them.
  local rearFloor(low, high) =
    [box('rear_floor', 'pan', [floorBack, low, -well], [bootFloorFront, high, well])]
    + bothSides(aroundArch('rear_floor', 'pan', floorBack, bootFloorFront, low, high, [well, s.skin])),
  // The load deck stands on the rear floor between the load space's side trim, cut round the rear arch as the floor is.
  local deck = if loadDeck == null then [] else
    [box('load_deck', 'pan', [floorBack, bootFloor, -well], [loadDeck.front, loadDeck.top, well])]
    + bothSides(aroundArch('load_deck', 'pan', floorBack, loadDeck.front, bootFloor, loadDeck.top, [well, loadSide])),
  // Door and quarter glass stand two voxels thick: a thinner pane falls between cells where its bands step in. `s.paneZ`
  // sets its span at the waist instead, for a car that stands its glasshouse's faces on voxel lines.
  local paneZ = std.get(s, 'paneZ', [s.skin + 0.01 - 2 * grain, s.skin + 0.01]),
  // A two-door's fixed glass from the C-pillar to the B-pillar. `s.slideFrame`, [from, to] along x, draws the frame of a
  // sliding pane across it, splitting the glass there.
  local quarterLight =
    local slide = std.get(s, 'slideFrame', null);
    local back = s.cWaist + glazingEdgeGap;
    local front = s.bRear - glazingEdgeGap;
    local backTop = s.cWaist + (windowTop - s.waist) * s.cLean / (s.roof - s.waist) + glazingEdgeGap;
    local pane(id, from, fromTop, to) = shape.side(id, 'glass', clearWaist([[from, s.waist], [to, s.waist], [to, windowTop], [fromTop, windowTop]]), paneZ);
    if slide == null then pane('quarter_light', back, backTop, front)
    else pane('quarter_light_aft', back, backTop, slide[0])
      + shape.side('slide_frame', 'trim', [[slide[0], s.waist], [slide[1], s.waist], [slide[1], windowTop], [slide[0], windowTop]], paneZ)
      + pane('quarter_light', slide[1], slide[1], front),
  // The pillar behind the side glass. Without `s.cWidth` it runs back to the D-pillar, with no glass between them.
  // `s.cVent`, an [x, y] span, sets an air vent on it a voxel proud.
  local cPillar =
    local width = std.get(s, 'cWidth', null);
    local glassBack = if width == null then s.tailWaist + 0.08 else s.cWaist - width;
    local glassBackTop = if width == null then s.tailWaist + 0.08 + s.dLean else s.cWaist - width + s.cLean;
    local vent = std.get(s, 'cVent', null);
    shape.side('c_pillar', 'paint', [[glassBack, s.waist], [s.cWaist, s.waist], [s.cWaist + s.cLean, s.roof], [glassBackTop, s.roof]], [s.glassIn, s.glassOut])
    + (if glassBack > s.tailWaist + 0.08 then
      shape.side('rear_quarter_glass', 'glass', [[s.tailWaist + 0.08, s.waist], [glassBack, s.waist], [glassBackTop, s.roof], [s.tailWaist + 0.08 + s.dLean, s.roof]], [s.glassOut - 2 * grain, s.glassOut])
    else [])
    + (if vent == null then [] else
      shape.side('c_vent', 'trim', [[vent.x[0], vent.y[0]], [vent.x[1], vent.y[0]], [vent.x[1], vent.y[1]], [vent.x[0], vent.y[1]]], [s.glassOut, s.glassOut + grain])),
  // The rear arch's forward corner rides on the rear door wherever the door reaches over the arch.
  local hasDoorCorner = !twoDoor && s.rearDoor < s.rearDoorArch,
  local doorPins(front) = k.hingePins('hinge', 'y', [front, s.floor + 0.2 * (s.waist - s.floor), s.side], [front, s.floor + 0.8 * (s.waist - s.floor), s.side]),
  // The B-pillar's head between the side glass, across the car at the waist; `s.bHeadZ` sets it as `s.paneZ` does the
  // glass.
  local bHeadZ = std.get(s, 'bHeadZ', [s.skin - 0.02, s.glassOut + 0.02]),
  local bHeadOut = bHeadZ[1],
  // A door handle stands on the side where it is, set in or not.
  local handleFace = shape.sideAt(s.waist - 0.095),
  // A door's glass leans in with the tumble, inboard of its hinge pins, so opening first carries its trailing edge back
  // until it clears the outer face of the pillar behind it. The glass ends short of that pillar, `reach` behind the pins
  // with its outer face at `face`, by that travel. The pane's inner corner lies deepest, so it swings furthest back, and
  // the tumble sets both deepest at the top.
  local paneClear(reach, face) =
    local paneDepth = s.side - (paneZ[0] - lean);
    local faceDepth = s.side - (face - lean);
    std.max(0, reach - std.sqrt(std.max(0, reach * reach + faceDepth * faceDepth - paneDepth * paneDepth))),
  local frontGlassBack = s.bFront + paneClear(s.cowl - s.bFront, bHeadOut),
  // The C-pillar's leading edge at the top of the glass, where the rear door's glass is nearest its pins.
  local cPillarTop = s.cWaist + (windowTop - s.waist) * s.cLean / (s.roof - s.waist),
  local rearGlassClear = if slidingRearDoor then 0 else paneClear(rearDoorFront - cPillarTop, s.glassOut),
  local rows = [
    part('_shell', 'shell', s.shellMass, tunnel + (if cab then [] else rearFloor(bootFloor - 0.1, bootFloor) + deck) + [
      box('slam_panel', 'paint', [nose - 0.05, 0.35 + lift, -slam], [nose, slamTop, slam]),
    ] + (if noseShut > slamTop then [
      box('slam_header', 'paint', [nose - 0.05, slamTop, -s.skin], [nose, noseShut, s.skin]),
    ] else []) + (if slam < s.skin then bothSides([
      // The wing nose is only a skin, so without this return the slot beside the slam panel shows daylight.
      box('nose_return', 'paint', [nose - 0.05, 0.35 + lift, slam], [nose, noseShut, s.skin]),
    ]) else []) + (if cab then [
      box('back_wall', 'paint', [s.tailWaist, s.floor - 0.1, -s.skin], [s.tailWaist + 0.05, s.waist, s.skin]),
    ] + shape.across('back_header', 'paint', [[s.tailWaist, s.roof - 0.1], [s.tailWaist + 0.05, s.roof - 0.1], [s.tailWaist + 0.05, s.roof], [s.tailWaist, s.roof]], s.skin) + shape.across('back_glass', 'glass', [[s.tailWaist + 0.01, s.waist], [s.tailWaist + 0.04, s.waist], [s.tailWaist + 0.04, s.roof - 0.1], [s.tailWaist + 0.01, s.roof - 0.1]], s.glassIn + 0.01) + [
    ] else [
      box('rear_panel', 'paint', [if boot then s.rear + 0.03 else s.rear + 0.02, 0.45 + lift, -s.skin], [floorBack, if boot then 0.62 + lift else rearPanelTop, s.skin]),
    ]) + [
      box('roof', if roofPaint == null then 'paint' else 'roof_paint', [roofBack, s.roof, -roofHalf], [roofFront, s.roof + roofThick, roofHalf]),
    ] + (if open then [] else [
      box('headliner', 'headliner', [roofRear + 0.1, inside(s).headliner, -roofHalf + 0.02], [roofFront - 0.1, s.roof, roofHalf - 0.02]),
    ]) + stripes(s.roof + 0.03, roofBack, roofFront) + (if boot && !open then
      shape.across('rear_screen', 'glass', [[roofRear + grain + 0.08, s.roof], [roofRear + grain, s.roof], [s.deckFront + grain, s.waist], [s.deckFront + grain + 0.08, s.waist]], s.glassIn)
    else []) + bothSides(shape.stepped([
      box('sill', 'paint', [s.rearDoorArch, s.sill, s.skin - 0.02], [s.aPost, s.floor, s.side]),
    ] + (if std.get(s, 'ladderChassis', false) then [] else [chassisLeg(s)]) + [
      box('strut_tower', 'paint', [s.aPost + 0.05, 0.42 + lift, rail], [towerFront, std.get(s, 'towerTop', s.waist - 0.12), std.get(s, 'towerOuter', 0.6)]),
      box('a_post', 'paint', [s.cowl, s.floor, s.skin - 0.02], [s.aPost, s.waist, s.side]),
      box('b_pillar', 'paint', [s.bRear, s.floor, s.skin - 0.02], [s.bFront, s.waist, s.glassOut + 0.02]),
    ] + shape.side('a_pillar', 'paint', [[pillarBack, s.waist], [s.aPost, s.waist], [s.aPost - s.aLean, s.roof], [pillarBack - s.aLean, s.roof]], [s.glassIn - 0.02, s.glassOut])
    + shape.side('b_pillar_head', 'paint', [[s.bRear, s.waist], [s.bFront, s.waist], [s.bFront, if open then windowTop else s.roof - 0.02], [s.bRear, if open then windowTop else s.roof - 0.02]], bHeadZ)
    + (if open then [] else [
      box('cant_rail', 'paint', [roofRear, s.roof - 0.04, roofHalf - 0.01], [roofFront, s.roof + 0.02, s.glassOut - lean]),
    ]) + (if cab then [
      box('cab_corner', 'paint', [s.tailWaist, s.floor - 0.1, s.skin - 0.02], [s.rearDoorArch, s.waist, s.side]),
    ] + shape.side('c_pillar', 'paint', [[s.tailWaist, s.waist], [s.cWaist, s.waist], [s.cWaist + s.cLean, s.roof], [s.tailWaist, s.roof]], [s.glassIn, s.glassOut]) else (if s.rearAxle - s.arch > s.rear + 0.1 then [
      // A rear arch that reaches the tail's corner leaves no quarter panel behind it.
      box('quarter_rear', 'paint', [s.rear + 0.1, std.min(s.floor, bumperLow - 0.06), s.skin], [s.rearAxle - s.arch, tailTop, s.side]),
    ] else []) + [
      // The lamp's corner, closed round the lens, so the tail reads square from the side and from above.
      box('tail_over', 'paint', [s.rear + 0.04, s.lampTop, s.hatchSide], [if boot then s.rear + 0.1 else std.max(s.rear + 0.1, std.min(s.tailWaist, s.rear + 0.2)), if boot then s.deck - 0.03 else tailTop, s.side]),
    ] + (if boot then [
      box('tail_over_edge', 'paint', [s.rear + 0.04, s.deck - 0.03, loadSide], [s.rear + 0.1, s.deck, s.side]),
    ] else []) + [
      box('tail_out', 'paint', [s.rear + 0.04, 0.62 + lift, s.skin + 0.04], [s.rear + 0.1, s.lampTop, s.side]),
      box('tail_under', 'paint', [s.rear + 0.04, bumperTop, s.hatchSide], [s.rear + 0.1, 0.62 + lift, s.side]),
      box('quarter_arch', 'paint', [s.rearAxle - s.arch, s.archTop, s.skin], [s.rearDoor, s.waist, s.side]),
    ] + shape.aftCorner('quarter_corner_aft', 'paint', s.rearAxle, [s.skin, s.side])
    + aroundArch('boot_side', 'trim', floorBack, s.rearFloorFront, bootFloor, s.waist, [loadSide, s.skin])) + (if !cab && !hasDoorCorner then
      shape.foreCorner('quarter_corner_fore', 'paint', s.rearAxle, [s.skin, s.side])
    else []) + (if std.get(s, 'archLiner', false) then frontLiner + (if cab then [] else archLiner('rear', s.rearAxle)) else []) + (if twoDoor then [
      box('quarter_door', 'paint', [s.rearDoorArch, s.floor, s.skin], [s.bRear, s.waist, s.side]),
    ] + quarterLight else []) + (if cab then [] else if boot then (if open then [] else
      shape.side('c_pillar', 'paint', [[s.deckFront, s.waist], [s.cWaist, s.waist], [s.cWaist + s.cLean, s.roof], [roofRear, s.roof]], [s.glassIn, s.glassOut])
    ) + [
      box('deck_side', 'paint', [s.rear + 0.1, s.deck - 0.08, loadSide], [s.deckFront, s.deck, s.side]),
    ] else
      cPillar
      + shape.side('d_pillar', 'paint', [[s.tailWaist, s.waist], [s.tailWaist + 0.08, s.waist], [s.tailWaist + 0.08 + s.dLean, s.roof], [s.tailWaist + s.dLean, s.roof]], [s.hatchSide, s.glassOut])
    ))), { pan: 'paint-charcoal', paint: s.paint, carpet: 'plastic-black', headliner: 'cloth-rag', trim: 'plastic-black', glass: sideGlass } + (if stripe == null then {} else { stripe: stripe }) + (if roofPaint == null then {} else { roof_paint: roofPaint })),
    // Side doors hinge on pins at the outer corner of their leading edge, with the handle near the trailing one.
    local door(suffix, label, massKg, lower, glass, paneProfile=null) = part(suffix, label, massKg, shape.stepped(lower) + [
      box('trim', 'trim', [glass[0][0] + 0.02, s.floor + 0.02, s.skin - 0.03], [glass[1][0] - 0.02, s.waist - 0.02, s.skin]),
    ] + shape.side('glass', 'glass', clearWaist(if paneProfile == null then glass else paneProfile), paneZ) + [
      box('handle', 'trim', [glass[0][0] + 0.08, s.waist - 0.11, handleFace - 0.01], [glass[0][0] + 0.2, s.waist - 0.08, handleFace + 0.002]),
    ] + doorPins(glass[1][0]), doorFinish, motion=k.motion.hinge(doorPins(glass[1][0]), 'near', opens.door));
    door('_front_door', 'front door', if twoDoor then 34 else 25, [
      box('skin', 'paint', [s.bFront, s.floor, s.skin], [s.cowl, s.waist, s.side]),
    ], [[frontGlassBack, s.waist], [s.cowl, s.waist], [s.cowl - (windowTop - s.waist) * s.aLean / (s.roof - s.waist), windowTop], [frontGlassBack, windowTop]],
    // The opening ends at the A-pillar's trailing edge, not at the cowl/hinge line. Keep the latter for trim and pins.
    paneProfile=if !continuousCabin then null else [
      [frontGlassBack, s.waist], [pillarBack - glazingEdgeGap, s.waist],
      [pillarBack - (windowTop - s.waist) * s.aLean / (s.roof - s.waist) - glazingEdgeGap, windowTop], [frontGlassBack, windowTop],
    ]),
    part('_windscreen', 'windscreen', 12, [
    ] + shape.across('glass', 'glass', [[s.cowl, s.waist], [s.cowl + 0.08, s.waist], [s.cowl + 0.08 - glazedRise * s.aLean, glazedTop], [s.cowl - glazedRise * s.aLean, glazedTop]], s.glassIn - 0.02 - glazingEdgeGap), { glass: 'glass-clear' }),
    // The bonnet hinges on its top rear edge, inboard of the wings: every other point of it then swings forward of the
    // cowl and A-posts as it lifts.
    local bonnetPins = k.hingePins('hinge', 'z', [s.aPost, hood(s.aPost), 0.7 * s.glassIn], [s.aPost, hood(s.aPost), -0.7 * s.glassIn]);
    part('_bonnet', 'bonnet', 13, [
      prism('skin', 'paint', [[s.aPost, hood(s.aPost) - bonnetThick], [nose, hood(nose) - bonnetThick], [nose, hood(nose)], [s.aPost, hood(s.aPost)]], [-s.skin, s.skin]),
    ] + bonnetPins + (if std.get(s, 'scoop', false) then [
      prism('scoop', 'paint', [[s.frontAxle - 0.45, hood(s.frontAxle - 0.45)], [s.frontAxle + 0.1, hood(s.frontAxle + 0.1)], [s.frontAxle + 0.1, hood(s.frontAxle + 0.1) + 0.08], [s.frontAxle - 0.45, hood(s.frontAxle - 0.45) + 0.05]], [-0.3, 0.3]),
      box('scoop_mouth', 'trim', [s.frontAxle + 0.09, hood(s.frontAxle + 0.1) + 0.015, -0.24], [s.frontAxle + 0.115, hood(s.frontAxle + 0.1) + 0.07, 0.24]),
    ] else []) + (if stripe == null then [] else [
      prism('stripe', 'stripe', [[s.aPost, hood(s.aPost) - 0.005], [nose, hood(nose) - 0.005], [nose, hood(nose) + 0.012], [s.aPost, hood(s.aPost) + 0.012]], [0.09, 0.27]),
      prism('stripe_far', 'stripe', [[s.aPost, hood(s.aPost) - 0.005], [nose, hood(nose) - 0.005], [nose, hood(nose) + 0.012], [s.aPost, hood(s.aPost) + 0.012]], [-0.27, -0.09]),
    ]), { paint: s.paint } + (if std.get(s, 'scoop', false) then { trim: 'plastic-black' } else {}) + (if stripe == null then {} else { stripe: stripe }), motion=k.motion.hinge(bonnetPins, 'up', opens.bonnet)),
    part('_front_wing', 'front wing', 4, shape.stepped([
      box('rear', 'paint', [s.aPost, s.sill, s.skin], [s.frontAxle - s.arch, hood(s.frontAxle - s.arch), s.side]),
      prism('arch', 'paint', [[s.frontAxle - s.arch, s.archTop], [s.frontAxle + s.arch, s.archTop], [s.frontAxle + s.arch, hood(s.frontAxle + s.arch)], [s.frontAxle - s.arch, hood(s.frontAxle - s.arch)]], [s.skin, s.side]),
      prism('nose', 'paint', [[s.frontAxle + s.arch, 0.35 + lift], [nose, 0.35 + lift], [nose, hood(nose)], [s.frontAxle + s.arch, hood(s.frontAxle + s.arch)]], [s.skin, s.side]),
    ] + shape.aftCorner('corner_aft', 'paint', s.frontAxle, [s.skin, s.side])
    + shape.foreCorner('corner_fore', 'paint', s.frontAxle, [s.skin, s.side])), { paint: s.paint }),
    part('_front_bumper', 'front bumper', 7, [
      box('bar', bumperSlot, [nose - 0.05, bumperLow, -barHalf], [s.front, bumperTop, barHalf]),
    ] + (if blankNose then [
      box('closing', 'paint', [nose - 0.02, grilleLow, -grille], [nose + 0.03, grilleTop, grille]),
    ] else [
      box('grille', 'trim', [nose - 0.02, grilleLow, -grille], [nose + 0.03, grilleSplit, grille]),
    ]) + (if !blankNose && grilleSplit < grilleTop then [
      box('closing', 'paint', [nose - 0.02, grilleSplit, -grille], [nose + 0.03, grilleTop, grille]),
    ] else []) + (if accent == null then [] else [
      box('accent', 'accent', [nose + 0.03, grilleSplit - grain, -grille], [nose + 0.03 + grain, grilleSplit, grille]),
    ]) + (if bumperTop - bumperLow < 0.2 then [] else [
      box('intake', 'trim', [s.front, bumperLow + 0.04, -grille], [s.front + 0.01, bumperLow + 0.14, grille]),
    ]), bumperFinish + (if accent == null then {} else { accent: accent })),
  ] + (if cab then [] else [
    part('_rear_bumper', 'rear bumper', 6, [
      box('bar', bumperSlot, [s.rear - std.get(s, 'rearBarProud', 0), bumperLow, -barHalf], [s.rear + 0.13, bumperTop, barHalf]),
    ], bumperFinish),
    part('_tail_lamp', 'tail lamp', 1, [
      box('lens', 'lens', [s.rear + 0.04, 0.62 + lift, s.hatchSide], [s.rear + 0.11, s.lampTop, s.skin + 0.04]),
    ], { lens: 'plastic-red' }),
  ]) + [
    part('_dashboard', 'dashboard', 15, [
      box('lower', 'trim', [s.cowl - 0.15, shape.tunnel.top, -s.skin + 0.06], [s.cowl, s.waist - 0.17, s.skin - 0.06]),
      box('top', 'trim', [s.cowl - 0.32, s.waist - 0.17, -s.skin + 0.06], [s.cowl, s.waist - 0.05, s.skin - 0.06]),
      box('console', 'trim', [s.cowl - 0.6, shape.tunnel.top, -0.1], [s.cowl - 0.15, shape.tunnel.consoleTop, 0.1]),
      box('column', 'trim', [s.cowl - 0.37, s.waist - 0.23, -0.41], [s.cowl - 0.15, s.waist - 0.15, -0.33]),
    ], { trim: 'plastic-black' }),
  ] + (if twoDoor then [] else [
    part('_rear_door', 'rear door', 21, shape.stepped([
      box('skin', 'paint', [s.rearDoorArch, s.floor, s.skin], [rearDoorFront, s.waist, s.side]),
    ] + (if hasDoorCorner then [
      box('skin_arch', 'paint', [s.rearDoor, s.archTop, s.skin], [s.rearDoorArch, s.waist, s.side]),
    ] + shape.foreCorner('skin_corner', 'paint', s.rearAxle, [s.skin, s.side]) else [])) + [
      box('trim', 'trim', [if std.get(s, 'archLiner', false) then s.rearDoorArch + 0.02 else s.cWaist + 0.02, s.floor + 0.02, s.skin - 0.03], [rearDoorFront - 0.02, s.waist - 0.02, s.skin]),
    ] + shape.side('glass', 'glass', [[s.cWaist + rearGlassClear, s.waist], [rearDoorFront, s.waist], [rearDoorFront, windowTop], [cPillarTop + rearGlassClear, windowTop]], paneZ) + [
      box('handle', 'trim', [s.cWaist + 0.08, s.waist - 0.11, handleFace - 0.01], [s.cWaist + 0.2, s.waist - 0.08, handleFace + 0.002]),
    ] + (if slidingRearDoor then [] else doorPins(rearDoorFront)), doorFinish,
    motion=if slidingRearDoor then null else k.motion.hinge(doorPins(rearDoorFront), 'near', opens.door)),
  ]) + (if cab then [] else if boot then [
    // The lid hinges on its top front edge, inboard of the gutters: every other point of it then rises behind the rear
    // screen and inside the load bay's sides.
    local lidTop = s.deck + 0.02;
    local bootLidPins = k.hingePins('hinge', 'z', [s.deckFront, lidTop, 0.7 * loadSide], [s.deckFront, lidTop, -0.7 * loadSide]);
    part('_boot_lid', 'boot lid', 12, [
      box('skin', 'paint', [s.rear + 0.04, s.deck - 0.02, -loadSide], [s.deckFront, lidTop, loadSide]),
      box('tail', 'paint', [s.rear + 0.02, 0.62 + lift, -s.hatchSide], [s.rear + 0.06, s.deck - 0.02, s.hatchSide]),
    ] + bootLidPins + (if stripe == null then [] else stripes(s.deck + 0.01, s.rear + 0.04, s.deckFront)), paint + (if stripe == null then {} else { stripe: stripe }), motion=k.motion.hinge(bootLidPins, 'up', opens.bootLid)),
  ] else [
    // The whole rear opening, glass and all, lifts as one about pins on the roof's top rear edge: every point of the
    // gate lies below and behind them, so it swings clear of the roof.
    local tailgatePins = k.hingePins('hinge', 'z', [roofRear, s.roof + roofThick, 0.7 * s.hatchSide], [roofRear, s.roof + roofThick, -0.7 * s.hatchSide]);
    part('_tailgate', 'tailgate', 18, [
      box('skin', 'paint', [s.rear + 0.05, 0.62 + lift, -s.hatchSide], [s.tailWaist, s.waist, s.hatchSide]),
      box('handle', 'trim', [s.rear + 0.04, s.rearSill + 0.13, -0.12], [s.rear + 0.05, s.rearSill + 0.18, 0.12]),
    ] + shape.across('glass', 'glass', clearWaist([[s.tailWaist - 0.01, s.waist], [s.tailWaist + 0.03, s.waist], [s.tailWaist + 0.03 + glazedRise * s.dLean, glazedTop], [s.tailWaist - 0.01 + glazedRise * s.dLean, glazedTop]]), s.hatchSide - 0.02) + tailgatePins, paint, motion=k.motion.hinge(tailgatePins, 'rear', opens.tailgate)),
  ]),
  // A door's doorway runs from the door's trailing edge to short of its pins, because the door's glass reaches this far
  // inboard of them and swings into the cutout as the door opens. It stops at the waist, where the door's skin does: a
  // grain higher the open door's glass already stands in the volume, and higher still the shut glass, leaning inboard,
  // leaves the tested slab. A grain more stops it short of the door's own convex collision piece, which stands off the
  // drawn voxels by up to a grain into the cutout at the hinge end.
  local doorway(trailing, pins) = { x: [trailing, pins - (s.side - s.glassIn) - grain], y: [s.floor, s.waist], inner: s.skin, outer: s.side },
  local doorways = std.flattenArrays([
    opening.doors(door, if door == 'front_door' then doorway(s.bFront, s.cowl) else doorway(s.rearDoorArch, rearDoorFront), grain)
    for door in doorIds(s)
  ]),
  pressings: opening.fit(rows, id + '_shell', doorways + [cap.port for cap in caps]),
}.pressings;
// `pressings` are every panel the spec presses; `rows` leave out those the car borrows. A car pressing a panel of its
// own in place of one of these opens it to the same stop, `opens`.
{
  // Fittings read only a pressing's geometry and paint, so these carry no title.
  pressings(id, s): pressings(id, '', s),
  rows(id, title, s): k.unborrowed(id, s, pressings(id, title, s)),
  opens: opens,
  // The shell site's `openings`: each doorway the shell frames, bound to the door that shuts it.
  openings(s): site.doors(doorIds(s)),
  inside: inside,
  chassisLeg: chassisLeg,
}
