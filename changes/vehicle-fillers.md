---
type: breaking
---
Vehicles with fuel tanks that the game drives have a visible filler cap or flap. A part that draws one exports it in
`fillers` (and as a `filler` port), and a placement site binds each to the tank it fills in `fillers`.

Upgrade:
- Accept `fillers` on a vehicle fitting, filler port id to the tank's fitting id or null, or strip it from the released
  sites: a placement site now carries it.
- Where you fit `hatchback_shell`, `hoist_fuel_tank`, `police_car_shell`, `saloon_shell` or `muscle_car_shell` by hand,
  bind its cap there too: `fillers: { filler: '<tank fitting>' }`.
