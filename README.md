---
read_if:
  - adding a model, choosing its content pack or consuming shared assets
  - renaming or merging a model id, or moving a pin past renamed ids
  - which way a model faces, or whether a consumer converts its axes
  - understanding asset ownership, turned-piece appearance or actor clip contracts
  - telling a re-rolled mob from a rebuilt one across releases
  - labelling a packaged model's print, or drawing labels in a consumer
  - naming a model, or showing its name in a consumer
  - adding or applying the catalogue's item drafts
  - bumping the Node version, or why CI and builds pin one exact version
  - editing a workflow, or why CI lints workflows with pinned actionlint and shellcheck
  - cutting a release, and where its model-history.json comes from
  - opening a PR or cutting a release, and where its change notes and release notes come from
  - citing skelly's source from a doc or a comment
  - adding a tool page or viewer to the showcase, or why each one is linked from its index
  - adding an agent skill, or why `.claude/skills` links to `.agents/skills`
---

# skelly-assets

3D game assets and the pipelines that build them: mobs with their animation clips, worn armour and clothing,
weapons, tools and other props. Every model is generated from source: models are Jsonnet rows and mobs are
seeded generator rows, and a build turns both into binary glTF (`.glb`).

CI builds them and publishes each version as a release, so you can use the assets without building anything.

**Browse them:** <https://roobie.github.io/skelly-assets/>: turn each model around, play the creatures' clips
and download any of them. The page opens on a handful of models rather than drawing thousands of previews at
once, which is slow to load. Keyword and tag filters narrow the catalogue, and the page keeps its whole state in the
URL hash, so any view, down to an open model, is a link you can share.

## Layout

A model either product uses is produced once in this repository, from one source row by one builder, and
emitted once at `built/<packId>/<logical path>`. Every consumer reads that same path. A product need not bundle
every pack: sharing is a capability, not an obligation to load the whole library. A product that wants a model
bundles its pack and reads the same bytes as every other consumer. Keep no hand copy beside a producer and give
models a producer rather than preserving unbuildable copies. These rules serve one shared asset database and
pipeline for a vast library of models and rigs, usable homogeneously by deadvox and arpg1.

### Choosing a pack and source

Every directory directly under `built/` is a content pack id, never a directory chosen merely for its reader.
A product-named home makes sharing require another product's name. Group one coherent kind of content per pack:
a modern carbine does not belong with sci-fi bolt guns, nor ordinary clothing with powered armour. Keep these
families separate even when the same tool builds them. Pack declarations and path boundaries are cued by
`tools/layout.mjs`, `declaredPacks` and `outputPath`. A model pack's smooth copy is its own pack beside it, so a
product that draws voxels never loads it and one that draws smooth loads both; see `docs/decisions/0020-smooth-copy.md`.
A mob pack's rigged GLBs are likewise their own pack, so a product that poses actors from their clips never loads
them; see `docs/decisions/0025-rigged-actors.md`.

For a new gun or thing, select its source in `models/recipes/<packId>.jsonnet`, choosing the pack by content,
not by which game requested it. Keep one recipe file per pack, with owning tool selected by each row's kind;
see `tools/recipes.mjs`, `readRecipes`, and `tools/exports.mjs`, `partitionRecipe`. This lets a pack combine gun
and thing exports without giving a model two producers. The recipe schema and tool boundaries are in
`tools/packages/thing-export/src/recipe.ts`, `RowSchema`,
`tools/packages/gun-authoring-tool/src/cli/exportRecipe.ts`, `GUN_KINDS`, and
`tools/packages/thing-authoring-tool/src/exports.ts`, `THING_KINDS`.

A thing recipe or roster row selects a catalogue row, not a second model source. Author thing sources in the
row files, the lists of finished rows in `models/catalogue/sets/`, `models/kits/` and `models/vehicles/`, which the
generated `models/index.libsonnet` gathers into the catalogue; the thing tool reads it as one file per row beside the shared
settings. Rows and every value an author tunes, such as masses, measures and finishes,
live under `models/` because that tree carries the content licence (`REUSE.toml`); `tools/` keeps only the builder
functions, which are code. The roster filters that catalogue through
`tools/packages/thing-authoring-tool/exports/deadvox.jsonnet`, `roster`, using `models/export.json` as the
authority for which families use the roster; see `tools/layout.mjs`, `readRoster`, and `tools/exports.mjs`,
`buildRoster`. Do not select those models again in a recipe. For guns, author the source named by the recipe
row's `source`; file-backed sources resolve relative to the repository root, while other gun kinds select their
source through the owning exporter. See `tools/recipeTools.mjs`, `loadRecipeTools`, and
`tools/packages/gun-authoring-tool/src/cli/exportRecipe.ts`, `loadExportRecipe`. The firearms pack's guns, cartridges,
attachments and magazines are listed in `models/guns/roster.libsonnet`, so adding one is a content edit; the code that
turns each entry into its recipe row is `tools/packages/gun-authoring-tool/exports/deadvox.jsonnet`.
Each base vehicle has its own file of part rows in `models/vehicles/`, beside the kits that press its panels
from its measures. A variant uses its parent's rows but has its own placements. A recipe selects whole
vehicles, never single parts, so a vehicle's own parts all live in one pack, and a part it borrows from another pack
comes through a declared pack dependency, never a copy; road vehicles, helicopters and wrecks
are separate packs because a product can want traffic without aircraft or ruins. A vehicle's file sets the
taxonomy default for its rows, so the whole vehicle is tagged in one place. The index that lets the catalogue
import those files is generated; see `tools/row-index.mjs`, `rowIndex`, and
`models/recipes/skelly.ground-vehicles.jsonnet`. A vehicle drives on the ground unless another pack claims it, so a new
road vehicle needs no recipe edit; see `models/vehicles/packs.libsonnet`, `vehicles`. Which part sits where on a
vehicle is model data too, in the vehicle's placements file beside its rows, so the showcase and the games assemble it
from one source; why, and what stays gameplay, is in `docs/decisions/0001-vehicle-placements.md`. A vehicle fits its
engine, turret, radiator or fuel tank either fused or as a core with salvageable fittings; why is in
`docs/decisions/0004-assemblies.md`. Its wheels turn whole at their sites, with a disc or drum brake of their default or an interface-admitted class (at the
rim face or wheel-centre datum) at sites of their own; why is in `docs/decisions/0005-wheel-assemblies.md`. A track is a band of links with its sprocket, idler
and road wheels at sites of their own, in size classes; why is in `docs/decisions/0006-track-assemblies.md`. An
exhaust is fused or split along its run into salvageable parts; why is in `docs/decisions/0007-exhaust-assemblies.md`.

The release build reads the generated index `models/vehicles/placements.libsonnet`. The
[vehicle editor](tools/packages/vehicle-authoring-tool/README.md) reads blueprints from `models/vehicle-blueprints/`;
a blueprint alone does not register a vehicle in that index. For example, the intact hatchback fits rows from
`models/kits/vehicle-parts.libsonnet` according to `models/vehicle-blueprints/hatchback.json`. To check its mass,
point `tools/vehicle-mass.mjs --built` at a temporary build containing the fitted models, a manifest indexing them
and the intact vehicle, and placements derived from the blueprint. The exported `crashed_hatchback` has its own
placements; it is not the intact car.

Ordinary world items are authored the same way as exported vehicles, as set files of rows in `models/catalogue/sets/`. A set is an
authoring unit, not a pack: each row's category chooses its pack, so a pack stays one shelf a product can load
whole and a new set needs no recipe edit. See `models/catalogue/packs.libsonnet`, `byCategory`.
The medieval timber and stone building kits' shared grid, placement origins and source cottage, vaulted passage
and wall-walk examples are described in `models/architecture/README.md`; modules belong to `skelly.structures`,
not a whole-building producer. Their optional [building metadata contract](docs/building-metadata.md) exports
qualified joins, placement datums and nominal openings through model sidecars and a manifest-discovered kit registry.
The [temperate woodland starter kit](models/nature/README.md) adds outdoor-scale trees, deadwood, understorey
and boulders to `skelly.nature`, with a source grove and common-scale lineup rather than a terrain generator.

The item drafts in `models/catalogue/drafts/` are Deadvox gameplay data for the catalogue models: what each
thing is called, carries, protects and does in play. They wait here until skelly's framework refactor gives item
content its new layout, and are applied then. Each set's drafts sit in a file named after it, so a draft is found
beside its model. Several items may share one model when they differ only in colour, grade or size. Solid
contents share one heap model per form and name the generic holder they are packed in, which wears their label
finish on its one paintable label, so no content needs a model of its own. The values
are our own: the catalogue was drawn against another game's item data, whose share-alike licence and database
rights would follow a copied table, so drafts keep no link to it and leave out the fields that matched it value
for value until they are derived from our own models. See `tools/test/catalogue-drafts.test.mjs`.

For a generated creature, author a row with its content pack in `models/mobs.json` instead of a gun/thing recipe;
see `tools/layout.mjs`, `readMobRows`, and `tools/mobs.mjs`, `exportMob`.

Every model also needs a category and may carry facet tags and keywords, from the vocabulary in `models/taxonomy.json`.
The build refuses a model without them in a strict pack. Why, and how to request a term, is in
`models/TAXONOMY.md`; `node tools/check-sources.mjs` lists what is still untagged.

### Titles

A title is authored with its model and never computed from an id: ids are stable keys that change when a model is
merged or split, and a name cut from one reads as the key it is ("Round 7 d 62x54r"). So every consumer shows the
author's name.

A title is short plain English, spells calibres with × and R, names no real maker or product, and may use a weapon
family's common name such as AK or AR. The check that it is present and plain is `tools/packages/thing-export/src/title.ts`,
`titleFlaw`; it runs on models in the pre-build report, `tools/titles.mjs`, `titleProblems`, and on vehicles in
`tools/placements.mjs`, `placementProblems`.

### Outputs and consumers

The no-id production run of `tools/build.mjs` is the roster and recipe entry point: it writes each model under
its pack, with the owning tool's metadata and, for things, an index for consumer admission. Cue the output
contract rather than maintaining a second file list: `tools/exports.mjs`, `exportRecipes` and
`PRODUCTION_RECIPE_TOOLS`, and `tools/packages/thing-export/src/files.ts`, `writeRecipeExports`.

Every model file is written in glTF's frame, so a consumer imports it without converting axes; why, and the frame, is
in `docs/decisions/0002-model-frame.md`.

Generated actors have a GLB plus a body and pose clips, not a second consumer-specific bake; see
`tools/layout.mjs`, `readMobRows`, and `tools/actorBake.mjs`, `bakeActor`. Every consumer reads the body and pose
files in the one shared representation, in the model frame: roots and quaternion rotations must agree, and consumer
facing conventions must not become a second baked rig. Mobgen authors figures facing -z and the export turns every
baked value once, so its authored signs stay as they read; see `tools/actorFrame.mjs`, `fileBody` and `fileClips`.
Consumers compose with `tools/actorCompose.mjs`, `decodeFrame` and `sampleClip`. A body's `anchors`, points on
bones such as a mouth, stay in the rest model frame like every other field of the body file, so one file holds one
frame; a consumer applies the bone's posed transform to an anchor. The rigged GLB's joint nodes rest unturned at
their bones' heads, so an anchor hung under one would sit off by that head. The doll differs: its rig gives each
point on a bone in that bone's node frame.

Each actor also ships its genome: every value the generator drew for it, after its row narrowed the template. A
seed does not fix a figure, because a change to the order the generator draws in, or to a builder such as the
voxelizer, changes the figure under the same seed. A consumer moving its pin compares two releases' genomes to
tell a figure that was re-rolled from one that the same draws built differently, so neither passes unseen. The
genome is its own file rather than a body field, because consumers parse the body strictly and the genome is
evidence for a reviewer, not data a game plays; see `tools/actorBake.mjs`, `bakeActor`, and `tools/mobs.mjs`,
`bakeMob`.

A consumer reads pack paths from the manifest and bundles the packs it needs, with the packs each of them depends
on, so a pack that refers to another's models never loads without them; see `models/packs.json`. Which packs a product bundles is
that product's choice, recorded in its own repository rather than copied here, so this repository never has to
follow a product's selection. A standalone model does not require a playable item or placement, so a pack can
carry looks one product uses without inventing gameplay for another. Packs are scoped to content, such as a kind
of thing, an actor family, a site or a scenario, never to a reader; see the selections in `models/recipes/`. The
showcase consumes all manifest models, independent of product bundling, and shelves and filters them by the
category and tags their manifest entries carry; see `site/build.mjs`. It shows each vehicle assembled from its
placements, because a pile of loose panels does not show what the vehicle is, and can explode it to show the parts
it is made of. Its metadata panel lists every field of a model's manifest entry and sidecar, with numbers rounded for
reading, rather than a chosen set of fields, so the panel shows what a consumer reads without following each format
change; see `site/app.js`, `showMeta`. Whether a model is an assembly or an atom is derived from its sites and
components, never tagged, so no curated term can disagree with the model; see `tools/components.mjs`, `formOf`.

Use `manifest.json` as the consumer-facing file authority, not a parallel list in documentation; see
`tools/manifest.mjs`, `buildManifest`, `mobManifest` and `soundManifest`. Credits come from `REUSE.toml` through
`tools/manifest.mjs`, `readCredits`. In the built tree only its JSON Schema, `manifest.schema.json`, sits flat beside
the manifest, so every other file belongs to a pack a consumer can choose to bundle. CI holds every build to its
manifest and to the declared packs before it is shown or released; see `tools/check-built.mjs` and
`tools/manifest.mjs`, `treeDifferences`.

Renaming or merging a released model id adds the old id to `models/renames.json`, pointing at its current id, and
repoints any entry that named it, so a consumer's saved ids keep resolving after it moves its pin. The build refuses
a map whose retired id names a model again or whose target is no current model; see `tools/manifest.mjs`,
`buildManifest`. A released model with no successor is dropped instead, named in a change note's upgrade step, since
a consumer holding its id must act. CI fails a build that drops a model the latest release held without either; see
`tools/model-history.mjs`, `silentRetirements`.

### Cues into skelly

A cue into skelly's source starts with skelly's URL, then names the path from skelly's root and the symbol or section:
https://github.com/roobie/skelly, `packages/deadvox/src/core/items.ts`, `typeWeightGrams`. The URL tells a reader of
this repository alone where the path resolves, and one fixed form lets a check find every cue. A cue names skelly's
main, with no line number or pinned commit, so it stays a current claim like a cue into this repository rather than
one that is true of an old revision. Only the form is checked, because this repository's checks run without a skelly
checkout; see `tools/skelly-cues.mjs`, `cueIssues`. A cue that skelly's later changes break therefore goes stale
without a failure, so a change that touches a cue checks it against skelly's main.

### Printed labels

A packaged item without its print reads as a blank box, so a catalogue row can name the face of a piece that
carries its print and the text, which defaults to the model's title. The label travels as metadata beside
the GLB, never as lettering in its geometry: each consumer draws text in its own renderer and font, and relabelling a
row leaves the model's bytes alone. See `tools/packages/thing-authoring-tool/src/catalogue.ts`, `ItemSchema`, and
`tools/packages/thing-core/src/schema.ts`, `NeutralModelSchema`. The showcase draws it with
`printedLabel` in `site/render.mjs`.

### Shared turned look and fit limits

Turned pieces inherit the catalogue's shared faceted default so both products render the library consistently.
Authored numeric side counts override it; a compound piece can explicitly choose round with `sides: null`.
A large side count is still a polygon, not the round mechanism. Keep the default in content, not a tool-code
number, so authors retain control without forking the builder. See
`models/item-settings.libsonnet`, `turnedSides`,
`tools/packages/thing-authoring-tool/src/catalogue.ts`, `buildPart`, and
`tools/packages/thing-authoring-tool/src/families/compound.ts`, `compound`.

The worn family fits the shared player body, not generated mobs. Fitting garments over generated bodies requires
its own development round; sharing a model does not imply universal fit. `paper_sheet` and `folded_note` remain
outside the shared producer guarantee: they have no producer, and closing that gap requires its own ruling.

For pipeline ownership and authoring entry points, see `tools/README.md`.

## Sounds

Sounds are rows too: `models/sounds/` holds Jsonnet rows, one per object and the surface it lands on, that
`tools/packages/impact-synth` renders to samples. The surface picks the row, because the ground changes the ring, the
bounce and the roll, not only the level. The build bakes each row's takes to Ogg Vorbis files and ships the row
beside them as data; see `tools/sounds.mjs`, `bakeSounds`, and `tools/manifest.mjs`, `soundManifest`. Games play
the baked files and never synthesise, so a sound costs one decoded buffer in any engine and sounds the same in every
game. Ogg Vorbis is open, compact and decoded by browsers and game engines alike. The row as data lets a tool
re-render or retune a take without this repository's sources. The encoded bytes depend only on the row and seed
(`tools/ogg.mjs`, `encodeOgg`), so two builds agree on sounds as they do on models.

Only sounds the project owns live here, the
way only models it owns do: a sound that is synthesised or recorded by us carries the same licence as the models,
and a sampled or downloaded one would bring its own terms and make the licence page as complicated as the
sound's origin.

## Using the assets

Fetch a pinned release rather than building or tracking this repository: from a `v*` release, download
`manifest.json` and the `<packId>.tar.gz` of each pack you bundle, with the flat files a release carries beside them:
`manifest.schema.json`, `renames.json`, `finishes.json` and `model-history.json`. Each archive holds its pack's tree
under `<packId>/`, and every manifest path is logical under its pack, so the archives unpacked side by side form the
same tree for every consumer. Pinning a tag gives you immutable bytes that only change when you move the pin; fetching
per pack keeps sharing a capability rather than an obligation to take the whole library.

When you move the pin, read the upgrade steps for each release you cross. A `Drop` step names a model that
has no successor, so remove or replace references to it. For renamed or merged models, the target release’s
`renames.json` (the manifest’s `renames`) maps each old id directly to its current id, even across several releases.

A vehicle site's `finish` maps paint areas to entries of the release's `finishes.json`, the manifest's `finishes`:
area-independent glTF materials. Model materials carry their area names in `extras.paintable`. Why the library ships
and how a copy owns its paint is in `docs/decisions/0024-named-paint-areas.md`.

A thing's model entry (its `things/<id>.model.json`) repeats its stowage ports as `stowage`, the slots a locker part
holds kit in and the seat a stowable item stows by, so a game can open a locker as a container from the entry alone,
without parsing the GLB's port nodes; what a slot and a seat are is in `docs/decisions/0017-stowage-slots.md`.

That entry likewise repeats its opening ports as `openings`, the clear volumes a player passes into a vehicle through,
and a vehicle site's `openings` binds each to the closure that shuts it; what an opening is and what the build proves of
it is in `docs/decisions/0028-vehicle-openings.md`.

An entry repeats its filler ports as `fillers`, the caps and flaps a vehicle is refuelled at, and a vehicle site's
`fillers` binds each to the tank it fills; see `docs/decisions/0030-vehicle-fillers.md`.

An entry whose motion shows a value, such as a gauge's needle, says what it shows as `indicates`: the quantity, the
unit its dial is printed in and the clock each figure stands at, so a game poses it from its own simulation without
guessing the dial's range; see `docs/decisions/0029-indicated-value.md`.

`manifest.json` is checked, not read from prose: `ManifestSchema`, exported as `@skelly/thing-core/schema`, holds its
shape and says on each field what it means, and every release ships the same as `manifest.schema.json`, a JSON Schema
(draft-07), so a consumer holding only release files can validate with any JSON Schema validator. Its `formatVersion`,
which `MANIFEST_FORMAT_VERSION` from the same export names, rises only when that shape changes, so a consumer validates
the manifest it fetched and refuses one of a version it does not know. The JSON Schema checks structure only: the rules
between fields, for example that a volume comes with a mass, that `covers` appears once, that vectors are unit vectors
and that lengths are positive, are enforced when the manifest is built, since JSON Schema cannot express them, and
appear in the file as `$comment`s.

A consumer that builds against this repository's sources, as skelly does, relies only on the paths
`tools/consumerPaths.mjs` lists, which says how they are held.

The `.glb` files load in any engine or tool that reads glTF 2.0. Engine-specific sidecar files, such as Godot's
`*.import`, are ignored here, so each game generates its own.

### Reading the files in three.js

A loader rewrites node names, so match a part by `extras.part` and `extras.family`, which every part node carries and
three exposes as `userData`. What three's `GLTFLoader` changes in these files, as reported from three r187 and not
measured here:

- A name with `:` (a part node) or `.` (a port node, a rigged joint) is rewritten; the original is in `userData.name`.
- A part with several finishes loads as a `Group` whose child meshes carry no `userData`, so picking walks up to the
  group.
- The `_EMISSIVE`, `_BONE`, `_CROWD_EMISSION`, `_CELL`, `_PAINT`, `_WEAR_REGION` and `_SHADE` attributes arrive
  lower-cased.

A tidying stage added to the pipeline needs care here: the port nodes that carry only `extras` are what glTF
Transform's `prune()` and `flatten()` remove, and gltfpack drops the `extras` on animations.

## Releases

Pushing a `v*` tag publishes the release that consumers pin (see "Using the assets"). CI builds every release from
source; see `.github/workflows/assets.yml`, `release`, and `tools/pack-release.mjs`, `packRelease`. Binaries
committed to git grow its history with every rebuild, cannot be merged and can drift from their source; a release
pins the bytes immutably, with CI as their one producer. CI builds the tree twice and holds the builds to each
other, so a release is known to be reproducible from its tag. A tag's two builds are both clean, uncached, because
nothing short of that proves the release reproduces.

Each release's notes, also kept in `CHANGELOG.md`, say what moving a pin to it changes, breaking changes first, so a
consumer can upgrade without reading the code. A PR adds a change note or updates a pending one unless it carries
the `no-changelog` label. See `changes/README.md` for when each applies.

A release also carries `model-history.json`, which tells each model's and vehicle's introduction and last change, so
the showcase can show them without a consumer diffing releases. The tag build extends the previous release's file, so
that release must carry one: a release without it fails the build rather than restart every model as new, a wrong
start that would otherwise be hard to spot. To give an older release its file, run `tools/model-history.mjs`,
`backfillCommand`, which walks every release from the first, downloads its archives and writes the cumulative file as
of the latest, then attach that file to the release; attaching a corrected file replaces a wrong one. The Pages build
reads the latest release's file and, without one, shows no versions.

A PR reuses cached exports of the models it leaves unchanged, so its CI time follows what it changes rather than
the size of the catalogue. Every model it changes is still generated by both builds, each from its own cache, so
the two stay independent. The cost is that a model whose cache key misses an input it reads shows stale bytes in
that PR's build; the merge to main catches it, because every build outside a PR has one clean copy, and nothing is
published until the two agree.

Each copy spreads its model generation over several runners and builds its tree from their merged caches, so a
clean copy no longer waits on one runner generating the whole catalogue. Sharding
the cache rather than the tree keeps every copy built by the one build entry, and a cache hit returns what its
generation stored, so the tree is the one an unsharded build makes; see `tools/build.mjs`, `--shard`.

Every push to main also replaces the `edge` pre-release with that commit's build, so the latest main stays
fetchable after CI's build artifacts expire. `edge` is unpinned and moves on every push; it is never marked
latest, and a consumer pins a `v*` release instead.

## Building

You need the Node version named in `.node-version`; see "Node".

```sh
tools/build_models.sh            # the complete tree: models, mobs and sounds
tools/build_models.sh <id> ...   # only some rows: a model, a mob or a sound
```

The first run installs the tools' npm dependencies and downloads a pinned, checksum-verified go-jsonnet. Builds
write to `built/`, which git ignores: commit only the source, and CI builds and checks the output. A build reuses
every model whose source and generator code are unchanged, so a rebuild costs what an edit reaches rather than the
whole catalogue; see `tools/generation.mjs`, `DEFAULT_CACHE`, which `SKELLY_EXPORT_CACHE` can point at a cache
shared by several worktrees or users. More detail is in `tools/README.md`.

To preview the showcase locally, build the complete tree into `built/`, run `node site/build.mjs` and serve
`_site/` with any static file server.

The showcase's index links every tool page the site serves, its own pages and the tools' viewers alike, so no tool is
deployed out of reach. One list names them, `site/tools.json`, and the build fails on a served tool page it does not
name, so a new tool cannot go unlinked; see `site/tools.mjs`, `unlinkedTools`. A viewer is linked only when its build
is present (`site/build-viewers.mjs`), so a local preview without the viewers has no dead links; the deploy requires
them all, so it never drops one quietly. Links are relative, so they hold under the Pages project path and on any
local server.

### Node

Every build, local and in CI, runs the one exact Node version in `.node-version`, so a bump is one edit there.
An export's cache key includes the Node version (see `tools/packages/thing-export/src/cache.ts`,
`codeFingerprint`), because different Node can produce different bytes; under a floating major every patch release
would therefore regenerate both of main's copies from scratch, while a pinned version invalidates the cache only
when it is bumped. A floating major also makes every CI job download Node from GitHub's release hosting, whose
failures and retries can cost a job over a minute; an exact version is restored from the runner's tool cache
instead. See `.github/actions/node/action.yml`, `Cache Node`.

### Workflow lint

A broken expression or inline shell bug in a workflow shows up only when that workflow runs, often after merge.
actionlint, with shellcheck for `run:` scripts, catches both statically, so CI runs it whenever a workflow, a local
action or the linter pin changes. Both tools are pinned and verified by SHA-256, so every clone and CI judge
workflows the same way. See `tools/actionlint/runtime.json` and `tools/actionlint/setup.mjs`.

### Showcase idle motion

The showcase shows a humanoid idle's rest pose rather than sway. The three sway oscillators in
`tools/packages/mobgen/src/mob/idle.ts`, `idleMotion`, only close a plain baked loop over a span too long for the
showcase; a short loop visibly jumps at its wrap. The showcase carries no composition logic, so it uses the rest pose.

## Agent skills

Agent skills live in `.agents/skills/`, the shared location several coding agents read, so every agent follows one
copy of a process such as a release. Claude Code reads only `.claude/skills/`, so that directory is a link to the
shared one rather than a second copy. A clone without symlink support gets a one-line file there instead, and
Claude Code then finds no skills. A skill's `description` says when to read it, in place of `read_if`, because
agents select skills by that field.

## Licence

The licence depends on the path; [`REUSE.toml`](REUSE.toml) states it for each one.

- **Models and sounds, their sources and the built output** (`models/`, `built/`, and the built models copied into
  `tools/test/fixtures/smooth-fit/` as test fixtures):
  [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/). You may use, share and adapt them for
  non-commercial purposes, with attribution to Björn Roberg, and you must share adaptations under the same licence.
  For a commercial licence, contact the author.
- **Third-party references** (`models/references/`, `tools/packages/mobgen/reference/*.blend`): kept to measure
  against, not shipped, under the licence their author gave. Quaternius's Universal Animation Library and mobgen's
  two reference figures, by VideroBoy and Gord Goodwin, are [CC0 1.0](LICENSES/CC0-1.0.txt).
- **The pipelines, the showcase page and the repo's docs and config** (`tools/`, `site/`, `docs/`, `changes/`,
  `.github/`, `.agents/`, `.claude/hooks/`, `.claude/settings.json`, `.claude/skills`, and the top-level `README.md`,
  `AGENTS.md`, `CLAUDE.md`, `CHANGELOG.md`, `LICENSE`, `REUSE.toml`, `.gitignore`, `.node-version` and `biome.jsonc`):
  [EUPL-1.2](LICENSES/EUPL-1.2.txt).

The full licence texts are in [`LICENSES/`](LICENSES).
