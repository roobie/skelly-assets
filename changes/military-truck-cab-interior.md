---
type: breaking
---
The military truck's cab, shared by `military_cargo_truck` and `military_ambulance`, is fitted out after the Ural-4320. It has a separate driver's seat and a two-seat bench, a big near-flat steering wheel on a steeply raked column, and a gear lever, a transfer-case lever and a handbrake on the gearbox hump. The painted dashboard has a glovebox and a grab bar, and its instrument board carries six round gauges, warning lamps, toggles and a switch panel at its own 4 mm grain. The cab also gets clutch, brake and accelerator pedals, sun visors, a dome lamp, and a pull and window winder on each door. New parts: `military_truck_instruments`, `military_truck_steering_wheel`, `military_truck_levers`, `military_truck_driver_seat` and `military_truck_bench`.

Upgrade:
- The sites `seat_near` and `seat_far` (part `front_seat`) are now `driver_seat` (on the far side, the driver's) and `bench` (the near side, two places); look up seats and occupants there.
- The site `gear_lever` (part `gear_lever`) is now `levers`; the site `steering_wheel` now holds `military_truck_steering_wheel` instead of `steering_wheel`. The new site `instruments` holds the gauge board.
