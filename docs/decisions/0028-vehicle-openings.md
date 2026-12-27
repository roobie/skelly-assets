---
read_if:
  - authoring a vehicle doorway, hatch or other opening a seat is reached through
  - binding a closure to an opening, or adding a variant that changes one
  - authoring a door shut by several parts moving together, such as a folding bus door or a clamshell
  - reading a model's openings, or a site's opening bindings, in a consumer
  - changing `tools/openings.mjs` or `tools/openingFrames.mjs`, or the baked collision a doorway is proved on
  - the build reports an opening that is covered, intruded into or obstructed
---

# 28. A vehicle opening is an authored clear volume on the part that holds it, proved clear on baked collision

## Context

A game that seats a player must know where the player can pass into the vehicle. Games guessed doorways from collision
boxes, and needed frame-rim allowances and a passage test that answered a question nobody authored. The guess failed in
both directions: passages refused through open doors, and passages through gaps nobody meant. The author knows where
the doorway is, so the author declares it, and the build proves it on the collision the game collides with.

## Decision

**The opening is a port on the part that holds the cutout.** It is a port with mount `opening` on the part whose pieces
frame the cutout, the shell around a door or the roof plate around a hatch, and not on the closure: a closure can be
absent, swapped or bound by a variant while the hole stays where the structure is. A port already has a frame, a GLB
node and a sidecar entry by the path stowage slots take (`docs/decisions/0017-stowage-slots.md`), so no second carrier
exists. The port is held to one shape:

- `pos` lies on the outer face of the cutout, `normal` points out of the vehicle, and `up` completes the frame. A
  door's normal is horizontal and its `up` vertical; a hatch's normal is vertical. A game tells these two crossings
  apart, so any other normal is refused until a sloped opening is authored and the game learns its crossing.
- The `envelope`, the clear volume, runs from the outer face inward through the owner's thickness: its outward face
  lies on the port, and it is centred across and along `up`. Every extent is strictly positive. A positive depth lets the
  build find things in a volume, where a rectangle on a face would pass a pillar standing just behind it; a zero width
  or height would make cover and clearance true of nothing, and the shared box schema allows equal bounds, so the
  opening's own schema refuses them. Centring makes a far twin's volume the reflected frame's, for the reason
  `tools/stowage.mjs`, `farSlot` holds slot envelopes centred.
- A hatch also carries `exit`, a horizontal unit vector across its normal: the way a player climbing out steps off the
  roof. A vertical crossing does not say it, and a game must not pick a side the author did not mean. A door has no
  `exit`, since its normal is the way out and a second field could only disagree. `exit` is its own field because `up`
  is a frame axis every port has, and a reader cannot tell it was meant as a direction.

**An opening is keyed by its owner site and its port id.** A part placed twice, or with two doorways, keeps them apart
without global names. The GLB prefixes a port id with its part id and the sidecar strips it, as for slots, so local ids
are unique within a model after stripping. A welded owner (one site, both sides drawn in it) declares one port per
side, named as its `bothSides` pieces are; a paired owner declares one port and the far twin's site reflects it with
the part, as every far twin reflects (`docs/decisions/0001-vehicle-placements.md`).

**The owner site binds the closure.** Its `openings` map each port id to the list of the closure's site ids, or to
`null` for a side open by design. The binding lives on the owner because the owner has the opening: an opening nothing
binds is then a visible omission, which is how an intentional open side stays distinct from a forgotten closure.
`site.pair` suffixes closure ids per side as it does `rides` and `behind`. The placements check refuses an opening port
the site does not bind, a binding for a port the part lacks, a closure that is not a non-empty list of names, a member
that is not a site of the vehicle or whose part has no motion, a site in two closures or twice in one, and a closure
riding a member of another, since the check drives what rides a closure on its own clock and would prove the riding
closure's members uncoupled.

**A closure is one part or several coupled parts.** Some doors are shut by several parts moving together: a folding
bus leaf is a jamb panel and a free panel hung on it, and a clamshell is two halves. Each part keeps its own motion, and
a consumer drives every member of one closure on one clock, so the members move as one door. The binding is always a
list, so every consumer reads one form whether a closure has one member or several.

**Every expanded vehicle is checked as itself.** A variant that drops or renames a closure leaves its parent's binding
dangling until it rebinds, so a sealed cab never becomes an open one unseen. A rider a variant adds to a closure is
posed with it. A vehicle blueprint's build is a vehicle too: a game may spawn it, so it binds on its fittings and passes
the same proof (`tools/placements.mjs`, `blueprintOpeningProblems`), and the authoring tool keeps the binding through an
edit.

**Export.** The GLB port node carries the metadata with `exit` turned as a direction with its part. The model's sidecar
gains `openings`, in metres in the model frame, so a consumer reads the volume without walking the GLB. Placements
carry the binding as authored, with closure ids suffixed; the game joins owner site, port and closure itself, and the
export does not copy volumes into placements, since a copy could drift. The sidecar's `openings` is described in
`tools/packages/thing-core/src/schema.ts`, `NeutralModelSchema`, and the binding in
`tools/packages/thing-core/src/manifestSchema.ts`, `ManifestSchema`, on the vehicle's `path`.
A consumer places an opening by composing the node chain to its port node, and the proof runs on the sidecar frame, so
`tools/check-built.mjs` compares the two at each site's own placement, a far twin's reflection included
(`tools/openingFrames.mjs`, `treeOpeningFrameFindings`).

**The build proves three failures** over the complete baked collision of every expanded vehicle, in the model frame the
placements export, the owner's own collision included (`tools/openings.mjs`). The baked collision is two: the boxes
around each solid and the convex pieces that fill what the file draws, and a game may collide with either, so the three
are proved on each, by one proof read twice (`COLLISIONS`). Boxes alone would leave a piece free to bridge a slit the
boxes leave open, or to reach into a doorway the boxes clear:

1. The shut closure does not cover the opening. Each piece of the carried set, every member and what rides any of
   them, is clipped to the volume's closed depth slab, then the union of the projections along the normal must cover
   the cross-section. A union is needed because no single box of a door, a holed lid or a coupled closure covers it;
   clipping first is needed because a piece grazing the slab at a corner can project over the whole opening while most
   crossing rays meet nothing of it.
2. The open assembly intrudes: the closure's members, their riders and their stowage envelopes stand in the volume at
   an open pose.
3. Anything else stands in the volume: every other site's collision at rest, the owner's included, and every slot
   envelope of the vehicle. The owner is not exempt, because its frame boxes are exactly the ones that creep into a
   doorway.

Collision is read fail-closed: every physical part of every participating site's model must carry both baked collisions,
boxes and convex pieces, and a missing one is a reported problem, never an empty obstruction set, since the sidecar
leaves each optional per part and a silent gap would read as a clear doorway the game then refuses to load.

**The poses are the game's.** Each fitting stands at clock 0 or 1, its own saved state, and a rider's pose is its
carrier's composed with its own motion at its own clock. A closure is one fitting, so its members share one clock: a
member riding another is never posed shut on an open carrier, a pose no game can reach. The check therefore poses the
closure at 0 for cover and at its stop for clearance, each rider of the carried set that is no member and has a motion
at its own 0 and 1 independently, and the closure and each such rider at their exported `swing.clear` as well
(`docs/decisions/0016-swing-check.md` exports it so a consumer may stop a part there). The closure stops whole at any
member's `clear`, since a game stops the coupled parts together where any one of them would touch something. The shared
pose, the closure at its `clear` with every moving rider on that clock, is proved too, because a rider can stand in the
doorway partway through its swing while clear at both ends (`tools/openings.mjs`, `vehicleProblems`). Collision is posed
whole; a stowing slide's plane clips nothing, as the game clips nothing.

**Looking down an upward opening shows the seat it serves.** The proof above reaches only through the owner's
thickness, so a hatch over an engine passes it, and a player then has to aim past the engine to reach the seat. A check
therefore keeps a list of every upward opening with the seats under it, or the reason it serves none, and requires the
list to name exactly the openings the vehicles and blueprints have. With the closure open, a ray straight down from the
opening's face must meet each listed seat first (`tools/openings.mjs`, `underHatchProblems`). The whole build checks it
beside the opening proof, on the models that build wrote (`tools/stages.mjs`, `placements`). The list is the check's own
(`tools/servedOpenings.mjs`) rather than model metadata, because which seat a hatch serves is not authored in the
models, and the route a game takes into a seat is the game's.

**Tolerance is float error only**, one constant in `tools/openings.mjs`. The game tests the same collision with no
allowance, so any slack here would be an opening the game refuses. This is its own decision, not inherited from
`docs/decisions/0011-clearance-classified.md` or `docs/decisions/0016-swing-check.md`, whose allowances judge authored
pieces for looks. Inaccurate collision is fixed at its cause, by authoring the piece so its collision is tight or by
convex collision, and is never recorded as accepted, bar the grain a doorway stops short by, below. A lid that
lies on the owner's outer face covers the volume only if the owner's collision reaches that face, so the face is
authored on a lattice plane.

**Authoring helpers** (`models/vehicles/opening.libsonnet`) build the port and its row mixin as
`models/stowage.libsonnet` builds slots, and derive the volume from the spec values or the hole record that cut the
owner, rounded inward to the owner's collision lattice, since drawn voxels overspill authored faces by up to half a
grain. Derivation keeps the hole and its volume from drifting apart; it is a convenience, and the check proves. Where
the open closure stands in its own cutout, as a hinged door's thickness does at its hinge end or a folding leaf's stack
at its jamb, the opening is the clear passage beside it, because that is all a game may admit through. A convex piece
stands off the drawn voxels by up to a grain, so a door's own piece, and a frame piece at a stepped jamb, a sill or a
head, may reach into the cutout beyond what its boxes do. The doorway is declared as the clear passage the collision leaves there, a grain
short at that end, rather than the pieces cut tight to the drawn voxels: the declaration says what a game may pass
through, and whether that is wide enough is the game's to judge. A game whose dolls need the grain to enter is when
the pieces are tightened instead.

**The opening carries no player size.** Its declaration and its proof say only what is clear, because the size a
player needs is the game's, and a size written into the declaration would bind every consumer to one doll. A curated
model may still be fitted to the player doll, as the classic 4x4's seat and controls are to its seated driver and the
wheeled APC's doors and the CV9040's troop hatch to the doll crouching or standing in them: that is a fit test of the
model against the doll's measures, kept apart from the opening and its proof.

## Rejected options

- **The opening on the closure:** an absent or swapped closure would lose it.
- **A face rectangle without depth:** it misses what stands just behind the face.
- **Rim margins or allowance lists:** each is a gap the game then refuses.
- **Inferring openings from collision:** the guess this replaces.
- **Reusing `up` as the exit:** a frame axis cannot say it is meant as a direction.
- **A player size in the opening's declaration or its proof:** the size a player needs is the game's; the proof says
  only what is clear.
- **Tightening the pieces at a doorway:** every door's convex pieces, and every stepped jamb's, would be cut to the
  drawn voxels, for more pieces, a longer build and larger files, to win back a grain no consumer yet reads.
- **Coupled members at independent clocks:** it proves poses no game reaches, such as a free panel shut on an opened
  jamb, and fails doors that work.
- **One opening per leaf or per panel:** a coupled door has no part that shuts a smaller opening by itself, and the
  seam between leaves is covered only by the seal one leaf carries over the other.
- **One combined motion part per coupled door:** it would redraw every panel as one part and lose the separate motions
  a game animates.
- **A string for a single closure beside a list for coupled ones:** two forms for one field, which every consumer must
  branch on.

## Consequences

- A seat-serving opening must be declared before a game admits through it.
- A closure change can fail a build through an opening, and a variant's closure change must rebind.
- Collision accuracy becomes load-bearing for doorways.
- Openings for the remaining vehicles follow the pilot, vehicle by vehicle.
