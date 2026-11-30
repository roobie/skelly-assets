---
type: added
---
Opted-in zombie bodies carry skin/hair area indices and voxel shade in `TEXCOORD_4`, with their own `extras.paintAreas` name table. Their cut parts and flesh chunks mark paintable finish materials; clothing, gore and cut faces stay unpainted.

Upgrade:
- Read body indices as zero (unpainted) or one-based into the node's name table; preserve baked colours as fallback. The shade component carries information, not a settled painted-skin shading policy.
- Read cut-part material `extras.paintable` and sidecar `paintable` areas through the ordinary thing paint path; copy the resolved body's finish map at cut time in the consumer.
- Custom mob rows opt in with `paint: true` for the sheet's shared `paint.areas`, or provide their own map. Unopted bodies keep their existing GLBs; acid zombies, amalgams and bestiary rows remain unopted.
