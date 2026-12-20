---
type: added
---
`motions/doll.rig.json` and `dolls/ual.rig.json` carry `eye`, `{ "bone": "head", "at": [x, y, z] }` (UAL's bone is
`"Head"`): the point the doll looks from, in metres in that bone's node frame. Parent a first-person camera to that node
at `at`, not at the midpoint of the bust's `eye_left` and `eye_right` anchors: `at` is the eyeballs' centre, 22 mm
behind that midpoint and 0.4 mm above it.
