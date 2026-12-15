---
type: changed
---
The intact hatchback's radiator (`hatchback_radiator`) moves aft, to a vertical slot behind the lamp ledge (`x` `1.78125–1.84375 m`, `y` `0.375–0.75 m`). With the bonnet off it lifts straight out `1.3 m` through a screened travel segment. It now sits on two new `2 mm` steel channels off the chassis legs (`radiator_seat_near`, `radiator_seat_far`), and is re-weighed from geometry as a dry core of `8%` aluminium by volume, `6.0 → 5.1 kg`.

The battery now rests on a deck of its own. At the hatchback's `battery_tray` site (`y` `0.53125 m`) the shared `battery_tray` model (`1.5 kg`) gives way to a new `2 mm` folded-steel deck, `hatchback_battery_platform` (`1.4 kg`). Two steel channels on the near strut tower carry it (`tray_seat_aft`, `tray_seat_fore`), backed outboard by hat-section braces (`tray_aft_brace_near`, extended to `y` `0.53125 m`, and a new `tray_fore_brace_near`). `car_battery` sits flush on the deck at `y` `0.5625 m`, touching over `42,000 mm²` smooth and `46,875 mm²` voxel with no gap.

The shared model's smooth and voxel heights differ by `11.25 mm`, so no single placement could seat the battery in both exports. `battery_tray` and `pickup_battery_tray` are unchanged for every other vehicle that fits them.

The seats, braces, deck and radiator core are estimates from recollection, not from a source. They replace the inherited `6.0 kg` radiator and `1.5 kg` tray constants, and every new mass comes from geometry. Weighed at the seats', braces' and deck's earlier `1.5 mm` gauge, the deck `1.1 kg`:

- `hatchback_shell` goes from `182.9` to `184.5 kg`;
- the interim vehicle goes from `671.8` to `672.1 kg`;
- the front axle goes from `395.3` to `395.4 kg`, and the rear from `276.5` to `276.7 kg`.

The radiator span, the battery's footprint, plan position and inherited `14.0 kg`, and the rail and tower web planes are unchanged.
