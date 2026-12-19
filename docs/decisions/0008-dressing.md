---
read_if:
  - changing how the showcase or the review sheets show a wearable worn
  - adding a body slot, a worn segment or a wearable whose pieces are drawn in a new doll part
  - changing the default player avatar's models, parts or anchors
  - authoring or drawing a head piece that holds the head, seated by its brow
  - wondering why a wearable without worn pieces sits on the doll as it does
  - reading which doll part a worn model sits on from the manifest, `wornOn`
---

# 8. One dressing rule dresses the doll

## Context

A wearable shown only loose, folded or lying as authored, does not show whether it fits the body it is made for, and
a reviewer cannot judge a sleeve or a boot shaft from a folded slab. The showcase and the review sheets both need to
show it worn, and two placements of the same item would drift apart, so a sheet could pass what the showcase draws
wrong. Most wearables have no worn pieces yet: only a few garments and carried goods are drawn in the body's frames.

## Decision

Both show a wearable worn on the doll, the default player avatar assembled from its bust and limb models, through
one rule: `models/dressing.libsonnet` and the doll records it names, `models/dolls/<id>/doll.libsonnet`, hold what is
content, so a second doll is another record and not another rule, and `tools/dress.mjs`, `wornSites`, turns it into
sites when the showcase is built (`site/build.mjs`). The review sheets build and draw the showcase, so they draw the
same sites and cannot place a wearable differently.

The doll is assembled from the avatar's own models and anchors, read from the built tree, so a change to the body
moves every worn view with it and no copy of its measures is kept. Each limb hangs by its own anchor from the bust's
anchor of the same name, so a limb authored with its joint off its origin still meets the bust. A limb can hang from
another limb's anchor the same way, as the thumb does from its hand's: a thumb leaves the hand at an angle, the
voxel families draw every solid square to its model's axes, and its lean drawn in the arm's model was a stair of
steps that read as no thumb, so it is a model of its own, drawn straight and rested turned.

A worn piece is drawn in the frame of the doll part its segment names, in every copy of that part, because that is
the frame the piece is authored in for the game. Pieces fitted over other clothing are left out, since the doll wears
each item alone. A piece's frame is a doll part's origin, so a doll part turned off its model's axes, such as an arm
swung out at rest, turns its pieces with it: a piece is authored once against the part as it hangs, and fits however a
doll rests the part. A wearable with no worn pieces is placed against such a part as it hangs and then turned with it,
since the turned part's box is a looser bound at any angle but a quarter turn; across both copies of a turned part it
is refused, as the copies turn apart and one model cannot follow both.

A wearable with no worn pieces is placed by its slot: against the doll part its slot's place names, centred across
and sunk into it by a share of its own depth. This shows where it belongs and roughly how big it is beside the body,
which a reviewer can judge before the item has worn pieces. A head piece is placed by the bust's brow anchor
instead, its origin at the hairline: a hat stands on its brim in the model frame, so its brim meets the head at the
brow whatever the hat's height, where sinking it by a share of its height would set a tall hat over the face and a
low cap above the head. A helmet drawn to hold the head, such as one with a visor, has no brim at the brow, so it
names its own `brow` anchor, the point of it that meets the hairline, and that anchor goes to the bust's instead of
its origin; a hood drapes over the head rather than holding a shape round it, and carries none, and neither does a
rigid piece drawn as authored, such as the galea or the conical helm. Holding the head means the author says where
the helmet sits, a sight's slit over the eyes or a rim at the hairline, and the piece is drawn as little bigger than
authored as holds the head, ears, nose and hair there, its walls and details at their own size
(`tools/packages/thing-authoring-tool/worn-fit.libsonnet`, `headStretch`), and its anchor is the point that seat puts
at the hairline. Drawn as found, such a piece cuts into the head in every worn view, and one sized by growing the
head's outline evenly is a box round the head rather than the object, so the author's shape and seat decide and the
head only stretches them. It keeps the real object's mass, since drawn bigger it still depicts that object. A folded
or lying wearable is stood up first, head end up and front forward, because the model frame lays every garment flat
the same way (`docs/decisions/0002-model-frame.md`, "Decision"). Its pose stays as authored, so an unsettled front or
lying pose shows as such on the doll too.

## Consequences

Every slot the vocabulary names needs a place on the doll, or the showcase build fails for the first wearable that
names it; a test holds the content to that, see `tools/test/dress.test.mjs`. The doll part each worn piece and each
wearable placed by its slot sits on is carried in its manifest entry, `wornOn`, from this same rule, so a game seats it
on the bone of that part without a copy of the segment map or the places that could drift from it. The names are the
player's on every doll, and a doll's rig says which of its bones answers to each
(`docs/decisions/0023-ual-doll.md`). The offsets the places rest a wearable by are left out, because they only show
roughly where an item belongs and are no fit a game should copy. A wearable placed on a limb's part names the side of
the copy it sits on, as the rig names it, rather than leave a game to know which side the doll places it on. A piece
fitted over other clothing, which the doll leaves out, still names a part for a game that layers it: its worn twin's,
since it is that piece shaped one layer out. A worn-only set, with pieces but no loose model, is not a wearable here
and stays shown as its pieces. Each piece drawn to hold the head is named in `models/head-meets.libsonnet` with how it
meets the head, and its built mesh is held to the built bust's head (`tools/head-fit.mjs`), because the stretch is
solved against a sample of the head's outline, which a piece can still pinch between its samples; a piece seated by its
brow that the list leaves out is a finding, so none goes unchecked. A hat is placed by its slot rather than by the fit a
consumer gives it, so its opening must clear the doll's head and hair with its brim at the brow: a hat whose cone is the
head's own width would clip the hair's corners. The wizard hat (`models/catalogue/sets/batch-129.libsonnet`) widens only
its foot for that, near upright over the height of the head, and keeps its cone and brim their original size above and
around it, because scaling the whole hat to the head makes it absurdly wide and stretching its opening to the head's
outline makes a box of it. A skullcap, with no height to spare, sits a little high at the brow; it is accepted until a
cap has worn pieces of its own.
