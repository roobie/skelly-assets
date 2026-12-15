---
read_if:
  - authoring a vehicle locker, shelf or load space whose kit a game can take out or put back
  - authoring a spare wheel carrier, a jerry can bracket or any outside mount that carries kit
  - giving a catalogue item a stowage port, or choosing the word a slot accepts
  - reading a part's stowage slots or a site's load-out in a consumer, or placing stowed kit on a mirrored site
  - changing the stowage checks in `tools/stowage.mjs`
---

# 17. Stowed kit is catalogue items in slots, not pieces of the locker

## Context

A locker's kit was drawn as pieces of the locker's stowage part, so it came out only with the whole locker. A game
could not loot one extinguisher, leave the rest, or put a found halligan back; and kit drawn into a locker was a
second, cruder model of something the catalogue already had. A consumer that wants kit to be things needs to know
where each thing goes, what may go there and how much room there is, without reading the locker's pieces.

Kit carried outside a vehicle is the same: a spare wheel drawn onto its carrier, or a jerry can onto its bracket, is
a fitting that cannot be fitted as a wheel or hold fuel, and a second drawing of a road wheel or a can.

## Decision

A locker's stowage part keeps its fit-out (shelves, boards, straps) and declares **slots**: ports with mount `stowage`,
exported on the part's GLB as port nodes as `docs/decisions/0009-component-mounts.md` does every port. A slot carries:

- an **id**, stable across releases, since a save names the slot an item was taken from;
- a **frame** (position, normal out of the surface the item rests on or hangs from, and up);
- an **envelope**, the box in the slot frame that whatever is stowed there must stay inside;
- **accepts**, the words of what it holds.

A stowable catalogue item declares one male `stowage` port whose `standard` is its word, at the point it rests or
hangs by. A vehicle's own part may be stowable kit too: a road wheel stows by a seat at its centre on a carrier's
slot, so a vehicle's spare is its own road wheel, which a game can take off and fit. A part's slots are its female
stowage ports only, so a part that stows by a seat offers no slot. An item fits a slot when its word is one the slot
accepts and its bounds, mated, stay inside the envelope.
The item meets the slot as any port meets its mate: its normal against the slot's, its up along the slot's. Items
that share a word share the seat convention (`models/stowage.libsonnet`, `words`), so any of them can take another's
place.

A vehicle site of a part with slots names its **load-out**, `stowed`, slot id to item model id: what the vehicle
holds when it is spawned. After spawn the contents are the game's state; the asset says only what fits where and
what was there to begin with.

Blueprint fittings can carry the same `stowed` map as placement sites. The vehicle editor checks its shape and
preserves it on export. It rejects `behind` on blueprint fittings. Registering a placement and accepting a load-out in
a game are separate steps. See the [editor instructions](../../tools/packages/vehicle-authoring-tool/README.md#stowed-equipment).

A far-side twin's part is reflected, but an item is a real thing and is never reflected: on the far twin it stands
at the reflected point turned half a turn about the vertical. So the turned envelope must be the reflected one,
which holds when each envelope is centred on its slot along the vehicle's length; the check holds every slot to it.

A stowage site may name `behind`, the site of the closure that hides it, so a consumer can skip drawing kit behind
a shut door; the closure must have a motion, or the kit would be hidden for good. Kit uses the item's own model; a
coarser one waits for a measurement that needs it.

The build refuses a slot whose envelope reaches into another's or into the part's fit-out, and a load-out whose
item does not exist, is in a pack the vehicle's does not depend on, has no word the slot accepts or does not fit;
see `tools/stowage.mjs`. The fit allows nothing past the envelope, since a shutter clears only what stays inside.
The site overlap and swing checks count each envelope as a piece of its part, since the kit that fills it stands
there: kit on an outside carrier or bracket is held clear of the rest of the vehicle, and swings clear with the door
it rides, as a fitting is; see `models/stowage.libsonnet`, `envelopePieces`.

A carrier is sized to one wheel and holds only that wheel. A wheel seats at its centre, and its slot's envelope is
centred on the slot along the vehicle, so the envelope's depth sets how far the wheel stands off the plate; an
envelope deep enough for the widest wheel would hang a narrower one off its plate. The envelope is the wheel's room on
the vehicle lattice, and the plate is on it too, so the built wheel stands against the built plate; see
`models/vehicles/spare-carrier.libsonnet`, `room`. Each wheel size is a word of its own, which its road wheel seats by
and its carrier alone accepts: a game reads a slot's words, not its envelope, so a carrier that accepted any wheel
would take a wheel it cannot hold.

A vehicle opening reuses this port path, with its own mount and its own sidecar field; see
`docs/decisions/0028-vehicle-openings.md`.

## Rejected options

- **Baked kit in named groups a game hides:** kit could only ever be taken out, never stowed, and the baked look, the
  loot item and the table pairing them would be three copies that drift.
- **Slots and items near, a fused baked load-out far:** two drawings need an equality test, the far one shows a
  looted locker as full, and far kit is mostly behind its shutter or a few pixels anyway.
- **A fixed list of item ids per slot:** a new item would need every slot that could hold it edited, where a word and
  an envelope take any kit that fits, from any pack or mod.
- **Shelves and boards in the body part:** they belong to the locker the kit stows in, so they stay with its slots
  and the fit check they face, and a body without lockers keeps no orphan shelves.
- **A separate coarse stowed model per item:** a second drawing of each item drifts from the first; a coarser one
  waits for a measurement and, if made, serves every use of the item, not only stowage.
- **Kit fused to an outside mount:** a spare wheel or a jerry can drawn onto its carrier or bracket comes off only as
  that fitting, so it can be neither fitted as a wheel nor filled, and it draws the wheel or the can a second time.
- **One carrier for every wheel size:** its centred envelope, sized to the widest wheel, would hang a narrower one off
  its plate, and the room it claims would be wrong on a vehicle whose own wheel is smaller.
- **One word for every road wheel:** only the asset fit check would hold a wheel to its carrier's size, so a game
  that reads words alone would hang any wheel on any carrier.
- **Always drawing stowed kit:** kit behind a shut shutter costs draws and shows nothing; `behind` lets a consumer
  skip it, and whether it does is the consumer's call.

## Consequences

- A consumer composes a vehicle's kit from the load-out and the item models it already loads, and can move each item
  in and out on its own; the showcase draws the load-out the same way, each item riding the site it is stowed in so it
  moves when that site opens or rides a part that does (`site/stowed.mjs`, `stowedSites`).
- A new kind of stowed kit is a catalogue row with a stowage port, reusable by every vehicle, rather than pieces
  drawn again for each locker.
- The packs that hold stowable items are dependencies of the vehicle packs that stow them.
- A slot id is a contract: renaming one breaks every save that took from it, so it changes only with a breaking note.
