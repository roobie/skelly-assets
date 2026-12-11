---
type: breaking
---
`classic_4x4`'s `door_mirror_near` and `door_mirror_far` now ride the front doors and swing open with them, as on the later door-mirror cars. Each one stands on its door's upper front corner, at the foot of the door glass just behind the A-pillar, 0.375 m forward and 1.125 m up, so the door's 65° swing carries it back and out, away from the pillar.

Upgrade:
- Have `classic_4x4`'s `door_mirror_near` and `door_mirror_far` ride `front_door_near` and `front_door_far`, and place them where the placements export puts them, wherever you name `classic_4x4`'s sites, such as https://github.com/roobie/skelly, `packages/mods/skelly.ground-vehicles/vehicles.jsonnet`, `classic4x4Supports`.
