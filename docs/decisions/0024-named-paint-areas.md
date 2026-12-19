---
read_if:
  - declaring which surfaces of a model may be repainted
  - applying a copy's paint or a placement site's finish
  - consuming the finish library or model material extras
---

# 24. Named paint areas

## Context

One yes/no paint mark gives a copy only one colour. A two-tone vehicle needs independent colours on its body and roof,
just as a holder's label must change without painting its container. Inferring those surfaces from material colours
fails when two areas share a finish, and duplicating a model for every combination makes colour cost geometry.

## Decision

The model declares which finish slots may be repainted. Each marked material carries its area's name, rather than a
boolean, so areas remain independent even when their authored looks match. Unmarked surfaces retain their authored
materials: only the model's author knows which surfaces belong together, and content chooses their colours.

Area names have shared meanings because one figure's finish map is applied across every worn model. A jacket and
trousers cannot silently call the same fabric different things, nor can one name mean fabric on a bag and a rigid
casing elsewhere. One shared name-to-meaning list beside the material library makes that contract explicit, following
the vocabulary pattern consumers already use for materials rather than introducing a second loading pattern. The
list grows with the models: a new name ships in the same asset release as the model that needs it, so sharing does
not require squeezing distinct surfaces into a few generic names or translating template slots into paint aliases.

A placement site seeds a map from area to finish, and the spawned copy owns that map thereafter. Moving a door to
another vehicle preserves its colours; repainting one copy changes no other. An omitted area keeps its authored look.
An unknown area or finish is refused rather than silently painting nothing. Paint is cosmetic, changing no mass,
strength or collision.

Finishes are area-independent. The whole library ships as glTF materials, so any declared area can take any library
finish without a consumer translating colours through another path. Area identity stays with the model surface, not
with a library entry that many unrelated surfaces share. Later repainting need not be limited to colours used by
placement sites. A paintable surface takes no role shade, because a shade would make the swapped library material
differ from what an export in that finish carries.

Painted colour is the finish colour multiplied by the vertex's baked shade. A model intended to look flat bakes shade
one. The shade is `TEXCOORD_4.y` on a crowd body and `_SHADE` on a material-surfaced model, which has `COLOR_0`
instead where it has no `_SHADE`; when that attribute is absent, the consumer uses one. Keeping the surface variation
as a separate multiplier preserves its look when a finish changes, without tinting the new finish by the old colour or
flattening every painted copy.

Rows differing only in paint remain one shared model, with colours seeded at their sites. This replaces the former
vehicle-paint decision: the same ownership applies to every model that declares an area, not only vehicle panels.

Generated bodies opt in through their content rows, which name a map from generator material to area. A generator
key alone does not establish a surface's meaning: the same key can draw exposed flesh, fur or water in different
rows. The sheet declares named maps and a row opts in by its map's name; another body can name another map without
another row shape. Without a map it keeps its existing baked colours and file layout. A map cannot name gore or the
cut material: the row boundary refuses those materials before either body or part export.

An opted-in crowd body carries the area on each vertex because its single primitive has no separate material
surfaces to mark. Its `TEXCOORD_4` is a float pair: x is zero for an unpainted vertex or a one-based index into the
node's `extras.paintAreas`; y carries the original voxel shade factor, or one for an unpainted vertex. The GLB owns
its ordered name table so changing a shared vocabulary's order cannot change what an index means. Existing vertex
colours remain the fallback.
The body's sidecar and its pack's `actors/index.json` list `paintable` areas actually drawn, as thing metadata does,
not every area admitted by the source map. A variant without hair therefore does not list hair.

A zombie kind's body looks cover skin and hair together for each figure seed. Clothing belongs to independently
chosen outfit items, not to the kind's body finish set, so a body that bakes clothes and its underwear stay outside
that map (`docs/decisions/0027-infected-underwear-and-wear-regions.md`). Body paint does not provide clothing, armour,
loot or garment coverage.

A cut part marks its finish materials with the same area names as its source body. Each finish group must have one area,
including whether it is unpainted, because one material cannot selectively repaint two surfaces within it. Cut faces and
gore remain unmarked; a flesh chunk marks only its skin underside. Parts use the ordinary thing paint contract, not the
body's vertex attribute. Each painted part primitive keeps one source colour in its material and the voxel shade alone
in all three `COLOR_0` channels, clamped to one as glTF holds a vertex colour to, and the exact shade, which the light
shades exceed, in `_SHADE`. Unpainted and cut groups keep their baked vertex colours under a white material. Thing
models with no colour attribute have shade one.

A gun design opts in through its own list of paintable finish slots, since a gun's slots (metal, furniture, accent)
belong to the whole gun rather than to one part. A slot is paintable only if it is a shared area, so wood or polymer
furniture is a copy's choice while a gun's metal stays as authored until an area is named for it. The design's finish
for the slot, or its template's, stays the look of an unpainted copy; a slot with neither is refused. The marks reach
the body's own parts, including those that bring a catalogue item's finish, but not its attachments or magazine, each
of which is its own model. A differently shaped stock is new geometry, so it remains a design variant, not paint.

## Consequences

A consumer matches each marked surface to its own entry in the copy's finish map and keeps the surface's area when
replacing its look. Sidecars and pack indexes continue to list the model's areas. Adding colours costs data, not
another geometry export; new areas require the model to declare the surfaces they affect.
