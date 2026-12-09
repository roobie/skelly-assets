---
read_if:
  - authoring a vehicle part that spins both ways about an axis, such as a steering wheel or a valve wheel
  - steering a turning part by angle in a game, or reading a turning part's exported swing
  - drawing the pins of a raked or slanted axis, or choosing how many turns a part locks at
  - reading a `turn` stage, or the `first_lock` and `second_lock` stops, in a consumer
  - mirroring, sharing the clock of, or swing-checking a part that turns
---

# 26. A part that spins both ways about a drawn axis turns to a lock each way

## Context

A steering wheel turns both ways from rest, about a column that is often raked, and its centre never moves. The two
kinds of stage `docs/decisions/0015-motion-as-content.md` set out cannot say that. A hinge opens one way, from rest to
an open stop of at most half a turn, and derives its sign from which way it carries the part's centre toward a hint;
a part spinning about its own centre carries its centre nowhere, and a steering wheel turns well past half a turn. A
site cannot rotate a part either, since it has only a position and a mirror, so the wheel is drawn already raked and
its motion has to turn it about the line it is drawn on.

## Decision

A third kind of stage, `turn`, spins a part about the line through its drawn pins, the same number of turns each way
from rest. See `tools/packages/motion/src/motion.ts`, `TurnStage`, and `models/vehicles/kit.libsonnet`,
`motion.turn`.

- **The axis is drawn, as a hinge's is.** A turn names its pins and the build derives its axis with `pinAxis`, which
  puts a line through two or more pin centres at any angle, so two small pins on a raked column draw a raked axis and
  nothing about the axis is written as numbers. One pin alone turns along its own axis, as a hinge's does.
- **It takes no sense hint.** A hint chooses the sign that carries the centre one way, and a turn goes both ways, so
  there is nothing for a hint to choose. A turn goes first the right-hand way about the line from its first pin to its
  last, and the exported stage's signed `lock` says which way that is. A part drawn about its axis, as a wheel is,
  carries its centre nowhere; one drawn off it orbits the axis, which the build allows, since nothing about the turn
  depends on where the centre lies.
- **The lock is authored in turns, at most three each way.** A row gives the turns each way from rest, a fraction
  allowed, so `turns: 1.5` locks at 540 degrees either side, the way a steering ratio is quoted. The export gives it in
  degrees, as a hinge's angle is, and a part that needs another lock uses a variant row, as for any stop (0015). The
  swing check sweeps every turn of a lock again, so a lock costs the check in proportion to its size, and no road
  vehicle's steering locks past three turns. The kit's `motion.turn`, the item schema, the exported motion's schema
  (`|lock| ≤ 1080`) and the swing check where it reads a vehicle's source rows all hold a turn to three turns
  (`TURN_LIMIT`, through `turnLockError` where a lock in degrees is read), so a mistyped lock fails the build rather
  than stalling it. `turnClock` and `turnDegrees` take a motion as those pass it and are no boundary of the cap. Past
  the schemas, `shareStages` refuses a motion whose distance is no finite number and the swing
  check a motion whose pace is none, since a NaN pose or bound would pass every check it reaches unseen.
- **One clock reaches rest and both locks.** The clock runs from rest at 0 to the end of travel at 1, and every
  consumer and check relies on that. A turn's clock therefore runs from rest out to its first lock and back through
  rest to the second, at one pace throughout (`turnAt`), so it reaches the first lock a third of the way along and the
  second at the end. A clock from one lock to the other would put rest off 0, and a clock to one lock only would leave
  the other out of every pose a consumer can name and every sweep the swing check makes. The clock suits a sweep but
  not a steer: easing it from rest toward `second_lock` passes the first lock on the way.
- **A steer is an angle, which `turnClock` turns into the clock that poses it.** `turnClock(motion, degrees)` takes an
  angle from rest within the lock either way, signed by the right-hand rule about the motion's own axis as a hinge's
  angle is, and gives the clock on the turn's way out for an angle on its first lock's side and the clock past rest
  for one on the other; `turnDegrees(motion, clock)` gives the angle back. A game steers a wheel by easing the angle
  and posing the clock it gives, never by easing the clock. A mirrored twin's axis is reflected and its lock negated,
  so the same steer of the twin is the opposite angle about its own axis, and turning that into a clock with the twin's
  motion stands the twin as the mirror image of the near wheel.
- **A part that spins without end is authored as one turn.** A winch drum, a fan or a wheel hub spins on without a
  stop, and is authored `turns: 1`. A game keeps adding to its angle, wraps it to [0°, 360°) and turns that into a
  clock with `turnClock`. One full turn passes through every pose the part can take, so against surroundings that
  stand as the check swept them, the sweep of that one turn proves it clear however many turns it makes, and the
  three-turn cap never comes into it. An endless spin is `turns: 1` and nothing else: a smaller lock would not take
  every wrapped angle, since `turnClock` refuses an angle past the lock. The rest holds on these conditions.
  - Nothing rides the spinning part. A rider on the one clock would jump back at each wrap; this is stricter than it
    must be for a rider that only moves with the spinner, but it is the simple rule.
  - The spinner rides no part that moves on the same clock, unless that part's motion also comes round to where it
    started over the spinner's turn, since wrapping the clock would jump the carrier back.
  - Anything that grows with the spin, such as a winch's cable paying out, is a motion of its own, a slide, or left
    out, since it cannot wrap.
  - A carrier posed on a clock of its own, or surroundings that change while the part spins, are poses the check did
    not sweep together with the spin, so they need clearing of their own before a game relies on them.
- **Its stops extend 0015's clock stops.** A turning part's stops are `rest` at 0, `first_lock` at 1/3 and
  `second_lock` at 1 (`TURN_STOPS`), where a part that opens has `rest` and `open`. They are named by the order the
  clock reaches them and not by left or right, because a mirrored twin plays the reflected motion under the same
  names and its first lock turns the other way. They are where the turn's own clock goes rather than a design
  choice, so the kit writes them and the build holds every turn's stops to them. A turning part has no `open` stop,
  so a look that stands a vehicle's parts at `open` leaves its wheel at rest. The showcase's Open view runs every
  moving part along its own clock instead, so there a wheel spins out to one lock and back to the other while the
  doors open, and stands at its second lock when they are open.
- **A turn is its motion's only stage.** A stage before it would leave the locks off rest, and one after it would start
  from a lock, and both would move the stops off the places `TURN_STOPS` names. A turning part that also rides a part
  that opens, such as a wheel on a tilting cab, rides that part's site, so its turn is nested in its carrier's motion
  on the carrier's clock, as any rider's is (0015). `shareStages` refuses a turn with other stages, and the item schema
  and the exported motion's schema refuse it with stops other than its own.
- **Its share of the clock is the arc its furthest rest corner sweeps over its whole way.** That is three times its
  lock: out to the first lock and back past rest to the second. It is always its motion's only stage, so its share is
  all of the clock, but the distance is the one a swing check's pace bound and any future rider's pace read, and
  counting the whole path keeps the turn at the one pace 0015 gives every stage.
- **Mirroring is not stored.** A far twin's turn is the reflected one: its axis is the reflected axis and its lock
  changes sign, so its first lock is the mirror image of the near part's (`transformMotion`). The stops keep their
  names and their clocks.
- **The swing check sweeps a turn over both locks.** The check sweeps a moving part along its clock from rest to its
  end (`docs/decisions/0016-swing-check.md`), which for a turn passes every angle between its locks, so a wheel that
  would meet its dash at either lock is caught with no change to the check's design. Its pace bound counts the turn's
  whole arc. Its all-open pose stands every other moving part open against the turn at each of its locks, since the
  two are different places, and a body that rides a turning carrier is stood at both of the carrier's locks, though
  never against another rider of the same carrier stood at its other lock, since they share its clock. A rider is
  otherwise left out against its own carriers, because its sweep already meets them on the one clock (0016); but a
  rider whose layers inside a carrier stand at different clocks, as a slider fully out on a wheel at its first lock
  does, is in a pose that clock never reaches, so it is stood against that carrier too. The stands
  double with every turn a body moves with, so the check refuses a site that moves with more than two turns, its own
  and those of the parts it rides (`TURN_DEPTH` in `tools/vehicleSweep.mjs`), naming the site, before it makes any. A
  steering wheel is one turn and a part turning on it a second; no vehicle part is known to need a third. A
  contact's message gives the share of its way the turn had come rather than degrees, because no one angle grows with a
  turn's clock. The sweep's cost grows with the lock, since every turn of it is swept again, which is why the lock is
  capped.
- **A turn's exported swing is a limit along its clock, not a limit for each way it steers.** The placements export's
  `swing` gives how far along its clock a part moves before its first contact (0016), and that clock goes out to the
  first lock and back past rest to the second. Read through `turnAt`, a clear share up to 1/3 says the turn is clear
  that share of its lock toward the first lock, and the exported clear prefix establishes no clearance on the second
  side, though the sweep carries on past the contact.
  That side has no clearance established at all, not the known side's: a turn clear to +30° may meet something at
  −5°. So a symmetric steering allowance taken from this export alone is zero while either side is unknown. A share
  past 2/3 says the first lock is clear and `3 × clear − 2` of the second
  lock is. A share between 1/3 and 2/3 means the turn met something on its way back past angles it had already
  passed: against surroundings that stand still while it turns, those are the same poses, so the contact lies within
  the sweep's sampling tolerance of one it had cleared, and a game takes the second side as not clear at all. Against
  surroundings that move on the same clock, such as a carrier the wheel rides or another rider of it, a revisited
  angle is a new pose and the contact is real, so there too a game takes the clear share up to the contact and no
  more. Every clearance a game reads off this clock as an angle holds only for the surroundings the check swept and,
  for a rider, only along its carrier's own clock as the check moved it; a carrier posed any other way is untested.
  Exporting a clear share for each way separately was weighed: it adds a field to the export that every consumer of
  `swing` must learn for one kind of stage, and nothing needs a two-sided allowance yet, so this decision documents
  the one clock, and a game that needs a positive limit each way waits for a decision that exports one.
- **The proposer shortens a turn's lock.** It moves only a hinge's pin line. A turn goes both ways, so it carries no
  hint saying which side its middle should move to, and moving the column a wheel turns about changes the vehicle
  rather than the part, so declining to move a turn's axis is the proposer's policy, not something the geometry
  forces. A turn's remedy is a shorter lock each way. Each contact bounds the lock by the share of it the turn had
  reached there; every candidate is checked as its share of the exact authored lock, and only the authored lock is
  rounded for the author to read, so the lock proposed is the one the check posed. The proposal leaves out how far
  the turn opens, since its clock is no share of its lock, and asks for a shorter lock rather than saying that no pin
  line cleared, since none was tried.

The parts an assembly builds, a gun's among them, author hinges and slides only: their stops are placed by how far a
stage has moved, and a turn passes the same angles out and back, so a stop placed that way would name no one place.
`tools/packages/construct/src/assembly/motion.ts` refuses a turn by name.

## Consequences

A vehicle part that spins about a slanted axis is drawn in place with two pins on that axis and needs no rotation of
its site. A game reads which way a turn's first lock goes from the exported stage's axis and the sign of its lock, and
asks for `first_lock` or `second_lock` by name, so its steering left or right is its own mapping of those two, made
once per vehicle with the vehicle's forward and up. Between the locks it steers by angle through `turnClock`.

A turn cannot be combined with other stages in one motion, so a part that both turns and moves in some other way is
two parts, one riding the other.

A lock past three turns is refused. A part that spins without end needs no more, since it is authored as one turn
and wrapped; a part with a real stop past three turns would need its own decision.

The swing check's all-open pose stands each turning body at two places, and a body under two turns at four, which the
turn depth cap keeps to; a third nested turn is refused rather than costed.

A game that needs to know how far a wheel clears on the side its exported clear prefix does not cover learns only that
nothing is established there, so it allows no steer that side from this export.
