---
type: breaking
---
The tracked infantry fighting vehicle's (`cv9040`) driver sits under the driver's hatch, which used to open onto the
engine. Its engine is now a narrower vee beside the seat, of the same mass; the hatch and periscopes have not moved.

The engine's 1,450 kg is that of the heavy V8 it replaces; the vee's 1.15 by 0.6 by 1.0 m and the seat's 2 cm step
inboard of the hatch are packaging estimates, not a Strf 9040's figures.

Upgrade:
- Take `cv9040`'s placements again: `driver_seat` and the engine's sites have moved, so move any seat, view or
  interaction offset of your own with them.
- Where you name the parts of this vehicle's engine, import `engine_v8_diesel_narrow_core`, `alternator_plant`,
  `starter_motor_plant`, `air_box_plant`, `fuel_pump_plant` and `drive_belt_plant` in place of
  `engine_v8_diesel_heavy_core`, `alternator_heavy`, `starter_motor_heavy`, `air_box_heavy`, `fuel_pump_heavy` and
  `drive_belt_heavy`. `radiator_truck` stays. `engine_v8_diesel_heavy` and its parts are unchanged for other vehicles.
