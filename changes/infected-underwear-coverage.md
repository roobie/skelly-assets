---
type: breaking
---
Generated humanoid bodies and their severed parts no longer carry a baked shirt, trousers or shoes: the pelvis is drawn
as underwear and a cut limb is bare, so a game dresses them. The authored bestiary humanoids and the player animation
body keep their clothes. A dressable body also lists the regions a garment may hide, `wearRegions` in its sidecar and
`extras.wearRegions` on its mesh node, with each vertex's one-based index in `TEXCOORD_5` (`_WEAR_REGION` in the rigged
GLB) and the faces between regions kept closed. Acid zombies lose their trousers and their `hem.L` and `hem.R`
parameters, so their genomes are drawn again, and `acid_zombie.2` and `acid_zombie.6` are now `acid_zombie.5` and
`acid_zombie.7`.

Upgrade:
- Accept and validate the sidecar's `wearRegions`, the mesh node's `extras.wearRegions` and the `TEXCOORD_5` or
  `_WEAR_REGION` attribute: a strict body schema rejects the new sidecars until it lists the field.
- Draw the clothes of a generated body from the outfit items it wears, not from the body's own colours, and treat
  `underwear` as the pelvis material of a body that wears none.
- Hide a region of a body by its `wearRegions` index only for a garment that encloses it, as the doll's shells do.
- Drop `acid_zombie.2` and `acid_zombie.6`, and place `acid_zombie.5` and `acid_zombie.7` in their stead.
