---
read_if:
  - you edit or save a vehicle blueprint in the vehicle authoring tool
  - you set or review supportedBy on a fitting in models/vehicle-blueprints/, or wonder why a fitting's service key is refused
  - you change what the tool checks before export
  - you read a vehicle's swing verdicts or use Solve in the Vehicles view
---

# Vehicle authoring tool

## Table first, 3D next

The editor is a table because the first iteration prioritises explicit fitting edits;
a later 3D view can reuse the operations in `src/editor.ts`.

## Save is a download to hand-merge

Authored sources can share values and build mirrored pairs, so a flat JSON download
cannot safely write back into Jsonnet. Save (`src/editor.ts`, `saveBlueprint`) is
for manual merging. Open accepts that saved row; the `blueprint` URL parameter names
a `.json` file in `models/vehicle-blueprints/`.

## Schema, not admission

`src/editor.ts`, `checkedExport`, checks the blueprint row against thing-core's
parameterised schema. The consuming game owns part references, support, placement
and metadata checks; a schema-valid export is not a promise of game admission.

What this repo's blueprints do settle is what `supportedBy` means. A fitting names
the fittings it is fastened to and carried by, down to the blueprint's root
structure (a shell, frame rails or a floor, whose own `supportedBy` is empty), never
what it merely touches: a brake drum names the axle, not the shoe assembly whose
backing plate it meets. Contact is a fact of the geometry, checked on the placed
solids; recording it as support would misstate what carries the part and go stale
whenever geometry moves. A fitting comes off only once every fitting naming it is
off. Which other neighbours must leave first to clear its way out is also geometry,
screened on the placed solids, so it is not recorded either; a removal-order field
would be gameplay, which ADR 0001 leaves to the consuming game.

In `hatchback.json` the half shafts are a stated simplification: each names only
`gearbox`, though its outer joint also bears on the strut's knuckle. The shaft sits
with no axial play and is boxed in radially, so it cannot leave while the strut is
fitted. Naming the strut would demand the shaft come off first, which the solids
forbid, so the blueprint omits the strut rather than reshape approved solids.

This is a blueprint convention, not a placement field.
[ADR 0001](../../../docs/decisions/0001-vehicle-placements.md) keeps supports out of
placements as gameplay the consuming game owns. Shared kits accept `supportedBy` so
one fitting list can feed both a blueprint and this repo's placements, and
`site.libsonnet`'s `kit` drops it from placements.

`pickup.json` and `hoist.json` predate the convention and do not follow it
throughout yet: the partial pickup has no host body, so its battery tray and
headlamps name nothing, and the hoist's `boom_extension` names the cradle it
merely rests on.

Blueprints here carry no `service` metadata. Service is gameplay that ADR 0001
leaves to the consuming game, so the schema has no `service` key and the editor
refuses a blueprint that carries one.

## Stowed equipment

To add equipment, edit the saved JSON and reopen it. The table has no field for
`stowed`. Set it on the fitting to a nonempty map from slot ID to item model ID, for
example `"stowed": {"wheel": "wheel_205r16"}`. Omit the key for an empty carrier.
Blueprint fittings reject `behind`.

Moving, renaming or mirroring a fitting preserves its load through Save and Download.
Pairing a loaded fitting is refused to avoid duplicating the equipment. Remove `stowed`
in the saved file, reopen it and create the pair. Save again and assign each twin its
own load in the file.

The editor checks the shape of the map. Once the fitting is registered as a placement
site, the placement build checks slots, item fit and pack dependencies under
[ADR 0017](../../../docs/decisions/0017-stowage-slots.md). The consuming game decides
whether it accepts the exported key.

## Pair choices are the author's

Nothing in a fitting identifies which supports or dependents change sides.
`src/editor.ts`, `pairChoicesFromForm`, therefore refuses unset choices rather
than guessing them.

## Vehicles view: the build's verdicts, read through the dev server

The Vehicles view lists every placement vehicle's moving sites with the verdict of the build's swing check, and its Solve
button asks for a proposal on a failing one. `server/vehicleApi.mjs` serves both from the dev server (`vite.config.ts`,
`vehicleEndpoints`), because the verdicts need Jsonnet evaluated in Node and the browser never does that. A published tool
therefore has no Vehicles data and says so. Solve proposes and downloads; it never edits content, for the reason in
`docs/decisions/0016-swing-check.md`, "A failing site gets a proposal, never an edit".
