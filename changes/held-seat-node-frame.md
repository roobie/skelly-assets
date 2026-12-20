---
type: breaking
---
A held clip's `held` seat in `motions/doll.melee.json` and `motions/doll.guns.json` is in its bone's node frame, as the
rig's `bind.rest` and `eye` are: `at` runs from the bone's head, and `at` and `turn` are turned by the node's inverse rest
rotation. The player's nodes rest unturned, so each `turn` is unchanged and each `at` moves by the hand's head, 33 cm.

Upgrade:
- held.at is now relative to the bone's head in its node frame: seat a held weapon under the bone's joint node by `at`
  and `turn`, no longer from the model's origin.

`motions/doll.melee.json` 1,680,352 to 1,680,317 bytes, `motions/doll.guns.json` 1,511,437 to 1,511,389 bytes.
