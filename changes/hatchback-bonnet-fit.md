---
type: changed
---

Closed the lateral gap between `hatchback_bonnet` and `hatchback_front_wing` on both sides while keeping the intact hatchback silhouette (`hb` proportions, cowl, roof, wheel sites, headlamps and rear geometry unchanged):

- Widened `hatchback_bonnet` skin to `[-hb.skin, hb.skin]` (`±0.80 m`), closing the 62.5 mm voxel / 40.0 mm smooth daylight gap per side against `hatchback_front_wing`.
- Moved the bonnet hinge axis to the top rear edge `[hb.aPost, hb.hood(hb.aPost)]` so the panel clears the A-posts and bulkhead across its 55° opening sweep, and set the bonnet section depth to `14 mm` so it clears the inherited `car_headlamp` tops (`0.80 m`).
- Sloped `hatchback_front_wing` rear top along `hb.hood(x)` continuously from the A-post to the nose and cut the lower nose back to `x = 1.95 m` below `y = 0.55 m` to clear `hatchback_front_bumper`.
- Adjusted local `hatchback_shell` under-bonnet interfaces only: lowered `slam_panel` top to `0.78 m` and sloped `strut_tower` forward of `x = 1.35 m` to `0.80 m` at `x = 1.70 m` so both separate from the closed bonnet without moving the front strut damper seat.
- Replaced flat hardcoded masses on `hatchback_bonnet` and `hatchback_front_wing` with geometry-derived `kit.weigh` estimates (estimated 0.8 mm steel outer skin with ~50% inner stiffening frame on the bonnet and single-skin 0.8 mm steel pressing on the wing, per `D-DMBJMY2ZKBO7NUTO` and `D-XWTEXYJZ67B6DO3C`; inherited envelope dimensions `hb` and `car_headlamp` placement retained without factory claims).
