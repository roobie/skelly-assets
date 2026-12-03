---
type: added
---
Every mob has a rigged GLB in its pack's `<pack>.rigged` companion pack, named by the manifest entry's `rigged`: the
mesh skinned to its bones, with each clip as a glTF animation named by its clip path, ready for an engine that plays glTF. A clip
whose `extras.clip.cursor` is `progress` runs over 0 to 1 s standing for its progress, so scrub it rather than play it.
