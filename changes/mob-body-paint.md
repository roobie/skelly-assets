---
type: added
---
Opted-in zombie bodies add skin/hair indices (zero unpainted, otherwise one-based into node `extras.paintAreas`) and voxel shade in `TEXCOORD_4`, retaining baked colours as fallback; body sidecar `paintable` and per-pack `actors/index.json` list drawn areas, while cut parts and flesh chunks use ordinary material/sidecar area marks.
Paint consumers multiply finish colour by baked shade (`TEXCOORD_4.y` on bodies, `COLOR_0` on painted parts; absent means 1): painted part files of opted rows change to carry shade separately, while clothing, gore and cut faces stay unpainted and unopted body/part GLBs stay unchanged.
