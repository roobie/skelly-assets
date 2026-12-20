---
type: breaking
---
The doll rig files no longer carry a top-level `frame: "model"`: their fields are in different frames, so no one
value was true of the file, and the manifest schema's doc of `rig` names each field's frame.

Upgrade:
- Stop reading the top-level `frame` of `motions/doll.rig.json` and `dolls/ual.rig.json`, and drop it from any schema
  that requires it, as https://github.com/roobie/skelly, `packages/engine/src/core/schema/wieldMotions.ts`,
  `DollRigSchema` does; each field's doc names its frame.

`motions/doll.rig.json` 57,650 to 57,634 bytes, `dolls/ual.rig.json` 62,902 to 62,886 bytes.
