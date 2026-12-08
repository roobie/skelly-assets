---
type: breaking
---
Spare wheels and the cab-over 4x4's jerry can are stowed kit, no longer drawn into their mounts. The empty carriers `spare_wheel_carrier_265_75r16` (classic 4x4, SUV, hybrid SUV, crew-cab pickup), `spare_wheel_carrier_military_16` (army 4x4, new), `light_4x4_truck_spare_wheel_carrier` and `cab_over_field_car_spare_wheel_carrier` each have a stowage slot `wheel` that holds the vehicle's own road wheel, and the empty `cab_over_field_car_jerry_can_bracket` has a slot `can` that holds `jerry_can`; each vehicle's placements stow them there. Each wheel size is a stowage word of its own, so a carrier takes only its own wheel: `wheel_265_75r16`, `wheel_military_16`, `light_4x4_truck_wheel` and `cab_over_field_car_wheel` gain stowage seats of the new words `wheel-265-75r16`, `wheel-military-16`, `wheel-light-4x4-truck` and `wheel-cab-over-field-car`, and `jerry_can` one of the new word `jerry-can`, on the foot of its seam.

The mounts weigh only themselves, so a vehicle's fitted mass no longer holds its spare or its can. The spare is the vehicle's own road wheel at its true size, where the fused 265/75R16 spare was an undersized tyre, so it stands larger on the classic 4x4, SUV, hybrid SUV and crew-cab pickup. The crew-cab pickup's and the light 4x4 truck's spare sites stand higher so their wheels clear the bed and the floor, and the 265/75R16 and light 4x4 truck carriers' plates are a voxel deep, so their wheels stand nearer the vehicle.

Upgrade:
- Fit each carrier and the bracket at its `spare_wheel` or `jerry_can` site as a stowage part, and stow the items its site's `stowed` names in their slots.
- Name the stowage words `wheel-265-75r16`, `wheel-military-16`, `wheel-light-4x4-truck`, `wheel-cab-over-field-car` and `jerry-can` wherever you name the words a slot accepts, such as https://github.com/roobie/skelly, `packages/mods/skelly.ground-vehicles/vehicles.libsonnet`, `stowagePockets`.
- Fit `spare_wheel_carrier_military_16` on the army 4x4: `renames.json` maps the retired `spare_wheel_carrier` to `spare_wheel_carrier_265_75r16`, which holds the other vehicles' wheel.
- A saved fused spare or can resolves to its empty mount; stow the wheel or the can in it where a save should keep it.
