---
read_if:
  - authoring a vehicle part that spins both ways about its own centre, such as a steering wheel or a valve wheel
  - drawing the pins of a raked or slanted axis, or choosing how many turns a part locks at
  - reading a `turn` stage, or the `first_lock` and `second_lock` stops, in a consumer
  - mirroring, sharing the clock of, or swing-checking a part that turns
---

# 26. A part that spins both ways about its own centre turns to a lock each way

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
  nothing about the axis is written as numbers.
- **It takes no sense hint.** A hint chooses the sign that carries the centre one way, and a turn carries it nowhere,
  so there is nothing for a hint to choose. A turn goes first the right-hand way about the line from its first pin to
  its last, and the exported stage's signed `lock` says which way that is.
- **The lock is authored in turns.** A row gives the whole turns each way from rest, so `turns: 1.5` locks at 540
  degrees either side, the way a steering ratio is quoted. The export gives it in degrees, as a hinge's angle is, and a
  part that needs another lock uses a variant row, as for any stop (0015).
- **One clock reaches rest and both locks.** The clock runs from rest at 0 to the end of travel at 1, and every
  consumer and check relies on that. A turn's clock therefore runs from rest out to its first lock and back through
  rest to the second, at one pace throughout (`turnAt`), so it reaches the first lock a third of the way along and the
  second at the end. A clock from one lock to the other would put rest off 0, and a clock to one lock only would leave
  the other out of every pose a consumer can name and every sweep the swing check makes.
- **Its stops extend 0015's clock stops.** A turning part's stops are `rest` at 0, `first_lock` at 1/3 and
  `second_lock` at 1 (`TURN_STOPS`), where a part that opens has `rest` and `open`. They are named by the order the
  clock reaches them and not by left or right, because a mirrored twin plays the reflected motion under the same
  names and its first lock turns the other way. They are where the turn's own clock goes rather than a design
  choice, so the kit writes them and the build holds every turn's stops to them. A turning part has no `open` stop,
  so a look that stands a vehicle's parts at `open` leaves its wheel at rest.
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
  whole arc, and its all-open pose stands the turn at its second lock. A contact's message gives the share of its way
  the turn had come rather than degrees, because no one angle grows with a turn's clock. The proposer can shorten a
  turn's lock but not move its axis, which runs through the middle of what it turns, so it has no line to move
  toward the middle.

The parts an assembly builds, a gun's among them, author hinges and slides only: their stops are placed by how far a
stage has moved, and a turn passes the same angles out and back, so a stop placed that way would name no one place.
`tools/packages/construct/src/assembly/motion.ts` refuses a turn by name.

## Consequences

A vehicle part that spins about a slanted axis is drawn in place with two pins on that axis and needs no rotation of
its site. A game reads which way a turn's first lock goes from the exported stage's axis and the sign of its lock, and
asks for `first_lock` or `second_lock` by name, so its steering left or right is its own mapping of those two, made
once per vehicle with the vehicle's forward and up.

A turn cannot be combined with other stages in one motion, so a part that both turns and moves in some other way is
two parts, one riding the other.
