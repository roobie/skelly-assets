---
type: fixed
---
The stowage slot check now measures a slot's envelope against a box piece exactly, so a slot that sinks only a few millimetres into a box is reported at any grain, where it could go unseen before. A part that was passing may now fail `check-sources` with its real depth; shapes other than boxes are still sampled. A positive depth that rounds to zero millimetres reads as less than 1 mm.
