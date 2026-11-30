---
type: added
---
Zombie source rows explicitly name their skin and hair paint areas, independently of generator material names; clothing stays outside the body map.

Upgrade:
- Custom mob rows opt in with `paint: true` for the sheet's shared `paint.areas`, or provide their own `paint.areas` map; omitting it keeps the existing bake.
