---
read_if:
  - authoring a gauge's needle, or any part whose motion shows a value on a dial
  - reading a part's `indicates` in a consumer, or turning a speed, a pressure or a level into a needle's clock
  - drawing a dial's marks, or a dial whose scale is uneven
  - sweeping a part further than a hinge's half turn about one pivot
---

# 29. A needle names the value it shows, and where on its clock each figure of its dial stands

## Context

A gauge's needle moves on 0015's clock like any part (`docs/decisions/0015-motion-as-content.md`), but the clock alone
does not say what it shows. A pedal's clock is the pedal's own input, from released to floored, and a steering wheel's
lock is in its motion (`docs/decisions/0026-turn-motion.md`), so a game drives both from what it already knows. A
needle stands at a value of something the game simulates, in the unit its dial is printed in, over a range and a scale
the dial's drawing fixes. A game that guessed them would guess differently from the next, and from the dial it draws.

A dial's scale is often uneven: a speedometer's low figures may stand wider apart than its high ones. The clock cannot
carry that, because a stage's share is derived from its distance (`shareStages`) and a vehicle row cannot author stops.

A needle also sweeps further than a hinge may open: a hinge is held to half a turn, so it cannot pass through its
carrier, and a speedometer sweeps about three quarters of one.

## Decision

A part whose motion shows a value carries `indicates` on its model entry, beside its `motion`: the quantity it shows,
the unit its dial is printed in, and its scale. See `tools/packages/motion/src/indication.ts`, `Indication`, and
`tools/packages/thing-core/src/indicationSchema.ts`, `IndicationSchema`. It sits in a module of its own beside the
motion's, since a motion says how a part moves and this what its moving means.

- **The scale is a table of figures and clocks.** `scale` lists points `{ value, clock }`, from the first at clock 0
  to the last at clock 1, the values and clocks both strictly rising. Between two points the clock follows the value
  linearly, so an even dial is two points and an uneven one has a point for each figure whose spacing changes. The
  range is the first and the last value; nothing states it twice.
- **A value outside the range stands the needle at its end.** Below the first figure the needle rests, above the last
  it stands at its stop, as a needle does on its stop pin. One function turns a value into the clock that poses it,
  so every consumer reads the table alike; see `tools/packages/motion/src/indication.ts`, `indicatedClock`.
- **Values are in the dial's own unit.** The points are where the dial's printed figures stand, so a dial printed in
  km/h is authored in km/h and a game converts its own speed once. Holding them in SI units would make an authored
  figure one no dial prints, such as 33.33 m/s for 120 km/h, and hide the figure the dial does. Each quantity admits
  the units a dial of it is printed in, and the build refuses another (`QUANTITY_UNITS`), so a game knows every unit
  it may be handed.
- **The quantities are a closed list that grows with the gauges drawn.** It holds `speed`, in `km/h`, and
  `fuel_level`, how full a tank is, in `full`, the share of a full tank from 0 to 1, since a fuel dial prints no
  litres; a new gauge adds its quantity and units with its first needle, so no field ships that no model fills.
- **The motion is hinges about one pivot.** A needle's motion is one or more hinge stages on the same pins, opening
  the same way, so its clock is linear in its angle and a scale point is a place on its dial. A sweep past half a turn
  is split into equal hinges on those pins (`models/vehicles/kit.libsonnet`, `motion.sweep`); 0015 shares the clock by
  distance, so equal stages about one axis keep one pace and pose as one turn. The half-turn cap stays on each hinge,
  since it guards a part opening through its carrier, which a needle never does. The kit's sweep takes one set of
  pins, and the build refuses `indicates` on a motion whose stages are not all hinges about one axis turning one way,
  or on a part with no motion; see `tools/packages/motion/src/indication.ts`, `indicatingMotionError`.
- **A needle has stops of its own.** It rests at `rest`, its lowest figure, and stands at `full_scale`, its highest,
  and the build refuses any other stops on a part that carries `indicates`. It never opens, and a game reads a part
  with an `open` stop as one a player opens (0015). A game asks for a value through `indicatedClock`, not for a stop.

A pedal and a steering wheel carry no `indicates`: a pedal's clock is the input a game already has, from 0 at `rest`
to 1 `pressed`, and a wheel is steered by angle through `turnClock`. Which control a pedal is stays the game's mapping
of the part, as the steering wheel's is. A game picks a control by its item's capability, which an item carries, so
each pedal is a part of its own; their travels differ too, and a part has one stop (0015).

## Consequences

A game drives a needle from its own simulation through one function, and a dial's figures are authored once, where the
dial is drawn. A kit that draws a dial's marks from the same table keeps the marks and the needle in step.

A needle's motion has two or more stages where one sweep was meant, which a consumer nests as it nests any motion's.

A dial that reads backwards, or one needle that shows two quantities, is out of reach until a gauge needs it and a
decision admits it.
