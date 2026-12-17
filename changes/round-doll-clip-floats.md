---
type: changed
---
The doll's wield and locomotion clips write each frame's root and rotations to seven places, so the clips files a game
downloads are smaller: `doll.melee.json` 2593115 to 1680352 bytes, `doll.guns.json` 2334081 to 1511437 and
`doll.locomotion.json` 102717 to 65579. A rotation is no longer exactly unit length but within 1e-7 of it, inside
the 1e-6 a game checks each frame rotation against. There is no measurable change to build time.
