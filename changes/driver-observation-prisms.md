---
type: breaking
---
Three vehicles have periscopes to look through: the drivers of the tracked infantry fighting vehicle, the main battle tank and the wheeled troop carrier, and the two benches of the troop carrier. The new fittings are `cv9040_driver_prism`, `cv9040_driver_side_prism`, `mbt_driver_prism`, `mbt_driver_side_prism`, `apc_driver_prism`, `apc_driver_side_prism` and `apc_bench_prism`. A model's sidecar may now list `observations`, each an inside pane, an outside glass, an eye relief and the direction and field of the picture.

On each of the three, the sites `driver_periscope_0`, `driver_periscope_1` and `driver_periscope_2` take the vehicle's own driver fittings in place of `apc_periscope` (the side one mirrored at 0, the forward one at 1, the side one at 2), and the hull has a sealed insert under each periscope. The troop carrier's `periscope_rear_near` and `periscope_rear_far` take `apc_bench_prism`, stand further aft and further inboard, and look out sideways. The tracked vehicle's headlamps sit lower down the glacis and further inboard. The tank's driver bank stands a little to the driver's right of the hatch's middle, clear of the ammunition rack.

The figures are game choices, not those of a real instrument: a 70° by 30° picture looking 5° down, the driver's side ones 40° out, and an eye 0.1 m from the pane. Each fitting weighs what the APC periscope does.

Upgrade:
- Accept and validate the optional `observations` in a model's sidecar before loading these assets: a reader that refuses unknown fields refuses the new sidecars.
- If you map the vehicles' parts to sites yourself, place the new fittings at the periscope sites as above.
