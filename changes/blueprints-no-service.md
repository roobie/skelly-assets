---
type: removed
---
Vehicle blueprints no longer carry `service` metadata, which is gameplay that stays the game's. The seven `service` entries are gone from `models/vehicle-blueprints/hatchback.json` (the built geometry, placements and mass are unchanged), the `service` fitting key and the `vehicleServiceFields` helper are gone from thing-core's `vehicleBlueprintSchema`, which now refuses a fitting that carries it, and the vehicle authoring tool lost its Service column and the pair dialog's service names.
