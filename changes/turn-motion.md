---
type: added
---
A model's `motion` can have a `turn` stage, which spins a part both ways from rest about an axis drawn through its pins
to a `lock` in degrees each way, at most 1080, as a steering wheel does. A turning part's stops are `rest`,
`first_lock` and `second_lock`, and it has no `open` stop. Its clock goes out to the first lock and back past rest to
the second, so a game steers it by angle, through the motion package's `turnClock`, and reads its exported `swing` as
a limit along that clock rather than one for each way: the exported clear prefix establishes no clearance on the side
it does not cover. A part that spins without end, such as a fan, is authored with `turns: 1`, a lock of 360 either way, and a game wraps its angle
to one turn; see `docs/decisions/0026-turn-motion.md`.
