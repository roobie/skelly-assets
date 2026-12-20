---
read_if:
  - you add or change a kind of motion, a stop, or how a motion is posed or reflected
  - you need a part's pose at a clock outside the vehicle build, such as a gun part or the showcase
  - you wonder why the motion type and math are not in thing-core or construct
  - you turn a value, such as a speed, into the clock of the needle that shows it
---

# motion

`@skelly/motion` holds the type of a part's motion and the math that poses, shares and reflects it. Vehicles, guns
and the showcase must play one motion the same way, and each has a different dependency stack, so the type and math
sit below all of them in one file that imports nothing. Importing nothing is also what lets the showcase ship it to a
browser with its types stripped; see `site/build.mjs`.

The schema that validates the type stays with the model envelope in `thing-core`, which checks its own `MotionSchema`
against this type, so the two cannot drift. The pins and bounds a build derives shares from are not here: only the
build has them, so it hands `shareStages` the measured moves.

A reflection, a placement and a change of unit are one transform of a motion, so one function applies them all and a
consumer never mirrors by hand; see `src/motion.ts`, `transformMotion`.

A turn spins a part both ways from rest, so its clock runs out to one lock and back through rest to the other rather
than linearly to one end, and it is its motion's only stage; see `src/motion.ts`, `turnAt` and `TURN_STOPS`, and
`docs/decisions/0026-turn-motion.md`. A steer is an angle, which `turnClock` turns into the clock that poses it and
`turnDegrees` reads back, so a consumer never eases a turn's clock itself. Both take a motion as the schemas pass it
and enforce no cap of their own. A part that spins without end, such as a winch drum or a fan, is authored as one
turn, `turns: 1` and no less, and a consumer wraps its growing angle to [0°, 360°) before `turnClock`. Nothing may ride
it, it may ride no part moving on the same clock unless that part comes round too, and a carrier on a clock of its
own or surroundings that change need clearing of their own (`docs/decisions/0026-turn-motion.md`).

What a part's motion shows, such as a needle's speed, sits in a file of its own, `src/indication.ts`, since it says
what a motion means rather than how it moves and the showcase, which ships `src/motion.ts`, never reads it. One
function turns a value into the clock that shows it, `indicatedClock`, so every consumer reads a dial's scale alike;
see `docs/decisions/0029-indicated-value.md`.
