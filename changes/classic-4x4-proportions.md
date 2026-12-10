---
type: breaking
---
`classic_4x4` takes the proportions of the 1970–79 two-door Range Rover: 4.44 m over its bumpers (4,445 mm, [Wikipedia](https://en.wikipedia.org/wiki/Range_Rover_Classic)), 1.81 m to the roof (1,801 mm, Wikipedia), a waist 1.16 m up and overhangs of 0.75 m in front and 1.14 m behind (about 1.15 m and 0.74 m, measured off a side photo; the rear is what the length leaves), on its 2.54 m wheelbase and a 1.486 m track ([carfolio](https://www.carfolio.com/rover-range-rover-73304)). It rolls on the new `wheel_205r16`, 0.736 m across and 0.211 m wide (205 R16 Michelin XM+S, [Autocar 1970](https://www.autocar.co.uk/car-news/features/range-rover-mk1-1970-retro-road-test) and [Longstone](https://www.longstonetyres.co.uk/205r16-michelin-x-m-s.html)), and carries its spare on the new `spare_wheel_carrier_205r16`. The body, glass, tailgate, lamps, bumpers, axles, shafts, exhaust, fuel tank, hitch and spare move with the new nose, tail, waist and hubs; no id is retired, and `wheel_265_75r16` and its carrier stay for the other vehicles.

Upgrade:
- Name the stowage word `wheel-205r16` wherever you name the words a slot accepts, such as https://github.com/roobie/skelly, `packages/mods/skelly.ground-vehicles/vehicles.libsonnet`, `stowagePockets`.
