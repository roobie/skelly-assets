---
read_if:
  - you change GLB or model-entry export, physical derivation or export identity
  - you add an authoring tool that exports neutral models
  - you change physical inputs or interpret exported mass and centres of mass
  - you share export recipes or file writing between authoring tools
  - you choose which pack's recipe selects a thing
  - you change or judge voxelized export
  - you hide or detach a model's display piece on its own
  - you give an item or attachment its own voxel grain
  - you change how cartridges are drawn
---

# thing-export

Exports sit above `packages/construct` and `thing-core` so model formats can use geometry and the
neutral contract without making either depend on authoring tools. This package may import
those packages, but never a tool. Deadvox reads the neutral contract, not this package or
construct geometry. See `packages/construct/test/constructImportBoundary.test.ts`, `packageEdges`.

Generator identity and metadata namespaces stay caller-owned so tools do not inherit each
other's identity. See `src/exportTypes.ts`, `GlbExportInput`. Construction choices and
appearance profiles remain independent: changing a finish must not change an assembly.
See `packages/construct/src/assembly/template.ts`, `Template.variantParams`, and
`src/exportTypes.ts`, `AppearanceContext`.

## Recipe ownership

A thing's recipe is its pack's, chosen by content; the rule and its reasons are in
`tools/README.md`, "Layout". Shared authoring helpers stay in the tool and recipes import
them by path.

The row contract, dispatch validation and output identity are shared to keep unsupported
selections from becoming silent omissions; see `src/recipe.ts`, `loadRecipe`. Node-only
file writing is separate from browser-safe geometry and preview code; see `src/files.ts`,
`writeRecipeExports`.

## Voxelized export

Models export as greedy voxel meshes, except the parts too small to voxelize. The recipe loader refuses a row
that names no voxel class, so no model drifts off the lattice by omission. The sampler
lives here because this package may not import deadvox's mesher; see `src/recipe.ts`,
`RowSchema`, `src/voxelize.ts`, `voxelize`, and `src/glb.ts`, `voxelPrimitivesFor`.

A feature thinner than a couple of voxels lands unevenly on the lattice: a whole voxel on
one side and none on the other. One shared rule says when a feature is too thin for its
grain, phrased as thickness against grain so every exporter asks it the same way, and each
caller decides what to draw instead. The span is content; see `src/featureFit.ts`,
`featureFitsGrain`, and `models/voxel-grains.libsonnet`, `featureVoxels`.

Four grains, all content values: a coarse one for vehicles, furniture and the parts made
to attach to them; a fine one for firearms, their magazines and hand-held items; a middle
one for every other item or component; and a finest one for fine-detail parts. A vehicle
part must match the grain of the vehicle it sits on, while a tool or a can drawn at that
grain collapses to a few voxels. A gun needs its own because its small controls are detail
at a few millimetres that the item grain cannot hold, and a magazine shares its gun's grain
so a seated magazine matches the receiver's voxels. A hand-held item (a melee weapon, a
knife, a wrench, a flashlight, a pipe) takes the gun class as well: it is long and thin,
and at the item grain a bat's taper and a crowbar's hook read as blunt steps. The larger
files are accepted. A fine-detail part, such as an optic, has features only a few
millimetres across that the gun grain fills; the finest grain gives it voxels small enough
to keep them.

Each class gives the default grain, and an item may name a finer or coarser one. One grain
per class cannot fit every item: an attachment mounts beside a finer receiver. The item's
own definition names it, beside a one-line reason, because that definition is where the
item's look is authored; a recipe holds no list of exceptions. The recipe compiles the resolved grain into each row, so the exporter
and the contract tests read one explicit value. The grains are content a modder tunes, in
`models/voxel-grains.libsonnet`; the rule that picks one stays code. See `tools/jsonnet/lib/voxel-grains.libsonnet`,
`of`, and its users `tools/packages/thing-authoring-tool/exports/deadvox.jsonnet` and
`tools/packages/gun-authoring-tool/exports/deadvox.jsonnet`.

A part asks for the finest grain by carrying a tag in its definition, so the choice sits
with the part's content and the exporter holds no list of part names. See `src/glb.ts`,
`VOXEL_DETAIL`, and `packages/gun-authoring-tool/src/gun/parts.ts`, where the optic carries it.

A part too small to voxelize keeps its authored mesh in a voxelized file, by a tag in its
definition in the same way. Cartridges and iron sight parts are such parts. Their defining
features are a few millimetres across, a rim and a taper or a post, a notch and a hole, and
land unevenly on any grain a gun can afford, while the player reads them up close: a round
in the hand, a sight picture at the eye. No grain keeps a peep's hole round or a post
centred in it. The clash with the voxel gun beside them is accepted, and voxelizing them is
revisited if it bothers players. A cartridge is drawn as a faceted lathe with the side
count of the other round things beside the guns. The rule is keyed by the part's type, so
every gun's sights follow it without a per-gun choice. See `src/glb.ts`, `SMOOTH`, and
`packages/gun-authoring-tool/src/gun/tooSmallToVoxelize.ts`, `TOO_SMALL_TO_VOXELIZE`.
Loose pills, capsules and gum are such parts too: a few millimetres across and rounded all
over, they read as cubes at any grain, so their catalogue rows mark the part `smooth`. Loose
stuff whose real pieces are jagged or fine, such as crystal, powder, grit or dried leaf, stays
voxelized, since the lattice's steps read as its grain. See
`packages/thing-authoring-tool/src/catalogue.ts`, `PartSchema`.

A part that is not small can still be drawn smooth when its members are slim against the
grain its model draws at. A dinghy's wire rigging is a few millimetres thick, a voxel or
less at the item grain, so it barely draws at all. The classic 4x4's steering wheel rim is
about two centimetres thick and breaks into steps that read as a staircase from the driver's
seat; voxelized at the instruments' finer grain, its raked ring cut into 1,399 collision
pieces, where drawn smooth the whole wheel is 37. A smooth part collides as one convex hull per authored
solid, with a turned solid's hollows filled, so a ring is authored in convex segments for
its collision to follow what is drawn. See `src/collisionPieces.ts`, `collisionPieces`, and
`packages/thing-authoring-tool/compound.libsonnet`, `smooth`.

A smooth part's datums lie on its authored solids, which is what the file draws. The voxel
part it mounts on snaps its face to the grid, so the boxes it stands on reach one grain into
that part, where its voxels hide them; seated exactly, the smooth part would float by up to
half a voxel. A smooth part exported alone, such as a loose rail sight the game fits to a
voxel gun, seats the same way through the port it mounts by, so it matches the sight drawn
fitted. See `src/glb.ts`, `seatedDef`, and `src/exportTypes.ts`, `rootMount`.

A piece built into a bigger part, such as a lower's trigger, is too small to voxelize for
the same reason, but it is not a part of its own: splitting it out would change what the gun
is made of and how it mounts. So a single solid is marked smooth instead, and one mechanism
serves every such piece. It stays in its part's node, and its part still collides and keeps
clear with it, since only the drawing changes. The part's voxels are sampled without it, so
they draw no stray layer where the piece stands, and they stay closed around the solids
under it. The face it stands on reaches one grain into the part, as a smooth part's does,
and its datums are read off its authored solid. See `src/glb.ts`, `isSmoothPiece` and
`reachedThrough`, and `packages/construct/src/shapes/solid.ts`, `SmoothPiece`.

A class may also give the finest grain to every part too thin for its own grain, because a charging handle or a trigger a few millimetres thick draws as one blocky layer that no tag
author thinks to mark. The part is judged as a whole, so a receiver built of thin walls keeps the class grain.
Only the gun class asks for it: an item's thin parts, a garment's panels above all, are large, and the finest grain
would multiply their triangles for little gain. See `src/glb.ts`, `partVoxelGrain` and `isThinPart`, and
`src/featureFit.ts`, `featureFitsGrain`.

A row that names a detail grain must make its own grain a whole multiple of it, because
both lattices are anchored at the same world origin and the grains then nest: each coarse voxel face
lies on a fine voxel face, so an optic still meets the receiver and the gas tube without
steps or gaps. The exporter refuses a pair that does not nest, and a row without a detail
grain has nothing to check; see `src/glb.ts`, `checkNesting`.

Every part's voxels sit on one lattice shared by the whole model, not on a lattice of the
part's own. Parts are placed at fractions of a voxel, and voxels from different lattices
leave steps and gaps where parts meet, so a receiver, a handguard and a magazine well stop
reading as one body. A part turned by a quarter turn shares the lattice too; one turned by
any other angle keeps its own. See `src/glb.ts`, `latticeOrigin`, and `src/voxelize.ts`,
`voxelize`.

A datum lies on the drawn model. Grips and other anchors, a candle's flame, magazine round
poses, collision boxes and centres of mass all read off the voxels the file draws, or a
smooth part's authored solids, not off the smooth design of a voxelized part. What the
player sees and what the game computes must agree with the drawn model, so a flame sits on
its wick and a vehicle collides where it is drawn. A voxelized solid is measured by the
voxels it fills when it is sampled with the solids it is drawn among on its part's lattice,
as the file draws it, because a solid's voxels depend on the solids it meets (see the
thinness rule below): a collision box bounds its voxels, a centre of mass is their
centroid, and a point keeps its fraction of the smallest solid or part around it, so a
point on a face lands on the drawn face. A smooth part's solids are measured as authored.
See `src/drawn.ts`, `drawnGeometry`.

An iron sight line runs between the sight tops the file draws, and the muzzle sits on the
drawn front of the barrel. The up vector is made perpendicular to that line, since the game
aligns the model's up to the camera's. An optic keeps its optical axis, which no drawn top
defines. See `packages/gun-authoring-tool/src/gun/exportGlb.ts`, `sightMetadata` and `drawnMuzzle`.

A voxelized part with baked collision also names its grain, so a consumer's own datums can snap to
the same lattice. A cargo space does this to fit the drawn bed it fills; see
`packages/thing-core/src/schema.ts`, `ModelPartSchema`, and
https://github.com/roobie/skelly, `packages/deadvox/DESIGN.md`, "Vehicles".

No solid or stretch of a solid vanishes. Any stretch thinner than the grain, such as a
whole sheet, a guard's bar or a tube's wall, keeps one voxel of thickness, and a solid that
no sample line crosses keeps the cells its surface meets, because glass, blades, sheet
parts and small fittings are thin or small by design and losing them breaks the item; the
cost is that they draw thicker or blockier than authored. A solid's size says nothing about
how thin its stretches are, so every solid is sampled along all three axes. Thinness is
judged on the shape the solids make together: a stretch cut short only where one solid meets
the next, such as a curve facet's corner, keeps its voxel inside that shape, because a voxel
at its own middle would stick out as a sliver. A stretch centred on a lattice plane always
keeps the voxel on the same side of it, because each sample line computes that middle
apart, and leaving the tie to rounding zigzags a thin bar between two layers. A face lying
on a row of voxel centres is a tie of the same kind: the solid takes that row at its face
further from the origin and leaves it at the nearer one, as a sample line across the ray
is nudged toward the origin, so the solid keeps its thickness, and one that is symmetric
about the origin is drawn symmetrically. See `src/voxelize.ts`, `fillSource`, `fillAlong`,
`cellOf` and `centresIn`.

A voxelized model keeps every part that connects to another part connected, because a
model whose joining parts drop out reads as floating pieces, not as one object. Voxels
touch only face to face, so pieces whose solids meet can still come out touching only at an
edge or a corner, or a cell apart. Those pieces are joined through the cells their surfaces
meet, inside a part and across to the parts beside it; solids that do not meet stay apart.
See `src/voxelize.ts`, `bridge`, and `src/glb.ts`, `neighboursOf`.

A solid's display piece is its own primitive, and every piece is a closed surface: faces
between two pieces are drawn on both sides, though faces between two finishes of one piece
are not. A game hides or detaches a piece on its own, so the rest must show no hole where
it was. See `src/glb.ts`, `voxelPrimitivesFor`.

A voxelized model replaces the smooth one in place rather than shipping beside it: two
files per model would need a selector and a second registration for no consumer that
wants the smooth one.

Voxelized parts show no wear. Wear recolours or removes faces at runtime, and a
greedy-merged mesh no longer has the grid it edits. Wear on voxelized parts needs a second
meshing mode that gives one quad per exposed voxel face, and face-to-voxel wear in deadvox
to act on it; wear then works at any export grain without extra data. The price is heavier
files and more triangles.

## Physical model

Atoms have authored mass because mixed materials and hidden internal shapes make a drawn
envelope an unreliable mass source. The tool supplies each body part's mass rather than a
density or fill. This package places geometric centres without changing those authored
values; see `src/physical.ts`, `PhysicalInputs`, `partProperties` and `modelParts`.

Geometric centres are volume-centroid estimates, not claims about internal material
layout. Hollows remain voids rather than becoming collision hulls, and empty geometry uses
the part origin as its reference point. Assembly centres weight the placed part centres
by authored mass, so a light part cannot pull the centre as much as a heavy one. See
`src/physical.ts`, `assemblyProperties`. Exported centres use the model-file frame in
metres; authored masses use kilograms.

Baked collision is one placed bounding box per drawn solid, opted into per recipe row.
Boxes are conservative, so a consumer may collide early but never passes through a drawn
solid, and they stay cheap for a solver to test. Only an export with part masses can carry them,
because collision belongs to the parts whose mass it moves. See `src/physical.ts`,
`collisionBoxes` and `modelParts`.

A row may also ask for convex collision pieces beside the boxes, because a box of a car is far bigger
than the car and a parked vehicle must be walked under, around and into. Pieces are cut from what the
file draws, not from a second sampling: the voxel cells of `src/glb.ts`, `voxelPrimitivesFor` (merge
groups, seating and bridge cells included) and the authored solid of every smooth piece, so collision
cannot disagree with the model. A piece is vertices and outward faces, the form the game's own convex
solids take, so it needs no conversion. Lattice cells are hulled in integers with exact predicates, so
a piece and its reproducibility never turn on a float tolerance; see `src/latticeHull.ts`,
`convexHull`, and `src/voxelPieces.ts`, `voxelPieces`.

A hull stays within its cells and stands off its solid by at most one grain: it may not wholly
contain an empty cell reachable from outside the model, and may enter one only where that cell
touches the solid. So a gap under a raised chassis stays
a gap, and any exterior passage wider than two grains stays open. That bound is per hull; a slit of
two grains or less between two solids may still be bridged, since a hull may reach one grain from
each side. A sealed hollow cannot be entered, so it may fill. A cell set that fails this is cut on a lattice plane and each side is hulled again; see
`src/occupancy.ts`, `Occupancy`, and `src/voxelPieces.ts`, `auditFit`. A set still failing at the
depth cap becomes greedily merged boxes of its own cells rather than failing the export. Boxes would
turn a continuous face into stair steps a walker can climb, so a box whose exposed tops all come from
triangles steeper than the walkable slope is marked `steep`, and a box never mixes the two kinds of
top. The slope is read from the triangles the voxelizer sampled each cell from, not from the cells
around it; see `src/topClasses.ts`. Depth and walkable slope are content; see
`models/measures/vehicle-collision-pieces.libsonnet`.

Tools resolve item identity and supply authored masses before export. Export places the
supplied centres and physical instances, and carries a part's item when the tool names
one; it does not select gameplay items or derive an atom's weight from its shape. This
keeps both tool-specific policy and authoring geometry outside Deadvox's dependency graph.
Replaceable geometry belongs to the child item, whose weight stays authoritative, so
neither a host-specific mount envelope nor a shared visual proxy can change an atom's mass.
See `src/physical.ts`, `PhysicalInputs`, and the gun adapter,
`packages/gun-authoring-tool/src/gun/physical.ts`, `gunModelParts`.
