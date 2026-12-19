---
type: breaking
---
A painted severed part's `COLOR_0` holds its voxel shade clamped to 0..1, as glTF requires of a vertex colour, and the
shade itself, which the light shades exceed, is in a new `_SHADE` attribute.

Upgrade:
- Multiply a repainted severed part's finish by `_SHADE` instead of `COLOR_0`, as you do a painted actor's shade in
  `_PAINT`; the attribute is on the primitives whose material has `extras.paintable`. In three.js it arrives as
  `_shade`.
