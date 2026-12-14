---
type: changed
---
The intact hatchback now carries brakes at all four corners, closing the remaining `92.5 mm` smooth gap between the front strut bearings and rear axle stubs (`|z| = 0.6875 m`) and the `wheel_205_55r16_steel` rim faces (`|z| = 0.78 m`). Previously the car had no brake fittings, leaving its wheels hanging clear of the hubs in both exports.

- Eight compact brake fittings are added to `models/vehicle-blueprints/hatchback.json` at the wheel kit's centre-datum site ids (coincident with the four wheel sites, with no `service` metadata): `front_wheel_brake_disc_near` / `_far` (`brake_disc_compact`, `5.5 kg` each) and `front_wheel_caliper_near` / `_far` (`brake_caliper_compact`, `0.8 kg` each), each `supportedBy` the `front_strut_*` on its side; `rear_wheel_brake_drum_near` / `_far` (`brake_drum_compact`, `4.9 kg` each) and `rear_wheel_brake_shoes_near` / `_far` (`brake_shoe_assembly_compact`, `2.0 kg` each), each `supportedBy` `rear_axle`.
- In both exports the front disc hats bear on the strut bearings, the caliper housings bear on the strut caliper lugs, the rear backing plates bear on the axle stubs, and the disc hats and drum faces seat flush on the rim hubs, with zero new overlaps and full-turn wheel clearance (`≥ 22.49 mm` smooth, `≥ 8.94 mm` front / `≥ 16.97 mm` rear voxel).
- Fitting the four brake stacks adds `2 × (5.5 + 0.8 + 4.9 + 2.0) = 26.4 kg`, taking the hatchback from `676.9 kg` (front axle `401.9 kg`, rear axle `275.0 kg`, `59.4 %` front) to `703.3 kg` (front axle `414.4 kg`, rear axle `288.9 kg`, `58.9 %` front).
- Every other blueprint, `crashed_hatchback`, and every placement vehicle is unchanged.

Inherited figures kept unchanged are the four wheel sites (`x = 1.24 m` front, `-1.27 m` rear, `y = 0.316 m`, `|z| = 0.75 m`), `wheel_205_55r16_steel`'s `30 mm` rim brake face, the `31.25 mm` voxel grain, and the strut/axle hub planes (`|z| = 0.6875 m`, caliper lug `|z| = 0.65625 m`). The compact brake dimensions, wall gauges, fill fractions, and resulting geometry-derived masses (`26.4 kg` total) are unsourced estimates from the `compact` brake class rather than donor specifications.
