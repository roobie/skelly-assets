---
type: changed
---
The APC's, the CV9040's and the main battle tank's driver's hatches are wider, so the roof opening fits a crew
member: each lid is 0.84 m across over a 0.715 m hole, and the roof round every round hatch is cut finer, so its
baked collision reaches less far into the opening. The APC's driver's hatch is a model of its own,
`apc_driver_hatch`, at its `driver_hatch` site; its other hatches stay `apc_hatch`. The CV9040's and the tank's
driver's hatches stand 0.12 m and 0.11 m further back, so the periscopes ahead of the wider lid stay on the roof.

The roof opening's clearance is the largest circle at roof level that misses every collision box of the vehicle's
parts, the lid at its open stop, measured on the baked lattice: about 0.665 m on the APC and the CV9040 and
0.654 m on the tank, against about 0.38 m and 0.37 m before. Above the roof, a forward-facing turret still blocks
the CV9040's and the tank's driver's hatch, as before; the turret turns aside for the crew to pass.
