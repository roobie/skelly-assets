---
read_if:
  - you edit or save a vehicle blueprint in the vehicle authoring tool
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
the fittings it is fastened to and carried by, toward the shell, never what it
merely touches: a drum names the axle, not the shoes it covers. Contact is already
proven by the contact checks, so recording it as support would duplicate that
evidence and go stale whenever geometry moves. A fitting comes off only after every
fitting that names it; whether it can be reached is proven by removal screens and
is not recorded.

The half shaft is a stated simplification: it names only the gearbox, and the hub
that locates its outer end is shown by contact evidence instead. The shaft cannot
leave with its strut fitted, so naming the strut would demand an order the solids
forbid; the data says so rather than reshaping approved solids to allow it.

This is a blueprint convention, not a placement field.
[ADR 0001](../../../docs/decisions/0001-vehicle-placements.md) keeps supports out of
placements, as gameplay the game owns, so `site.libsonnet`'s `kit` drops
`supportedBy`.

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
