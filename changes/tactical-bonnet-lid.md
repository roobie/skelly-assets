---
type: breaking
---
The light tactical vehicle's bonnet is a lid that opens on a hinge at the windscreen; its face, sides and arches are a
new part that stays on the vehicle. The vehicle's total mass is unchanged.

The hinge's place, the 55° stop and the split of the mass are estimates.

Upgrade:
- Give the item of `light_tactical_vehicle_bonnet` an `opening`, since it now has an `open` stop.
- Make an item for the new part `light_tactical_vehicle_front_body` and fit it at the new `front_body` site of
  `light_tactical_vehicle`. It does not open.
- In wrecks, `front_body` stays with the hull: it does not go missing with the bonnet.
- If you say what holds each part on, `front_body` sits on `hull`, and the grille, both headlamps and both side lamps
  now sit on `front_body`. A battery behind `bonnet` stays behind `bonnet`.
- The bonnet keeps its id but is only the top with its raised crown, the nose slope and the louvres. Move anything you keyed to it for the
  face, the sides or the front wheel arches to `light_tactical_vehicle_front_body`.
- Refresh any masses you copied: the bonnet is 61 kg, down from 95 kg, and `front_body` is 34 kg.
