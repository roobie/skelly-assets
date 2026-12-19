---
type: added
---
A doll's rig file, such as `motions/doll.rig.json`, carries `eye`: `{ "bone": "head", "at": [x, y, z] }`, the point the
doll looks from, in metres in that bone's node frame. Parent a first-person camera to the bone's node at `at` instead
of taking the midpoint of the bust model's `eye_left` and `eye_right` anchors; in the doll's rest frame it is
`head + node.rotation · at`, with `head` and `node.rotation` from the same bone. A doll without a face to look from, the
UAL doll, has no `eye`.

It is the eyeball centre, which lies 22 mm behind the anchor midpoint and 0.4 mm above it, so a camera moved onto it
sits that much further back.
