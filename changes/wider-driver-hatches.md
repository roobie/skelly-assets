---
type: changed
---
The APC's, the CV9040's and the main battle tank's driver's hatches are wider, so a crew member climbs through the
open hatch: each lid is 0.84 m across over a 0.715 m hole, and the roof round every round hatch is cut finer, so its
baked collision no longer reaches into the opening. The APC's driver's hatch is a model of its own,
`apc_driver_hatch`, at its `driver_hatch` site; its other hatches stay `apc_hatch`. The CV9040's and the tank's
driver's hatches stand 0.12 m and 0.11 m further back, so the periscopes ahead of the wider lid stay on the roof.

The clear opening is the largest circle that misses every collision box of the vehicle's parts near the open
hatch, the lid at its open stop: 0.665 m for both, against 0.38 m before. It keeps a vehicle grain over a person's
shoulders wherever the voxel lattice falls, since each box edge sits on that lattice.
