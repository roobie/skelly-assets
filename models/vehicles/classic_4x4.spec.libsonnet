// A short, upright two-door 4x4 after the 1970s two-door estates: 4.45 m long, 1.8 m wide and 1.8 m tall, with a
// 2.54 m wheelbase, a low waist under deep near-vertical glass, a flat bonnet and a long rear overhang. Metres in the
// vehicle frame.
{
  rear: -2.345, front: 2.08, side: 0.9, skin: 0.835, sill: 0.4, floor: 0.52, waist: 1.15625, roof: 1.76,
  rearAxle: -1.2, frontAxle: 1.34, arch: 0.46, archTop: 0.88,
  cowl: 0.6, aPost: 0.7, aLean: 0.2,
  bRear: -0.62, bFront: -0.52, rearDoor: -0.74, rearDoorArch: -0.74,
  cWaist: -1.3, cLean: 0.01, cWidth: 0.14, tailWaist: -2.225, dLean: 0.03, rearSill: 0.84,
  hatchSide: 0.66, glassIn: 0.77, glassOut: 0.86, rearFloorFront: -0.74,
  // The bonnet stays two voxels over the waist, where the V8 under it holds it.
  hoodBack: 1.21875, hoodFall: 0.0, lampTop: 1.0625,
  tumble: 0.0625, lift: 0.22, grilleHalf: 0.38, grilleBars: true, slamHalf: 0.835, twoDoor: true, archLiner: true, bumperPaint: 'steel-bright',
  // The wheels stand on their tyres, 1.486 m apart across the car.
  hub: (import 'spare-carrier.libsonnet').wheels.wheel_205r16.outer, wheelZ: 1.486 / 2,
  shellMass: 830, paint: 'paint-cream',
}
