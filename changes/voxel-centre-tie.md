---
type: breaking
---
A face lying exactly on a row of voxel centres is drawn the same on every sample line: the solid keeps that row at its face further from the origin and leaves it at the nearer one, so such a face no longer zigzags and a plate on one side of the origin is as thick as authored. A plate with both faces on rows of centres that straddles the origin keeps both rows, one voxel more than authored, as before. About a third of the voxel models (1,681 of 5,014) move a face by one voxel, and with it their collision boxes, centres of mass and, for 43 models, `grip.at` (by up to 4 mm); the smooth copies are unchanged. No id, node, anchor name or file path changes.

Upgrade:
- Read collision boxes, centres of mass and `grip.at` from the new sidecars; update any number copied from an old one, and regenerate anything baked from them, such as snapshots, navigation or placement data.
