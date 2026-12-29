// An eight-wheeled armoured personnel carrier: 7 m long, 2.75 m across the wheels and the side plates. Metres in the vehicle frame.
// Its masses follow a BTR-80 without crew, fuel or ammunition, yet it weighs about 1.5 t under that 12.2 t: it is drawn
// about 15% smaller and does not model the water jet, winch, bulkhead and stiffeners, radios, filtration unit, batteries
// (it fits the shared 14 kg car battery for the real two of 72 kg), tools and spares.
{
  rear: -3.25, nose: 3.5, roof: 2.31, roofTop: 2.40625, floor: 0.82, belly: 0.62, shelf: 1.19,
  side: 1.3125, sideTop: 1.24, wall: 0.94,
  axles: [2.25, 1.0625, -0.9375, -2.125],
  hub: 0.522, wheelZ: 1.15,
  turretX: 0.25, driverX: 1.55, driverZ: -0.6,
  ring: { inner: 0.6, outer: 0.85, height: 0.1 },
  platePitch: 1.156, plateFirst: -2.7,
  // How far the ramp's pins stand off the centre line.
  rampPinZ: 0.5,
  // Degrees from closed, so the lowered ramp's lip rests on the ground.
  rampOpen: 127,
  // The roof hatches' round lids, and their `open` in degrees, so a raised lid leans back past upright and stays open.
  // The squad's hatches are a pair, the near one at `squadHatch`.
  hatch: { radius: 0.3, thickness: 0.05, open: 105 },
  // The driver's hatch is wide enough for the crew to climb through, and heavier with its lid's area.
  driverHatch: $.hatch { radius: 0.42, massKg: 49 },
  squadHatch: { x: -2.2, z: 0.72 },
  // The periscopes one looks through, as [x, z] in the roof. The driver's three stand ahead of the driver's lid, and the
  // driver sits so far under them that their hoods hang `stem` below the roof, just over the eye.
  periscopes: {
    driver: [[$.driverX + $.driverHatch.radius + 0.12, $.driverZ + (i - 1) * 0.32] for i in std.range(0, 2)],
    stem: 0.3125,
    // The driver's glass stands this much higher than a plain head's, so that the engine deck beside the hatch stays
    // out of the middle of the right-hand picture.
    rise: 0.072,
    // One over each bench, looking out over the side: aft of the cupola's ring, and inboard so that its hood clears the
    // rifle rack.
    bench: [-1.59375, 0.96875],
  },
  // The commander's cupola behind the turret: a ring of outer `radius` and `height` in metres, closed by a roof
  // hatch's lid.
  cupola: { x: -1.2, z: 0.6, radius: 0.36, height: 0.14 },
  paint: 'paint-olive',
}
