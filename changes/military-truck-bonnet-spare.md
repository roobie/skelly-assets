---
type: breaking
---
The military truck's bonnet opens, and its spare is its own road wheel in a carrier that lets it come off.

The hinge's place at the cab is a guess. A page on the Ural-4320's cab and panels
(https://uzst.ru/poleznaya-informaciya/poleznaya-informaciya-po-avtomobilyam-ural/instrukcii-po-ekspluatacii-avtomobilej/ural-4320/kabina-operenie-i-platforma)
calls its bonnet an alligator one opening 90°, without saying where it hinges. The 55° stop and the carrier's mass are
estimates.

Upgrade:
- Give the item of `military_truck_bonnet` an `opening`, since it now has an `open` stop.
- Add a storage item for `military_truck_spare_wheel_carrier`, and stow `military_truck_wheel` in its `wheel` slot at
  the `spare_wheel` site.
- Drop `military_truck_spare_wheel`: the spare is `military_truck_wheel`.
