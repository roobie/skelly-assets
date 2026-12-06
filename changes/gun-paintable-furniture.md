---
type: added
---
A gun can declare finish slots a copy may repaint, as things already do. `rifle_ak`, `shotgun_pump` and
`rifle_hunting` declare their `furniture`: the materials of the stock, grip, handguard and fore-end carry
`extras.paintable: "furniture"`, and the model's sidecar lists `paintable: ["furniture"]`. A copy with no paint looks as
before in walnut; a finish map such as `{ "furniture": "polymer-black" }` gives the synthetic version of the same gun.
`furniture` is a new name in the shared paint areas.
