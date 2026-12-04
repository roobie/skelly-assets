---
type: breaking
---
`rifle_assault` takes every rail optic but the hunting 3-9x on its upper rail, in place of its rail rear sight; the 5-25x and LPVO only once its front post is off. Its rail sights `ar15_rear_sight` and `ar15_rail_front_sight` are now attachments, fitted by default, that clamp only a Picatinny rail, so they also fit `rifle_ak` and `rifle_anti_materiel`; the generic rail sights gain the AR's rearmost handguard and foremost upper notches. The hunting 3-9x clamps scope bases, so it stays on `rifle_hunting` alone. A port node's `extras.port` names its size classes as a list, `sizeClasses` (was the single `sizeClass`): a part fits a site when they share one. The base ports of the holographic, 4x prism and thermal name `picatinny`, and the LPVO's and 5-25x's name `picatinny` and `scope-base`, since their rings are made for either. The ring feet of the thermal, 4x prism, 5-25x, 3-9x and LPVO are centred on the rail, so their collision boxes are 4 mm narrower. `rifle_assault`'s sidecar grows from 1.6 to 6.1 MB, from 8,694 to 33,731 compatibility pairs, nearly all of them two rail sights placed together.

Upgrade:
- Register an attachment item for each of `ar15_rear_sight` (48 g) and `ar15_rail_front_sight` (31.2 g), as for `rail_rear_sight`, importing their `ar15_rear_sight.model.json` and `ar15_rail_front_sight.model.json` sidecars among the attachment models; their sidecars no longer carry a part mass.
- Read a port's size classes from `extras.port.sizeClasses`, a list, in place of `extras.port.sizeClass`.
- Address their standalone models' nodes by their new names, `ar15-rear-sight:ar15-rear-sight` (was `ar15_rear_sight:rear-sight`) and `ar15-rail-front-sight:ar15-rail-front-sight` (was `ar15_rail_front_sight:rail-front-sight`).
