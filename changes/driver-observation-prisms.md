---
type: breaking
---
The tracked infantry fighting vehicle's driver has periscopes to look through: `cv9040_driver_prism` ahead and `cv9040_driver_side_prism`, mirrored for the far side, looking out. A model's sidecar may now list `observations`, each an inside pane, an outside glass, an eye relief and the direction and field of the picture. Its sites `driver_periscope_0`, `driver_periscope_1` and `driver_periscope_2` take the new fittings (the side one mirrored at 0, the forward one at 1, the side one at 2) in place of `apc_periscope`, its headlamps sit lower down the glacis and further inboard, and its roof has a sealed insert under each periscope.

The figures are game choices, not those of a real instrument: a 70° by 30° picture looking 5° down, the side ones 40° out, and an eye 0.1 m from the pane. Each fitting weighs what the APC periscope does.

Upgrade:
- Accept and validate the optional `observations` in a model's sidecar before loading these assets: a reader that refuses unknown fields refuses the two new sidecars.
- If you map the vehicle's parts to sites yourself, place `cv9040_driver_prism` and `cv9040_driver_side_prism` at its driver periscope sites as above.
