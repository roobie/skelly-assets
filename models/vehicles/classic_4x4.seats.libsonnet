// The classic 4x4's seats, as the early two-door's (1970–79): vinyl over a plain frame, no head restraints. Each front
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
  // The back tips forward as far as clears the steering wheel, which stands close over the driver's knees.
  tip: 34,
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
    local part(suffix, label, pieces, anchors={}, motion=null) = k.compound('classic_4x4' + suffix, k.weigh(pieces, materials), pieces, finish, anchors, motion) + { title: title + ' ' + label };
    local f = front;
    local r = rear;
    local frontPins = hinge([f.cushion.back, f.cushion.top], f.half);
    local foldPins = hinge([-r.depth, r.cushionTop], r.half);
    local tipPins = hinge([0, 0], r.half);
    [
      // A steel frame on runners and a cushion.
      part('_front_seat', 'front seat', [
        box('frame', 'frame', [f.back, 0, -f.frameHalf], [f.cushion.front - 0.02, f.frameTop, f.frameHalf]),
        box('cushion', 'vinyl', [f.cushion.back, f.frameTop, -f.half], [f.cushion.front, f.cushion.top, f.half]),
      ], anchors={ hips: ['cushion', f.hips] }, motion=k.motion.slide('fore', f.slide)),
      part('_front_seat_back', 'front seat back', [
        k.prism('back', 'vinyl', [
          [f.cushion.back - f.thick, f.frameTop],
          [f.cushion.back, f.frameTop],
          [f.cushion.back - f.lean, f.top],
          [f.cushion.back - f.lean - f.thick, f.top],
        ], [-f.half, f.half]),
      ] + frontPins, motion=k.motion.hinge(frontPins, 'fore', f.tip)),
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
      ] + foldPins, motion=k.motion.hinge(foldPins, 'fore', r.fold)),
    ],
}
