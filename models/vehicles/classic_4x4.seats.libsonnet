// The classic 4x4's seats, as the early two-door's (1970–79): vinyl over a sprung frame, no head restraints. Each front
// seat's back is freed and tipped forward for the way into the rear, and its cushion slides forward as it goes. The
// rear bench is one seat for three between the rear arches' liners; its squab folds down onto its cushion while the
// bench tips forward onto its front edge against the front seats, the two on one clock, for load space. The cushions
// stand low and the rear floor under them is lowered, so a seated rider's head clears the headliner by about 2 cm
// (`changes/`). Each part is in its own frame, its site's `at` being where that frame stands in the car: a front seat's
// on the floor pan under its middle, the bench's on the rear floor's front edge on the centreline.
local k = import 'kit.libsonnet';
local box = k.box;
local body = import 'car-body.libsonnet';
local s = import 'classic_4x4.spec.libsonnet';
local m = import 'classic_4x4.materials.libsonnet';
local fittings = import 'classic_4x4.fittings.libsonnet';
local grain = k.grain;
local finish = { vinyl: 'vinyl-black', frame: 'paint-charcoal' };
// A front seat: its frame, and its cushion on it, which the back rises behind and tips forward over from the cushion's
// back top edge.
local front = {
  half: 0.25,
  frameHalf: 0.22,
  back: -0.3,
  frameTop: 0.12,
  // The cushion stands as high as lets the driver, sat back against the near-upright back, keep their head clear of the
  // headliner (`classic_4x4.driver.libsonnet`).
  cushion: { back: -0.18, front: 0.24, top: 0.21 },
  // Where a rider's hips sit on the cushion, as shares of its length, height and width.
  hips: [0.4, 1, 0.5],
  // The back stands near upright, as the seats had no rake adjustment: leaned back further, its rear face would meet the
  // rear squab as the bench tips.
  top: 0.83,
  thick: 0.12,
  lean: 0.08,
  slide: 0.1,
  // Both backs tip forward to one stop. On the driver's side, with the cushion slid all the way, the back keeps clear of
  // the wheel turned to any angle (`tools/test/classic-4x4-driver.test.mjs`). The stop is chosen, not the furthest the
  // back could tip, and it trades some of the way into the rear, most of it at chest height, for that clearance.
  tip: 26,
};
// The rear bench: a pan and its cushion between the liners' walls, and the squab behind the cushion, standing on the
// pan and hinged at the cushion's back top edge. It stands just inside the liners' walls, which stand too close for
// three places of the 0.45 m other benches give. The squab stands short of a rider's shoulders: a rider moves on its
// carrier's clock, so the bench tips while the squab is still folding, and a taller squab would meet the front seats'
// backs on the way.
local rear = {
  half: body.inside(s).well - 0.0125,
  depth: 0.42,
  pan: grain,
  cushionTop: 0.08125,
  thick: 0.12,
  top: 0.55,
  lean: 0.05,
  // The squab's front face leans back from its hinge, so it folds that much past square to lie on the cushion.
  fold: 90 + std.round(std.atan(self.lean / (self.top - self.cushionTop)) * 180 / std.pi),
  tip: 90,
};
local hinge(at, half) = k.hingePins('hinge', 'z', [at[0], at[1], half - grain], [at[0], at[1], -(half - grain)], 'frame');
{
  // Where each seat's frame stands in the car.
  frontSeat: [-0.05, s.floor, 0.37],
  front:: front,
  bench: [s.rearFloorFront, body.inside(s).bootFloor, 0],
  // The bench's rearmost point, the top of its squab's back, along x in the car.
  benchBack: self.bench[0] - rear.depth - rear.thick - rear.lean,
  rows(title):
    // Each part weighs what it draws: a steel frame or pan and its upholstery.
    local materials = { frame: m.seatFrame, vinyl: m.upholstery };
    local part(suffix, label, pieces, byPiece={}, anchors={}, motion=null) = k.compound('classic_4x4' + suffix, k.weigh(pieces, materials, byPiece), pieces, finish, anchors, motion) + { title: title + ' ' + label };
    local f = front;
    local r = rear;
    local frontPins = hinge([f.cushion.back, f.cushion.top], f.half);
    local foldPins = hinge([-r.depth, r.cushionTop], r.half);
    local tipPins = hinge([0, 0], r.half);
    local frameFront = f.cushion.front - 0.02;
    // A seat back's or squab's frame, a straight one inside its upholstery, which stands at `foot` at `low` and leans back
    // `lean` by `high`, a voxel under its top: an upright up each side and a rail across its top, and `springs` zig-zag
    // springs up between the uprights. It runs up the middle of a back that leans all the way up, and within a voxel of
    // the middle of the squab, whose front stands upright to the cushion's top before it leans.
    local backFrame(foot, low, high, lean, half, springs) =
      local strip(id, z) = k.prism(id, 'frame', [
        [foot - grain / 2, low], [foot + grain / 2, low], [foot + grain / 2 - lean, high], [foot - grain / 2 - lean, high],
      ], z);
      local inner = half - 0.02 - grain;
      local springZ(i) = -inner + (i + 1) * 2 * inner / (springs + 1);
      k.bothSides([strip('upright', [inner, inner + grain])]) + [
        box('top_rail', 'frame', [foot - lean - grain / 2, high - grain, -inner], [foot - lean + grain / 2, high, inner]),
      ] + [
        strip('spring_' + i, [springZ(i) - grain / 2, springZ(i) + grain / 2])
        for i in std.range(0, springs - 1)
      ];
    // What each kind of frame piece is, by its id less its side or number. The tubes are 25 mm round, 1.5 mm
    // thick; the springs 3.5 mm wire, its zig-zag running about two and a half times the length it spans; a runner
    // and the fixed one it slides on each a 90 mm² pressed channel; the belt anchorages 4 mm plate; the catch about
    // two fifths of its box (estimates, none sourced).
    local tube = m.tubeRun(25, 1.5);
    local frameMaterials = {
      upright: tube,
      top_rail: tube,
      cross_tube: tube,
      spring: m.zigzag(3.5, 2.5),
      side_frame: m.seatFrame,
      runner: m.steelRun(2 * 90),
      // Each anchorage carries half the seat's belt (`classic_4x4.fittings.libsonnet`).
      belt_anchorage: m.anchorage + { itemsKg: fittings.belt / 2 },
      tip_catch: m.steelFill(0.4),
    };
    local byKind(pieces) = {
      [p.id]:
        local kinds = [kind for kind in std.objectFields(frameMaterials) if p.id == kind || std.startsWith(p.id, kind + '_')];
        assert std.length(kinds) == 1 : p.id + ' is of ' + std.length(kinds) + ' frame kinds, not one';
        frameMaterials[kinds[0]]
      for p in pieces
    };
    // The back leans `f.lean` over its whole height; its frame stops a voxel under its top.
    local frontBack = backFrame(f.cushion.back - f.thick / 2, f.frameTop, f.top - grain, f.lean * (f.top - grain - f.frameTop) / (f.top - f.frameTop), f.half, 4);
    local squabFrame = backFrame(-r.depth - r.thick / 2, r.pan, r.top - grain, r.lean * (r.top - grain - r.pan) / (r.top - r.pan), r.half, 6);
    // Side frames standing on runners, which slide on fixed ones; a tube across the front and the back; zig-zag springs
    // fore and aft under the cushion; the lap and diagonal belts' anchorages at the foot of each side frame's rear, as
    // the belts are anchored to the seat's frame; and the tip-and-slide catch at the top of each side frame's rear,
    // which frees the seat to slide forward as the back tips (Rover's 1972 brochure, `changes/`).
    local frontFrame = k.bothSides([
      box('side_frame', 'frame', [f.back, grain, f.frameHalf - grain], [frameFront, f.frameTop, f.frameHalf]),
      box('runner', 'frame', [f.back, 0, f.frameHalf - grain], [frameFront, grain, f.frameHalf]),
      box('belt_anchorage', 'frame', [f.back, grain, f.frameHalf - 2 * grain], [f.back + 0.06, grain + 0.08, f.frameHalf - grain]),
      box('tip_catch', 'frame', [f.back, f.frameTop - 0.06, f.frameHalf - 2 * grain], [f.back + 0.08, f.frameTop, f.frameHalf - grain]),
    ]) + [
      box('cross_tube_front', 'frame', [frameFront - grain, f.frameTop - grain, -(f.frameHalf - grain)], [frameFront, f.frameTop, f.frameHalf - grain]),
      box('cross_tube_rear', 'frame', [f.back, f.frameTop - grain, -(f.frameHalf - grain)], [f.back + grain, f.frameTop, f.frameHalf - grain]),
    ] + [
      local z = -(f.frameHalf - grain) + (i + 1) * 2 * (f.frameHalf - grain) / 6;
      box('spring_' + i, 'frame', [f.back + grain, f.frameTop - grain, z - grain / 2], [frameFront - grain, f.frameTop, z + grain / 2])
      for i in std.range(0, 4)
    ];
    [
      // A steel frame on runners and a cushion.
      part('_front_seat', 'front seat', frontFrame + [
        box('cushion', 'vinyl', [f.cushion.back, f.frameTop, -f.half], [f.cushion.front, f.cushion.top, f.half]),
      ], byPiece=byKind(frontFrame), anchors={ hips: ['cushion', f.hips] }, motion=k.motion.slide('fore', f.slide)),
      part('_front_seat_back', 'front seat back', [
        k.prism('back', 'vinyl', [
          [f.cushion.back - f.thick, f.frameTop],
          [f.cushion.back, f.frameTop],
          [f.cushion.back - f.lean, f.top],
          [f.cushion.back - f.lean - f.thick, f.top],
        ], [-f.half, f.half]),
      ] + frontBack + frontPins, byPiece=byKind(frontBack), motion=k.motion.hinge(frontPins, 'fore', f.tip)),
      // A pressed steel pan and a cushion three places wide.
      part('_rear_bench', 'rear bench', [
        box('pan', 'frame', [-r.depth, 0, -r.half], [0, r.pan, r.half]),
        box('cushion', 'vinyl', [-r.depth, r.pan, -r.half], [0, r.cushionTop, r.half]),
      // Tipping on its front foot, the bench's middle first rises, as its back comes up off the floor.
      ] + tipPins, motion=k.motion.hinge(tipPins, 'up', r.tip)),
      // The front face stands against the cushion's back up to the hinge and leans back from there.
      part('_rear_squab', 'rear squab', [
        k.prism('squab', 'vinyl', [
          [-r.depth - r.thick, r.pan],
          [-r.depth, r.pan],
          [-r.depth, r.cushionTop],
          [-r.depth - r.lean, r.top],
          [-r.depth - r.lean - r.thick, r.top],
        ], [-r.half, r.half]),
      ] + squabFrame + foldPins, byPiece=byKind(squabFrame), motion=k.motion.hinge(foldPins, 'fore', r.fold)),
    ],
}
