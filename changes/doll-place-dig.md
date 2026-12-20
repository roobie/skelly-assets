---
type: added
---
The bare-handed doll builds and breaks blocks: `doll.melee.json` gains `unarmed_strike_place` (the rear fist reaches down onto the top of the waist-high block ahead and slows to rest there, the block set at `hitAtSimSeconds`) and `unarmed_strike_dig` (the rear fist raised above the shoulder and hammered straight down onto that block's top, landing at `hitAtSimSeconds`). A block is a voxel of mork's world, half a metre (`VOXEL_METRES` in its `core/src/world/coords.rs`), the one ahead of the voxel the figure stands in the middle of, from 0.5 to 1 m up; the fist's underside meets its top at the hit, and no part of the body enters it in any frame. Both last 0.8 s, start and end in `unarmed_stance_guard` and keep its legs, so a game plays them over its walk in place of the jab.

`skelly.body/motions/doll.melee.json` grows from 1680352 to 1784831 bytes.
