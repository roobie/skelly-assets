---
type: breaking
---
A mob's plain GLB is the rigged GLB without its skin: `COLOR_0` is RGB only, and what it packed into the colour's alpha
and into `TEXCOORD_1` to `TEXCOORD_5` has attributes of its own, so a glTF validator or a generic player reads it
correctly (it had no `TEXCOORD_0`, and an emissive above 1, as several mobs have, was an alpha outside 0..1).

Upgrade:
- Read a plain actor GLB's emissive from `_EMISSIVE`, no longer from the alpha of `COLOR_0`.
- Read its bone and neighbour bone from `_BONE` (was `TEXCOORD_1`), its crowd emission from `_CROWD_EMISSION` (was
  `TEXCOORD_2`), a fused mass's cell from `_CELL` (was `TEXCOORD_3`), a painted body's paint from `_PAINT` (was
  `TEXCOORD_4`) and a dressable body's wear region from `_WEAR_REGION` (was `TEXCOORD_5`). In three.js they arrive
  lower-cased, as `_bone` and so on.
