---
type: added
---
Vehicles declare the doorways and hatches their seats are reached through as openings, each bound to the closure that shuts it and proved clear by the build's opening check; `docs/decisions/0028-vehicle-openings.md` says what a consumer reads.

An opening bound to no closure is open by design, as the army jeep's side cut-outs are. Not yet declared: the minivan's sliding rear door, the armoured cupola and the main battle tank's hatches, each with its reason in `tools/test/seat-entries.test.mjs`; and the raked upper part of the cab-over field car's rear door, whose lower part is declared and whose reason is in `models/vehicles/cab_over_field_car.libsonnet`.
