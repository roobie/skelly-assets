---
type: breaking
---
Spare wheels and the cab-over 4x4's jerry can are stowed kit, no longer drawn into their mounts. The empty carriers `spare_wheel_carrier_265_75r16` (classic 4x4, SUV, hybrid SUV, crew-cab pickup), `spare_wheel_carrier_military_16` (army 4x4, new), `light_4x4_truck_spare_wheel_carrier` and `cab_over_field_car_spare_wheel_carrier` each have a stowage slot `wheel` that holds the vehicle's own road wheel, and the empty `cab_over_field_car_jerry_can_bracket` has a slot `can` that holds `jerry_can`; each vehicle's placements stow them there. The road wheels `wheel_265_75r16`, `wheel_military_16`, `light_4x4_truck_wheel` and `cab_over_field_car_wheel` gain a stowage seat of the new word `wheel`, and `jerry_can` one of the new word `jerry-can`. The mounts weigh only themselves, so a vehicle's fitted mass no longer holds its spare or its can.

Upgrade:
- Fit each carrier and the bracket at its `spare_wheel` or `jerry_can` site as a stowage part, and stow the items its site's `stowed` names in their slots.
- Name the stowage words `wheel` and `jerry-can` wherever you name the words a slot accepts.
- Fit `spare_wheel_carrier_military_16` on the army 4x4: `renames.json` maps the retired `spare_wheel_carrier` to `spare_wheel_carrier_265_75r16`, which holds the other vehicles' wheel.
- A saved fused spare or can resolves to its empty mount; stow the wheel or the can in it where a save should keep it.
