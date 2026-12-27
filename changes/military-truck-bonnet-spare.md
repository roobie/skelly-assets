---
type: breaking
---
The military truck's bonnet opens, and its spare is its own road wheel in a carrier that lets it come off. This changes
both the cargo truck and the ambulance; their total masses stay the same.

The hinge's place at the cab is a guess. A page on the Ural-4320's cab and panels
(https://uzst.ru/poleznaya-informaciya/poleznaya-informaciya-po-avtomobilyam-ural/instrukcii-po-ekspluatacii-avtomobilej/ural-4320/kabina-operenie-i-platforma)
calls its bonnet an alligator one opening 90°, without saying where it hinges. The 55° stop and the carrier's mass are
estimates.

Upgrade:
- Give the item of `military_truck_bonnet` an `opening`, since it now has an `open` stop.
- Name the new stowage word `wheel-military-truck` wherever you name the pockets of stowage slots.
- Make `military_truck_spare_wheel_carrier` a storage part whose container comes from its slots. On both vehicles it
  is fitted at the `spare_wheel` site instead of the old wheel, with `military_truck_wheel` stowed in its `wheel` slot.
  The site keeps its id but has moved: take its new `at` from each vehicle's placements, never the old wheel's.
- If you author what is stowed yourself instead of reading the placements' `stowed`, stow the wheel there, such as in
  https://github.com/roobie/skelly with `stowed={ spare_wheel: { wheel: 'military_truck_wheel' } }` for
  `releasedFittings`.
- Drop `military_truck_spare_wheel`, with anything keyed to it alone: the spare is `military_truck_wheel`.
- Refresh any masses or places you copied: the chassis is 1100 kg, the carrier 30 kg, the bonnet 60 kg, the grille
  65 kg, each wing 58 kg and the road wheel 175 kg.
