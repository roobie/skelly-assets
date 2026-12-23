---
read_if:
  - authoring a fuel filler, cap or flap, or a vehicle with a fuel tank
  - reading a model's fillers, or a site's filler bindings, in a consumer
  - the build reports a filler that stands off its part or has something in front of it
---

# 30. A fuel filler is a drawn cap with a port on the part that draws it

## Context

A game that refuels a vehicle must know where the player pours, and that place must be something the player sees. A tank
inside a body has its cap on the body, which only the body's author knows, and a cap drawn on the tank under a floor
is one no standing player reaches.

## Decision

**The filler is a port with mount `filler` on the part that draws the cap**: the tank where a standing player can reach
its face, and the outer panel by it otherwise (`models/vehicles/filler.libsonnet`). The necks that
`models/vehicles/fuel-tank-kit.libsonnet` draws export none, since a tank carries its neck into every vehicle that fits
it and most hide it under a floor or a body. It has the shape of an opening
port (`docs/decisions/0028-vehicle-openings.md`): `pos` on the cap's outer face, `normal` out of the vehicle, and an
`envelope` in the port's frame, here running outward, the room a spout needs. A consumer measures reach to `pos`.

**The owner site binds the tank.** Its `fillers` map each port id to the site of the tank the port fills, or to `null`
where the cap leads to no tank, as on a borrowed shell of a car without one. The binding lives on the owner as an
opening's does, so a cap nothing binds is a visible omission. In a vehicle that draws any filler, every fuel tank site
is filled by exactly one port; `tools/placements.mjs`, `FUEL_TANK` names what a tank is.

**The build proves the cap on both baked collisions** (`tools/openings.mjs`, `openingProblems`), with every site at
rest: the owner has collision right behind the face, and past the one grain a cap stands proud under most of the face's
round (`tools/openings.mjs`, `BACKED`), so a cap neither floats nor is missing, and no part, door, wheel or stowage envelope reaches into the envelope, so it is neither buried nor
covered.

## Consequences

The proof sees the room in front of the cap, not the player's line of sight, and doors at rest, not open ones. Whether
a cap reads and can be reached is judged by eye.

A vehicle that draws no filler passes, whatever tanks it has, since many vehicles have none yet: this repository does not
report a tank that cannot be filled there, and a consumer that refuels must check it of each vehicle it takes.
