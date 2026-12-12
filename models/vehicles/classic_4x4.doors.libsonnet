// What the classic 4x4 fits inside each front door of the shared body (`car-body.libsonnet`, `s.partPieces`): the glass's
// run channels down its front and rear edges and the lift channel under its foot, the window winder's backplate and arm
// that raise it, the lock at the door's rear edge beside its handle, and a hinge inside the door at each of its pins.
// All stand a voxel deep between the door's trim and its skin, so none shows; their sections, plate gauge and fills
// are estimates for their kinds of part, as no source gives the early two-door's.
local k = import 'kit.libsonnet';
local box = k.box;
local m = import 'classic_4x4.materials.libsonnet';
local s = import 'classic_4x4.spec.libsonnet';
local fittings = import 'classic_4x4.fittings.libsonnet';
local g = k.grain;
// The voxel between the trim and the skin, inside the glass's outer face.
local z = [s.paneZ[1] - g, s.paneZ[1]];
local channel = m.steelRun(50);
{
  pieces(drawn):
    local of(id) = k.bounds([p for p in drawn if p.id == id][0]);
    local glass = of('glass');
    local trim = of('trim');
    local front = glass.max[0];
    local back = trim.min[0];
    local low = trim.min[1];
    local high = trim.max[1];
    local mid = (back + front) / 2;
    local plateTop = low + 0.3;
    local hinge(id) = local pin = of(id); local y = (pin.min[1] + pin.max[1]) / 2;
      box(id + '_leaf', 'trim', [trim.max[0] - 0.06, y - 0.04, z[0]], [trim.max[0], y + 0.04, z[1]]);
    [
      box('run_channel_front', 'trim', [front - g, low + 0.1, z[0]], [front, high, z[1]]),
      box('run_channel_rear', 'trim', [back, low + 0.1, z[0]], [back + g, high, z[1]]),
      box('lift_channel', 'trim', [back + g, high - g, z[0]], [front - g, high, z[1]]),
      box('winder_plate', 'trim', [mid - 0.1, low + 0.1, z[0]], [mid + 0.1, plateTop, z[1]]),
      box('winder_arm', 'trim', [mid - g / 2, plateTop, z[0]], [mid + g / 2, high - g, z[1]]),
      box('lock', 'trim', [back + g, high - 0.17, z[0]], [back + g + 0.06, high - 0.07, z[1]]),
      hinge('hinge_a'),
      hinge('hinge_b'),
    ],
  // The channels are 1 mm steel channel 20 by 15 mm, the arm a 25 by 4 mm flat bar, the backplate 1.5 mm steel; the
  // lock fills about three tenths of its case and each hinge's leaves and knuckle half its box. The door's seal runs
  // round the edge of its trim, which carries its armrest and check strap; its glass carries the window's and the quarter
  // vent's frames (`classic_4x4.fittings.libsonnet`).
  materials: {
    trim: m.plasticTrim + m.doorSeal + { itemsKg: fittings.doorTrim },
    glass: m.sealedGlass + { itemsKg: fittings.doorFrames },
    run_channel_front: channel,
    run_channel_rear: channel,
    lift_channel: channel,
    winder_plate: m.plate,
    winder_arm: m.steelRun(100),
    lock: m.steelFill(0.3),
    hinge_a_leaf: m.steelFill(0.5),
    hinge_b_leaf: m.steelFill(0.5),
  },
}
