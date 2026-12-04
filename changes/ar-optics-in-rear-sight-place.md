---
type: breaking
---
`rifle_assault` takes the fixed 4x prism, 5-25x, holographic and digital thermal optics on its upper rail, in place of its rail rear sight. Its rail sights `ar15_rear_sight` and `ar15_rail_front_sight` are now attachments, fitted by default, rather than loose parts.

Upgrade:
- Register an attachment item for each of `ar15_rear_sight` and `ar15_rail_front_sight`, as for `rail_rear_sight`, since `rifle_assault` fits them by default.
