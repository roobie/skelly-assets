---
type: added
---
Opted-in zombie bodies add skin/hair indices (zero unpainted, otherwise one-based into node `extras.paintAreas`) and voxel shade in `TEXCOORD_4`, preserving baked colours as fallback without settling painted-skin shade use.
Cut parts and flesh chunks name areas through ordinary material/sidecar `paintable` marks; consumers can copy the body's finish map at cut time, while clothing, gore and cut faces stay unpainted and unopted bodies keep their GLBs.
