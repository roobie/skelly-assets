---
read_if:
  - drawing a generated body that a game dresses, or deciding which of its surface a garment hides
  - adding or moving a wear region of a body plan, or a body plan that a game should be able to dress
  - a row of `models/mobs.json` should keep the clothes it paints, or lose them
  - a hidden body region leaves a hole in a generated body
---

# 27. Generated bodies wear underwear, and name the regions a garment may hide

## Context

A generated humanoid's shirt, trousers and shoes were painted onto its voxels. A game that dresses the body in outfit
items drew those baked clothes under the worn ones, and a limb cut from the body carried a sleeve or a trouser leg the
game could not take off. Hiding a body region under a garment, as `docs/decisions/0012-hidden-body.md` does for the
doll, needs a surface that stays closed when a region goes. A generated body's regions share bones: its shoulders are
the chest's, its toes the foot's.

## Decision

**A body the game dresses wears underwear, not clothes.** The pelvis of a humanoid-family body is drawn in the
`underwear` material, owned by the pelvis bone, so a fused mass's members each wear their own and a cut part, which
never holds the pelvis, is bare. The body keeps no shirt, trousers or shoes. Skin, hair and bruises are unchanged, and
underwear is no paint area: `docs/decisions/0024-named-paint-areas.md` keeps a body's paint to its skin and hair.

**An authored row keeps its clothes.** A row of `models/mobs.json` that sets `baked_clothes` keeps the shirt, trousers
and shoes it paints, since its parameters, materials and parts are written against them. The player animation
body keeps its clothes too, since it only donates clips and nothing dresses it. Every other row wears underwear, the
setting is read in `tools/mobTemplates.mjs`, `templateFor`, and a row of any other body plan that sets it is refused.

**A body plan names the regions a garment may hide.** A body plan lists its regions beside its hit regions
(`tools/packages/mobgen/src/core/generate.ts`, `BodyPlanDef`, `wearRegions`), each tagging occupied cells by the one
bone-bounded rule of its own classifier (`tools/packages/mobgen/src/mob/wearRegions.ts`). A body lists only the regions
it has cells of. The humanoid's regions follow what the doll's shells declare they enclose
(`tools/packages/thing-authoring-tool/worn-fit.libsonnet`, `covers`): the pelvis, the trunk, each shoulder, each
forearm, and each foot's sole and toes. The thigh, shin and ankle are in no region, since nothing declares them
enclosed and hiding them would open a hole. The acid zombie's are its pelvis, trunk, shoulders and forearms by bone, which leaves the sac, skull, maw
and drool outside any region. The leaper's regions are its upper body alone, and fused masses have none, because no
garment is declared for their surfaces.

**Each region is a closed surface.** Where a cell of one region meets a cell of another that a garment may hide, in the
same bone, the mesh keeps the face toward it (`tools/packages/mobgen/src/core/mesh.ts`, `meshBones`), as it does
toward another bone, and the face never merges with a face of another region. A face toward a cell no garment hides
needs no counterpart. The kept faces lie inside the body and are drawn only when a neighbour is hidden. A cut part
leaves them out, as it leaves out the faces toward its own subtree.

**The export carries the table and the index.** A dressable body's sidecar lists its regions in order
(`tools/actorBody.mjs`, `actorBody`, `wearRegions`), its mesh node names them in `extras.wearRegions`, and each vertex
holds a one-based index into them, or zero where nothing hides it, as `TEXCOORD_5` in the plain GLB and `_WEAR_REGION`
in the rigged one (`tools/actorBake.mjs`, `actorGlb`; `tools/actorRig.mjs`, `riggedGlb`). The index and the paint
index are separate attributes, since a vertex has both.

## Consequences

A game that hides a region of a generated body hides its faces by index and draws no hole, for exactly the regions a
shell of its own declares enclosed. A shell that hides more than a region it names owns the gap. A body drawn by an
authored row that keeps its clothes still lists its regions, though a shell hiding them also hides the paint on them.
Every kept face adds triangles inside the body.
