// A box-bodied bus from one measurement spec: decks of equal window bays over one chassis, so each bus differs by
// its measures. `rows` builds the pressed panels; `items` and `fittings` build what a Deadvox blueprint needs from
// the same spec, taking its kit as an argument so this folder stays free of Deadvox imports.
// A door takes the place of one window bay on the near side; the driver sits on the far side, away from the kerb.
local k = import 'kit.libsonnet';
local foldDoor = import 'fold-door.libsonnet';
local opening = import 'opening.libsonnet';
local pivotDoor = import 'pivot-door.libsonnet';
local site = import 'site.libsonnet';
local wheelKit = import 'wheel-kit.libsonnet';
local box = k.box;
local prism = k.prism;
// What is left of [lo, hi] once the cuts are taken out.
local spans(lo, hi, cuts) =
  local clipped = [[std.max(lo, c[0]), std.min(hi, c[1])] for c in cuts if c[1] > lo && c[0] < hi];
  local walked = std.foldl(
    function(acc, c) { at: std.max(acc.at, c[1]), out: acc.out + (if c[0] > acc.at + 1e-6 then [[acc.at, c[0]]] else []) },
    std.sort(clipped, function(c) c[0]),
    { at: lo, out: [] },
  );
  walked.out + (if hi > walked.at + 1e-6 then [[walked.at, hi]] else []);
local has(s, key) = std.objectHas(s, key);
// Cut from both top corners of every wheel arch, so its opening has five sides.
local archChamfer = 0.2;
local voxel = 0.03125;
local binnacle = import 'instrument-binnacle.libsonnet';
// How far the dash stands back from the windscreen raked over it.
local glassGap = 0.14;
// How far a door's rubber strip laps what lies past the leaf it rides.
local sealLap = 0.012;
// How far paint lines and rub rails stand proud of the skin.
local stripeProud = 0.015;
// A pivot door's arm, its column and two steel tubes.
local armMass = 9;
local rearGlass(s) = [hole for hole in std.get(s, 'rearHoles', []) if !std.get(hole, 'door', false)];
local dashTop(s) = std.get(s, 'dashTop', s.driver.y + 0.55);
// A low-floor driver sits on a plinth, raised to see over the dash.
local plinthed(s) = s.driver.y > s.floor + 0.05;
local rearGlazed(s) = std.length(rearGlass(s)) > 0 || has(s, 'rearFlank');
// A battery locker's inside holds the truck battery tray with its battery standing on it, a hand's room above.
local lockerSize = { length: 0.62, depth: 0.46, height: 0.3, wall: 0.03 };
// How far a battery locker's flap opens.
local lockerOpens = 90;
local layout(s) = {
  local bonneted = has(s, 'bonnet'),
  local face = if bonneted then s.bonnet.cowl else s.front,
  local rakeFrom = s.screens[0][0],
  bonneted: bonneted,
  face: face,
  // The front leans back above the foot of the lowest windscreen.
  xf(y): face - s.lean * std.max(0, y - rakeFrom) / (s.roofBase - rakeFrom),
  panes(deck): [[deck.bayFront - (i + 1) * deck.pitch, deck.bayFront - i * deck.pitch - s.pillar] for i in std.range(0, deck.bays - 1)],
  // A door narrower than its bay keeps the bay's forward end.
  doorways: [
    local pane = self.panes(s.decks[0])[door.bay];
    [pane[1] - std.get(door, 'width', pane[1] - pane[0]), pane[1]]
    for door in s.doors
  ],
  arches: [[s.rearAxle - s.arch, s.rearAxle + s.arch]] + (if bonneted then [] else [[s.frontAxle - s.arch, s.frontAxle + s.arch]]),
  // A low floor leaves no room for the battery under the dash, so a spec's `batteryLocker`, the middle along x of a
  // locker behind the front wheel on the driver's side, puts it in a box let into the skirt behind a flap. `x` is its
  // inside, `footprint` its walls' extent, `floor` and `top` the inside's foot and head, `back` its inside's inboard face.
  locker: if !has(s, 'batteryLocker') then null else
    local w = lockerSize.wall;
    local x = [s.batteryLocker - lockerSize.length / 2, s.batteryLocker + lockerSize.length / 2];
    local arches = self.arches;
    assert std.all([x[1] + w <= a[0] || x[0] - w >= a[1] for a in arches]) : 'a battery locker stands clear of the wheel arches';
    {
      x: x,
      footprint: [x[0] - w, x[1] + w],
      wall: w,
      floor: s.sill + w,
      top: s.sill + w + lockerSize.height,
      back: -s.skin + lockerSize.depth,
    },
  // Every doorway is as wide as the first, so one leaf width fits them all; a pair of leaves each take half the span.
  local spans = [way[1] - way[0] for way in self.doorways],
  assert std.all([std.abs(width - spans[0]) < 1e-9 for width in spans]) : 'every doorway of a bus is as wide as the first',
  leafWidth: foldDoor.fitWidth(if std.get(s, 'doorLeaves', 2) == 2 then spans[0] / 2 else spans[0], self.doorThick),
  doorHeight: s.decks[0].top - s.doorSill,
  doorThick: foldDoor.thick,
  // A spec's `pivotDoor` swings a single leaf out on an arm (pivot-door.libsonnet) rather than folding it: the arm
  // `reach`es from a column at the doorway's `jamb` end and opens `open` degrees.
  local pivot = std.get(s, 'pivotDoor'),
  assert pivot == null || std.get(s, 'doorLeaves', 2) == 1 : 'a pivot arm swings a single leaf',
  // Every leaf of a doorway folds out of it, a pair from the doorway's middle toward its ends, a single leaf toward the
  // forward end, or swings out past its jamb end on an arm. Moving in, a leaf would sweep through the floor above its
  // foot or the steps inside a high floor's doorway. Each leaf names its pressing's `suffix`, its `site` and its `jamb`
  // end of the doorway.
  leaves: if std.get(s, 'doorLeaves', 2) == 2 then [
    { suffix: '_door_fwd', site: 'door_fwd', label: 'front door', item: 'door, forward leaf', jamb: 1, sealed: true },
    { suffix: '_door_aft', site: 'door_aft', label: 'rear door', item: 'door, rear leaf', jamb: -1, sealed: false },
  ] else [{ suffix: '_door', site: 'door', label: 'door', item: 'door', jamb: if pivot == null then 1 else pivot.jamb, sealed: true }],
  // A leaf's mid-plane, inside the depth of the skin.
  doorZ: s.side - 0.035,
  // The height above the doorway's sill of its first tread, the floor or a high floor's lowest step, which stands right
  // inside the leaf: a player stands on it to pass through.
  doorTread: (s.floor - s.doorSill) / std.max(1, std.get(s, 'doorSteps', 0)),
  // A doorway's rubber strip hides the gap the fold leaves at rest. One leaf of a pair carries it, lapping the other
  // leaf's inner face; a single leaf's laps the pillar past its free end, behind the skin's inner face. It stops above
  // the doorway's first tread.
  local door = self,
  local seal = {
    gap: spans[0] - std.length(door.leaves) * door.leafWidth,
    face: if std.length(door.leaves) == 2 then -door.doorThick / 2 else s.skin - door.doorZ,
    lap: sealLap,
    from: door.doorTread,
    to: door.doorHeight,
  },
  fold(leaf): foldDoor.leaf(self.leafWidth, self.doorHeight, self.doorThick, leaf.jamb, slot='door', seal=if leaf.sealed then seal),
  // A leaf's moving parts, each riding the one before it: a fold's jamb and free panels, or a pivot door's arm and the
  // leaf it carries. Each names its pressing's `name`, its `label` and the `capabilities` its item offers, and gives
  // where its origin lies, `at` along x from the doorway's jamb end and `out` outboard of the leaf's mid-plane, its
  // `pieces` besides a panel and its `motion`. A part that is a panel gives the panel's `span` along x from its origin
  // and its mid-plane `mid` outboard of it.
  members(leaf):
    local panel = ['entry', 'glazing', 'protection'];
    if pivot == null then
      local fold = self.fold(leaf);
      local folded(name, label) = {
        name: name,
        label: label,
        capabilities: panel,
        at: -leaf.jamb * door.leafWidth / 2 + fold[name].at,
        out: 0,
        span: fold.span,
        mid: 0,
        pieces: std.get(fold[name], 'seal', []) + fold[name].pins,
        motion: fold[name].motion,
      };
      [folded('jamb', 'jamb panel'), folded('free', 'free panel')]
    else
      // The leaf clears the paint lines standing proud past its jamb end, and the column stands on the doorway's
      // first tread.
      local swung = pivotDoor.door(spans[0], self.doorHeight, self.doorThick, leaf.jamb, pivot.reach, pivot.open, s.side + stripeProud - self.doorZ, seal.from);
      [
        swung.arm { name: 'arm', label: 'arm', capabilities: ['entry'] },
        swung.leaf { name: 'leaf', label: 'leaf', capabilities: panel },
      ],
  // The id of the site of a leaf's part named `name` in doorway `d`, and where that part's origin sits along `way`.
  panelSite(leaf, name, d): leaf.site + '_' + name + '_' + d,
  panelX(way, leaf, name): (if leaf.jamb > 0 then way[1] else way[0]) + [m for m in self.members(leaf) if m.name == name][0].at,
  // The doorways declared as openings a game admits through. A pivot door's are not: shut, its leaf stops short of the
  // doorway's free end, and open, its arms still cross the doorway. A spec's `doorOpenings: false` leaves a fold door's
  // undeclared too, saying why.
  declaredDoorways:
    if pivot == null && std.get(s, 'doorOpenings', true) then std.range(0, std.length(self.doorways) - 1) else [],
  // The id of the opening port doorway `d` leaves in the shell, and the sites of every part of its leaves, which shut it
  // moving as one.
  doorOpening(d): 'door_' + d,
  doorClosure(d): [self.panelSite(leaf, member.name, d) for leaf in self.leaves for member in self.members(leaf)],
  // Doorway `d`'s clear passage along x once its leaves fold open: each leaf's folded stack stands in the doorway at its
  // jamb end, where a game must not admit a player.
  doorClear(d):
    local way = self.doorways[d];
    local stack(end) = if std.member([leaf.jamb for leaf in self.leaves], end) then foldDoor.stack(self.doorThick) else 0;
    [way[0] + stack(-1), way[1] - stack(1)],
  windowSuffix(i): if i == 0 then '_side_window' else '_upper_window',
  windowLabel(i): if i == 0 then 'side window' else 'upper window',
};
local pressings(id, title, s) = {
  // A compound row of this bus, titled with the bus's title and the part's `label`.
  local part(suffix, label, massKg, pieces, finish, anchors={}, motion=null) = k.compound(id + suffix, massKg, pieces, finish, anchors, motion) + { title: title + ' ' + label },
  local g = layout(s),
  local face = g.face,
  local xf = g.xf,
  local deck0 = s.decks[0],
  local finish = {
    paint: s.paint,
    band: std.get(s, 'band', s.paint),
    pillar: std.get(s, 'pillarFinish', s.paint),
    rail: std.get(s, 'railFinish', 'plastic-black'),
    accent: std.get(s, 'accent', s.paint),
    pan: 'paint-charcoal',
    floor: std.get(s, 'floorFinish', 'plastic-charcoal'),
    headliner: 'plastic-white',
    trim: 'plastic-black',
    glass: 'glass-clear',
  },
  // A panel reaching the front follows the rake, so no side panel stands proud of the windscreen.
  local panel(pid, slot, x0, x1, y0, y1, z) =
    if x1 >= face - 1e-3 then prism(pid, slot, [[x0, y0], [xf(y0), y0], [xf(y1), y1], [x0, y1]], z)
    else box(pid, slot, [x0, y0, z[0]], [x1, y1, z[1]]),
  local band(name, slot, ranges, y0, y1, z) = [
    panel(name + '_' + i, slot, ranges[i][0], ranges[i][1], y0, y1, z)
    for i in std.range(0, std.length(ranges) - 1)
  ],
  local deckBands(tag, z) = std.flattenArrays([
    local deck = s.decks[i];
    local panes = g.panes(deck);
    local above = if i + 1 < std.length(s.decks) then s.decks[i + 1].waist else s.roofBase;
    [
      panel(tag + '_quarter_' + i, 'paint', s.rear, panes[deck.bays - 1][0], deck.waist, deck.top, z),
      panel(tag + '_nose_pillar_' + i, 'pillar', panes[0][1] + s.pillar, face, deck.waist, deck.top, z),
      panel(tag + '_cant_' + i, 'paint', s.rear, face, deck.top, above, z),
    ] + [
      box(tag + '_pillar_' + i + '_' + j, 'pillar', [panes[j][1], deck.waist, z[0]], [panes[j][1] + s.pillar, deck.top, z[1]])
      for j in std.range(0, deck.bays - 1)
    ]
    for i in std.range(0, std.length(s.decks) - 1)
  ]),
  // A prism fills every voxel it touches and a box face rounds, so an off-grid tip would rise a voxel past the skirt.
  local fillets(tag, z) = local top = std.round(s.archTop / voxel) * voxel; std.flattenArrays([
    [
      prism(tag + '_fillet_rear_' + a[0], 'band', [[a[0], top - archChamfer], [a[0] + archChamfer, top], [a[0], top]], z),
      prism(tag + '_fillet_front_' + a[0], 'band', [[a[1], top - archChamfer], [a[1], top], [a[1] - archChamfer, top]], z),
    ]
    for a in g.arches
  ]),
  // Paint lines and rub rails stand just proud of the skin and stop at doors and, low down, at wheel arches and lockers.
  local stripes(tag, doors, lockers, z) = std.flattenArrays([
    local stripe = std.get(s, 'stripes', [])[i];
    local cuts = (if stripe.y[0] < deck0.top then doors else []) + (if stripe.y[0] < s.archTop then g.arches else [])
                 + [locker.x for locker in lockers if stripe.y[0] < locker.top];
    band(tag + '_stripe_' + i, stripe.slot, spans(s.rear, face, cuts), stripe.y[0], stripe.y[1], z)
    for i in std.range(0, std.length(std.get(s, 'stripes', [])) - 1)
  ]),
  local doorFillers(z) = [
    box('door_filler_' + d, 'pillar', [g.panes(deck0)[s.doors[d].bay][0], deck0.waist, z[0]], [g.doorways[d][0], deck0.top, z[1]])
    for d in std.range(0, std.length(s.doors) - 1)
    if std.objectHas(s.doors[d], 'width')
  ],
  // The skirt stands over a locker's opening, down to its flap.
  local side(tag, doors, lockers, z, proud) =
    band(tag + '_skirt', 'band', spans(s.rear, face, g.arches + doors + [locker.x for locker in lockers]), s.sill, s.archTop, z)
    + [box(tag + '_skirt_over_locker', 'band', [locker.x[0], locker.top, z[0]], [locker.x[1], s.archTop, z[1]]) for locker in lockers]
    + band(tag + '_lower', 'paint', spans(s.rear, face, doors), s.archTop, deck0.waist, z)
    + fillets(tag, z)
    + deckBands(tag, z)
    + stripes(tag, doors, lockers, proud),
  local lockers = if g.locker == null then [] else [g.locker],
  // The locker's box stands inside the far skirt on its own floor, open to the skirt.
  local lockerBox = std.flattenArrays([
    [
      box('locker_floor', 'pan', [l.footprint[0], s.sill, -s.skin], [l.footprint[1], l.floor, l.back + l.wall]),
      box('locker_lid', 'pan', [l.footprint[0], l.top, -s.skin], [l.footprint[1], l.top + l.wall, l.back + l.wall]),
      box('locker_back', 'pan', [l.footprint[0], l.floor, l.back], [l.footprint[1], l.top, l.back + l.wall]),
      box('locker_end_rear', 'pan', [l.footprint[0], l.floor, -s.skin], [l.x[0], l.top, l.back]),
      box('locker_end_front', 'pan', [l.x[1], l.floor, -s.skin], [l.footprint[1], l.top, l.back]),
    ]
    for l in lockers
  ]),
  local wheelhouse(tag, a, well, sign) =
    local zs(lo, hi) = if sign > 0 then [lo, hi] else [-hi, -lo];
    local c = archChamfer;
    local lid = 0.06;
    local top = s.archTop;
    // The inner wall hangs from the lid to just above the axle, whose beam, spring seats and king pins run under it to
    // the hub.
    local innerFoot = s.wheelR + 0.13;
    [
      prism(tag + '_inner', 'pan', [[a[0], innerFoot], [a[1], innerFoot], [a[1], top - c + lid], [a[1] - c, top + lid], [a[0] + c, top + lid], [a[0], top - c + lid]], zs(well, well + 0.05)),
      box(tag + '_lid', 'pan', [a[0] + c, top, zs(well, s.skin)[0]], [a[1] - c, top + lid, zs(well, s.skin)[1]]),
      prism(tag + '_slope_rear', 'pan', [[a[0], top - c], [a[0] + c, top], [a[0] + c, top + lid], [a[0], top - c + lid]], zs(well, s.skin)),
      prism(tag + '_slope_front', 'pan', [[a[1] - c, top], [a[1], top - c], [a[1], top - c + lid], [a[1] - c, top + lid]], zs(well, s.skin)),
      box(tag + '_end_rear', 'pan', [a[0], s.sill, zs(well, s.skin)[0]], [a[0] + 0.05, top - c, zs(well, s.skin)[1]]),
      box(tag + '_end_front', 'pan', [a[1] - 0.05, s.sill, zs(well, s.skin)[0]], [a[1], top - c, zs(well, s.skin)[1]]),
    ],
  local wheelhouses = (if g.bonneted then [] else wheelhouse('front_well_near', [s.frontAxle - s.arch, s.frontAxle + s.arch], s.frontWell, 1) + wheelhouse('front_well_far', [s.frontAxle - s.arch, s.frontAxle + s.arch], s.frontWell, -1))
    + wheelhouse('rear_well_near', [s.rearAxle - s.arch, s.rearAxle + s.arch], s.rearWell, 1)
    + wheelhouse('rear_well_far', [s.rearAxle - s.arch, s.rearAxle + s.arch], s.rearWell, -1),
  // Steps rise inward from a high-floor door to the saloon floor.
  local stepCount = std.get(s, 'doorSteps', 0),
  local stepDepth = 0.26,
  local steps = if stepCount == 0 then [] else std.flattenArrays([
    local rise = (s.floor - s.doorSill) / stepCount;
    [
      box('door_step_' + d + '_' + i, 'floor', [g.doorways[d][0], s.doorSill, s.skin - stepDepth * (i + 1)], [g.doorways[d][1], s.doorSill + rise * (i + 1), s.skin - stepDepth * i])
      for i in std.range(0, stepCount - 1)
    ]
    for d in std.range(0, std.length(g.doorways) - 1)
  ]),
  local wellInner = s.skin - stepDepth * stepCount,
  local floorFront = xf(s.floor) - voxel,
  local raised = has(s, 'floorRear'),
  local floorRearEnd = if raised then s.floorStep else s.rear,
  // A floor below a wheelhouse's lid narrows to the wells there, or its edge would lie across the tyre, and one beside
  // a locker stops at the locker's back.
  local notches = [{ x: g.arches[0], z: [-s.rearWell, s.rearWell] }]
                  + (if g.bonneted then [] else [{ x: g.arches[1], z: [-s.frontWell, s.frontWell] }])
                  + [{ x: l.footprint, z: [l.back + l.wall, s.skin], under: l.top + l.wall } for l in lockers],
  local slab(name, x0, x1, y0, y1) =
    if y0 >= s.archTop + 0.06 then [box(name, 'floor', [x0, y0, -s.skin], [x1, y1, s.skin])]
    else
      local cut = [n for n in notches if y0 < std.get(n, 'under', s.archTop + 0.06)];
      local runs = spans(x0, x1, [n.x for n in cut]);
      [
        box(name + '_' + i, 'floor', [runs[i][0], y0, -s.skin], [runs[i][1], y1, s.skin])
        for i in std.range(0, std.length(runs) - 1)
      ] + [
        box(name + '_well_' + n.x[0], 'floor', [std.max(x0, n.x[0]), y0, n.z[0]], [std.min(x1, n.x[1]), y1, n.z[1]])
        for n in cut
        if n.x[1] > x0 && n.x[0] < x1
      ],
  // Never under the sill, or the floor's edge shows as a strip below the skirt.
  local floorUnder = std.max(s.floor - 0.08, s.sill),
  // The engine bay under an engine deck is open below, so a raised rear floor stops at the deck's riser.
  local floorPieces = (
    if stepCount == 0 then slab('floor', floorRearEnd, floorFront, floorUnder, s.floor)
    else
      local runs = spans(floorRearEnd, floorFront, g.doorways);
      std.flattenArrays([
        slab('floor_' + i, runs[i][0], runs[i][1], floorUnder, s.floor)
        for i in std.range(0, std.length(runs) - 1)
      ]) + [
        box('floor_door_' + d, 'floor', [g.doorways[d][0], floorUnder, -s.skin], [g.doorways[d][1], s.floor, wellInner])
        for d in std.range(0, std.length(g.doorways) - 1)
      ]
  ) + (if raised then slab('floor_rear', if has(s, 'engineDeck') then s.engineDeck.x else s.rear, s.floorStep, s.floorRear - 0.08, s.floorRear) + [
         box('floor_riser', 'floor', [s.floorStep - 0.04, floorUnder, -s.skin], [s.floorStep, s.floorRear, s.skin]),
       ] else []) + (if has(s, 'engineDeck') then [
                       box('engine_deck', 'floor', [s.rear, s.engineDeck.y - 0.08, -s.skin], [s.engineDeck.x, s.engineDeck.y, s.skin]),
                       box('engine_deck_riser', 'floor', [s.engineDeck.x - 0.04, if has(s, 'floorRear') then s.floorRear - 0.08 else floorUnder, -s.skin], [s.engineDeck.x, s.engineDeck.y, s.skin]),
                     ] else []),
  // The rear wall is cut by its windows, bottom to top.
  local holes = std.get(s, 'rearHoles', []),
  local rearX = [s.rear, s.rear + 0.08],
  local rearBands = [
    box('rear_wall_' + i, 'paint', [rearX[0], if i == 0 then s.sill else holes[i - 1].y[1], -s.side], [rearX[1], if i == std.length(holes) then s.roofBase else holes[i].y[0], s.side])
    for i in std.range(0, std.length(holes))
  ],
  local flank = std.get(s, 'rearFlank', null),
  local rearPiece(name, y, z) = box(name, 'pillar', [rearX[0], y[0], z[0]], [rearX[1], y[1], z[1]]),
  local rearSides = k.bothSides(std.flattenArrays([
    local y = holes[i].y;
    local z = [holes[i].z, s.side];
    if flank == null then [rearPiece('rear_side_' + i, y, z)] else [
      rearPiece('rear_side_low_' + i, [y[0], flank.y[0]], z),
      rearPiece('rear_side_high_' + i, [flank.y[1], y[1]], z),
      rearPiece('rear_side_inner_' + i, flank.y, [z[0], flank.z[0]]),
      rearPiece('rear_side_outer_' + i, flank.y, [flank.z[1], z[1]]),
    ]
    for i in std.range(0, std.length(holes) - 1)
  ])),
  // The front between and above the windscreens.
  local frontWall(name, y0, y1) = prism(name, 'paint', [[xf(y0) - 0.08, y0], [xf(y0), y0], [xf(y1), y1], [xf(y1) - 0.08, y1]], [-s.skin, s.skin]),
  local screens = s.screens,
  local frontBands = [
    frontWall('front_band_' + i, screens[i][1], if i + 1 < std.length(screens) then screens[i + 1][0] else s.roofBase)
    for i in std.range(0, std.length(screens) - 1)
  ],
  local crownRoof = xf(s.roofBase),
  local wrapped = [stripe for stripe in std.get(s, 'stripes', []) if std.get(stripe, 'wrap', false)],
  local wraps = std.flattenArrays([
    local stripe = wrapped[i];
    local y = stripe.y;
    local z = [-s.side - 0.015, s.side + 0.015];
    [
      box('wrap_rear_' + i, stripe.slot, [s.rear - 0.015, y[0], z[0]], [s.rear, y[1], z[1]]),
      prism('wrap_front_' + i, stripe.slot, [[xf(y[0]), y[0]], [xf(y[0]) + 0.015, y[0]], [xf(y[1]) + 0.015, y[1]], [xf(y[1]), y[1]]], z),
    ]
    for i in std.range(0, std.length(wrapped) - 1)
  ]),
  local railFront = if g.bonneted then noseX else s.front - 0.3,
  local rails = if has(s, 'chassisRail') then [
    box('chassis_near', 'pan', [s.rear + 0.2, s.chassisRail[0], 0.42], [railFront, s.chassisRail[1], 0.52]),
    box('chassis_far', 'pan', [s.rear + 0.2, s.chassisRail[0], -0.52], [railFront, s.chassisRail[1], -0.42]),
  ] else [],
  // Dark behind the lamps, so a red lens still reads on a red body.
  local lampSurround = k.bothSides([
    box('lamp_surround', 'black', [s.rear - 0.03, s.tailLampAt[1] - 0.05, s.tailLampAt[2] - 0.12], [s.rear + 0.01, s.tailLampAt[1] + 0.53, s.tailLampAt[2] + 0.12]),
  ]),
  local shell = part('_shell', 'shell', s.shellMass, floorPieces + steps + wheelhouses + rearBands + rearSides + frontBands + rails + wraps + lampSurround + (if std.get(s, 'openTop', false) then [] else [
    box('ceiling', 'headliner', [s.rear, s.roofBase - 0.03, -s.side], [crownRoof, s.roofBase, s.side]),
    k.xPrism('roof', 'paint', [
      [s.roofBase, -s.side],
      [s.roofBase + (s.roof - s.roofBase) * 0.55, -s.side + 0.1],
      [s.roof, -s.side + 0.5],
      [s.roof, s.side - 0.5],
      [s.roofBase + (s.roof - s.roofBase) * 0.55, s.side - 0.1],
      [s.roofBase, s.side],
    ], [s.rear, crownRoof]),
  ]) + (if g.bonneted then [
         box('cowl_wall', 'paint', [face - 0.08, s.sill, -s.skin], [face, screens[0][0], s.skin]),
       ] else [])
    + side('near', g.doorways, [], [s.skin, s.side], [s.side, s.side + stripeProud])
    + doorFillers([s.skin, s.side])
    + side('far', [], lockers, [-s.side, -s.skin], [-s.side - stripeProud, -s.side])
    + lockerBox, finish + {
    black: 'plastic-black',
    yellow: 'paint-crane-yellow',
  }) + opening.ports([
    opening.door(g.doorOpening(d), {
      x: g.doorClear(d),
      y: [s.doorSill + g.doorTread, deck0.top],
      inner: s.skin,
      outer: s.side,
    }, k.grain)
    for d in g.declaredDoorways
  ]),
  local screenRow = part('_windscreen', 'windscreen', 30 * std.length(screens), [
    // The rake's steps round differently in each prism, so the post stays a voxel inside the side panels and the glass a voxel behind that.
    prism('glass_' + i, 'glass', [[xf(screens[i][0]) - 0.11, screens[i][0]], [xf(screens[i][0]) - 2 * voxel, screens[i][0]], [xf(screens[i][1]) - 2 * voxel, screens[i][1]], [xf(screens[i][1]) - 0.11, screens[i][1]]], [-(s.side - 0.08), s.side - 0.08])
    for i in std.range(0, std.length(screens) - 1)
  ] + (if std.get(s, 'screenPost', false) then [
         prism('post', 'post', [[xf(screens[0][0]) - 0.11, screens[0][0]], [xf(screens[0][0]) - voxel, screens[0][0]], [xf(screens[0][1]) - voxel, screens[0][1]], [xf(screens[0][1]) - 0.11, screens[0][1]]], [-0.035, 0.035]),
       ] else []), { glass: 'glass-clear', post: 'plastic-black' }),
  local paneRow(i) =
    local deck = s.decks[i];
    local w = deck.pitch - s.pillar;
    local h = deck.top - deck.waist;
    part(g.windowSuffix(i), g.windowLabel(i), 14 * w * h, [
      // A pane sits off the grid its pillars rounded to, so it runs a voxel behind them or daylight shows at the join.
      box('glass', 'glass', [-w / 2 - voxel, -voxel, -0.02], [w / 2 + voxel, h + voxel, 0.02]),
    ] + (if std.get(s, 'paneSash', false) then [
           box('sash', 'frame', [-w / 2, h * 0.5 - 0.025, -0.03], [w / 2, h * 0.5 + 0.025, 0.03]),
         ] else []), { glass: 'glass-clear', frame: 'steel-grey' }),
  // A leaf's moving part. A panel is stiled at both ends, so a folding leaf at rest shows its split line between them.
  local doorPart(leaf, member) =
    local suffix = leaf.suffix + '_' + member.name;
    local label = leaf.label + ', ' + member.label;
    local finish = { door: std.get(s, 'doorFinish', s.paint), glass: 'glass-clear', seal: 'rubber-black', arm: 'steel-stainless' };
    local h = g.doorHeight;
    local t = g.doorThick / 2;
    local kick = std.get(s, 'doorKick', 0.3);
    (if !std.objectHas(member, 'span') then part(suffix, label, armMass, member.pieces, finish, motion=member.motion) else
       local aft = member.span[0];
       local fwd = member.span[1];
       part(suffix, label, 45 * (fwd - aft) * h, [
         k.moved(piece, [0, 0, member.mid])
         for piece in [
           box('kick', 'door', [aft, 0, -t], [fwd, kick, t]),
           box('glass', 'glass', [aft, kick, -t / 2], [fwd, h, t / 2]),
           box('stile_aft', 'door', [aft, 0, -t], [aft + 0.03, h, t]),
           box('stile_fwd', 'door', [fwd - 0.03, 0, -t], [fwd, h, t]),
           box('head', 'door', [aft, h - 0.06, -t], [fwd, h, t]),
         ]
       ] + member.pieces, finish, motion=member.motion))
    + { voxelGrain: foldDoor.grain },
  local leaves = [doorPart(leaf, member) for leaf in g.leaves for member in g.members(leaf)],
  local bumper(suffix, label, x0, x1, mass) = part(suffix, label, mass, [
    box('bar', 'bar', [x0, std.get(s, 'bumperY', [0.28, 0.6])[0], -(s.side + 0.03125)], [x1, std.get(s, 'bumperY', [0.28, 0.6])[1], s.side + 0.03125]),
  ], { bar: std.get(s, 'bumperFinish', 'plastic-black') }),
  local lampY = s.headlampAt[1],
  local lampZ = s.headlampAt[2],
  local flatFront = if g.bonneted then [] else [
    part('_front_panel', 'front panel', 45, [
      box('mask', 'paint', [face - 0.08, s.sill, -s.skin], [face, screens[0][0], s.skin]),
      box('grille', 'trim', [face, 0.68, -0.6], [face + 0.015, 0.84, 0.6]),
    ] + k.bothSides([
      // Dark round the lamp, so a frosted lens still reads on a pale front.
      box('lamp_surround_low', 'trim', [face, lampY - 0.0625, lampZ - 0.25], [face + 0.03125, lampY, lampZ + 0.25]),
      box('lamp_surround_high', 'trim', [face, lampY + 0.22, lampZ - 0.25], [face + 0.03125, lampY + 0.28125, lampZ + 0.25]),
      box('lamp_surround_inner', 'trim', [face, lampY, lampZ - 0.25], [face + 0.03125, lampY + 0.22, lampZ - 0.17]),
      box('lamp_surround_outer', 'trim', [face, lampY, lampZ + 0.17], [face + 0.03125, lampY + 0.22, lampZ + 0.25]),
    ]), finish),
    // Stands on the front panel's face, not through it.
    bumper('_front_bumper', 'front bumper', face, s.front + 0.07, 40),
  ],
  // A bonnet stands on the cowl and carries its own wings, because the wheel it clears sits ahead of the body.
  local bon = std.get(s, 'bonnet', null),
  local noseX = s.front - 0.14,
  // The grille's surround alone owns the nose, so paint and trim don't share a face.
  local bonnetEnd = noseX - 0.04,
  local hoodY(x) = bon.cowlY + (bon.noseY - bon.cowlY) * (x - face) / (noseX - face),
  local bonnetRows = if !g.bonneted then [] else [
    part('_bonnet', 'bonnet', 60, [
      prism('top', 'paint', [[face, hoodY(face) - 0.06], [bonnetEnd, hoodY(bonnetEnd) - 0.06], [bonnetEnd, hoodY(bonnetEnd)], [face, hoodY(face)]], [-bon.halfWidth, bon.halfWidth]),
    ] + k.bothSides([
      prism('flank', 'paint', [[face, bon.flankY], [bonnetEnd, bon.flankY], [bonnetEnd, hoodY(bonnetEnd)], [face, hoodY(face)]], [bon.halfWidth - 0.05, bon.halfWidth]),
    ]), { paint: s.paint }),
    part('_grille', 'grille', 24, [
      box('surround', 'trim', [noseX - 0.04, bon.flankY, -bon.halfWidth], [noseX, hoodY(noseX), bon.halfWidth]),
    ] + [
      box('bar_' + i, 'bright', [noseX, bon.flankY + 0.06 + 0.11 * i, -bon.halfWidth + 0.34], [noseX + 0.03, bon.flankY + 0.1 + 0.11 * i, bon.halfWidth - 0.34])
      for i in std.range(0, std.floor((hoodY(noseX) - bon.flankY - 0.14) / 0.11))
    ], { trim: 'plastic-black', bright: 'steel-stainless' }),
    part('_front_wing', 'front wing', 35, [
      box('crown', 'paint', [face, s.archTop, bon.halfWidth], [noseX, s.archTop + 0.08, s.side - 0.02]),
      box('valance_rear', 'paint', [face, 0.62, bon.halfWidth], [s.frontAxle - s.arch, s.archTop, s.side - 0.02]),
      box('valance_front', 'paint', [s.frontAxle + s.arch, 0.62, bon.halfWidth], [noseX, s.archTop, s.side - 0.02]),
      prism('fillet_rear', 'paint', [[s.frontAxle - s.arch, s.archTop - archChamfer], [s.frontAxle - s.arch + archChamfer, s.archTop], [s.frontAxle - s.arch, s.archTop]], [bon.halfWidth, s.side - 0.02]),
      prism('fillet_front', 'paint', [[s.frontAxle + s.arch, s.archTop - archChamfer], [s.frontAxle + s.arch, s.archTop], [s.frontAxle + s.arch - archChamfer, s.archTop]], [bon.halfWidth, s.side - 0.02]),
      prism('shoulder', 'paint', [[face, s.archTop + 0.08], [noseX, s.archTop + 0.08], [noseX, s.archTop + 0.14], [face, hoodY(face) - 0.1]], [bon.halfWidth, bon.halfWidth + 0.14]),
    ], { paint: s.paint }),
    bumper('_front_bumper', 'front bumper', noseX, s.front, 40),
  ],
  local driver = s.driver,
  local rearRows = [
    // A rear engine's hatch closes the body's end down to the bumper, which stands on the hatch's face.
    bumper('_rear_bumper', 'rear bumper', s.rear - 0.07, if has(s, 'engineHatch') then s.rear - 0.02 else s.rear + 0.03, 35),
  ] + (if rearGlazed(s) then [
         part('_rear_window', 'rear window', 12 * std.length(rearGlass(s)) + (if flank == null then 0 else 12), [
           box('glass_' + i, 'glass', [s.rear + 0.02, rearGlass(s)[i].y[0], -rearGlass(s)[i].z], [s.rear + 0.06, rearGlass(s)[i].y[1], rearGlass(s)[i].z])
           for i in std.range(0, std.length(rearGlass(s)) - 1)
         ] + (if flank == null then [] else k.bothSides([
                box('flank', 'glass', [s.rear + 0.02, flank.y[0], flank.z[0]], [s.rear + 0.06, flank.y[1], flank.z[1]]),
              ])), { glass: 'glass-clear' }),
       ] else []) + (if has(s, 'engineHatch') then [
                       // A louvred hatch over the rear engine.
                       part('_rear_panel', 'rear panel', 55, [
                         box('hatch', 'paint', [s.rear - 0.02, s.engineHatch[0], -s.tailLampAt[2] + 0.13], [s.rear + 0.01, s.engineHatch[1], s.tailLampAt[2] - 0.13]),
                       ] + [
                         box('louvre_' + i, 'trim', [s.rear - 0.035, s.engineHatch[0] + 0.1 + 0.12 * i, -0.75], [s.rear - 0.02, s.engineHatch[0] + 0.15 + 0.12 * i, 0.75])
                         for i in std.range(0, std.floor((s.engineHatch[1] - s.engineHatch[0] - 0.2) / 0.12))
                       ], finish),
                     ] else []),
  local upperFloor = if std.length(s.decks) < 2 then [] else
    local y = s.decks[1].floor;
    local well = s.stairWell;
    local runs = spans(s.rear + 0.08, xf(y) - 0.08, [well.x]);
    [
      part('_upper_floor', 'upper floor', s.upperFloorMass, [
        box('deck_' + i, 'floor', [runs[i][0], y - 0.1, -s.skin], [runs[i][1], y, s.skin])
        for i in std.range(0, std.length(runs) - 1)
      ] + [
        box('beside_well', 'floor', [well.x[0], y - 0.1, well.z], [well.x[1], y, s.skin]),
      ], finish),
    ],
  // The locker's flap hangs on its leading edge, as the doors do, so the wind closes one left unlatched, and its pins
  // stand on its outer face so its free edge swings out clear of the skirt behind.
  local lockerFlaps = [
    local hinge = s.side + k.grain;
    local pins = k.hingePins('hinge', 'y', [l.x[1], l.floor + 0.06, -hinge], [l.x[1], l.top - 0.06, -hinge], slot='band');
    local rear = l.x[0] + k.doorTailGap(l.x[1] - l.x[0], hinge - s.skin);
    local mid = (l.floor + l.top) / 2;
    part('_battery_flap', 'battery locker flap', 4, [
      box('skin', 'band', [rear, s.sill + k.swingGap, -s.side], [l.x[1] - k.swingGap, l.top - k.swingGap, -s.skin - k.swingGap]),
      box('latch', 'steel', [rear + 0.03, mid - 0.04, -s.side - 0.015], [rear + 0.07, mid + 0.04, -s.side]),
    ] + pins, finish + { steel: 'steel-stainless' }, motion=k.motion.hinge(pins, 'far', lockerOpens))
    for l in lockers
  ],
  pressings: [shell, screenRow] + upperFloor + lockerFlaps + [paneRow(i) for i in std.range(0, std.length(s.decks) - 1)] + leaves + flatFront + bonnetRows + rearRows + [
    // Starts clear of the steering wheel's rim, leaving the driver's knees room.
    part('_dashboard', 'dashboard', 40, [
      box('binnacle', 'trim', [driver.x + 0.48, s.floor, -s.skin], [xf(dashTop(s)) - glassGap, dashTop(s), -0.28]),
    ] + (if has(s, 'dashShelfTop') then [
           box('shelf', 'trim', [face - 0.5, s.floor, -0.28], [xf(s.dashShelfTop) - glassGap, s.dashShelfTop, s.skin]),
         ] else []), { trim: 'plastic-black' }),
  ] + (if has(s, 'sign') then [
         local y = s.sign.y;
         local face = xf(y[0]);
         part('_destination_sign', 'destination sign', 8, [
           // Proud of the front wall, because the panel is see-through and a coplanar wall behind it would z-fight.
           box('case', 'trim', [xf(y[1]) - 0.06, y[0], -s.sign.z], [face + 0.04, y[1], s.sign.z]),
           box('lower_lip', 'trim', [face, y[0], -s.sign.z], [face + 0.05, y[0] + 0.04, s.sign.z]),
           box('upper_lip', 'trim', [face, y[1] - 0.04, -s.sign.z], [face + 0.05, y[1], s.sign.z]),
           box('panel', 'lit', [face, y[0] + 0.04, -s.sign.z + 0.06], [face + 0.07, y[1] - 0.04, s.sign.z - 0.06]),
         ], { trim: 'plastic-black', lit: 'plastic-orange' }),
       ] else []),
}.pressings;
local rows(id, title, s) = k.unborrowed(id, s, pressings(id, title, s));
local items(kit, id, name, s) =
  local panel(suffix, label, capabilities) = [suffix, label, capabilities];
  local g = layout(s);
  local panels = [
    panel('_shell', 'body shell', ['structure', 'protection']),
    panel('_windscreen', 'windscreen', ['glazing']),
    panel('_side_window', 'side window', ['glazing']),
    panel('_rear_bumper', 'rear bumper', ['protection']),
    panel('_front_bumper', 'front bumper', ['protection']),
    panel('_dashboard', 'dashboard', ['structure']),
  ]
  + (if std.length(s.decks) > 1 then [panel('_upper_window', 'upper window', ['glazing']), panel('_upper_floor', 'upper floor', ['structure'])] else [])
  + [panel(leaf.suffix + '_' + member.name, leaf.item + ', ' + member.label, member.capabilities) for leaf in g.leaves for member in g.members(leaf)]
  + (if g.bonneted then [
       panel('_bonnet', 'bonnet', ['protection']),
       panel('_grille', 'grille', ['protection']),
       panel('_front_wing', 'front wing', ['protection']),
     ] else [panel('_front_panel', 'front panel', ['protection'])])
  + (if rearGlazed(s) then [panel('_rear_window', 'rear window', ['glazing'])] else [])
  + (if has(s, 'engineHatch') then [panel('_rear_panel', 'engine hatch', ['protection'])] else [])
  + (if has(s, 'sign') then [panel('_destination_sign', 'destination sign', ['light'])] else [])
  + (if g.locker == null then [] else [panel('_battery_flap', 'battery locker flap', ['protection'])]);
  [kit.part(id + p[0], name + ' ' + p[1], kit.pileSize, p[2]) for p in panels if !k.borrows(s, p[0])];
local laid(kit, id, s) =
  local fitting = kit.fitting;
  local pair = kit.pair;
  local on = kit.on;
  local origin = kit.origin;
  local part(suffix) = k.partId(id, s, suffix);
  local g = layout(s);
  local p = s.power;
  // A spec's `wheelBrakes` is the kind of `wheel-kit.libsonnet` brake its wheels carry, as a truck's is
  // (`truck-cab.libsonnet`); without it the axles brake them.
  local brake = std.get(s, 'wheelBrakes');
  local axle(part) = wheelKit.axle(part, brake);
  local wheels(site, at, supportedBy, braked=true) = wheelKit.pair(kit, site, s.wheel, at, if braked then brake else null, supportedBy);
  local deckPanes = std.flattenArrays([
    local deck = s.decks[i];
    local panes = g.panes(deck);
    local doorBays = if i == 0 then [door.bay for door in s.doors] else [];
    std.flattenArrays([
      local twin = pair('pane_' + i + '_' + j, part(g.windowSuffix(i)), [(panes[j][0] + panes[j][1]) / 2, deck.waist, s.side - 0.04], on(['shell']));
      if std.member(doorBays, j) then [twin[1]] else twin
      for j in std.range(0, deck.bays - 1)
    ])
    for i in std.range(0, std.length(s.decks) - 1)
  ]);
  // Each part of a leaf rides the one before it, so a fold's free panel folds back as its jamb panel turns out and a
  // pivot door's leaf turns back as its arm swings out.
  local doors = std.flattenArrays([
    local members = g.members(leaf);
    local siteOf(i) = g.panelSite(leaf, members[i].name, d);
    [
      local member = members[i];
      local at = [g.panelX(g.doorways[d], leaf, member.name), s.doorSill, g.doorZ + member.out];
      if i == 0 then fitting(siteOf(i), part(leaf.suffix + '_' + member.name), at, ['shell'])
      else fitting(siteOf(i), part(leaf.suffix + '_' + member.name), at, [siteOf(i - 1)], rides=siteOf(i - 1))
      for i in std.range(0, std.length(members) - 1)
    ]
    for d in std.range(0, std.length(g.doorways) - 1)
    for leaf in g.leaves
  ]);
  local seats = std.flattenArrays([
    local row = s.seats[i];
    // A row over a wheel well rests on the well and on a riser at `riser`, its aisle side.
    local risen = has(row, 'riser');
    local twin = pair('seat_' + i, row.part, [row.x, row.y, row.z], on(['shell'], if risen then ['seat_riser_' + i] else []))
                 + (if risen then pair('seat_riser_' + i, 'seat_riser', [row.x, s.floor, row.riser], on(['shell'])) else []);
    local side(n) = [twin[j] for j in std.range(0, std.length(twin) - 1) if j % 2 == n];
    if row.sides == 'both' then twin else if row.sides == 'near' then side(0) else side(1)
    for i in std.range(0, std.length(s.seats) - 1)
  ]);
  local d = s.driver;
  local driverBase = if plinthed(s) then 'driver_plinth' else 'shell';
  // The binnacle faces the driver but stands back from a windscreen raked over the dash, as the dashboard does.
  local instrumentsX = std.min(d.x + 0.64, g.xf(dashTop(s) + binnacle.height) - glassGap - binnacle.nose);
  // The shell leads: it is the body a vehicle's placements take their tags from.
  [fitting('shell', part('_shell'), origin)]
  + (if plinthed(s) then [fitting('driver_plinth', 'seat_plinth', [d.x, d.y, -d.z], ['shell'])] else [])
  + [
    fitting('windscreen', part('_windscreen'), origin, ['shell']),
    fitting('rear_bumper', part('_rear_bumper'), origin, ['shell']),
    fitting('front_bumper', part('_front_bumper'), origin, ['shell']),
    fitting('dashboard', part('_dashboard'), origin, ['shell']),
    fitting('driver_seat', 'front_seat', [d.x, d.y, -d.z], [driverBase]),
    // Rises from inside the dash to the top of the wheel's hub.
    fitting('steering_column', 'steering_column', [d.x + 0.5, d.y + 0.4, -d.z], ['dashboard']),
    fitting('steering_wheel', 'steering_wheel', [d.x + 0.42, d.y + 0.62, -d.z], ['steering_column']),
    fitting('instruments', 'instrument_binnacle', [instrumentsX, dashTop(s), -d.z], ['dashboard']),
    fitting('gear_lever', 'gear_lever', [d.x + 0.36, d.y, -d.z + 0.34], [driverBase]),
    fitting('rear_axle', axle('beam_axle_truck'), [s.rearAxle, s.wheelR - 0.52, 0], ['shell']),
    fitting('front_axle', axle(std.get(s, 'frontAxlePart', 'steered_axle_heavy')), [s.frontAxle, s.wheelR - 0.52, 0], ['shell']),
    fitting('engine', p.engine, p.engineAt, ['shell']),
    fitting('gearbox', p.gearbox, p.gearboxAt, ['engine']),
    fitting('radiator', p.radiator, p.radiatorAt, ['shell']),
    fitting('fuel_tank', p.tank, p.tankAt, ['shell']),
    fitting('exhaust', p.exhaust, p.exhaustAt, ['engine', 'shell']),
  ]
  + [fitting('prop_shaft_' + i, p.shafts[i].part, p.shafts[i].at, ['gearbox', 'rear_axle']) for i in std.range(0, std.length(p.shafts) - 1)]
  + (if g.bonneted then [
       fitting('bonnet', part('_bonnet'), origin, ['shell']),
       fitting('grille', part('_grille'), origin, ['shell']),
     ] + pair('front_wing', part('_front_wing'), origin, on(['shell']))
     else [fitting('front_panel', part('_front_panel'), origin, ['shell'])])
  + (if rearGlazed(s) then [fitting('rear_window', part('_rear_window'), origin, ['shell'])] else [])
  + (if has(s, 'engineHatch') then [fitting('rear_panel', part('_rear_panel'), origin, ['shell'])] else [])
  + (if has(s, 'sign') then [fitting('destination_sign', part('_destination_sign'), origin, ['shell'])] else [])
  + (if std.length(s.decks) > 1 then [fitting('upper_floor', part('_upper_floor'), origin, ['shell'])] else [])
  + deckPanes
  + doors
  + seats
  + wheels('front_wheel', [s.frontAxle, s.wheelR, s.wheelZ], on(['front_axle']))
  // The outer wheel of a twin shares its inner wheel's brake.
  + wheels('rear_wheel', [s.rearAxle, s.wheelR, s.wheelZ], on(['rear_axle']), braked=false)
  + wheels('rear_inner_wheel', [s.rearAxle, s.wheelR, s.wheelZ - s.wheelTwin], on(['rear_axle']))
  + pair('door_mirror', 'door_mirror_bus', s.mirrorAt, on(['shell']))
  + pair('tail_lamp', 'tail_lamp_tall', s.tailLampAt, on(['shell']))
  + pair('headlamp', 'headlamp_large', s.headlampAt, on([if g.bonneted then 'grille' else 'front_panel']))
  + (if g.locker != null then
       local l = g.locker;
       [fitting('battery_flap', part('_battery_flap'), origin, ['shell'])]
       + kit.batteryBay('truck_battery_tray', [(l.x[0] + l.x[1]) / 2, l.floor, (-s.skin + l.back) / 2], ['shell'])
     else if has(p, 'batteryAt') then kit.batteryBay('truck_battery_tray', p.batteryAt, ['shell'])
     else []);
local fittings(kit, id, s) = k.painted(id, s, pressings(id, '', s), laid(kit, id, s));
{
  rows: rows, items: items, fittings: fittings, layout: layout,
  // The sites of `fittings`, with each doorway the shell frames bound to the parts of its leaves: a game's kit places no
  // opening, so this is the one place the bindings are given.
  sites(id, s)::
    local g = layout(s);
    site.adjust(fittings(site.kit, id, s), if g.declaredDoorways == [] then {} else {
      shell: { openings: { [g.doorOpening(d)]: g.doorClosure(d) for d in g.declaredDoorways } },
    }),
  // The jamb panel sites of each doorway's two leaves, which close against each other; none where a doorway has one leaf.
  doorPairs(s)::
    local g = layout(s);
    if std.length(g.leaves) == 2
    then [[g.panelSite(leaf, 'jamb', d) for leaf in g.leaves] for d in std.range(0, std.length(g.doorways) - 1)]
    else [],
  // A seat pair's placement at (x, y), for a spec's `seats`.
  seat(x, y, sides, z=0.72):: { part: 'bus_seat_pair', x: x, y: y, z: z, sides: sides },
  // A single seat's placement; singles stand inboard of the front wheelhouses, where a pair would not fit.
  single(x, sides, y=0.36, z=0.62):: { part: 'bus_seat_single', x: x, y: y, z: z, sides: sides },
}
