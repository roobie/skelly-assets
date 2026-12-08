---
type: added
---
A model's `motion` can have a `turn` stage, which spins a part both ways from rest about an axis drawn through its pins
to a `lock` in degrees each way, as a steering wheel does. A turning part's stops are `rest`, `first_lock` and
`second_lock`, and it has no `open` stop; see `docs/decisions/0026-turn-motion.md`.
