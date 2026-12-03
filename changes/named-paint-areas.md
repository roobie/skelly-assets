---
type: breaking
---
Paintable materials now name independent areas. The police car's roof, city bus's band and muscle car's stripes expose their existing second colours; holders keep their `label` area.

Upgrade:
- Read model material `extras.paintable` as a non-empty area name, not a boolean; apply only that area's finish and preserve the name on the surface.
- Read a placement site's `finish` as an area-to-finish-id map, not one finish id. Validate keys against the part's areas and values against the finish library.
- Treat shipped `finishes.json` materials as area-independent: they no longer carry `extras.paintable`.
