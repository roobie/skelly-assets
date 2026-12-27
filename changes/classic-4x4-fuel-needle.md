---
type: breaking
---
The classic 4x4's fuel needle works: it is its own part, `classic_4x4_fuel_needle`, at the new site `fuel_needle`, and it shows how full the tank is.

The part weighs 0.002 kg. It sweeps from `rest` (empty) to `full_scale` (full), and its model entry's `indicates` has the new quantity `fuel_level` in the unit `full`, the share of a full tank from 0 to 1; `indicatedClock` in `@skelly/motion/indication` gives the clock that shows it. `classic_4x4_instruments` loses the fuel needle it had drawn into the `gauges` dial, and now weighs 1.098 kg (was 1.1 kg); the water temperature needle stays. The needle is shorter than the other needles, so it keeps clear of the marks it points at. The scale is uneven: the first tenth of the tank takes three tenths of the sweep, so that a few litres stand off the empty mark, while empty, half and full stand at their marks. No source gives the dial's scale, the needle's mass or its length, which are estimates.

Upgrade:
- First add the quantity `fuel_level` and its unit `full` everywhere you list what a dial can show: checks of a model entry's `indicates`, tables with a row for every `Quantity` of `@skelly/motion/indication`, and the readings you pass for every quantity, also for vehicles without this needle and in tests. In https://github.com/roobie/skelly these are `packages/presentation/src/vehicle/cab.ts`, `DIAL_UNITS` (`fuel_level: { full: 1 }`) and `GaugeReading`, and each place that builds a `GaugeReading`.
- Give the reading the tank's share of full, 0 to 1. Code that already turns any needle by its `indicates` through `indicatedClock` needs nothing more; otherwise call it with the needle's `indicates` and that share.
- Place `classic_4x4_fuel_needle` at the site `fuel_needle` of `classic_4x4.placements.json`, resting on `instruments`, such as in https://github.com/roobie/skelly, `packages/mods/skelly.ground-vehicles/vehicles.jsonnet`, `classic4x4Supports`, with its model import and parts list entry.
