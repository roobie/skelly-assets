// A short, upright two-door 4x4 after the 1970s two-door estates: 4.45 m long, 1.8 m wide and 1.8 m tall, with a
// 2.54 m wheelbase, a low waist under deep near-vertical glass, a flat bonnet and a long rear overhang. Metres in the
// vehicle frame.
{
  rear: -2.345, front: 2.08, side: 0.9, skin: 0.835, sill: 0.4, floor: 0.52, waist: 1.15625, roof: 1.76,
  rearAxle: -1.2, frontAxle: 1.34, arch: 0.46, archTop: 0.88,
  cowl: 0.6, aPost: 0.7, aLean: 0.2,
  bRear: -0.62, bFront: -0.52, rearDoor: -0.74, rearDoorArch: -0.74,
  cWaist: -1.3, cLean: 0.01, cWidth: 0.14, tailWaist: -2.225, dLean: 0.03,
  hatchSide: 0.66, glassIn: 0.77, glassOut: 0.86, rearFloorFront: -0.74,
  // The tailgate's lower half stands on the rear bumper's top, and lies open on it level with the load space's floor,
  // which stands its thickness over the sill from the tail to behind the rear bench. The rear bumper's heights are the
  // early two-door's; the front bumper keeps its own (`classic_4x4.pressings.libsonnet`).
  rearSill: 0.8125, bumperLow: 0.65625 - self.lift, bumperTop: self.rearSill - self.lift,
  loadDeck: { front: -1.4375, top: 0.875 },
  // The bonnet stays two voxels over the waist as far forward as the V8 under it reaches, then falls toward the nose as
  // the early two-door's does; its top at the nose lands on a voxel line, so the slam panel's header meets it as on
  // every car of the body.
  hoodBack: 1.21875, hoodBreak: 1.605, hoodFall: 0.3125, lampTop: 1.0625,
  tumble: 0.0625, lift: 0.22, slamHalf: 0.835, twoDoor: true, archLiner: true, bumperPaint: 'steel-bright',
  // The wheels stand on their tyres, 1.486 m apart across the car.
  hub: (import 'spare-carrier.libsonnet').wheels.wheel_205r16.outer, wheelZ: 1.486 / 2,
  // At the 35-degree inner lock that an 11.3 m turning circle gives on this wheelbase and track, a front tyre swung
  // about its swivel housing comes within 0.42 m of the centreline, no higher than its top. The front arch's inner wall,
  // the chassis legs and the inner wings stand inboard of that, and stop under the engine's exhaust manifolds.
  frontWell: { face: 0.40625, top: 0.78 }, railHalf: 0.375, legOuter: 0.40625, towerOuter: 0.40625, towerTop: 0.84,
  // The prop shafts run under the axles' line at the pinions' height. The gearbox carries its transfer case behind and
  // under it, on its right as the early two-door's did (Autocar 1970), which is the near side: the rear shaft leaves the
  // case on the centreline and the front shaft leaves an output on the near side, straight forward to the front axle's
  // differential beside the sump.
  shaftY: self.hub - 0.072, gearboxBase: 0.45, transferX: [0.1, 0.5],
  shellMass: 830, paint: 'paint-cream',
}
