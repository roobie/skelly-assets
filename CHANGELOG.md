---
read_if:
  - upgrading the assets a product pins, or checking what a release changed for consumers
---

# Changelog

What each release changes for those who consume the assets. Each version's section is assembled from the change notes in `changes/`; see `changes/README.md`.

## 0.26.0 - 2026-12-27

### Breaking

- The tracked infantry fighting vehicle's (`cv9040`) driver sits under the driver's hatch, which used to open onto the
  engine. Its engine is now a narrower vee beside the seat, of the same mass; the hatch and periscopes have not moved.
  
  The engine's 1,450 kg is that of the heavy V8 it replaces; the vee's 1.15 by 0.6 by 1.0 m and the seat's 2 cm step
  inboard of the hatch are packaging estimates, not a Strf 9040's figures.

### Upgrading from 0.25.0

- Take `cv9040`'s placements again: `driver_seat` and the engine's sites have moved. If you keep any offsets of your
  own from those sites, check them.
- Replace this vehicle's six engine model imports and their item registrations: `engine_v8_diesel_narrow_core`,
  `alternator_plant`, `starter_motor_plant`, `air_box_plant`, `fuel_pump_plant` and `drive_belt_plant` in place of
  `engine_v8_diesel_heavy_core`, `alternator_heavy`, `starter_motor_heavy`, `air_box_heavy`, `fuel_pump_heavy` and
  `drive_belt_heavy`. Keep `radiator_truck`, the site ids and the engine's tuning. `engine_v8_diesel_heavy` and its parts
  are unchanged for other vehicles.
- Regenerate the game's JSON.

## 0.25.0 - 2026-12-27

### Breaking

- The classic 4x4's fuel needle works: it is its own part, `classic_4x4_fuel_needle`, at the new site `fuel_needle`, and it shows how full the tank is.
  
  The part weighs 0.002 kg. It sweeps from `rest` (empty) to `full_scale` (full), and its model entry's `indicates` has the new quantity `fuel_level` in the unit `full`, the share of a full tank from 0 to 1; `indicatedClock` in `@skelly/motion/indication` gives the clock that shows it. `classic_4x4_instruments` loses the fuel needle it had drawn into the `gauges` dial, and now weighs 1.098 kg (was 1.1 kg); the water temperature needle stays. The needle is shorter than the other needles, so it keeps clear of the marks it points at. The scale is uneven: the first tenth of the tank takes three tenths of the sweep, so that a few litres stand off the empty mark, while empty, half and full stand at their marks. No source gives the dial's scale, the needle's mass or its length, which are estimates.
- The military truck's bonnet opens, and its spare is its own road wheel in a carrier that lets it come off. This changes
  both the cargo truck and the ambulance; their total masses stay the same.
  
  The hinge's place at the cab is a guess. A page on the Ural-4320's cab and panels
  (https://uzst.ru/poleznaya-informaciya/poleznaya-informaciya-po-avtomobilyam-ural/instrukcii-po-ekspluatacii-avtomobilej/ural-4320/kabina-operenie-i-platforma)
  calls its bonnet an alligator one opening 90°, without saying where it hinges. The 55° stop and the carrier's mass are
  estimates.
- The light tactical vehicle's bonnet is a lid that opens on a hinge at the windscreen; its face, sides and arches are a
  new part that stays on the vehicle. The vehicle's total mass is unchanged.
  
  The hinge's place, the 55° stop and the split of the mass are estimates.
- The light tactical vehicle's tailgate drops to the bed floor and its roof hatch opens over a hole in the roof.

### Upgrading from 0.24.0

- First add the quantity `fuel_level` and its unit `full` everywhere you list what a dial can show: checks of a model entry's `indicates`, tables with a row for every `Quantity` of `@skelly/motion/indication`, and the readings you pass for every quantity, also for vehicles without this needle and in tests. In https://github.com/roobie/skelly these are `packages/presentation/src/vehicle/cab.ts`, `DIAL_UNITS` (`fuel_level: { full: 1 }`) and `GaugeReading`, and each place that builds a `GaugeReading`.
- Give the reading the tank's share of full, 0 to 1. Code that already turns any needle by its `indicates` through `indicatedClock` needs nothing more; otherwise call it with the needle's `indicates` and that share.
- Place `classic_4x4_fuel_needle` at the site `fuel_needle` of `classic_4x4.placements.json`, resting on `instruments`, such as in https://github.com/roobie/skelly, `packages/mods/skelly.ground-vehicles/vehicles.jsonnet`, `classic4x4Supports`, with its model import and parts list entry.
- Give the item of `military_truck_bonnet` an `opening`, since it now has an `open` stop.
- Name the new stowage word `wheel-military-truck` wherever you name the pockets of stowage slots.
- Make `military_truck_spare_wheel_carrier` a storage part whose container comes from its slots. On both vehicles it
  is fitted at the `spare_wheel` site instead of the old wheel, with `military_truck_wheel` stowed in its `wheel` slot.
  The site keeps its id but has moved: take its new `at` from each vehicle's placements, never the old wheel's.
- If you author what is stowed yourself instead of reading the placements' `stowed`, stow the wheel there, such as in
  https://github.com/roobie/skelly with `stowed={ spare_wheel: { wheel: 'military_truck_wheel' } }` for
  `releasedFittings`.
- Drop `military_truck_spare_wheel`, with anything keyed to it alone: the spare is `military_truck_wheel`.
- Refresh any masses or places you copied: the chassis is 1100 kg, the carrier 30 kg, the bonnet 60 kg, the grille
  65 kg, each wing 58 kg and the road wheel 175 kg.
- Give the item of `light_tactical_vehicle_bonnet` an `opening`, since it now has an `open` stop.
- Make an item for the new part `light_tactical_vehicle_front_body` and fit it at the new `front_body` site of
  `light_tactical_vehicle`. It does not open.
- In wrecks, `front_body` stays with the hull: it does not go missing with the bonnet.
- If you say what holds each part on, `front_body` sits on `hull`, and the grille, both headlamps and both side lamps
  now sit on `front_body`. A battery behind `bonnet` stays behind `bonnet`.
- The bonnet keeps its id but is only the top with its raised crown, the nose slope and the louvres. Move anything you keyed to it for the
  face, the sides or the front wheel arches to `light_tactical_vehicle_front_body`.
- Refresh any masses you copied: the bonnet is 61 kg, down from 95 kg, and `front_body` is 34 kg.
- Give the items of `light_tactical_vehicle_tailgate` and `light_tactical_vehicle_roof_hatch` an `opening`, since each
  now has an `open` stop.
- Bind the `roof_hatch` opening of `light_tactical_vehicle_hull` to the `roof_hatch` part.

## 0.24.0 - 2026-12-23

### Breaking

- Vehicles with fuel tanks that the game drives have a visible filler cap or flap. A part that draws one exports it in
  `fillers` (and as a `filler` port), and a placement site binds each to the tank it fills in `fillers`.

### Upgrading from 0.23.0

- Accept `fillers` on a vehicle fitting, filler port id to the tank's fitting id or null, or strip it from the released
  sites: a placement site now carries it.
- Where you fit `hatchback_shell`, `hoist_fuel_tank`, `police_car_shell`, `saloon_shell` or `muscle_car_shell` by hand,
  bind its cap there too: `fillers: { filler: '<tank fitting>' }`.

## 0.23.0 - 2026-12-22

### Breaking

- The hatchback's and the hoist truck's side doorways are declared as openings, on `hatchback_shell` and `hoist_cab_floor`, and proved by the build on the two vehicle blueprints, whose fittings bind them. A vehicle blueprint fitting may carry `openings`, read as a placements site's `openings` are. No drawn part moves.

### Upgrading from 0.22.0

- Bind the new openings wherever you fit these parts, each to its door: `front_door_near`, `front_door_far`, `rear_door_near` and `rear_door_far` on `hatchback_shell`, and `door_near` and `door_far` on `hoist_cab_floor`.

## 0.22.0 - 2026-12-20

### Breaking

- The doll rig files no longer carry a top-level `frame: "model"`: their fields are in different frames, so no one
  value was true of the file, and the manifest schema's doc of `rig` names each field's frame.
- The trooper, power, heavy and plate kit helmets, the riot helmet and the tank crew helmet are drawn to hold the doll's head like the other helmets, and `models/head-meets.libsonnet`, which replaces `models/head-closures.libsonnet`, names every head piece drawn to hold the head and seated by its brow. The tank crew cap is 12.5% wider, the riot helmet 2.4% wider with its chin strap moved clear of the ear, and the trooper shell 2 mm taller; masses are unchanged.
- A held clip's `held` seat in `motions/doll.melee.json` and `motions/doll.guns.json` is in its bone's node frame, as the
  rig's `bind.rest` and `eye` are: `at` runs from the bone's head, and `at` and `turn` are turned by the node's inverse rest
  rotation. The player's nodes rest unturned, so each `turn` is unchanged and each `at` moves by the hand's head, 33 cm.
- `manifest.json` has a schema, `ManifestSchema` from `@skelly/thing-core/schema`, and a `formatVersion` (1); each field's meaning moved from `_doc` onto its description in the schema, and every release carries the schema as `manifest.schema.json` (JSON Schema, draft-07, structure only). `ModelPointSchema` (and so `UnitVectorSchema`) and a `display` or `label` `size` now refuse extra numbers instead of dropping them. Skelly's workspace install gains `@valibot/to-json-schema`, and `ajv` 8.20.0 with its four dependencies, so its lockfile changes when it moves its pin.
- `tools/build.mjs` builds the complete tree, mobs and sounds included, and takes mob and sound ids beside model ids. `tools/build-all.mjs`, `tools/build_mobs.sh` and `npm run build` in `tools/` are gone, and `tools/mobs.mjs` and `tools/sounds.mjs` are no longer commands.
- A mob's plain GLB is the rigged GLB without its skin: `COLOR_0` is RGB only, and what it packed into the colour's alpha
  and into `TEXCOORD_1` to `TEXCOORD_5` has attributes of its own, so a glTF validator or a generic player reads it
  correctly (it had no `TEXCOORD_0`, and an emissive above 1, as several mobs have, was an alpha outside 0..1).
- A painted severed part's `COLOR_0` holds its voxel shade clamped to 0..1, as glTF requires of a vertex colour, and the
  shade itself, which the light shades exceed, is in a new `_SHADE` attribute.
- The clutch, brake and accelerator pedals of `military_cargo_truck` and `military_ambulance` move: each is its own part, `military_truck_clutch_pedal`, `military_truck_brake_pedal` and `military_truck_accelerator_pedal`, at the new sites `clutch_pedal` and `brake_pedal`, hanging from the dashboard, and `accelerator_pedal`, on the cab's floor. Each turns on one cross-shaft from `rest` to `pressed`, a stop of its own rather than `open`, since a pedal is no part a player opens; the pieces leave `military_truck_dashboard`, which weighs 27.5 kg (was 32). The speedometer's needle is its own part, `military_truck_speedometer_needle`, at the new site `speedometer_needle` on the instrument board: it sweeps from `rest` to `full_scale`, and its model entry's new `indicates` field says it shows speed in km/h over its dial's scale, and `indicatedClock` in `@skelly/motion/indication` gives the clock that shows a speed (`docs/decisions/0029-indicated-value.md`). Its piece leaves `military_truck_instruments`, which weighs 2.996 kg (was 3) and whose speedometer is now a dial without a needle.

### Upgrading from 0.21.0

- Stop reading the top-level `frame` of `motions/doll.rig.json` and `dolls/ual.rig.json`, and drop it from any schema
  that requires it, as https://github.com/roobie/skelly, `packages/engine/src/core/schema/wieldMotions.ts`,
  `DollRigSchema` does; each field's doc names its frame.

`motions/doll.rig.json` 57,650 to 57,634 bytes, `dolls/ual.rig.json` 62,902 to 62,886 bytes.
- Seat each head piece whose sidecar carries a `brow` anchor by that anchor at the bust's `brow` anchor.
- held.at is now relative to the bone's head in its node frame: seat a held weapon under the bone's joint node by `at`
  and `turn`, no longer from the model's origin.

`motions/doll.melee.json` 1,680,352 to 1,680,317 bytes, `motions/doll.guns.json` 1,511,437 to 1,511,389 bytes.
- Validate the manifest with `ManifestSchema`, or with `manifest.schema.json` from the release, or compare its `formatVersion` to `MANIFEST_FORMAT_VERSION` from `@skelly/thing-core/schema` (1 for this release), rather than reading `_doc`; refuse a manifest of a version you do not know.
- Check any data you validate with `ModelPointSchema`, or a `display` or `label` you validate with the model schema, for a point of more than three numbers or a `size` of more than two; both are now refused.

`manifest.json` is about 9.4 kB smaller (4,618,528 to 4,609,132 bytes); a release gains one file, `manifest.schema.json`, 33,089 bytes beside the archives.
- Replace `tools/build-all.mjs` and `npm run build` in `tools/` with `node tools/build.mjs`.
- Replace `tools/build_mobs.sh` with `tools/build_models.sh`, which with no ids builds the whole tree, mobs included, or with ids only those rows; give `--out <dir>` to build elsewhere.
- Stop running `tools/mobs.mjs` and `tools/sounds.mjs`; `node tools/build.mjs <id>` builds a single mob or sound.
- Read a plain actor GLB's emissive from `_EMISSIVE`, no longer from the alpha of `COLOR_0`.
- Read its bone and neighbour bone from `_BONE` (was `TEXCOORD_1`), its crowd emission from `_CROWD_EMISSION` (was
  `TEXCOORD_2`), a fused mass's cell from `_CELL` (was `TEXCOORD_3`), a painted body's paint from `_PAINT` (was
  `TEXCOORD_4`) and a dressable body's wear region from `_WEAR_REGION` (was `TEXCOORD_5`). In three.js they arrive
  lower-cased, as `_bone` and so on.
- Multiply a repainted severed part's finish by `_SHADE` instead of `COLOR_0`, as you do a painted actor's shade in
  `_PAINT`; the attribute is on the primitives whose material has `extras.paintable`. In three.js it arrives as
  `_shade`.
- Give the new sites their supports wherever you name the military truck's sites, such as https://github.com/roobie/skelly, `packages/mods/skelly.ground-vehicles/military-truck.jsonnet`, `cargoTruckSupports`: `clutch_pedal` and `brake_pedal` on `dashboard`, `accelerator_pedal` on `cab`, and `speedometer_needle` on `instruments`.
- Import the four new parts' model entries with the truck's others, and add a part row for each to the truck's parts list, in the same file beside `military_truck_steering_wheel`.

The Ural-4320's top speed is 82 km/h ([Wikipedia](https://en.wikipedia.org/wiki/Ural-4320)), so the dial reads past it; the dial's 0 to 120 km/h, its even scale and its 270° sweep are estimates, as are the pedals' travels (clutch 30°, brake 25°, accelerator 15°) and masses (2 kg each for clutch and brake, 0.5 kg for the accelerator, taken from the dashboard's, and 0.004 kg for the needle, taken from the instruments'), since no source found gives the Ural's.

### Added

- `tools/consumerPaths.mjs` lists the source paths a consumer may import or hash; a test holds each one, and moving one needs a change note.
- The doll can leave the ground: `doll.locomotion.json` gains `jump` (a crouch and push-off from the stand, off the ground 0.13 s in) and `run_jump_left` and `run_jump_right` (a drive off the run's planted left or right foot, off the ground 0.13 s in, so a running figure waits at most half a stride to jump), all into `fall` (a 1.2 s loop in the air, arms out and legs drawn up), and `land` (the knees and hips giving and coming back up to the stand) and `run_land` (meeting the ground in stride, back into the run), both from any frame of `fall`. Each plays in place while the game moves the figure: `airborneSimSeconds` says where a clip is off the ground, `launchMetresPerSecond` how fast a take-off sends the hips up, and `from` and `into` name the frame of another clip (`{ clip, frame }`) that a clip starts from or ends in, so a game chains them without a pop. The clips in stride keep the planted foot at the run's `speedMetresPerSecond`.
  
  `motions/doll.locomotion.json` grows from 65,579 to 125,081 bytes.
- The bare-handed doll builds and breaks blocks: `doll.melee.json` gains `unarmed_strike_place` (the rear fist reaches down onto the top of the waist-high block ahead and slows to rest there, the block set at `hitAtSimSeconds`) and `unarmed_strike_dig` (the rear fist raised above the shoulder and hammered straight down onto that block's top, landing at `hitAtSimSeconds`). A block is a voxel of mork's world, half a metre (`VOXEL_METRES` in its `core/src/world/coords.rs`), the one ahead of the voxel the figure stands in the middle of, from 0.5 to 1 m up; the fist's underside meets its top at the hit, and no part of the body enters it in any frame. Both last 0.8 s, start and end in `unarmed_stance_guard` and keep its legs, so a game plays them over its walk in place of the jab.
  
  `motions/doll.melee.json` 1,680,317 to 1,784,796 bytes.
- `motions/doll.rig.json` and `dolls/ual.rig.json` carry `eye`, `{ "bone": "head", "at": [x, y, z] }` (UAL's bone is
  `"Head"`): the point the doll looks from, in metres in that bone's node frame. Parent a first-person camera to that node
  at `at`, not at the midpoint of the bust's `eye_left` and `eye_right` anchors: `at` is the eyeballs' centre, 22 mm
  behind that midpoint and 0.4 mm above it.

## 0.21.0 - 2026-12-17

### Breaking

- A site's `openings` binding is a list of the closure's site ids rather than one id, so an opening can be shut by several parts moving together, such as a folding bus door's panels or a clamshell's halves. A consumer drives every site in one list on one clock, as one door.
- Helmets and helms that close round the head carry a `brow` anchor and are drawn to hold the doll's head seated there: the sight slit, visor or eye openings of a closed helm lie over the eyes, an open helmet's rim front lies at the hairline, and the airsoft and combat helmets' chin straps fasten under the chin. To hold the head, the skulls are drawn wider and taller while their walls keep their thickness: most pieces grew up to 35% across and up to 28% in height (the football helmet 41%), the close helms 19-40% across, and the airsoft and combat helmets reach twice as low, down to their straps.
  
  Every piece keeps the real object's mass, a close helm still about 3.5 kg, since a piece drawn bigger still depicts the same object. Its `volumeM3` grows with what is drawn, so the density it implies falls in proportion.
  
  The kettle helmet's combs, the nasal helm's ribs and the helmet liner's seams now lie along their shells, so none reaches in through a shell where it turns; their sizes and masses are unchanged.
  
  The eye slits of the hardened steel light, high-carbon steel and high-carbon steel heavy close helms now lie open over the eyes, 17.5 mm high smooth and 20 mm voxel, where the skull's rim behind them had closed all but 6-8 mm; the visor-up close helms drawn the same way (hardened steel, hardened steel light, high-carbon steel heavy) open their faces up to the skull likewise.
  
  The 44 pieces' voxel and smooth GLBs: 35.2 MB before, 48.1 MB after.
- The army jeep's side cut-outs are open: the rail that swung across each is gone, so its seats are reached with nothing to move.

### Upgrading from 0.20.0

- Read each non-null value of a site's `openings` as a list of site ids, and open, shut and stop every site in it together.
- Seat the head gear listed in `models/head-closures.libsonnet` by its `brow` anchor at the bust's `brow` anchor, rather than by offsets of your own, which no longer fit the new sizes.
- Drop `army_jeep_side_rail` and the army jeep's `side_rail_near` and `side_rail_far` sites.

### Added

- The classic 4x4 now has sun visors, `classic_4x4_sun_visor` at the `sun_visor_near` and `sun_visor_far` sites, folded up against its headliner. Its interior mirror, `classic_4x4_interior_mirror`, sits at the `interior_mirror` site between them. The dark bars that showed across the top of the windscreen and over the cabin from the driver's seat are gone, because the roof frame behind the headliner no longer shows through it.
  
  The visors' inner ends clip into one bracket between them, as the early two-door's trim fits a "bracket, between both sun visors" ([SC Parts, headlining and sun visor](https://www.scparts.co.uk/en/land-rover/range-rover-classic-1970-1996/seats-and-interior-trim/headlining-and-sunvisor/)). That the mirror hangs from that bracket is an estimate, as is every other figure: they are drawn from the period's padded visors and dipping mirrors, since no source gives the early two-door's. Each visor is 400 by 152 mm and 16 mm thick: a 3 mm board in latex foam under vinyl, on a 6 mm steel rod into a pivot at its outer end, 0.5 kg. The mirror is 200 by 60 mm and 24 mm deep: 4 mm glass in a 2 mm plastic case, on a 10 mm stem with a tab under it, 0.3 kg. The mirror is mounted on the roof rather than the glass, and has no tilt toward the driver. These parts are drawn on the 4 mm grain the instruments use, because at the car's 31.25 mm grain a visor would be one voxel thick and the stem would not show. Their weights replace the 1.1 kg the shell's headliner carried for them undrawn.
- Vehicles declare the doorways and hatches their seats are reached through as openings, each bound to the closure that shuts it and proved clear by the build's opening check; `docs/decisions/0028-vehicle-openings.md` says what a consumer reads.
  
  An opening bound to no closure is open by design, as the army jeep's side cut-outs are. Not yet declared: the minivan's sliding rear door, the armoured cupola and the main battle tank's hatches, each with its reason in `tools/test/seat-entries.test.mjs`; and the raked upper part of the cab-over field car's rear door, whose lower part is declared and whose reason is in `models/vehicles/cab_over_field_car.libsonnet`.

### Changed

- The classic 4x4's nacelle dials read from the driver's seat: the speedometer and the temperature-and-fuel gauge carry a scale of marks round each face, the gauge's two needles stand in a clear V, and the three blank instruments beside the clock have the clock's bright rim. The instruments stand where they stood, and the clock is unchanged.
  
  No source gives the early two-door's dial faces, so every figure is an estimate: nine marks over the speedometer's 270 degrees, three over each of the gauge's needle sweeps, and the gauge's needles 45 degrees either side of its top. The dials' middle stays 33 degrees under the seated driver's level line of sight, the angle the board stood at before; no source gives it either.
  
  `classic_4x4_instruments` collides as 40 pieces where it had 22, weighs 1.1 kg where it weighed 0.9 kg, and its files grow: `classic_4x4_instruments.model.json` from 125 KB to 193 KB, its `.glb` from 106 KB to 140 KB and its smooth pack's `.glb` from 66 KB to 90 KB.
- The classic 4×4's A-pillars are slimmer, so the driver sees more of the road ahead and to the near side. The front door glass reaches forward to the pillars, and the door mirrors sit further forward at the front of the glass. Kerb weight and axle split are unchanged.
  
  Each pillar ran 240 mm along the car at the waist and now runs 100 mm, the least that holds the 80 mm-deep drawn windscreen. No dimensioned period section was found; the reference is measured from side photos of a two-door scaled by its 100 in (2,540 mm) wheelbase: about 82 mm at mid-height, windscreen rubber included ([photo](https://commons.wikimedia.org/wiki/File:Moscow_car_show_2026-08-01_Range_Rover_Classic_13.jpg)), and about 90 mm ([photo](https://commons.wikimedia.org/wiki/File:Automobile_IMG_2016-08-31_105905_HDR_(29284849181).jpg)). Across the car the pillar stays 125 mm; narrowing it needs a wider windscreen.
- The classic 4x4's steering wheel is a slim ring with flat spokes and a round boss, drawn smooth so its rim reads round from the seat, and stands lower and further from the driver, so it and the lowered instrument nacelle take less of the seated view of the road.
  
  The wheel stays 406 mm across, the car's 16 inches from [its workshop data](https://workshop-manuals.com/landrover/rrc/04_general_specification_data/information/steering/); its rim's 22 mm section, the hub's place and the column's 35-degree rake are estimates, as no source gives them.
  
  Drawn smooth, the wheel collides as its 37 solids where it had 21 pieces, and its files grow: `classic_4x4_steering_wheel.model.json` from 47 KB to 129 KB, its `.glb` from 22 KB to 84 KB and its smooth pack's `.glb` from 44 KB to 61 KB. The classic 4x4's own parts' output grows from 3.86 MB to 3.95 MB.
- The build now proves every vehicle opening clear on the convex collision pieces as well as on the collision boxes, so a game may collide with either and still find each doorway or hatch as `docs/decisions/0028-vehicle-openings.md` promises.
  
  A convex piece stands off the drawn voxels by up to a grain (31 mm), so the open door's own piece reached into the doorway at its hinge end. The doorways of every hinged front door of the vans and ambulances, of every door of every car-body car (front and rear), and of the trucks' cab and crew doors, now stop a grain further short of the pins, along the vehicle only. Every truck-cab doorway also starts a grain further on at its rear, where the jamb (the b-pillar's, the centre pillar's on a crew cab, or the crew cab's rear one) steps and its piece stands off the same way. No doorway changes in height.
- The road roller's engine hood draws its air in through slots in its front wall, across the radiator's face, and lets it out through slots in its rear wall, where the dark plate on a solid wall was; it now weighs 67.2 kg from its drawn sheet instead of a set 110 kg.
  
  The hood's 2 mm steel sheet is an estimate; no source gives it.
  
  The slotted walls grow the hood's files: `road_roller_engine_hood.model.json` from 73 KB to 131 KB, its `.glb` from 12 KB to 25 KB and its smooth pack's `.glb` from 11 KB to 23 KB, and the road roller's own parts' output from 1.00 MB to 1.09 MB.
- The doll's wield and locomotion clips write each frame's root and rotations to seven places, so the clips files a game
  downloads are smaller: `doll.melee.json` 2593115 to 1680352 bytes, `doll.guns.json` 2334081 to 1511437 and
  `doll.locomotion.json` 102717 to 65579. A rotation is no longer exactly unit length but within 1e-7 of it, inside
  the 1e-6 a game checks each frame rotation against.

### Fixed

- The air ambulance's sliding doors no longer sink 0.64 mm into the roof at rest: the door head stands the kit's 0.4° seam below the roof's lower edge. The doors, their openings and their slide are unchanged, and the head's top edge sits a few millimetres lower.
- Two vehicle doors now close their doorways when shut. The coach's swing-out door leaf reaches the far end of its doorway. The air ambulance's clamshell halves meet at the centreline and carry a lining across their front face, so the shut pair closes off the cabin's rear.

## 0.20.0 - 2026-12-16

### Breaking

- Generated humanoid bodies and their severed parts no longer carry a baked shirt, trousers or shoes: the pelvis is drawn
  as underwear and a cut limb is bare, so a game dresses them. The authored bestiary humanoids and the player animation
  body keep their clothes. A dressable body also lists the regions a garment may hide, `wearRegions` in its sidecar and
  `extras.wearRegions` on its mesh node, with each vertex's one-based index in `TEXCOORD_5` (`_WEAR_REGION` in the rigged
  GLB) and the faces between regions kept closed. Acid zombies lose their trousers and their `hem.L` and `hem.R`
  parameters, so their genomes are drawn again, and `acid_zombie.2` and `acid_zombie.6` are now `acid_zombie.5` and
  `acid_zombie.7`.

### Upgrading from 0.19.0

- Accept and validate the sidecar's `wearRegions`, the mesh node's `extras.wearRegions` and the `TEXCOORD_5` or
  `_WEAR_REGION` attribute: a strict body schema rejects the new sidecars until it lists the field.
- Draw the clothes of a generated body from the outfit items it wears, not from the body's own colours, and treat
  `underwear` as the pelvis material of a body that wears none.
- Hide a region of a body by its `wearRegions` index only for a garment that encloses it, as the doll's shells do.
- Drop `acid_zombie.2` and `acid_zombie.6`, and place `acid_zombie.5` and `acid_zombie.7` in their stead.

### Added

- A vehicle blueprint's fitting may carry an optional `stowed` map, slot id to item part, so the authoring tool keeps a load-out through open, move, rename, mirror, save and export. An empty map, a malformed id and any `behind` key are still refused, and a fitting with a load-out cannot be split into a mirrored pair until it is cleared. No built asset, placement or existing blueprint export changes. The game consumes the blueprint schema and the tool's export, so it would have to accept `stowed` before an export that carries a load-out can reach it.
- Small cars can now carry brakes that sit cleanly inside their wheels in both exports. In the voxel export the light brakes do not: their disc and drum start at the 30 mm rim brake face, 1.25 mm off the wheel's 31.25 mm lattice, so they stand 1.25 mm clear of the rim; their caliper and shoe assembly sit on shifted lattices of their own and share voxels with the disc and drum; and the 165 mm light caliper clashes with the voxel barrel in a turn. The new `compact` brakes are drawn from the wheel centre on the wheel's own lattice, with smaller radii, so in both exports they seat on the rim face, their parts touch without sharing cells, and the barrel clears them through a full turn.
  
  - Seven brake models: `brake_disc_compact` (5.5 kg), `brake_caliper_compact` (0.8 kg), `brake_drum_compact` (4.9 kg), `brake_shoe_assembly_compact` (2.0 kg), and the shoe assembly's parts `brake_backing_plate_compact` (0.8 kg), `brake_shoes_compact` (1.1 kg) and `brake_wheel_cylinder_compact` (0.1 kg). Masses come from their drawn geometry.
  - Six showcase assemblies, `<wheel>_compact_<kind>_assembly`: disc and drum on `wheel_205_55r16` and `wheel_205_55r16_steel`, and drum only on `wheel_165_65r15` and `wheel_185_60r15`, whose voxel barrels would catch the compact caliper by 3.1 mm in a turn (the smooth barrels clear it by 25.5 mm).
  - A compact brake is offered only to light-class wheels with the 30 mm brake face, whose barrel clears it in both exports and, for the disc, whose hub disc holds its 70 mm hat. It never stands in for a light brake: the ids differ.
  - Every compact model has its origin at the wheel centre. On a vehicle, place the fitted parts at their brake sites, which coincide with the wheel's. Placed or spun on its own, a loose part should go by its bounds or centre of mass: the origin lies outside `brake_caliper_compact`, `brake_backing_plate_compact` and `brake_wheel_cylinder_compact`, and in the hollow middle of the shoes.
  - Every existing wheel, brake, assembly and vehicle is unchanged.
  
  The 30 mm brake face and 31.25 mm grain are inherited; the compact dimensions, wall gauges and fill fractions are estimates, not sourced figures.
- The intact hatchback gains a loose felt-covered `hatchback_parcel_shelf` at `parcel_shelf`. Lift it 100 mm with the hatch fully open and slide it out rearwards for tall cargo; the ledges stay on `hatchback_shell`.
  The design follows remembered European five-doors. The sandwich board (2.7 kg) and hollow trim (2.2 kg) raise the interim estimated total from 705.6 to 710.5 kg.
- Two front half-shaft models (`hatchback_half_shaft_near`, `hatchback_half_shaft_far`) are added to `models/kits/vehicle-parts.libsonnet` and fitted to `models/vehicle-blueprints/hatchback.json` (`half_shaft_near`, `half_shaft_far`) between `hatchback_gearbox`’s differential and the front knuckles (`hatchback_front_strut`). Each shaft runs along the wheel axis (`x = 1.24 m`, `y = 0.316 m` in smooth; voxel cap centroids snap `6.63 mm` to `x = 1.234375 m`, `y = 0.3125 m`). As a stated simplification, each fitting lists only `gearbox` in `supportedBy`, matching the screened travel segments in which the front corner leaves first (62.5 mm outward, 800 mm downward) and each shaft then withdraws 1.5 m outward past the car’s full lateral envelope (≥143.75 mm smooth / ≥156.25 mm voxel); the outer joint’s flush bearing on the knuckle hub (`5,301.9 mm²` smooth / `5,859.4 mm²` voxel, 6 faces per side) locates the outer end geometrically without adding a strut support.
  
  Inherited figures kept unchanged are the front wheel axis (`x = 1.24 m`, `y = 0.316 m`), `hatchback_gearbox` differential output planes (`z = -0.3125 m` near, `z = -0.4375 m` far), `hatchback_front_strut` knuckle inboard faces (`|z| = 0.5625 m`), and the `31.25 mm` voxel grain. Unsourced estimates from recollection are the `48 mm` (`r = 0.024 m`) hollow steel shaft (`4.5 mm` wall, `7,850 kg/m³` steel, `paint-charcoal`), the `80 mm` (`r = 0.04 m`) inner and outer joint bands (`60%` steel fill, `steel-grey`), their axial spans (`hatchback_half_shaft_near` inner `[-0.3125, -0.25]`, shaft `[-0.25, 0.53125]`, outer `[0.53125, 0.5625]`; `hatchback_half_shaft_far` inner `[-0.46875, -0.4375]`, shaft `[-0.53125, -0.46875]`, outer `[-0.5625, -0.53125]`), and the resulting geometry-derived masses (`6.0 kg` near, `1.8 kg` far; at the earlier `4 mm` wall the pair weighed `7.4 kg`, taking the interim hatchback `664.4 → 671.8 kg`, front axle `387.9 → 395.3 kg`, rear axle unchanged at `276.5 kg`).
- Every vehicle part's model now carries `collisionPieces`: convex pieces (vertices and outward faces) cut from the voxels and smooth solids the file draws, beside its existing collision boxes. Each piece stays within its cells and stands off its solid by at most one voxel grain, so an exterior passage wider than two grains, such as the gap under a raised chassis, stays open; a slit of two grains or less between two solids may be bridged. Where a part's pieces hit the depth cap they fall back to boxes of its own voxels, marked `steep` where they stand in for a face steeper than the walkable slope. Depth and slope are content in `models/measures/vehicle-collision-pieces.libsonnet`.
- A vehicle's doorways and hatches are declared as openings: a clear volume on the part that holds the cutout, bound by its site to the closure that shuts it, and proved clear on the baked collision by the build. The saloon's front doors and the APC's driver hatch carry the first ones; `docs/decisions/0028-vehicle-openings.md` says what a consumer reads.
  
  The saloon's wing mirrors ride their door, so an open door carries them out of its doorway, and the APC's roof top moves onto the collision lattice, a few millimetres lower, so its hatch lids lie flush on the plate.

### Changed

- `classic_4x4_steering_wheel` sits 30 mm lower on a column raked 32° instead of 22.5°. Looking straight ahead with the wheel at rest, the seated driver now sees over the rim to the bonnet’s road limit. The dial board in `classic_4x4_instruments` stands 40 mm above the new column on `classic_4x4_dashboard`, about 47 mm lower than before, so both main dials show past the wheel. Both `classic_4x4_front_seat_back` stops change from 34° to 26° to clear the wheel throughout the 100 mm slide. This narrows rear access, most at chest height.
  
  The 16-inch wheel and dial layout follow the 1970–79 two-door ([workshop data](https://workshop-manuals.com/landrover/rrc/04_general_specification_data/information/steering/), [Autocar 1970](https://www.autocar.co.uk/car-news/features/range-rover-mk1-1970-retro-road-test)). Hub height, rake, dial position and seat stops are fit estimates.
- The intact hatchback's radiator (`hatchback_radiator`) moves aft, to a vertical slot behind the lamp ledge (`x` `1.78125–1.84375 m`, `y` `0.375–0.75 m`). With the bonnet off it lifts straight out `1.3 m` through a screened travel segment. It now sits on two new `2 mm` steel channels off the chassis legs (`radiator_seat_near`, `radiator_seat_far`), and is re-weighed from geometry as a dry core of `8%` aluminium by volume, `6.0 → 5.1 kg`.
  
  The battery now rests on a deck of its own. At the hatchback's `battery_tray` site (`y` `0.53125 m`) the shared `battery_tray` model (`1.5 kg`) gives way to a new `2 mm` folded-steel deck, `hatchback_battery_platform` (`1.4 kg`). Two steel channels on the near strut tower carry it (`tray_seat_aft`, `tray_seat_fore`), backed outboard by hat-section braces (`tray_aft_brace_near`, extended to `y` `0.53125 m`, and a new `tray_fore_brace_near`). `car_battery` sits flush on the deck at `y` `0.5625 m`, touching over `42,000 mm²` smooth and `46,875 mm²` voxel with no gap.
  
  The shared model's smooth and voxel heights differ by `11.25 mm`, so no single placement could seat the battery in both exports. `battery_tray` and `pickup_battery_tray` are unchanged for every other vehicle that fits them.
  
  The seats, braces, deck and radiator core are estimates from recollection, not from a source. They replace the inherited `6.0 kg` radiator and `1.5 kg` tray constants, and every new mass comes from geometry. Weighed at the seats', braces' and deck's earlier `1.5 mm` gauge, the deck `1.1 kg`:
  
  - `hatchback_shell` goes from `182.9` to `184.5 kg`;
  - the interim vehicle goes from `671.8` to `672.1 kg`;
  - the front axle goes from `395.3` to `395.4 kg`, and the rear from `276.5` to `276.7 kg`.
  
  The radiator span, the battery's footprint, plan position and inherited `14.0 kg`, and the rail and tower web planes are unchanged.
- The hatchback’s bonnet now meets both front wings and clears the headlamps and body through its existing 55° lift in both exports. The bonnet, wings and shell use geometry-derived mass estimates. Overall proportions, blueprint placements and shared parts are unchanged.
- The intact hatchback now carries brakes at all four corners, closing the remaining `92.5 mm` smooth gap between the front strut bearings and rear axle stubs (`|z| = 0.6875 m`) and the `wheel_205_55r16_steel` rim faces (`|z| = 0.78 m`). Previously the car had no brake fittings, leaving its wheels hanging clear of the hubs in both exports.
  
  - Eight compact brake fittings are added to the intact hatchback blueprint (`hatchback`) at the wheel kit's centre-datum site ids (coincident with the four wheel sites): `front_wheel_brake_disc_near` / `_far` (`brake_disc_compact`, `5.5 kg` each) and `front_wheel_caliper_near` / `_far` (`brake_caliper_compact`, `0.8 kg` each), each `supportedBy` the `front_strut_*` on its side; `rear_wheel_brake_drum_near` / `_far` (`brake_drum_compact`, `4.9 kg` each) and `rear_wheel_brake_shoes_near` / `_far` (`brake_shoe_assembly_compact`, `2.0 kg` each), each `supportedBy` `rear_axle`.
  - In both exports the front disc hats bear on the strut bearings, the caliper housings bear on the strut caliper lugs, the rear backing plates bear on the axle stubs, and the disc hats and drum faces seat flush on the rim hubs, with zero new overlaps and full-turn wheel clearance (`≥ 22.49 mm` smooth, `≥ 8.94 mm` front / `≥ 16.97 mm` rear voxel).
  - Fitting the four brake stacks adds `2 × (5.5 + 0.8 + 4.9 + 2.0) = 26.4 kg`, taking the interim hatchback from `679.6 kg` (front axle `405.9 kg`, rear axle `273.7 kg`, `59.7 %` front) to `706.0 kg` (front axle `418.4 kg`, rear axle `287.6 kg`, `59.3 %` front).
  - Every other blueprint, `crashed_hatchback`, and every placement vehicle is unchanged.
  
  Inherited figures kept unchanged are the four wheel sites (`x = 1.24 m` front, `-1.27 m` rear, `y = 0.316 m`, `|z| = 0.75 m`), `wheel_205_55r16_steel`'s `30 mm` rim brake face, and the `31.25 mm` voxel grain. The `|z| = 0.6875 m` bearing and stub planes and the `|z| = 0.65625 m` caliper lug plane are the front-strut and rear-axle datum estimates kept unchanged here; the compact brake dimensions, wall gauges, fill fractions, and resulting geometry-derived masses (`26.4 kg` total) are unsourced estimates from the `compact` brake class rather than donor specifications.
- The intact hatchback now carries one coolant fitting (`hatchback_coolant`, 11.4 kg) in the engine block and radiator. The four liquids together weigh 44.2 kg (29.1 kg of fuel, 1.9 kg of engine oil, 1.8 kg of gear oil and 11.4 kg of coolant). Ballast falls by 11.4 kg to keep the car at 1,084 kg.
  
  Following the classic 4×4’s estimates, the full water jacket occupies 10% of the block (5.98 L) and the filled tubes occupy 20% of the radiator core (4.69 L). The 50/50 antifreeze mix weighs an estimated 1,070 kg/m³. The inset meshes represent the passages. Their volume does not set the mass.
- The intact hatchback’s dashboard now mounts on a separate cross-car beam (`hatchback_dash_beam`, 4.5 kg) with a bracket at each end against the bulkhead. The dashboard keeps its cabin outline and trim mass. Ballast falls by 4.5 kg to keep the car at 1,084 kg.
  
  The dimensions and gauges are estimates. A 1,375 mm long, 62.5 mm square steel tube with 1.5 mm walls sits behind the lower fascia. Two 43.75 mm long box sections with 2 mm walls span the gap to the bulkhead. Both use the car’s steel density of 7,850 kg/m³.
- The intact hatchback's exhaust (`hatchback_exhaust`) now hangs from the car as one part, drawn from the same pipe, catalytic converter, muffler and tip as the other cars' exhausts, instead of floating under it as three boxes weighing a flat `12.0 kg`. It is tucked up so that it never meets a slope before the car's own bumpers, wheels and fuel tank do: it runs from a collector seated on the engine head's front face, down ahead of the sump only as far as the near front half shaft's underside, back to the converter behind the front wheels, along the sills' line in a new tunnel pressed into the floor (`hatchback_shell`), up behind the rear beam to the muffler, and out through a notch in the foot of the rear bumper (`hatchback_rear_bumper`). Three straps bear on the floor tunnel and boot floor, out of sight behind the sills and bumper; the head and floor seatings hold in both exports. Instead of all rusted scrap, the pipe and muffler are black, the converter stainless, the tip charcoal, the collector heat-tinted and the straps grey.
  
  The measurements below are from the interim car before thicker steel and the larger tank. With the exhaust fitted the hatchback kept the angles it has without it, measured from the tyres' contact patches: approach `16.67° / 16.91°` (smooth / voxel, set by the front bumper), departure `17.25° / 17.51°` (rear bumper) and breakover `12.80° / 13.33°` (fuel tank), where the last exhaust cut departure to `10.24° / 10.74°` and breakover to `10.92° / 11.38°`. Its lowest point rises from `120 / 125 mm` to `166 / 156 mm` above the ground. It clears the near half shaft by `31.25 mm` and the rear beam by `20 / 31.25 mm`, and it drops straight out. The tunnel's sides and the bumper's notch stand on the voxel grid's lines just outside the pipe and the tip, `16.875 mm` and `6.875 mm` clear of them, so that the voxel export opens only the cells the pipe and tip enter. When it first hung as one part it weighed `19.5 kg`, centred at `x = 0.050 m`, taking the interim hatchback from `672.1` to `679.6 kg` (front axle `395.4` to `405.9 kg`, `59.7 %` front; rear axle `276.7` to `273.7 kg`); raised, it weighs `19.1 kg` at `x = 0.077 m`, the floor tunnel adds `2.0 kg` to the shell and the bumper, now weighed as `1.2 mm` steel instead of a flat `5.0 kg`, weighs `4.7 kg`, taking the interim hatchback from `711.3` to `712.6 kg` (axles `424.1 / 287.2` to `425.1 / 287.5 kg`). The thicker steel later brought the exhaust to `23.4 kg` and the rear bumper to `5.8 kg`.
  
  The original pipe (`60 mm`), tip (`80 mm`), converter (`130 mm` across, `360 mm` long) and muffler (`300 × 140 mm` oval, `420 mm` long) shapes are inherited from the other cars' exhausts; the head, floors, shafts, beam and bumper it fits to are the hatchback's. The route between them (the straight `z = 0.078 m` line and its heights), the converter's and muffler's places along it, the collector, the wall gauges, fills and brick density (`1.5 mm` pipe and tip walls, `1.5 mm` converter shell round a `500 kg/m³` brick, `1.2 mm` closed muffler shell with two baffles and a half-punched `50 mm` inner pipe, `25 %` steel fill for the hollow cast collector, `2 mm` straps), and the mass weighed from them are estimates from recollection.
- The intact hatchback's front wheel arches are rounded and lined in dark charcoal like the rear ones, so no daylight or engine shows through above the front tyres in profile, and the tyres no longer stand bare in the open engine bay.
  
  None of these figures comes from a source; they are the rear arches' and the body's own. `hatchback_front_wing`: the arch's top corners are rounded to the rear arch's `0.23 m` radius. `hatchback_shell`: a new liner under each front arch has a roof `62.5 mm` deep from the arch top, running out from the damper (`|z| = 0.625 m`) to the wing, and a `25 mm` wall on the strut tower from the braces' tops (`0.531 m`) up to the roof, split round the damper. Below the wall the tower web is painted the same charcoal down to its foot (`0.42 m`), rather than lined, since a lining there would stand into the wheel's lock. The liner is weighed as `1.2 mm` steel, like the rear wheelhouse. It leaves the front wheel the same `48 mm` of travel to the arch top, and a wheel turned toward full lock meets the existing chassis rails and towers (at `12°`) before it meets the liner (`13–16.5°`). Masses: `hatchback_shell` `184.6 → 190.0 kg`, `hatchback_front_wing` `2.4 → 2.6 kg` each side; interim vehicle total `705.5 → 711.3 kg`, axles `418.2 / 287.3 → 424.1 / 287.2 kg`.
- The intact hatchback’s `hatchback_shell` front chassis rails and apron towers now open around the drive line under a continuous strut-tower crown with a turned-out damper seat, and `hatchback_front_strut` is reshaped with a boxed lower arm on twin rail-bearing bush feet, a caliper-lugged knuckle and bearing hub (moving its exported `hub` anchor outboard onto `bearing`, from `-0.65625` to `-0.6875` in `.model.json`), and an inboard-shifted damper. This clears the inherited 7.5 mm front tyre/damper clash in both smooth and voxel exports while keeping the bonnet sweep unchanged; the smooth hub-to-rim gap narrows from 135 mm to 92.5 mm and remains open until the compact brakes are fitted.
  
  Inherited figures kept unchanged are the front axle station (1.24 m), floor height (0.30 m), wheel-axis height (0.316 m), damper radius (0.035 m), bonnet-clearing tower slope, and the shell’s existing 1.2 mm pan and 0.8 mm paint gauges. The reshaped front structure (rail/tower cutouts and 1.2 mm damper seat) and strut geometry are unsourced estimates from recollection, as are the strut’s geometry-based mass estimates (2 mm boxed steel arm, 14/20 mm and 42/46 mm steel-sleeved rubber bushes, 40% steel knuckle and lug, 65% steel bearing, 30% steel damper/spring) that replace the inherited 14 kg strut constant, lowering `hatchback_front_strut` from 14.0 kg to 11.9 kg and `hatchback_shell` from 185.7 kg to 182.6 kg (interim vehicle total 712.7 kg → 705.4 kg).
- The intact hatchback now carries a larger underfloor tank (`hatchback_fuel_tank`, 8 → 7.1 kg) and a separate `hatchback_fuel` fitting (29.1 kg). Before the oils and coolant were fitted, this change reduced declared ballast from 303.2 to 275 kg.
  
  The estimated 968.75 × 656.25 × 80 mm box fits the space ahead of the rear wheels beside the exhaust. Estimated 5 mm polythene walls leave 43.37 L inside. At the classic 4×4’s 90% fill that gives 39.03 L of petrol. Both densities follow the classic’s estimates (950 kg/m³ for polythene and 745 kg/m³ for petrol). The inset fuel mesh represents the contents. Its voxel volume does not set the fuel mass.
- All four side doors on the intact hatchback gain charcoal interior pulls that swing with the doors. The exterior handles are unchanged. The pulls are visual details; no functional grip or hand fit was tested.
  The shape and dimensions are estimates from recollection. Hollow 3 mm plastic at 1,200 kg/m³ adds about 0.35 kg per door (1.4 kg total), counting exposed faces only.
- The intact hatchback gains vents, a radio and heater controls, plus twin analogue dials on `hatchback_instruments`, a separate 4 mm voxel fitting at `instruments` on the dashboard. The other 39 fittings stay in place. These details are static; even with the wheel straight, its rim can hide some dial marks. No player fit is implied.
  The layout is drawn from memory of ordinary European five-doors. Estimated mass rises by 0.8 kg using the car’s existing 3 mm trim estimate and assuming hollow plastic controls and a hollow dial carrier.
- The intact hatchback now carries separate engine and transmission oil fittings (`hatchback_engine_oil`, 1.9 kg and `hatchback_gear_oil`, 1.8 kg). Ballast falls by 3.7 kg to keep the car at 1,084 kg.
  
  The classic 4×4’s estimates give a quarter-depth sump at 870 kg/m³ and a third-depth lower gear case at 880 kg/m³. The differential shares the lower case’s oil line, about 355 mm above ground. Allowing for the dry model’s estimated 1.2 mm sump, 5 mm case walls and 18% steel fill inside the transmission leaves 2.17 L in the sump, 0.61 L in the lower case and 1.41 L in the differential. The model assumes the same level in both pockets without drawing a connecting passage. The inset meshes exaggerate shallow fills to keep them visible at voxel resolution. Their volume does not set the mass.
- The intact hatchback’s power unit (`hatchback_engine`, `hatchback_gearbox`) is re-weighed from geometry, lowered at the cylinder head and cam cover so the bonnet clears it through 55° (≥42.52 mm smooth / 31.25 mm voxel), and supported on three new mount models (`hatchback_engine_mount`, `hatchback_gearbox_mount`, `hatchback_torque_stay`) bearing on the front chassis rails and strut-tower webs, each web backed outboard on `hatchback_shell` by a 2 mm hat-section brace (`tray_aft_brace_near`, `gearbox_brace_far`, `stay_brace_far`). `hatchback_gearbox` steps its lower case forward for the `differential` (finished in `alu-bare`), whose output remains open until the half shafts are fitted in a later PR; in `models/vehicle-blueprints/hatchback.json`, `engine` is supported by `engine_mount` and `gearbox` by `engine`, `gearbox_mount`, and `torque_stay`.
  
  Inherited figures kept unchanged are the engine sump, block, and intake envelopes (`hatchback_engine` block `x` `1.30–1.62 m`, `y` `0.38–0.72 m`, `z` `-0.30–0.25 m`), gearbox upper-case width and top height (`z` `-0.52` to `-0.30 m`, `y` `0.62 m`), rail and tower web planes (`y` `0.42 m`, `|z|` `0.55–0.62 m`), and the `31.25 mm` voxel grain. The lowered head (`0.78125 m`, extended to `x` `1.62 m`) and cam cover (`0.8125 m`), stepped lower gearbox case and hanging differential, three mount brackets and pads, three outboard tower braces, and all geometry-based mass estimates (dry engine: alloy/steel fill fractions `22%/12%` block, `40%/6%` head, `1.2 mm` steel sump, `3 mm` alloy cam cover and intake; dry gearbox: `5 mm` alloy exposed walls with `18%` steel internals; solid `1,100 kg/m³` rubber pads with `3.5 mm` boxed steel arms; `2 mm` steel hat-section braces) are unsourced estimates from recollection replacing the inherited `140 kg` engine and `35 kg` gearbox constants, taking `hatchback_engine` `140.0 → 110.6 kg`, `hatchback_gearbox` `35.0 → 30.5 kg`, `hatchback_shell` `182.6 → 182.9 kg` with the braces at an earlier `1.5 mm`, plus `2.4 + 0.2 + 1.7 kg` for the three mounts (`2.1 + 0.2 + 1.5 kg` at an earlier `3 mm`, which took the interim vehicle total `694.2 → 664.4 kg`; front axle `420.0 → 387.9 kg`, rear axle `274.2 → 276.5 kg`).
- The intact hatchback’s `hatchback_rear_axle` is reshaped into a twist beam between two boxed trailing arms with forward pivot bushes, spring seats that bear on both the trailing arms and the raised boot floor, and stub hubs centred on the rear wheel axis and extended outboard to the 62.5 mm (`2 * grain`) brake backing-plate datum (`±0.6875 m`). The smooth stub-to-rim gap narrows from 135 mm to 92.5 mm and remains open until the compact rear brakes are fitted; the axle clears the current exhaust.
  
  Inherited figures kept unchanged are the rear axle station (`-1.27 m`), wheel-axis height (`0.316 m`), boot-floor underside (`0.38 m`), beam bottom height (`0.25 m`), stub 80 mm × 80 mm cross-section, and spring-seat radius (`0.045 m`). The reshaped beam, trailing arms, pivot bushes, spring seats and extended stub geometry are unsourced estimates from recollection, as are the geometry-based mass estimates (3 mm open U-section steel beam, 2.5 mm boxed steel trailing arms, solid rubber pivot bushes weighed from their drawn boxes (the rear pivot is 36.5 mm tall, too thin for the front's sleeved bush), 55% steel stub hubs, and 30% steel spring/seat envelopes, with no separate brake drum mass per ADR 0005) that replace the inherited 30.0 kg constant, lowering `hatchback_rear_axle` from 30.0 kg to 18.8 kg (interim vehicle total 705.4 kg → 694.2 kg; axle loads 420.0 kg front, 274.2 kg rear).
- The intact hatchback's rear door window gains a black channel against the B-pillar, matching the front door's, so the pillar reads as one black-framed post between the two windows.
  
  None of these figures comes from a source; they are the front door's own. `hatchback_rear_door`: the glass stops `62.5 mm` behind the B-pillar, the width the front door gives its channel and rebate, and a black `channel` fills that gap from the waist to the underside of the roof rail, from the inner face of the door card out to the B-pillar's face (`0.84 m`), no further out than the front door's. It stands flush against the pillar, since at the hinge the door's inboard side swings away from it. The channel is weighed as `3 mm` card like the front door's, and the door stays `10.0 kg` (it changes by less than the rounding).
- The hatchback’s fixed windscreen now seats cleanly between a closed lower cowl and the roof header without cant-rail or headliner penetration in either export, while preserving bonnet motion, pin seating, door interfaces and inherited proportions. The windscreen and updated shell pieces use geometry-derived mass estimates.
- Added reusable `wheel_205_55r16_steel` (with integrated-trim pressed-steel salvage part `rim_16_steel`, reusing `tyre_205_55r16`) and fitted it to the intact `hatchback` blueprint's four wheel sites (`front_wheel_near`, `front_wheel_far`, `rear_wheel_near`, `rear_wheel_far`) without changing hub datums, mirror conventions, body pressings, or `wheel_205_55r16` / `rim_16_alloy` alloy consumers.
  - Inherited compatibility figures (not a period-accuracy claim): `tyre_205_55r16` (`9.0 kg`, `0.316 m` outer radius, `0.205 m` width) and `light` class brake-clearance envelope are kept unchanged so the steel wheel drops into existing 16-inch sites without body or arch rework.
  - Geometry-derived estimates: `rim_16_steel` (`9.9 kg`, total `wheel_205_55r16_steel` `18.9 kg`, `+0.9 kg`/wheel or `+3.6 kg` across the hatchback) is weighed from its pressed-steel barrel (`7850 kg/m³`, `2.8 mm` nominal shell with `1.45×` drop-centre/flange factor), stamped steel nave (`4.0 mm` sheet), and integrated moulded plastic full-face trim (`1050 kg/m³`, `3.0 mm` wall with `1.3×` rib/clip factor).
- The intact hatchback's steering wheel now sits on a drawn upper steering column, `hatchback_steering_column`, a separate 10 mm voxel fitting. Its bracket sits on the dashboard beam, and a shroud covers the bearing and shaft. The dashboard's solid column block is gone. Three black trim tabs, attached to the bracket cheeks on the cabin side of the band, hide the bare beam seen through the band's slots. The lower column is not drawn yet.
  
  The column's dimensions are estimated. They are a 25 mm solid steel shaft, a 20 mm long bearing sleeve of 60 mm outside diameter, a 2 mm pressed-steel bracket and a 3 mm card shroud. The weighed column of 1.0 kg is added while the dashboard weighs 0.2 kg less, so ballast falls by 0.8 kg and the intact car remains at 1,084 kg.
- Before the larger tank and fuel were fitted, the intact hatchback reached its ruled kerb weight, 712.6 kg → 1,084.0 kg (front axle 425.1 → 670.0 kg, rear 287.5 → 414.0 kg, 59.6 % → 61.8 % front). At that stage its parts weighed 780.8 kg from thicker sheet and tube walls (front axle 454.3 kg, rear 326.5 kg), and 303.2 kg of declared ballast stood for what the parts not drawn yet would weigh: 106.2 kg on each front strut (`hatchback_front_strut`, 12.5 kg weighed) and 90.8 kg on the rear axle (`hatchback_rear_axle`, 21.1 kg weighed). Its rear twist beam now runs out through the trailing arms in line with the hub stubs, beam and arms in one steel grey, and its exhaust tip shows a dark pipe mouth in the rear bumper's notch.
  
  A part's drawn-density check now bounds only what it weighs without its declared ballast, which no voxel draws.
  
  The owner chose 1,084 kg for the generic five-door, midway between the published kerb weights of the [Opel Astra G 1.6](https://auto-data.net/en/opel-astra-g-1.6-85hp-35129) (1,068 kg) and [VW Golf IV 1.6 16V](https://www.auto-data.net/en/volkswagen-golf-iv-1.6-16v-105hp-8661) (1,100 kg). Both listings cover three to five doors and leave the weighing standard unspecified. We assumed DIN. The 60–63 % front share is an estimate for a front-engined five-door. The split assumes the struts and rear axle sit on their axle lines and aims for 61.5 %. The struts sit 7 mm behind the front axle line and the rear ballast 106 mm ahead of the rear line, giving 61.8 % before the tank change and 61.7 % afterwards.
  
  Every gauge is an unsourced estimate, raised one step on the owner's ask: outer panels and webs 0.8 → 1.0 mm (doors, tailgate and quarters double-skinned), floor pan, rails and pillars 1.2 → 1.5 mm, bumpers 1.2 → 1.5 mm, bonnet 1.2 → 1.5 mm effective, muffler sheet 1.2 → 1.5 mm, bay seats and braces 1.5 → 2 mm, battery deck 1.5 → 2 mm, exhaust straps 2 → 2.5 mm, front arms 2 → 2.5 mm, rear arms 2.5 → 3 mm, rear beam 3 → 3.5 mm, power-mount brackets 3 → 3.5 mm. Tube walls and pin radii are 0.5 mm thicker: exhaust pipe and tip 1.5 → 2 mm, converter shell 1.5 → 2 mm, half shafts 4 → 4.5 mm, front pivot sleeves 14/20 and 42/46 → 13/20 and 41/46 mm, and hinge pins 10 → 11 mm diameter. The glass, engine, gearbox, wheels, seats and bought-in parts keep their masses. Before the tank change, payload grew by 4,329 B to 1,398,160 B, and an uncached build of the hatchback's 38 parts took 60.9 s against 60.3 s on a shared host, a single unrepeated run.
- The scissor jack and the makeshift jack now rest on their base, with pivot pins joining their links to the plates and the screw. The scissor jack stows by its own word, `scissor-jack`, and weighs 2.3 kg in place of 3.2 kg.
  
  The seat is 20 mm along from the base's middle. The crank takes the footprint 100 mm one way and 135 mm the other, so its midpoint is 17.5 mm smooth and 18 mm voxel, rounded to 5 mm.
  
  The mass takes every drawn piece as solid steel, 7850 kg/m3, over the voxels counted once where links, pins and plates overlap. 4652 voxels weigh 2.337 kg, rounded to 2.3 kg. The scissor jack now uses a 4 mm grid because its 6 mm links and 9 mm pivot pins are thinner than the previous 10 mm grid.
  
  The saddles are wider to cover the links. The scissor jack's links span 66 mm, against a saddle of 60 mm, now 70 mm. The makeshift jack's span 54 mm, against 50 mm, now 60 mm.
- The APC's, the CV9040's and the main battle tank's driver's hatches are wider, so the roof opening fits a crew
  member: each lid is 0.84 m across over a 0.715 m hole, and the roof round every round hatch is cut finer, so its
  baked collision reaches less far into the opening. The APC's driver's hatch is a model of its own,
  `apc_driver_hatch`, at its `driver_hatch` site; its other hatches stay `apc_hatch`. The CV9040's and the tank's
  driver's hatches stand 0.12 m and 0.11 m further back, so the periscopes ahead of the wider lid stay on the roof.
  
  The roof opening's clearance is the largest circle at roof level that misses every collision box of the vehicle's
  parts, the lid at its open stop, measured on the baked lattice: about 0.665 m on the APC and the CV9040 and
  0.654 m on the tank, against about 0.38 m and 0.37 m before. Above the roof, a forward-facing turret still blocks
  the CV9040's and the tank's driver's hatch, as before; the turret turns aside for the crew to pass.

### Fixed

- The intact hatchback's bonnet hinge pins no longer stand in the shell's bulkhead, where this release's earlier bonnet changes had put them. In the voxel export they shared four cells with `hatchback_shell` at rest; now they share none at rest or through the bonnet's 55° lift. The bulkhead (`hatchback_shell`) now ends one cell lower, and the cowl comes down to meet it, so the engine bay stays closed from the cabin. The bonnet, its hinge axis and its pins are unchanged.
  
  The bulkhead top drops from `0.93` to `0.90625 m`, the last 31.25 mm grain line under the pins. That figure comes from the inherited hood line and grain, not from a source. The removed strip makes the estimated `hatchback_shell` mass `184.5 → 184.3 kg`, the interim vehicle `706.0 → 705.8 kg` and the axles `418.4 / 287.6 → 418.3 / 287.5 kg`. These are estimates from the shell's estimated gauges.
- The intact hatchback’s side windows now sit against the pillars and roof rails and swing past the fixed mirrors. The front doors gain black window channels.
  Door fits are estimated for the existing body from recollection, not a particular make. Both door pairs now use geometry and estimated materials for mass, reducing the car’s total mass.
- The intact hatchback’s floor tunnel now clears both seat rows and meets the underside of the centre console in both voxel and smooth models. Seats and controls stay in place.
  Using the hatchback’s existing carpet and door-card estimates for the tunnel and hollow dashboard trim brings the car’s interim estimated mass from 711.8 to 705.6 kg.
- The intact hatchback’s headlamps sit 18.75 mm farther forward and 15 mm lower in fixed pockets, fully visible from the front. Each lamp and the reshaped front bumper can slide out independently with the bonnet closed. The shell and bumper mass estimates add a net 1.4 kg.
- The intact hatchback's front door window channels no longer stand out from the cabin as black posts. The rear door glass sits under the roof rail instead of outside it, on a black belt like the front door's, with no daylight between it and the C-pillar. The gap in the body side between each rear door and the rear wing, above the rear wheel, is closed. These faults came in with this release's earlier door glass changes. Door pins, hinges and the 65° door swing are unchanged.
  
  None of these figures comes from a source. They are derived from the body's existing dimensions and the 31.25 mm voxel grain. `hatchback_front_door`: above the waist the channel's outer face moves in from `0.8675` to `0.84 m`, flush with the B-pillar, and it stands 8 mm in front of the pillar, the swing clearance of its inner corner. The separate seal is gone. `hatchback_rear_door`: the glass moves in from `0.82–0.83` to `0.77–0.78 m`, the plane of the front door glass. Its top drops from `1.391` to `1.36 m`, the underside of the rail, and its back edge stands 10.6 mm in front of the C-pillar, the swing clearance of its inner corner. It sits on a new `belt` piece (`0.939–0.97 m` high), and the inner trim now stops at `0.939 m`, as on the front door. The door's back edge moves from `-1.137` to `-1.125 m`, on a grain line. `hatchback_shell`: the rear wing moves forward to `-1.133 m` to meet the door. A new painted `c_rebate` jamb, inboard of the glass, backs the 10.6 mm gap along the leaning C-pillar. Masses are estimates from the existing gauges: `hatchback_shell` `184.3 → 184.6 kg`, `hatchback_rear_door` `10.3 → 10.0 kg`, `hatchback_front_door` `13.1 kg` (changed by less than the 0.1 kg rounding). The interim vehicle goes from `705.8 → 705.5 kg` and the axles from `418.3 / 287.5 → 418.2 / 287.3 kg`.
- The intact hatchback’s front doors now show a narrow seam at the hinges. The rear doors line up with the windows above the wheel arches, with body colour behind the gap down to the dark wheel-well liner.
- The intact hatchback’s mirrors now sit on fixed pillar mounts instead of floating beside the body. Each mirror moves 23.75 mm inboard and 3.75 mm rearward, narrowing the span across the tips by 47.5 mm. The mounts stay on the shell when the doors open or the mirrors come off. The shared mirror is unchanged.
- The intact hatchback’s rear bumper and tail lamps now sit against the body instead of cutting into it. Painted panels close the gaps above the lamps. The fittings stay in place and the tailgate still opens through 85°.
- The intact hatchback’s rear tyres no longer cut through the boot floor, rear door trim or bench. Rounded housings fit the existing wheel positions and tyre size.
  The shell, rear doors and bench now use masses derived from their geometry and estimated materials, reducing the car’s total mass.
- The hatchback’s rear glass now clears the roof as the tailgate opens. The hinge follows the existing roof edge, with the pane and its rake unchanged.
  Tailgate mass now uses the rear doors’ estimated skin, glass and fitting gauges, not a factory specification.
- Retrying a build after an interrupted, rejected or overlapping refresh now repairs stale generated JSON and catalogue rows.
- Vehicle builds now report the holder and missing piece when a liquid names a piece that does not exist.
  This prevents a typo from silently reducing the liquid’s weight.
- The showcase loads three.js from the site itself instead of cdn.jsdelivr.net, so models render where that CDN is blocked, and draws with three r186 to match the tools.
- The stowage slot check now measures a slot's envelope against a box piece exactly, so a slot that sinks only a few millimetres into a box is reported at any grain, where it could go unseen before. A part that was passing may now fail `check-sources` with its real depth; shapes other than boxes are still sampled. A positive depth that rounds to zero millimetres reads as less than 1 mm.
- The vehicle authoring tool's Vehicles view shows why the dev server could not evaluate the vehicles, and selecting
  Vehicles again after a repair retries without restarting the server or reloading the page.

### Removed

- Vehicle blueprints no longer carry `service` metadata, which is gameplay that stays the game's. The seven `service` entries are gone from `models/vehicle-blueprints/hatchback.json` (the built geometry, placements and mass are unchanged), the `service` fitting key and the `vehicleServiceFields` helper are gone from thing-core's `vehicleBlueprintSchema`, which now refuses a fitting that carries it, and the vehicle authoring tool lost its Service column and the pair dialog's service names.

## 0.19.0 - 2026-12-12

### Breaking

- `classic_4x4` gets the 1970–79 two-door Range Rover's dash and controls, after [Autocar 1970](https://www.autocar.co.uk/car-news/features/range-rover-mk1-1970-retro-road-test). `classic_4x4_dashboard` keeps its id but is now a plain black facia, the same either side of the centre, with a padded roll along its top and a centre panel down to the tunnel. A raised nacelle sits ahead of the driver, and the column, the pendant clutch and brake and a floor-hinged accelerator hang from the facia. The new `classic_4x4_instruments`, drawn at its own 4 mm grain, puts the "large circular speedometer" and the dial "in which are temperature and fuel gauges" in the nacelle, with "the six warning tell-tales in a vertical arrangement" between them. It also puts the clock "on the left of the facia centre" beside "blanks for three more instruments". The new `classic_4x4_steering_wheel` is a two-spoke wheel 406 mm across, the car's 16 inches from [its workshop data](https://workshop-manuals.com/landrover/rrc/04_general_specification_data/information/steering/), square to a column raked 22.5 degrees (an estimate; no source gives the rake). It turns 1.9 turns each way to lock, the 3.8 turns lock to lock [carfolio](https://www.carfolio.com/rover-range-rover-73304) gives the car, on two pins inside its boss on the column's line.
  
  The seat, the wheel and the pedals are fitted to a seated driver, the player doll, written down as data in `classic_4x4.driver.libsonnet`, and a test holds the fit: the knees clear the wheel's rim by 44 mm straight ahead and by 38 mm or more at every angle it turns to, the balls of the feet rest on the clutch and brake pads with the heels on the carpet, and the driver sees the speedometer through the wheel.
  The levers are a new shared row, `transfer_levers`, standing on the gearbox. It has the long gear lever, the transfer box's "small stubby change lever" to its right, and the diff lock's "small, pull-up knob" "just to the right of the gear lever", with a lamp in its top. A new shared `hand_brake_pull_up` comes up off the tunnel beside the driver's inboard knee: Autocar's right-hand car has it "beside the driver's left knee", and this car is left-hand drive. That side is mirrored from the right-hand car and provisional until a left-hand-drive source is found. No part id is retired: `gear_lever` and `steering_wheel` stay for other vehicles.
- `classic_4x4`'s `door_mirror_near` and `door_mirror_far` now ride the front doors and swing open with them, as on the later door-mirror cars. Each one stands on its door's upper front corner, at the foot of the door glass just behind the A-pillar, 0.375 m forward and 1.125 m up, so the door's 65° swing carries it back and out, away from the pillar.
- `classic_4x4` drives its front wheels through a live axle, as the 1970–79 two-door Range Rover's coil-sprung axles do ([carfolio](https://www.carfolio.com/rover-range-rover-73304): live axle, radius arms, coil springs), instead of on MacPherson struts. The new `drive_axle_light`, sized like `beam_axle_light`, steers its wheels on a swivel housing inboard of each drum and carries its differential 0.34 m to the near side of the centreline, beside the engine's sump rather than under it, so the differential clears the ground by 0.19 m, the real car's 190 mm (carfolio), where the centred one left 0.25 m. The gearbox carries the new `classic_4x4_transfer_case` behind and under it, on its right as the road test has the transfer gearbox ([Autocar 1970](https://www.autocar.co.uk/car-news/features/range-rover-mk1-1970-retro-road-test)); the rear prop shaft now starts at it, and the new `classic_4x4_front_shaft` runs from its offset front output, past the sump, into the back of the differential. The axle hangs on coil springs over its spring seats and is located by a radius arm either side (`classic-4x4-masses`); no Panhard rod is drawn. The front arches' inner walls, the chassis's front rails and the inner wings stand 0.41 m from the centreline up to just over the tyres, inboard of where a tyre swings at the 35-degree inner lock that the 11.3 m turning circle (carfolio) gives. The part `front_strut` stays for the other cars, and no part id is retired.
- `classic_4x4` takes the 1970–79 two-door Range Rover's front end, measured off [a front photo](https://commons.wikimedia.org/wiki/File:1980_Range_Rover_3_Door.jpg) scaled by the car's 1,781 mm width ([Wikipedia](https://en.wikipedia.org/wiki/Range_Rover_Classic)) and [a side photo](https://commons.wikimedia.org/wiki/File:Automobile_IMG_2016-08-31_105905_HDR_(29284849181).jpg) scaled by its wheelbase. The new `classic_4x4_grille` is a black panel 1.50 m wide (about 1.46 m) and 0.75 to 1.0 m off the ground (lamp units about 0.76 to 0.98 m), with a 0.94 m grille of vertical vanes (0.936 m) between square bezels 0.28 m wide (0.265 m). The vanes are 62.5 mm apart (about 56 mm), the closest the voxel grain keeps them apart, so there are 14 where the car has 15. Each bezel holds the new `headlamp_sealed_beam`, a round lens 0.19 m across (0.186 m; its bright ring, narrower than a voxel, is left to the bezel) centred 0.59 m out from the middle (0.60 m) and 0.875 m up. The `headlamp_near` and `headlamp_far` sites hold it in place of `headlamp_round`, flush in the panel rather than reaching into the body. The new `classic_4x4_front_lamp` puts an amber indicator over a clear sidelamp on each wing's front, out to the body's side. The front bumper is a slim bright bar 0.59 to 0.75 m up (about 0.59 to 0.74 m off the side photo), with its ends capped round to the wings. `headlamp_round` stays for the other cars, and no part id is retired.
- `classic_4x4`'s own parts now weigh what they draw, each piece by its volume or its sheet's area and the material it is made of: the body's magnesium-aluminium outer panels on a steel frame, a steel bonnet and tailgate, toughened glass, and seats of a steel frame and upholstery. The windscreen is taken as toughened too, an inference, as on the 1970–72 car a [Triplex laminated windscreen was among the "available options"](https://sites.google.com/site/tuscan1972/land-rover-range-rover-classic/range-rover-classic-brochures/range-rover-1970s) from May 1971; the glass's 5 mm is an estimate. The shell is 251 kg rather than 830; nothing records what the 830 kg was meant to cover. Its roof and upper quarter skins weigh as the alloy alone, over the steel inner panels drawn behind the quarters and the cant rails, the two headers and the three bows drawn under the roof, at estimated sections. Its lower rear quarters, taken as the side aft of the rear wheel arch below the arch's top, the corner round the arch and the tail under the lamp, are steel, as a [compilation of the early car's details](https://sites.google.com/site/tuscan1972/land-rover-range-rover-classic/range-rover-classic-brochures/range-rover-1970s) gives "rear lower quarter panels" (read only through a tool's summary; no part number confirms it). The rear panel, the C and D pillars and the doors, whose frames are not drawn, weigh their skin on a whole steel sheet, an estimated full-sheet surrogate for the frame. Every painted panel carries an estimated 130 µm of primer and colour, every pane an estimated glazing rubber, and each door and the lower tailgate an estimated seal. Its rear floor and load deck are aluminium, as the "rear body floor is of strong corrugated aluminium" in [Rover's 1972 brochure](https://archive.org/details/1973-range-rover-brochure.-uk-9-1972.-ref-788-9.72), at an estimated 1.6 mm with its corrugations running a fifth longer than the floor. Its pillars, cant rails and sills weigh as the steel frame's closed boxes at the size they are drawn, in 1.2 mm steel, each with two spot-welded flanges and a bead of sealer along them, all estimates, the gauge that [the body's repair panels](https://yrmit.co.uk/?p=2728) are pressed in; no source gives their sections or their own gauge, and the body's other seams and its sealer elsewhere are not drawn. The bonnet is 31 kg rather than 13, with a closed box of its inner frame along each side under its skin at an estimated section (the engine's covers and air cleaner stand up to the skin between them, leaving no room for the frame's cross members), each door 23.8 rather than 34, with its window winder, glass channels, lock and hinges drawn inside it at estimated sections and fills, the dashboard 8.8 rather than 18 and the transfer case 47.8 rather than 40; the other own parts change by 6 kg or less each. Each front seat's frame stands on runners and carries its belts' anchorages and the catch that lets the seat slide forward as its back tips, as [Rover's 1972 brochure](https://archive.org/details/1973-range-rover-brochure.-uk-9-1972.-ref-788-9.72) describes the seats with "integral lap and diagonal safety harnesses" and a backrest that tips to "automatically slide the seat assembly forward"; the seat backs and the rear squab have tube frames, and the front cushions, backs and squab zig-zag springs. Their sections, gauges and fills are estimates.
  
  The car now stands on the 1970–79 two-door Range Rover's box-section ladder chassis, the new `classic_4x4_chassis` (84 kg), whose front rails replace the shell's chassis legs. The front rails keep the legs' 31 mm width rather than the 70–77 mm the drawing scales to, as the alternator, the drive belt, the arch liner and the brake line stand where a wider rail would. The engine sits on a rubber-bushed mount on each front rail, at estimated sizes. Its rails, crossmembers and outriggers weigh the sections they are drawn at, in 2 mm steel, the gauge the [Defender's workshop manual](https://workshop-manuals.com/landrover/defender300tdi/chassis_and_body/chassis_and_body/) gives for its frame (an estimate for this one). Its rails' inner faces stand 635 mm apart, as the [later car's frame alignment drawing](https://workshop-manuals.com/landrover/rrc/rrc641.png) gives them, and between the kicks they rise 150 mm from that drawing's frame datum and are 77.5 mm wide, about what it scales to (140–155 by 70–77 mm); the front floor lies on them, at its old height. The body stands on rubber-bushed mounts on the outriggers under the front floor and at the tail, 80.4 and 155.9 mm over the datum, as the drawing places them; the bushes' and brackets' sizes are estimates. The spring turrets and gussets are not drawn. Its axles hang on coil springs with a damper beside each, the new `classic_4x4_front_spring` and `classic_4x4_rear_spring`, each weighing the wire of the real spring's turns ([front](https://www.paddockspares.com/572315-front-coil-spring-v8.html), [rear](https://paddockspares.com/nrc4234-coil-spring-standard-rear-lhd-rh.html)). The rear ones are drawn 0.1 m tall, which is what the drawn rear floor leaves over the axle; under the listed loads the real ones would stand about 0.27 m (an estimate from their free length and rate). The axles are located by the new `classic_4x4_radius_arm` either side at the front and `classic_4x4_trailing_link` either side and the `classic_4x4_a_frame` at the rear ([carfolio](https://www.carfolio.com/rover-range-rover-73304): live axles, radius arms, coil springs). The springs bear on the body's wheel wells and floor, as the drawn body leaves no room for spring turrets. The rear axle is now the car's own `classic_4x4_rear_axle`, a Rover-type casing with a separate spiral bevel differential like the front axle's, as [Rover's 1972 brochure](https://archive.org/details/1973-range-rover-brochure.-uk-9-1972.-ref-788-9.72) and the [workshop manual](https://workshop-manuals.com/landrover/rrc/51_rear_axle_and_final_drive/description_and_operation/description/) give it, so both differentials stand the brochure's 0.19 m over the ground; it weighs its casing, half shafts, differential, hubs and drums (101 kg, at estimated walls and fills). The transfer case's underside stands at the 0.32 m the brochure gives under the car's centre, and the rear shaft, the new `classic_4x4_rear_shaft`, falls from it to the rear differential. The car also carries its liquids, each drawn inside what holds it and weighing what that holds: `classic_4x4_fuel`, 60 kg of petrol with the tank 90 % full, and `classic_4x4_engine_oil`, `classic_4x4_gear_oil` and `classic_4x4_coolant`, all at estimated fills.
  
  The rear axle also carries the [self-levelling strut the 1970 car had](https://retrorides.com.au/originals/rear-view-1970-range-rover/), the new `classic_4x4_levelling_unit`, under the A-frame. Under the body the car now draws and weighs its controls: `classic_4x4_steering` (box, drop arm, drag link, track rod and the shaft from the bulkhead), `classic_4x4_panhard_rod` across the front axle, `classic_4x4_brakes` (pedal box, servo, master cylinders, the brake lines and the front hoses), `classic_4x4_heater`, `classic_4x4_wipers` and `classic_4x4_wiring`'s looms, each where the drawn parts leave it room on the driver's side or in the middle rather than where the reference car has it, which is not sourced; the dashboard draws the pedals' cross shaft. Their walls and fills are estimates for their kinds of part.
  
  The engine's core is now the car's own `classic_4x4_engine`, 153.8 kg rather than the shared `engine_v8_petrol_core`'s 246.7: it draws the shared core's pieces, weighed as an aluminium V8, since the reference's engine is all-aluminium, and adds the flywheel and clutch behind it. The crankcase holds the crankshaft, connecting rods and camshaft and each bank its liners and half the rocker gear and followers, at the masses [weighed off one Rover V8 for a kit car](https://tonycory.blogspot.com/2014/11/weights-useful-info-for-hawk-build.html), whose capacity that build does not give, and, for the liners, sized from the 3.5-litre's 88.9 mm bore in the wall and length of the [top-hat liner for a 3.9-litre conversion](https://rimmerbros.com/Item--i-RB7486TH), an estimate for the 3.5's. Each bank also holds its eight valves, springs and pushrods, at estimated sizes. The aluminium round them, the sump, covers, intake and manifolds are assumed fills and gauges. The flywheel takes the [10.5-inch clutch](https://rimmerbros.com/Item--i-ERR5578) the car's V8 is listed with; its 156-tooth ring gear is drawn at the size [measured on another car's ring of that count](https://www.britishv8.org/smf20/index.php/topic,41868.0/prev_next,prev.html), and its body's diameter and depth and the clutch's depth and fill are estimates. Both turn inside the gearbox's bell housing. On the block's front stand the timing cover, which carries the oil pump, and the water pump, at the 3.4 and 2.5 kg that build weighed them at, with sizes that are estimates; the pulleys, the belt and the alternator stand 70 mm further forward on them than on the shared core, as far as the radiator's fan leaves room for. The distributor stands at the front of the vee at an estimated size and fill, with the coil, and the timing cover carries the oil filter, both at estimated sizes; the carburettors are not drawn or weighed, as the air cleaner stands on the intake where they would be.
  
  The front axle is now the car's own `classic_4x4_front_axle`, 103.6 kg rather than the shared `drive_axle_light`'s 95, drawn and weighed by the rear axle's rules: the same casing and differential, a closed swivel housing at each end, and a disc brake there with its caliper. The disc is drawn at the 298 mm and 14 mm thickness [Brembo lists for the early car's solid front disc](https://www.bremboparts.com/europe/en/catalogue/land-rover-range-rover-i-3-5-4x4/000014264-1), which gives no weight; its plate weighs about 5 kg and with its hub about 8, in scope with the [8.04 kg listed for the 1986–90 car's solid disc](https://www.britishparts.co.uk/land-rover/defender/brakes/brake-disc-front-lr017951), which is not used as the figure. The swivel housings' and calipers' walls and fills are estimates. The bumpers weigh as the steel channels they are pressed as, open behind, at an estimated 3 mm, painted and each with its number plate: the front 17.6 kg rather than 7.1, the rear 13.8 rather than 7.0. The gearbox is now the car's own `classic_4x4_gearbox`, 64.9 kg rather than the shared `gearbox_inline`'s 48: the four-speed half of the LT95, at the shared row's size, its main case running back from the clutch and its bell housing a cast wall round the flywheel and clutch, which it does not count, as the engine row does. Both halves of the LT95 now weigh as the walls of their castings and the parts inside them, not as a fraction of the boxes they are drawn as. Its main casing is cast iron, as [a parts supplier describes the same gearbox's casing](https://www.johncraddockltd.co.uk/other/101-forward-control/parts/gearbox/gearbox-4-speed-v8-lt95/), and the transfer case is cast in one with it, as the "gearbox main and transfer casing" ([FRC1778](https://www.101parts.co.uk/shop/transmission/gearbox/gearbox-main-and-transfer-casing-assembly/)) is one part, so it is taken as cast iron too; its separate output housings and the bell housing are assumed so. Every casting's wall is an estimated 6 mm, its covers counted as wall, and where two cases meet their shared face is one wall; their ribs, bosses and flanges are not counted. Inside, the cases carry the parts the [workshop manual](http://www.roversclub.org/docs/Def_90_110_WSM_book3.pdf) takes out of them, weighed as steel (with a cast-iron differential case) at estimated sizes and bearing fills rather than drawn, since the closed cases would hide them: the input shaft, the mainshaft with its four gears and two synchromesh units, the layshaft's cluster, the reverse idler, the transfer's intermediate gears, its differential and output gears and shafts, and their bearings, 26.6 kg in the gearbox and 24.4 in the transfer case. The gears' sizes come from the shafts' 95 mm spacing that [gives the LT95 its name](https://www.lrfaq.org/RR/RRGearbox.html), split by [its ratios](https://www.red90.ca/rovers/gears.html), with an estimated constant mesh and an estimated layout for the transfer. The input shaft takes the 285 mm length of [the 101's primary pinion](https://www.heritagepartscentre.com/uk/frc1341-primary-pinion-101-fc-oem.html) as an estimate, at an estimated 35 mm solid diameter. Two listed parts' masses check scope, and are not used as figures: the input shaft weighs 2.9 kg, against that pinion's 2.38 kg, and the transfer's high gear on its intermediate shaft 1.8 kg (its high output gear 0.9 kg), against [the 109 V8's high range gear's 2.50 kg](https://www.heritagepartscentre.com/us/frc2240-gear-high-range-lt95-40-teeth-1-34.html). The two halves now weigh 112.7 kg together, against the only figure found for the unit, a [120 kg shipping weight with its packaging](https://4wdindustries.com.au/full-reconditioned-lt95-4-speed-gearbox-transfer-f), whose variant and scope are unverified. The main and transfer cases' walls (47.9 kg, before the bell and front output housings) weigh twice the 24 kg FRC1778 is listed at, so the drawn boxes or the 6 mm gauge may be oversize, the listing's weight inaccurate, or the real casting aluminium rather than cast iron. The gear oil is drawn as what its case holds, 8.5 kg, against the 5.7 L (about 5.0 kg) the two halves are sourced to take, as liquids weigh what their drawn holders hold rather than a listed capacity. The transmission brake's drum on the transfer's rear output is not drawn: its size is not sourced, and there is no room for it between the gearbox crossmember above and behind the output and the centre's 0.32 m clearance below it. The radiator is now the car's own `classic_4x4_radiator`, 17.6 kg rather than the shared `radiator_van`'s 10: the same size, fan and hoses, with a copper-and-brass core and brass side tanks weighed from what they draw at estimated fins, tube walls and sheet, and a steel expansion tank at an estimated size and gauge. Its fan, shroud and hoses weigh what they draw too, rather than their class's figures, since this radiator is never split into them: the fan and shroud as moulded plastic, its blades and the shroud's wall 3 mm thick and its hub solid (estimates; no source gives the 1970 car's fan), and the hoses as rubber 5 mm thick round their bore, the wall of [a 38 mm radiator hose 48 mm across](https://products.kuriyama.com/item/hot-water-hoses/t352aa-75-psi-radiator-hose-1/t352aa150x200?plpver=30), whose listed 0.57 lb/ft (0.85 kg/m) the drawn hoses also weigh. A Range Rover Classic's original radiator is [copper and brass, and weighed 20 kg out of the car](https://www.4x4australia.com.au/?p=362552); that car's year is not given, so the early car's is inferred to be the same. `wheel_205r16`, which only this car fits, is 26.6 kg rather than 24: its tyre the [13.2 kg the Michelin XM+S in this size is listed at](https://www.borrani.com/205r16-michelin-x-m-s.html) with a 1.7 kg inner tube, weighed as an estimated 1.5 mm rubber skin round the tyre's drawn section, and its pressed steel rim, whose gauges are estimates, at 11.7 kg.
  
  The fuel tank and the exhaust are now the car's own `classic_4x4_fuel_tank` (14.6 kg rather than the shared `fuel_tank_van`'s 14) and `classic_4x4_exhaust` (9.2 kg rather than `exhaust_car`'s 12), drawn as the parts they replace, so the tank holds what it held, but the exhaust runs plain pipe where the shared one has a catalytic converter, which the 1970 car did not have; the tank's 1 mm steel shell, baffle and sender, its straps, and the exhaust's 1.5 mm pipe and 1.2 mm muffler are estimates. Each axle's differential now holds its oil, `classic_4x4_front_axle_oil` and `classic_4x4_rear_axle_oil`, 2.6 kg each at an estimated third of the drawn case; the swivel housings' oil is not drawn. Each prop shaft carries its two universal joints and its slip joint, about 4.7 kg a shaft, each steel volume counted once at estimated sizes, the splines taken as filling the ring between their root and tip. The small fittings no part draws ride the pieces they are fixed to, about 12 kg in all, each weighed from the shape, gauge, material and fill it is estimated to be made in, as no source weighs them: the horns, the sun visors, mirror and grab handle, each door's window and quarter vent frames, armrest and check strap, the front belts, the washer with its water, the radiator's expansion tank, the brake and clutch fluid, the battery's cables, the throttle, choke and speedometer cables, the number plates and the facia's switches, clock, lamps, fuse box and flasher.
  
  Each part weighed from its pieces now hands the export every piece's mass, so its centre of mass is where its mass is rather than the middle of its drawn volume, which a piece drawn thicker than it weighs, as the shell's aluminium rear floor and load deck are, pulled toward itself: the shell's centre moves 0.34 m forward, the coolant's 0.17 m forward, as the block it fills a tenth of no longer outweighs the radiator, and the other parts' by 0.07 m or less. The car's parts now weigh 1,446.8 kg, and by the centres of mass the built parts export, 48.3 % of it rests on the front axle. The target is about 1,785 kg ±2 % (1,749.1 to 1,820.5 kg) with 45.2 to 49.2 % on the front axle: the 1,724 kg, split evenly between the axles, that [Rover's UK brochure 788/9.72 of September 1972](https://archive.org/details/1973-range-rover-brochure.-uk-9-1972.-ref-788-9.72) gives the two-door "unladen plus 5 gallons fuel", moved to this car's 90 % tank and its 18 kg tow hitch, with its spare wheel taken as included. With the fittings the car did not draw now weighed, what is left most likely lies in drawn parts whose gauges, walls and fills are estimates and which no source weighs: the chassis (84 kg, at an estimated 2 mm, without the turrets, gussets and rear outriggers), the axles (205 kg together, their casings' walls and fills estimated) and the shell's steel structure, which is drawn only where the body leaves it room. So the car carries 338.2 kg of declared ballast, the 1,785 kg less what its parts weigh, which brings it to 1,785 kg with 48.7 % on the front axle: half on each axle, spread over each axle's pieces by their own masses so its centre holds, as the axles are among the likeliest homes of the missing mass and a ballast spread over the engine and the rest of the drive train would put 52–55 % on the front axle. Each axle still weighs its own pieces, 103.6 kg at the front and 101.1 at the rear, and carries 169.1 kg of the ballast besides, so `classic_4x4_front_axle` is 272.7 kg and `classic_4x4_rear_axle` 270.2. Each axle's model entry names its ballast beside its mass: what the axle weighs on its own, the ballast and the ruling that allows it. The ballast is the only mass on the car not derived from geometry or a matching-scope part. It is fixed against the 1,446.8 kg weighed here, so it does not follow later changes on its own: as sourced mass lands, the figure is shrunk by an explicit update to match.
- `classic_4x4` takes the proportions of the 1970–79 two-door Range Rover: 4.44 m over its bumpers (4,445 mm, [Wikipedia](https://en.wikipedia.org/wiki/Range_Rover_Classic)), 1.81 m to the roof (1,801 mm, Wikipedia; the tailgate's hinge pins stand 3 cm proud of it), a waist 1.16 m up and overhangs of 0.75 m in front and 1.14 m behind (about 1.15 m and 0.74 m, ±3 cm, measured off [a side profile of a two-door](https://commons.wikimedia.org/wiki/File:Automobile_IMG_2016-08-31_105905_HDR_(29284849181).jpg) scaled by its wheelbase; the rear is what the sourced length leaves), on its 2.54 m wheelbase and a 1.486 m track ([carfolio](https://www.carfolio.com/rover-range-rover-73304)). It rolls on the new `wheel_205r16`, 0.736 m across and 0.211 m wide (205 R16 Michelin XM+S, [Autocar 1970](https://www.autocar.co.uk/car-news/features/range-rover-mk1-1970-retro-road-test) and [Longstone](https://www.longstonetyres.co.uk/205r16-michelin-x-m-s.html)), and carries its spare on the new `spare_wheel_carrier_205r16`. The body, glass, tailgate, lamps, bumpers, axles, shafts, exhaust, fuel tank, hitch and spare move with the new nose, tail, waist and hubs; no id is retired, and `wheel_265_75r16` and its carrier stay for the other vehicles.
- `classic_4x4` gets the 1970–79 two-door Range Rover's seats, in black vinyl with no head restraints. Each front seat is the new `classic_4x4_front_seat`, a frame and cushion, with the new `classic_4x4_front_seat_back` standing behind its cushion. The back stands near upright, as the seats had no rake adjustment, and tips forward 34 degrees on pins at the cushion's back edge, as far as clears the steering wheel, and the seat slides forward 0.1 m as it tips, as [Autocar 1970](https://www.autocar.co.uk/car-news/features/range-rover-mk1-1970-retro-road-test) describes the way into the rear: "the seat cushion also slides forward". The rear seat is the new `classic_4x4_rear_bench`, a pan and cushion for three ([carfolio](https://www.carfolio.com/rover-range-rover-73304): "4/5 seats"), 1.125 m wide between the rear arches' liners. That gives each place 0.375 m, under the 0.45 m the other benches give, because the liners stand 1.15 m apart. Its squab, the new `classic_4x4_rear_squab`, rides the bench and folds down onto the cushion, and the bench tips forward onto the cushion's front edge. Autocar describes the two moves in turn: "the squab folds against the cushion, and the whole seat then tips forward against the front seats". Here they run together on one clock, so the bench starts tipping while the squab is still folding. Every one of these moves clears the doors, the dash, the steering wheel and the body all the way. The floor behind the front seats, and the load space's floor under the deck, are 3 cm lower than before, at 0.67 m, so the rear axle still clears them at full bump. The fuel tank hangs 4.75 cm lower, under the lowered floor. The front cushions stand 0.73 m up and the rear 0.75 m, low enough that a seated rider's head clears the headliner by about 2 cm, front and rear, the driver's sitting back against the seat's back. The squab is 0.47 m tall above the cushion. That is low enough that the bench, tipping before the squab is down, clears the front seats. The spare now stands a voxel (31 mm) behind the squab, 54 mm further forward than before. No part id is retired: `front_seat` and `bench_seat_2` stay for other vehicles.
- `classic_4x4`'s tailgate splits as the 1970–79 two-door Range Rover's does. The new `classic_4x4_tailgate_upper` is its glass, which lifts on pins at the roof's back edge as the one-piece gate did; the struts that hold it up are not drawn, since a strut stretches as the glass lifts and a part turns whole. The new `classic_4x4_tailgate_lower` is the painted panel under it, lettered in black across its back in a row 0.94 m wide (about 0.93 m on [a rear photo](https://commons.wikimedia.org/wiki/File:Automobile_IMG_2016-08-31_105920_HDR_(29254513092).jpg) scaled by the car's 1,781 mm width, [Wikipedia](https://en.wikipedia.org/wiki/Range_Rover_Classic)); it drops on pins along its foot through 90 degrees until it lies flat on the rear bumper, its inner face level with the load floor. Its foot stands on the bumper's top, as on that photo, and `classic_4x4_rear_bumper` is now the car's own black bar, 0.66–0.81 m up, as on [a side photo](https://commons.wikimedia.org/wiki/File:Automobile_IMG_2016-08-31_105905_HDR_(29284849181).jpg) (about 0.66–0.82 m), where the shared body's painted bumper stood 0.52–0.77 m. The load space's floor rises to 0.875 m, the gate's thickness over its 0.81 m sill, from the tail to behind the rear bench, whose own floor stays where it was. The spare no longer hangs on the tailgate: it stands upright in the load space, as the car carried it ([a 1976 car's listing](https://themarket.co.uk/en/listings/range-rover/classic-2-door/b3803515-b7bf-4448-b7c2-267023651a09): "the vertically mounted spare wheel"), on the load floor inboard of the near rear arch, held off the side's trim by the arm of the new `spare_wheel_wall_carrier_205r16`; which side the real car carried it on is not sourced. `classic_4x4_tailgate` is retired in favour of `classic_4x4_tailgate_upper`, the half that lifts as it did; `spare_wheel_carrier_205r16` stays for other vehicles.
- The military truck's cab, shared by `military_cargo_truck` and `military_ambulance`, is fitted out after the Ural-4320. It has a separate driver's seat and a two-seat bench, a big near-flat steering wheel on a steeply raked column, and a gear lever, a transfer-case lever and a handbrake on the gearbox hump. The painted dashboard has a glovebox and a grab bar, and its instrument board carries six round gauges, warning lamps, toggles and a switch panel at its own 4 mm grain. The cab also gets clutch, brake and accelerator pedals, sun visors, a dome lamp, and a pull and window winder on each door. New parts: `military_truck_instruments`, `military_truck_steering_wheel`, `military_truck_levers`, `military_truck_driver_seat` and `military_truck_bench`.

### Upgrading from 0.18.0

- The site `gear_lever` (part `gear_lever`) is now `levers`, holding `transfer_levers`. The site `steering_wheel` now holds `classic_4x4_steering_wheel` instead of `steering_wheel`. The new site `hand_brake` holds `hand_brake_pull_up`, and the new site `instruments` holds `classic_4x4_instruments`. The wheel and the instruments are drawn where they sit in the car, so their sites stand at the origin; take every site's `at` from `classic_4x4.placements.json` rather than keeping the old wheel's and gear lever's. Make these changes wherever you name `classic_4x4`'s sites and parts, such as in https://github.com/roobie/skelly, `packages/mods/skelly.ground-vehicles/vehicles.jsonnet`: in `classic4x4Supports`, its model imports and its parts list.
- Have `classic_4x4`'s `door_mirror_near` and `door_mirror_far` ride `front_door_near` and `front_door_far`, and place them where the placements export puts them, wherever you name `classic_4x4`'s sites, such as https://github.com/roobie/skelly, `packages/mods/skelly.ground-vehicles/vehicles.jsonnet`, `classic4x4Supports`.
- Drop the sites `front_strut_near` and `front_strut_far` wherever you name `classic_4x4`'s sites, such as https://github.com/roobie/skelly, `packages/mods/skelly.ground-vehicles/vehicles.jsonnet`, `classic4x4Supports`.
- Give the new site `transfer_case`, which holds `classic_4x4_transfer_case`, its supports there: it hangs from the gearbox, and both prop shafts now run from it, the front one to the front axle and the rear one to the rear axle.
- Give the new sites `grille`, `front_lamp_near` and `front_lamp_far` their supports wherever you name `classic_4x4`'s sites, such as https://github.com/roobie/skelly, `packages/mods/skelly.ground-vehicles/vehicles.jsonnet`, `classic4x4Supports`. The grille stands on the shell's nose, each front lamp stands on its wing, and the headlamps now stand in the grille's bezels.
- Give the new sites their supports wherever you name `classic_4x4`'s sites, such as https://github.com/roobie/skelly, `packages/mods/skelly.ground-vehicles/vehicles.jsonnet`, `classic4x4Supports`: `chassis` carries the body; the springs (`front_spring_near`, `front_spring_far`, `rear_spring_near`, `rear_spring_far`) stand on the axles under the body; `radius_arm_near`, `radius_arm_far`, `trailing_link_near`, `trailing_link_far` and `a_frame` join the axles to the chassis; `fuel`, `engine_oil`, `gear_oil`, `front_axle_oil`, `rear_axle_oil` and `coolant` ride the parts that hold them: the fuel tank, the engine, the gearbox, the two axles and the radiator; `levelling_unit` joins the A-frame to the chassis; `steering` and `panhard_rod` join the front axle to the chassis; `brakes`, `heater`, `wipers` and `wiring` are carried by the body.
- `classic_4x4`'s `engine` site now fits `classic_4x4_engine` rather than `engine_v8_petrol_core`: name the new part wherever you list the car's engine core.
- `classic_4x4`'s `rear_axle` site now fits `classic_4x4_rear_axle` rather than `beam_axle_light`, and its `prop_shaft` site `classic_4x4_rear_shaft` rather than `prop_shaft_short`: name the new parts wherever you list the car's axles and shafts.
- `classic_4x4`'s `front_axle` site now fits `classic_4x4_front_axle` rather than `drive_axle_light`: name the new part wherever you list the car's axles.
- `classic_4x4`'s `gearbox` site now fits `classic_4x4_gearbox` rather than `gearbox_inline`, and its `radiator` site `classic_4x4_radiator` rather than `radiator_van`: name the new parts wherever you list the car's gearbox and radiator.
- A model entry's part may now carry `ballast` (`kg`, `weighedKg`, `decision`), the declared ballast its `massKg` includes; `classic_4x4_front_axle` and `classic_4x4_rear_axle` do. Accept the field wherever you validate model parts, and read `massKg` as the part's whole mass, ballast included.
- `classic_4x4`'s `fuel_tank` site now fits `classic_4x4_fuel_tank` rather than `fuel_tank_van`, and its `exhaust` site `classic_4x4_exhaust` rather than `exhaust_car`: name the new parts wherever you list the car's fuel tank and exhaust.
- Name the stowage word `wheel-205r16` wherever you name the words a slot accepts, such as https://github.com/roobie/skelly, `packages/mods/skelly.ground-vehicles/vehicles.libsonnet`, `stowagePockets`.
- The sites `front_seat_near` and `front_seat_far` now hold `classic_4x4_front_seat` instead of `front_seat`. It carries the `hips` datum, and it slides when its back tips. The new sites `front_seat_back_near` and `front_seat_back_far` hold `classic_4x4_front_seat_back` and ride the seat on their own side. Support each back on its seat. Give the `seat` capability to the seat and not to its back, so the driver is still placed on the cushion. Do this wherever you name `classic_4x4`'s sites and parts, such as in https://github.com/roobie/skelly, `packages/mods/skelly.ground-vehicles/vehicles.jsonnet`: in `classic4x4Supports`, its model imports and its parts list.
- The site `rear_bench` now holds `classic_4x4_rear_bench` instead of `bench_seat_2`. The new site `rear_squab` holds `classic_4x4_rear_squab` and rides `rear_bench`. Support the squab on the bench, and give the `seat` capability to the bench and not to the squab, in the same places.
- The site `tailgate` is now two sites, `tailgate_upper` and `tailgate_lower`; support both on the shell wherever you name `classic_4x4`'s sites, such as https://github.com/roobie/skelly, `packages/mods/skelly.ground-vehicles/vehicles.jsonnet`, `classic4x4Supports`.
- The site `spare_wheel` now holds `spare_wheel_wall_carrier_205r16` inside the body and rides nothing: support it on the shell instead of the tailgate.
- The sites `seat_near` and `seat_far` (part `front_seat`) are now `driver_seat` (on the far side, the driver's) and `bench` (the near side, two places); look up seats and occupants there.
- The site `gear_lever` (part `gear_lever`) is now `levers`; the site `steering_wheel` now holds `military_truck_steering_wheel` instead of `steering_wheel`. The new site `instruments` holds the gauge board.

### Added

- `military_cargo_truck` and `military_ambulance` carry a `military_truck_spare_wheel` standing upright across the truck in the gap between the cab and the bed, on a cradle over the rails, as the Ural-4320 does, with the Ural's hoist beside it on the far side: a davit whose boom reaches over the tyre to a hook above the hub, and a hand winch on its post. Their fuel tank grows to 300 litres, within the Ural's 270 to 360, and hangs a little farther back and lower. The shared machine wheel can now turn about x as well as z.
- A model's `motion` can have a `turn` stage, which spins a part both ways from rest about an axis drawn through its pins
  to a `lock` in degrees each way, at most 1080, as a steering wheel does. A turning part's stops are `rest`,
  `first_lock` and `second_lock`, and it has no `open` stop. Its clock goes out to the first lock and back past rest to
  the second, so a game steers it by angle, through the motion package's `turnClock`, and reads its exported `swing` as
  a limit along that clock rather than one for each way: the exported clear prefix establishes no clearance on the side
  it does not cover. A part that spins without end, such as a fan, is authored with `turns: 1`, a lock of 360 either way, and a game wraps its angle
  to one turn; see `docs/decisions/0026-turn-motion.md`.

### Changed

- `classic_4x4`'s sides now follow the 1970–79 two-door reference's. Its body steps in a voxel above a waist crease at 1.0 m, which runs on from the bonnet's lap and stands a voxel over the 0.96 m measured off [a side photo](https://commons.wikimedia.org/wiki/File:Moscow_car_show_2026-08-01_Range_Rover_Classic_13.jpg) scaled by the car's 2,540 mm wheelbase. It steps in again under a lower swage at 0.72 m, against 0.70 m on that photo. The wheel arches are round-topped. Their crown stays at 0.88 m, over the photo's 0.85 m and the 470 mm hub-to-lip figure [owners give](https://www.aulro.com/afvb/archive/index.php/t-64503.html), so the tyres clear it at full bump (52 mm front, 68 mm rear, by those owners' bump-stop clearances) and at full lock. The side glass runs from the door back to a wide C-pillar. Its front edge is at -1.875 m at the waist and leans 0.25 m forward to the roof, against -1.86 m and 0.25 m on the photo. A black air vent stands at the pillar's foot, at 1.22–1.31 m up, against 1.21–1.30 m on the photo. The glass is fixed, with the sliding pane's frame drawn across it.
- `classic_4x4_bonnet` is the 1970–79 two-door Range Rover's clamshell, measured off [a side photo](https://commons.wikimedia.org/wiki/File:Automobile_IMG_2016-08-31_105905_HDR_(29284849181).jpg) scaled by its wheelbase and [a front photo](https://commons.wikimedia.org/wiki/File:1980_Range_Rover_3_Door.jpg) scaled by its 1,781 mm width ([Wikipedia](https://en.wikipedia.org/wiki/Range_Rover_Classic)). It is now as wide as the car and laps down over the wings' tops to the front panel's top, 1.0 m up, with its side edges running level back to 0.37 m ahead of the doors (about 0.36 m on the side photo). Its top stays 1.22 m up over the V8 and falls from just ahead of it, rolling over at the front to 1.06 m on its face, 0.16 m under the crown (about 0.17 m); the face stands flush with the panel's. A raised castellation stands at each front corner over the wing lamp, a row of three black vents crosses its back, the outer two 0.22 m wide (about 0.215 m) and the middle one 0.19 m so it centres on the voxel grain, and black lettering 0.94 m wide (about 0.94 m) and 31 mm tall (about 34 mm) runs across its nose. `classic_4x4_front_wing` now stops at the bonnet's side edge, and behind it rises to the bonnet's top. `classic_4x4_shell`'s header over the slam panel follows the bonnet's nose down, its top from 1.19 m to 1.06 m. The bonnet hinges and opens as before, and no part id or site is retired.
- `classic_4x4`'s glasshouse leans in one straight run from the waist to the roof, as the city car's does, instead of in stacked bands: its pillars, side and door glass, sliding pane's frame, C-pillar vent, windscreen and upper tailgate glass. Their faces across the car stand on voxel lines, so the voxel copy steps them all in at the same two heights and keeps its pillars an even width; that copy steps in once more than before near the roof, as the lean does. The pillars stand 15 mm further out than before and the roof is 15 mm wider each side, with the same voxels, and the upper tailgate's glass now reaches the D-pillars. The panes meet their frames without the 2 mm clearance the city car keeps, which would open holes in the voxel copy where the glass leans past cell centres.
- `military_truck_grille`, the grille of `military_cargo_truck` and `military_ambulance`, has 8 even bars, each two voxels wide with two-voxel gaps, between cheeks whose inner faces lie on the voxel lattice, in place of 9 bars that drew one or two voxels wide depending on where they fell. Its pieces `bar_0` to `bar_7` remain; `bar_8` is gone, and the grille is a voxel wider each side.
- The rear mudflaps of `military_cargo_truck` and `military_ambulance` hang free: each is its own part, `military_truck_mudflap`, on pins along its top edge under a `flap_bar` on the rear mudguard, and swings 18 degrees either way, which forward still clears the tyre. The `flap` piece leaves `military_truck_rear_mudguard`.
- `military_truck_steering_wheel`, in `military_cargo_truck` and `military_ambulance`, turns: a turn and a half each way to lock, as the Ural-4320's does, on two pins inside its hub on the raked column's line. It loses its `column` anchor, which nothing used, since a point fixed on a turning wheel names no one place.
- `military_cargo_truck` and `military_ambulance` shift weight forward toward the Ural-4320's front-heavy split: `military_truck_cab` weighs 600 kg (was 428) and `military_truck_front_axle` 900 kg (was 670), while `military_truck_chassis` drops to 1130 kg (was 1330), `military_cargo_truck_bed` to 280 kg (was 380) and `military_cargo_truck_bed_floor` to 220 kg (was 320). The cargo truck still weighs 8614 kg in all, the Ural's kerb with its winch, and now sits about 50% on its front axle, up from 47%. The Ural sits 56.5% on its front axle, but matching it would take about 700 kg more moved forward than any part's own weight justifies, so the split stays short of it.
- `military_cargo_truck` and `military_ambulance` take the Ural-4320's proportions: 7.37 m long and 2.5 m wide, with axles 3.525 m and 1.4 m apart on a 2.0 m track, tyres 1.14 m across, 0.38 m of ground clearance, a 2.72 m cab roof, a 3.0 m tilt, and a cargo bed 3.89 m long and 2.33 m wide inside. Every site, wheel, collision box and centre of mass moves accordingly; no id changes.
- `military_truck_wing`, the wing of `military_cargo_truck` and `military_ambulance`, takes the Ural-4320's shape: a flat, square-edged top plate from the cab's front to the nose, open at the side all along so the tyre shows under it; a box housing under its front end holding the headlamp, reaching in to the bonnet's side; and a tail dropping steeply outside the cab onto the running board. The headlamps move from beside the grille into the housings, and their sites now stand on the wing rather than the grille. The wing's pieces are renamed: `guard_top`, `guard_fore`, `guard_aft` and `lip` give way to `crown`, `lamp_housing`, `tail_0` and `tail_1`.
- `military_truck_winch`, on `military_cargo_truck` and `military_ambulance`, moves from under the front bumper to amidships, as the Ural-4320's stands: between the rails under the bed, in the bay behind the battery's, its drum across the frame over the prop shaft and its gearbox ahead of it, so nothing of it hangs under the truck's front to catch the ground on a steep approach. Its drum and gearbox are reshaped to fit between the rails.

## 0.18.0 - 2026-12-08

### Breaking

- Spare wheels and the cab-over 4x4's jerry can are stowed kit, no longer drawn into their mounts. The empty carriers `spare_wheel_carrier_265_75r16` (classic 4x4, SUV, hybrid SUV, crew-cab pickup), `spare_wheel_carrier_military_16` (army 4x4, new), `light_4x4_truck_spare_wheel_carrier` and `cab_over_field_car_spare_wheel_carrier` each have a stowage slot `wheel` that holds the vehicle's own road wheel, and the empty `cab_over_field_car_jerry_can_bracket` has a slot `can` that holds `jerry_can`; each vehicle's placements stow them there. Each wheel size is a stowage word of its own, so a carrier takes only its own wheel: `wheel_265_75r16`, `wheel_military_16`, `light_4x4_truck_wheel` and `cab_over_field_car_wheel` gain stowage seats of the new words `wheel-265-75r16`, `wheel-military-16`, `wheel-light-4x4-truck` and `wheel-cab-over-field-car`, and `jerry_can` one of the new word `jerry-can`, on the foot of its seam.
  
  The mounts weigh only themselves, so a vehicle's fitted mass no longer holds its spare or its can. The spare is the vehicle's own road wheel at its true size, where the fused 265/75R16 spare was an undersized tyre, so it stands larger on the classic 4x4, SUV, hybrid SUV and crew-cab pickup. The crew-cab pickup's and the light 4x4 truck's spare sites stand higher so their wheels clear the bed and the floor, and the 265/75R16 and light 4x4 truck carriers' plates are a voxel deep, so their wheels stand nearer the vehicle.
- A face lying exactly on a row of voxel centres is drawn the same on every sample line: the solid keeps that row at its face further from the origin and leaves it at the nearer one, so such a face no longer zigzags and a plate on one side of the origin is as thick as authored. A plate with both faces on rows of centres that straddles the origin keeps both rows, one voxel more than authored, as before. About a third of the voxel models (1,681 of 5,014) move a face by one voxel, and with it their collision boxes, centres of mass and, for 43 models, `grip.at` (by up to 4 mm); the smooth copies are unchanged. No id, node, anchor name or file path changes.

### Upgrading from 0.17.0

- Fit each carrier and the bracket at its `spare_wheel` or `jerry_can` site as a stowage part, and stow the items its site's `stowed` names in their slots.
- Name the stowage words `wheel-265-75r16`, `wheel-military-16`, `wheel-light-4x4-truck`, `wheel-cab-over-field-car` and `jerry-can` wherever you name the words a slot accepts, such as https://github.com/roobie/skelly, `packages/mods/skelly.ground-vehicles/vehicles.libsonnet`, `stowagePockets`.
- Fit `spare_wheel_carrier_military_16` on the army 4x4: `renames.json` maps the retired `spare_wheel_carrier` to `spare_wheel_carrier_265_75r16`, which holds the other vehicles' wheel.
- A saved fused spare or can resolves to its empty mount; stow the wheel or the can in it where a save should keep it.
- Read collision boxes, centres of mass and `grip.at` from the new sidecars; update any number copied from an old one, and regenerate anything baked from them, such as snapshots, navigation or placement data.

### Added

- `player_bust` has a `head_frame` anchor, where the game hangs worn head gear: on the bust's centre line, 0.8345 m up.
  Read it in place of a copied height; the build holds it to the frame the band-fitted models are fitted in.
- A gem vendor's market stall in the furniture pack, `gem_vendor_stall`: a plank counter under a striped awning on four
  posts, with six cut gems on a velvet riser, a cluster of glowing crystals and a small coffer. It stands on 1.5 by 1 m,
  2.2 m tall, and faces +z.
- A gun can declare finish slots a copy may repaint, as things already do. `rifle_ak`, `shotgun_pump` and
  `rifle_hunting` declare their `furniture`: the materials of the stock, grip, handguard and fore-end carry
  `extras.paintable: "furniture"`, and the model's sidecar lists `paintable: ["furniture"]`. A copy with no paint looks as
  before in walnut; a finish map such as `{ "furniture": "polymer-black" }` gives the synthetic version of the same gun.
  `furniture` is a new name in the shared paint areas.

### Changed

- For mob authors: a row's `clip_paths` moves every clip from the path its template files it at, so the order of its keys no longer matters. The bake refuses a move out of a clip's stance, a new path with an empty key, and an animation name over 31 bytes (it counted characters). No built file changes.
- The wooden grip, handguard and fore-end of `rifle_ak`, `shotgun_pump` and `rifle_hunting` are now drawn in the
  walnut's own colour, as their stocks are. They used to be 5 to 18% darker. A paintable surface takes no shade of its
  own, so that a repaint puts the finish's material in its place unchanged.
- For vehicle authors: the site overlap and swing checks count a stowage slot's envelope as part of its part, so the room kit fills on an outside carrier or bracket, or in a locker, must stay clear of the rest of the vehicle, and swing clear with a door its part rides.

### Fixed

- Two builds that make a folder of a shared store at the same moment both succeed. One used to fail saying the folder
  "predates sharing" the store, because it found the folder before its group mode was set.
- For builders: the gun tool's `export:glb` reports a design its exporter cannot draw as `FAIL <file>: <reason>` and exits 1, where it crashed with a stack trace.
- The showcase moves stowed kit with the part it is stowed in, so a spare wheel swings open with the door its carrier rides rather than hanging where the door was shut.

## 0.17.0 - 2026-12-04

### Breaking

- `rifle_assault` takes every rail optic but the hunting 3-9x on its upper rail, in place of its rail rear sight; the 5-25x and LPVO only once its front post is off. Its rail sights `ar15_rear_sight` and `ar15_rail_front_sight` are now attachments, fitted by default, that clamp only a Picatinny rail, so they also fit `rifle_ak` and `rifle_anti_materiel`; the generic rail sights gain the AR's rearmost handguard and foremost upper notches. The hunting 3-9x clamps scope bases, so it stays on `rifle_hunting` alone. A port node's `extras.port` names its size classes as a list, `sizeClasses` (was the single `sizeClass`): a part fits a site when they share one. The base ports of the holographic, 4x prism and thermal name `picatinny`, and the LPVO's and 5-25x's name `picatinny` and `scope-base`, since their rings are made for either. The ring feet of the thermal, 4x prism, 5-25x, 3-9x and LPVO are centred on the rail, so their collision boxes are 4 mm narrower. `rifle_assault`'s sidecar grows from 1.6 to 6.1 MB, from 8,694 to 33,731 compatibility pairs, nearly all of them two rail sights placed together.
- For mod authors: `gripOn` no longer turns a tool laid out along x onto +z, since sources are authored along +z; `gripAlongZ` is gone.
- `sledgehammer`'s grip point is at the end of its haft, where the trailing hand closes in the new two-handed wide
  grip, so a hand seated on it holds the hammer at the butt; its shape is as before.

### Upgrading from 0.16.0

- Register an attachment item for each of `ar15_rear_sight` (48 g) and `ar15_rail_front_sight` (31.2 g), as for `rail_rear_sight`, importing their `ar15_rear_sight.model.json` and `ar15_rail_front_sight.model.json` sidecars among the attachment models; their sidecars no longer carry a part mass.
- Read a port's size classes from `extras.port.sizeClasses`, a list, in place of `extras.port.sizeClass`.
- Address their standalone models' nodes by their new names, `ar15-rear-sight:ar15-rear-sight` (was `ar15_rear_sight:rear-sight`) and `ar15-rail-front-sight:ar15-rail-front-sight` (was `ar15_rail_front_sight:rail-front-sight`).
- Add `forward: '+x'` to a row laid out along x that calls `gripOn`.
- Call `gripOn` where a row called `gripAlongZ`.
- To keep the old one-hand hold, seat the hand 0.28 m up the haft from the grip point; or hold it in both hands as
  `widegrip` does, its leading hand 0.45 m up the haft.

### Added

- The bogling runs: `standing/move/run` is its heavy, sodden chase beside its trudge: it pitches and sinks into each landing, sways its weight and lolls its head, so it reads as a lurch rather than a jog. It is a looping gait that states its stride and the pace it is played at (`speedMetresPerSecond`), so a game paces it by distance like the trudge. Its rigged GLB holds it as the `standing/move/run` animation.
- A held melee weapon's sidecar carries `wield`, the wield class it is held in (`onehand`, `twohand` or `widegrip`, the
  classes of `doll.melee.json`), so a game picks the guard and strikes from the model rather than from its own table.
- A `widegrip` wield class holds a head-heavy weapon, the `sledgehammer`, with the hands far apart: an idle carried at
  port, a guard, slow `overhead` and `side` strikes and its walks, as `widegrip_*` poses and clips.

### Changed

- The doll's `unarmed`, `onehand` and `twohand` guards stand as each grip readies to strike, and their strikes start
  from them.
- `kayak_paddle` is drawn along +z like the rest of the boats pack, so its voxels sit a little differently; its shape, size, facing and grip are as before.

### Fixed

- The bogling's trudge keeps its planted foot with the ground it is played over: each frame is the pose at its share of the loop's distance, so a long step takes longer than a short one. Its frames are new; its stride and loop length are unchanged, and no other mob's walk changes.
- The sneakers' vamp rises past the ankle inside a looser shaft, so a flexed ankle no longer bares the ankle's cap
  through the front of the shoe.
- The jacket's, leather jacket's, hoodie's and wizard robe's upper sleeves reach past the elbow's ball, so a bent elbow
  no longer shows it through the open top of the forearm's sleeve.

## 0.16.0 - 2026-12-03

### Breaking

- `rifle_assault` is now built from the modular free-float AR-15 carbine that 0.15.0 added to the gun authoring tool, with the moving parts and shape that release describes. The carbine has a 16 inch barrel, a free-floating railed handguard, rail front and rear sights and a collapsible stock; the front sight's post stands between two ears. Its sidecar adds a `charging_handle` anchor at the middle of the T's rear face. Its `grip`, `support` and `butt` come from the new grip, handguard and stock, and the stock rests extended. Its nodes are now named for the `ar15-*` parts: `bolt-carrier:ar15-bolt-carrier` and `charging-handle:ar15-charging-handle` in `gun.action`, plus `port-cover:ar15-port-cover` (hinge) and `stock:ar15-stock` (slide) in `gun.moving`. Its parts ship as `ar15_lower`, `ar15_upper_flattop`, `ar15_barrel_16_mid`, `ar15_gas_block_low`, `ar15_rear_sight`, `ar15_rail_front_sight`, `ar15_handguard_free_float`, `ar15_flash_hider`, `ar15_tube_carbine`, `ar15_stock_collapsible`, `ar15_grip`, `ar15_bolt_carrier`, `ar15_charging_handle` and `ar15_port_cover`, and the loose AR parts it shipped before are renamed to them. `ar15_lower` declares the `ar15-magazine` well standard as `lower_ar` did. The A2 rifle and the front sight base carbine, and the parts only they use, such as the carry handle upper and the front sight bases, still ship in no pack.
- The bogling's clips take grouped paths, so a game can list a group's choices (`standing/move/<name>`, `standing/attack/<name>`, `standing/flinch/<weight>`) before more ship. Its clips file and its rigged GLB's animations hold the same clips, moved; the old paths are gone.
- Paintable materials now name independent areas. The police car's roof, city bus's band and muscle car's stripes expose their existing second colours; holders keep their `label` area.
- The player's arms hang from clavicles, so a pose can bring a shoulder forward rather than turn the whole chest to put it behind a gun. Each clavicle is a bone of its own, `clavicle.L` and `clavicle.R`, between the spine and the upper arm, turning at UAL's clavicle head, 0.0188 m either side of the middle, 0.6179 m up the bust and 0.0714 m ahead of it. Its flex brings the shoulder forward about the vertical through that joint, up to 28.72°, which carries the shoulder joint 0.10 m forward and 0.044 m out; the range is set by that travel, so a pose gives the shoulder's travel in metres and the angle follows. It draws back 10°, 0.028 m, and lifts or drops 5°, 0.019 m at the shoulder: no pose asks for more yet, and the girdle it turns opens a seam below its cut when lifted and runs into the chest when drawn back. It does not twist. The right side's flex is mirrored, so bringing the right shoulder forward is a negative flex. The rig's revision is 12, and a pose that names no clavicle rests it at zero. The player's clips (`player.1`) animate no clavicle, so under them it rests at zero too.
  
  The bust's girdle is cut off the torso 0.5612 m up, beyond the neck's sides 0.06 m either side of the middle, and each side is drawn in a new model, `player_clavicle`, with the deltoid, so the shoulder's flesh comes forward with the arm. The `shoulders` region names the clavicle with the torso's shoulders.
  
  Body shells that reach over the shoulders share their girdle with a clavicle piece, `<garment>_worn_clavicle`, drawn in the `clavicle` segment of the `torso` slot, so a coat's shoulder follows the arm forward: the heavy, plate, power and trooper armour, the hoodie, the jacket, the leather jacket and the wizard robe. The plate cuirass's harness is its own file, so the warrior statue still carves it whole. A tank top's straps stay on the trunk, so a shoulder brought forward comes out from under them. A piece that declares what it covers is taken by the rest probe to leave bare the other parts of a region it covers none of, as a tank top covering the trunk leaves the clavicles bare with the shoulders. The UAL doll wears a garment's clavicle pieces on the clavicles of its own bust.
  
  Every wield key frame names both clavicles, so any two keys blend bone for bone. The pump shotgun's low ready brings the right shoulder fully forward, turns the chest 66° rather than 78°, seats the butt 0.01 m further out and 0.01 m higher in the pocket, and flares the right elbow about 0.15 m further out, so the stock no longer sinks into the upper arm.
- The player's arms and hands stand on the UAL mannequin's joints and girths, and its digits carry UAL's names, so one glove, sleeve or bracer fits both dolls. The upper arm is 0.2744 m long and 0.125 m by 0.13 m thick, where before it was 0.3 m and 0.085 m by 0.09 m. The forearm is 0.2726 m long and 0.105 m wide, from 0.25 m and 0.08 m. The palm is 0.1216 m long, 0.10 m wide and 0.04 m thick, from 0.10 m, 0.085 m and 0.032 m. The middle finger is 0.1106 m long, from 0.08 m, and the thumb is 0.1057 m, from 0.085 m. The knuckles and the thumb's root stand where UAL's skeleton puts them. The digits are named `index_01`..`index_03`, `middle_01`..`middle_03`, `ring_01`..`ring_03`, `pinky_01`..`pinky_03` and `thumb_01`..`thumb_03`, the first at the knuckle or the thumb's root, where before they were `index`, `index2`, `index3`, `little`, `thumb`, `thumb2` and so on. The pose files' hand shorthand names the fourth finger `pinky`. The deltoid's plan radius is half the upper arm's depth, 0.065 m, from 0.051 m, as UAL's is, so the shoulders stand a little wider.
  
  The arms now rest swung out 13.19° from straight down, by the same rule as before: just enough that the larger hanging arm clears the ribs and hips by a centimetre. The upper arm's abduction is counted from that rest, so its range is now [-43.19°, 156.81°], where before it was [-35.65°, 164.35°]. The rig's revision is 11.
  
  Gloves, gauntlets and sleeves are fitted round the new arm and hand, on both dolls, and a glove stands at least half a voxel of the doll's and its own grain off the hand, so the skin cannot show through a thin under-layer glove. The vest's, plate cuirass's and power armour's chest cuts and the plate deltoid caps follow the wider deltoid. The warrior statue's sword and shield arms hang further out, so the larger arms clear its trunk. The dressing has a `wrist` slot, placed on the back of the forearm's end on both dolls, and watches, bracelets and the wrist pouch are worn there rather than on the upper arm.
  
  The holds are re-posed for the larger hand and arm. The two-hand classes seat the leading hand a palm's width, 0.10 m, ahead of the trailing one, from 0.09 m, and the zweihänder's grip is 0.44 m long, from 0.39 m, to keep both palms on it. The power grip seats a handle 0.72 of the palm's length from the wrist, from 0.65, so the longer fingers close on it without daylight, and the `grip` hand preset's thumb swings fully across the palm and comes down two-thirds curled, so its first segment bears on the handle. The two-hand overhead, side and thrust strikes and the one-hand forehand and thrust windups bring the handle within the arm's reach. The press check's left hand takes the charging handle further toward the muzzle, so the longer thumb folds back onto the T, and lets it go higher beside the receiver, within the wrist's reach.
- The player doll's legs and feet take the `ual` doll's proportions, so one garment fits both: the figure stands about 36 mm taller, its shins rake back, its feet are longer and its thighs deeper, its toes bend at the ball, and its rig is revision 9.
- The player's trunk stands on the UAL mannequin's joints, so one garment fits both dolls. The spine turns at 0.2105 m, the neck at 0.6476 m and the head at 0.7287 m above the hips' foot. The shoulders sit at ±0.1919 m, 0.6008 m high and 0.0654 m behind the centre line, where before they were at ±0.231 m and 0.54 m high. The chest is narrower and deeper (0.34 m by 0.28 m, from 0.4 m by 0.22 m), and its top is the neck's joint. The neck is wider, the waist and ribs are narrower and deeper, and the deltoids and trapezius follow the shoulders. Torso shells, sleeves, vests, packs, slings, cuirasses and pauldrons are drawn round the new trunk, and the mannequin and the warrior statue stand on it too. The plate cuirass's breast is as wide as the chest's shell, so the hanging arms clear it, and its deltoid caps stand a voxel further off the shoulders. Torso shells lap each level down over the one below, and vests step out below the shell's lap.
  
  The held weapons are re-posed for the deeper chest. The long guns stand more bladed, with their shouldered bore held level, and the pump-action shotgun is turned furthest so the left hand reaches its fore-end, with the stock seated on the shoulder pocket. A posed head's tilt and lean are now taken against the upright, not the chest, so a bladed figure's head tilts onto the stock and bows forward without leaning back. A melee stance's head is held level as its chest turns. The press check stands more bladed, with its pocket nearer the arm and the right elbow drawn back. The two-hand strikes are re-posed so both hands keep within their wrists' limits. The two-hand weapon's idle, which the walks carry, now rests on the right shoulder by the neck, its end up behind, with both hands on the handle in front of the chest; before, it was carried low across the body. The assault rifle's low-ready butt sits a little further out in the shoulder, so its stock clears the walking chest. Thigh pieces and the robe's skirt stand clear of the hand where the resting arm now hangs.
  
  The player's arms now rest swung out about 5.65° from straight down, just enough that a hanging arm clears the ribs and hips by a centimetre. The upper arm's abduction is counted from that rest, so its range is now [-35.65°, 164.35°], where before it was [-30°, 170°]. The shoulder joint may lie off the half-voxel grid, since the arm pivots on the shoulder anchor's exact `at:` point, not on the middle of the deltoid's voxels. The rig's revision is 10. The doll rig's `eye` is now derived from the drawn eyes, at [0, 0.1417, 0.0749] from the head's joint, where before it was [0, 0.11, 0.08]. The head's attachment frame stands 0.1058 m above the top of the neck, up from 0.0995 m.
- Paint area names now have shared meanings beside the material library, exported as `PAINT_AREAS` from `@skelly/thing-core/materials`. Bags, everyday garments, armour and both dolls expose their authored areas. The showcase applies one contrasting finish map to their loose and worn views. The ground hoodie's hood now draws in the garment's cloth colour, as the worn hoodie already did, rather than in the trim colour.
- The player bust's head is the UAL mannequin's size: 0.268 m tall, up from 0.235 m, and 0.214 m deep, up from 0.2 m, its jaw 0.09 m tall, up from 0.08 m. The chin and the neck stay where they were and the crown and the eyes rise. The hair, the head band's straps, the hats and the helmets, `riot_helmet` among them, are drawn round the larger head, and the warrior statue's armet sits where the helmet itself seats on the head. The head's attachment frame now stands 0.0995 m above the top of the neck, up from 0.0804 m, so it keeps its place under the eyes.
- The thumb is a model of its own on both dolls, `player_thumb` and `ual_thumb`, where it was three parts of the arm. It is drawn hanging straight from its root and rested turned on the hand, leaning out from the palm and forward as the UAL mannequin's does, with UAL's bone lengths, and it is stouter: 24 mm by 30 mm at its root, four fifths of that beyond. Each rig's `doll` lists the thumb's two sites last, the manifest's `dolls` names the model as `thumb`, and each thumb bone's `bind` names that model and site, with its rest turn in `bind.turn` and `bind.rest`. A glove's thumb pieces are drawn in the thumb's part frames, so one glove fits both dolls. The thumb's joints bend it in the plane of the palm, across toward the fingers, where they bent it toward the palm's face: its root's flex is now its swing across the palm and its abduction its lift off the palm, and a gripping thumb closes over the fist, joint by joint onto the fingers and the held item, where it used to lower only its root onto the haft. The root flexes from 25° away to 60° across, rolls 30° either way and lifts from -10° to 60°; the knuckle beyond bends from -10° to 80°. The press check's left hand is re-posed to pinch the charging handle with the thumb. The plate harness's shoulder caps are spaulders with a rolled rim, standing 2 cm off the deltoid so they clear a T-posed arm.
- The `ual_bust` model's frame is the player bust's, at the hips' foot 840 mm above the ground, with its pelvis part at the pelvis bone's head, so UAL's flesh voxels line up with the voxels of the garments it wears.

### Upgrading from 0.15.0

- Re-place anything attached to `rifle_assault` using its new anchors. The support anchor is about 10 cm nearer the grip than before, at the handguard's rear where the support hand holds it, and the butt anchor further back.
- Look up the carrier and handle by their new node names, and drive the port cover and stock from `gun.moving`.
- Drop `front_sight_ar`, the front sight block on the barrel, and `handguard_ar_clamped`, the handguard clamped between the receiver and that block: the carbine's rail sight and free-float handguard mount elsewhere, and no exported part replaces them. Apply `renames.json` for the other loose AR parts.
- Read the bogling's walk at `standing/move/trudge`, not `standing/walk`.
- Read its attack at `standing/attack/lunge-grab`, not `standing/attack`.
- Read its flinch at `standing/flinch/light`, not `standing/flinch`; it is the light one, a twitch that keeps the bogling moving.
- Play the rigged `bogling` GLB's animations under those names, since each is named by its clip's path.
- Read model material `extras.paintable` as a non-empty area name, not a boolean; apply only that area's finish and preserve the name on the surface.
- Read a placement site's `finish` as an area-to-finish-id map, not one finish id. Validate keys against the part's areas and values against the finish library.
- Treat shipped `finishes.json` materials as area-independent: they no longer carry `extras.paintable`.
- Re-target pose files to the doll rig's revision 12, and add `clavicle.L` and `clavicle.R` to any pose that should bring a shoulder forward; a pose without them rests them at zero.
- Re-import the wield and press check clips and their pose files: their key frames name the clavicles, and the pump shotgun's low ready is re-posed.
- Dress the new `<garment>_worn_clavicle` pieces with their garments, in the `clavicle` segment's part, or the shoulder is left bare.
- Re-seat anything drawn over the shoulders of the player's bust or the body shells above: the girdle is now drawn in the clavicles, not the torso.
- Re-target pose files to the doll rig's revision 11, and re-judge any pose that places the arms: the arms are longer below the elbow, shorter above it, and rest turned further out.
- Rename every digit bone and part as above, in pose files, hand shorthands (`little` becomes `pinky`) and anything that names a finger.
- Map saved ids through `renames.json`: the 75 worn digit pieces of the plate gauntlet and the heavy, power, trooper and leather gloves are renamed `<glove>_worn_<digit>_<nn>`, so `gloves_trooper_worn_thumb2` is `gloves_trooper_worn_thumb_02`, a knuckle's piece gains `_01`, and `little` becomes `pinky`.
- Re-import the wield and press check clips and their pose files: the strikes' key frames and the two-hand hand spacing have changed.
- Re-seat anything held in a power grip: the handle crosses the palm nearer the knuckles.
- Move wristwatches and bracelets to the `wrist` slot.
- Re-seat anything drawn over the vest, cuirass or power armour at the shoulders: their chest cuts and the plate's deltoid caps stand further out.
- Raise any eye height, camera height or held-item height you measured on the player by about 36 mm, or read it again from the rig.
- Write pose files for the player's rig as revision 9; a world point a revision-8 pose file reaches for stands about 36 mm lower against the new figure.
- Read `player_bust`'s `hip_left` and `hip_right` anchors again: they stand on the hip joints, 89 mm either side of the middle and 92 mm above the hips' foot.
- Advance the walks by each clip's own `strideMetres`, which grows by about 13%, rather than by a stride you measured.
- Refit anything drawn around the player's thighs, which are 190 mm deep rather than 160 mm.
- Read the `player_leg` model's `knee` and `ankle` anchors, and the leg measures' `origins`, as points off the upright: the shin's and the foot's parts hang there, the knee 3 mm and the ankle 37 mm behind the hip.
- Pose the toes on the rig's new bones `ball.L` and `ball.R`, children of `foot.L` and `foot.R`, and hang anything at the toes from `player_leg`'s new `ball` anchor, where they bend, 15 mm above the ground and 149 mm ahead of the ankle.
- Dress the player's `ball` part, and the `ual` doll's `ball-l` and `ball-r`, with each boot's or shoe's new `<id>_worn_toe` piece; its `_worn_foot` piece now ends at the ball.
- Give every `avatarLeg` part a `thighTop`, the height below the hip joint where the thigh's flesh ends; `0` keeps a thigh that runs up to the joint.
- Re-target pose files to the doll rig's revision 10, and re-judge any pose that places the arms: the shoulders have moved, and the arms rest turned.
- Re-import the gun, two-hand wield and press check clips and their pose files: the stances, strikes and key frames have changed.
- Re-seat anything drawn over the plate cuirass's breast or deltoid caps: the breast is narrower and the caps stand further out.
- Seat each arm part from its bone's `bind.rest`, which now carries the arm's rest turn. A turned part's faces at rest are its `bind.bound.box`, turned by `bind.bound.turn` about `bind.bound.about`. `bind.box` is only a loose bound on a turned part.
- Read the look point from the rig's `eye`, not from a copied constant.
- Raise the player figure's head attachment frame (`attachmentFrames.head.at`) by 0.0063 m, so it stands 0.1058 m above the top of the neck.
- Move anything worn at the shoulders, the spine or the neck to the new joints given above.
- Use `cloth` for soft bags and folded garments previously using `body`, and `trim` for their straps. Rigid casings retain the distinct `body` meaning.
- Footwear exposes `upper` and `sole`; its separately authored toe caps and collars remain unchanged. Folded jeans expose only `cloth` because they have no authored trim geometry.
- Match finish-map keys to each model's exported `paintable` list. A segmented worn model only declares the areas its segment draws; the complete worn garment shares its ground model's areas.
- Doll body maps may name `skin`, `hair` and `underwear`; eyes and mouths retain their authored finishes. Zombies are unchanged.
- Raise the player figure's head attachment frame (`attachmentFrames.head.at`) by 0.0191 m, so that it stands 0.0995 m above the top of the neck. The goggles and the headlamp then sit at the eyes again with their `at` unchanged.
- Draw the thumb model at the two sites each rig's `doll` adds, mirrored and turned as each site says, or seat its parts on their bones by `bind.rest`: `player_arm` and `ual_arm` no longer hold `thumb_01`, `thumb_02` and `thumb_03`.
- Re-target pose files to the player rig's revision 15 and the UAL rig's revision 2, and re-import the press check's clips and pose files.
- Re-author any pose that names a thumb bone's angles: the root's flex and abduction have changed places, and its roll is counted from the pad facing the fingers.
- Re-import posed grips and the hand presets: a grip's thumb closes over the fingers, and `fist`, `point`, `open` and `grip` pose the thumb anew.
- Read a part's exact box from its bone's `bind.bound` (`box`, turned by `turn` about `about`), given on every part its site turns, the thumb's among them.
- Re-seat anything drawn over the plate harness's shoulder caps: they stand further out and carry a rim.
- Stand `ual_bust` where `dolls/ual.rig.json` puts it, or at 840 mm above the doll's ground on its centre line, rather than at the pelvis bone's head. Read in the doll's frame, the bone heads, `bind.rest` and the hip and shoulder anchors stand where they did, while the tails of `pelvis`, `spine_03` and `Head` stand 1.3 mm higher, and the `brow`, `eye_left` and `eye_right` anchors 1.3 mm higher and 2.1 mm forward, since both are read off the flesh on its new lattice.

### Added

- The melee pack includes `ballistic_shield`, a flat black entry shield with rubber edging, an armoured glass viewport near its top, an ID patch, and an upright grip and arm pad and strap on its back. It carries a `handling` block that holds it by its grip with its face ahead and its top up; its panel and patch are the paint areas `plate` and `insignia`.
- The melee pack includes `bayonet`, a modern knife bayonet with a 172 mm clip-point blade, a black grip, a muzzle ring on its crossguard and a lug slot with a latch in its pommel. Besides `strike` and `edge`, its anchors `muzzle_ring` (the centre of the ring) and `lug_slot` (the open back end of the slot) are where a rifle's muzzle and bayonet lug seat.
- The hand tools pack includes `binoculars`, military 7x50 porro-prism binoculars in olive rubber armour, the objectives set wider apart than the eyepieces on a central hinge. They are held with the objectives pointed ahead, gripped at the hinge between the two halves. Their rubber armour is the paint area `body`, in the new `rubber-olive` finish.
- The explosives pack includes `breach_charge`, a flat-backed charge with a visible igniter, pull ring and fuse, distinct from the grenade and mines. Its anchor `support` is the middle of its flat back, the face it is placed against; its casing is the paint area `body`.
- The boats pack, `skelly.boats`, includes `cabin_fishing_boat`, a 6.6 m workboat with a deep-V hull, a forward wheelhouse, an open aft deck with a net reel and rod holders, and an outboard on the transom. Its anchors are `deck`, the middle of the aft deck where the crew stand, and `helm`, the helm seat. Its paint areas are `paint` for the topsides and wheelhouse, `roof_paint` for the wheelhouse roof and `stripe` for the boot stripe.
- A new pack, `skelly.boats`, holds the new `boats` category, small watercraft and what they are moved with. Its first rows are `canoe`, a 4.9 m open Canadian canoe with an open hull, cane seats fore and aft, a centre yoke and raised stems, whose hull is the paint area `body`, and `canoe_paddle`, a single-bladed wooden paddle held by its shaft.
- A mid-nineteenth-century light cavalry sabre, `cavalry_sabre`, joins the melee weapons. It is held one-handed along its canted grip, so its point drops a little below the hand's line, and its anchors are `strike`, the point a thrust lands with, and `edge`, a point on the cutting edge a swing lands with.
- The melee pack includes `conducted_energy_weapon`, a pistol-shaped stun weapon with a yellow body, a black grip on a battery pack, a laser and light under its cartridge bay, and a black probe cartridge on its muzzle. It is held by its grip with its cartridge ahead; its body is the paint area `body`.
- The structures pack includes `czech_hedgehog`, a 1.2 m steel anti-tank obstacle of three 1.9 m angle beams crossed at their middles. It is placed by the point on the ground under its crossing; its beams are the paint area `body`.
- The explosives pack includes `directional_mine`, a 1.58 kg case bowed out toward its target on +z, standing on two pairs of scissor legs with a slit sight and two detonator wells on top, distinct from the buried landmine. Its anchor `support` is the ground between its four feet, where it is set down; its case is the paint area `body`.
- Each bone of the doll's rig names its joint `node` (rest rotation) and its `bind.rest`, the bound part's offset in that node (`translation`, `rotation`, `scale` [-1, 1, 1] for the mirrored copy), so a piece drawn in a doll part's frame is seated on the bone's joint node, the one a clip turns, by that one constant. `frame` stays the joint-limit frame.
- Each bone of a doll's rig says how it is worn, in `bind.wears`: `part`, the name a worn model's `wornOn.part` gives, so a piece is seated on the UAL doll's bones by the same manifest entry as on the player's; `rest`, where a piece drawn on the bone sits in its node, read as `bind.rest` is; and `hides`, what each name of the piece's `covers` hides of the bone's own part on that doll.
- The manifest lists the dolls a figure can be built as, `dolls`: each one's `id`, `pack`, `rig` file under that pack and the `models` of its bust and limbs. The player is the only doll, and its rig is still `motions/doll.rig.json`, so a `motions` entry's `rig` is the rig file of the doll its clips pose.
- The hand tools include `door_ram`, a 16 kg one-person door ram with a flat striking face and two top handles. It is held level by its rear handle with the face ahead, its anchor `strike` is the middle of the striking face, and its tube is the paint area `body`.
- The melee pack includes `expandable_baton`, a telescoping friction-lock baton modelled opened out, distinct from the solid batons and billets. It is held on its foam grip as the baseball bat is, and its anchor `strike` is the end of its tip.
- The electronics pack includes `field_telephone`, a military field telephone in an olive plastic case with its handset on a cradle on top, a folding ringing crank on its right side and two line terminals behind the handset. Its anchor `support` is the middle of the case's flat underside, the face it stands on; its case is the paint area `body`.
- The light-sources pack includes `flare_pistol`, an orange moulded break-action 26.5 mm signal pistol with a wide hollow barrel and a large trigger guard, beside the road flare. Its anchor `muzzle` is the centre of the muzzle face; its shell is the paint area `body`, so an olive pistol is a repaint of the same model.
- A new pack, `skelly.boats`, for watercraft, starting with `inflatable_boat`: a 4.2 m dark grey rubber raiding craft with a round tube collar sweeping up into a pointed bow, a flat floor and a tilted-up tiller outboard on its transom. Its anchor `support` is the middle of its flat bottom; its tubes and hull are the paint area `body`.
- `node tools/joint-cover.mjs` reports the skin each fitted garment bares at the knee, the elbow and the neck as the UAL doll walks, jogs and sprints, as a camera straight above sees it at 25 and 50 px figure height.
- The pack `skelly.boats` gains `jon_boat`, a 4.3 m by 1.5 m riveted aluminium jon boat with a raked square bow, a square transom, a ribbed floor and three bench seats, and `jon_boat_outboard`, the same hull with a small tiller outboard as a second part, clamped to its transom. Each boat's anchor `transom` is the middle of the transom cap's top, where an outboard clamps; the hull's skin is the paint area `paint` and the outboard's cowl is `body`.
- The electronics pack includes `megaphone`, a handheld battery megaphone with an open flared horn, a pistol grip and trigger. It is held on its grip as a pistol is, mouth ahead; its horn and battery body are the paint area `body`.
- The electronics pack includes `mine_detector`, a handheld military mine detector: a flat oval search head on a telescoping pole, an electronics box on the pole, a pistol grip and an arm cuff. It is held by its grip with the search head pointed ahead and low, unrolled; laid down it rests on its head and grip. Its search head and electronics box are the paint area `body`.
- Opted-in zombie bodies add skin/hair indices (zero unpainted, otherwise one-based into node `extras.paintAreas`) and voxel shade in `TEXCOORD_4`, retaining baked colours as fallback; body sidecar `paintable` and per-pack `actors/index.json` list drawn areas, while cut parts and flesh chunks use ordinary material/sidecar area marks.
  Paint consumers multiply finish colour by baked shade (`TEXCOORD_4.y` on bodies, `COLOR_0` on painted parts; absent means 1): painted part files of opted rows change to carry shade separately, while clothing, gore and cut faces stay unpainted and unopted body/part GLBs stay unchanged.
- The firearms pack includes `mortar_tube`, a light 60 mm mortar set up to fire: its tube at 60 degrees in a round base plate, held up by a bipod with traverse and elevation handwheels. It is placed by the middle of its base plate's underside; its tube is the paint area `body`.
- Thermal-plant service spares in `skelly.electric-power`: paired exciter brushes, governor linkage, ceramic field fuse and sight-feed bearing oiler, with voxel and smooth exports.
- The gun authoring tool builds a UMP-style polymer SMG beside the compact SMG: a traced receiver, a straight forward-tilted magazine, a rail and a `skeleton-folding` stock. The new gun is not on the roster yet, and the compact SMG's exports are unchanged.
- Every mob has a rigged GLB in its pack's `<pack>.rigged` companion pack, named by the manifest entry's `rigged`: the
  mesh skinned to its bones, with each clip as a glTF animation named by its clip path, ready for an engine that plays glTF. A clip
  whose `extras.clip.cursor` is `progress` runs over 0 to 1 s standing for its progress, so scrub it rather than play it.
  A painted body's rigged GLB carries its paint as `_PAINT`, with the node's `paintAreas`, as the plain GLB carries
  TEXCOORD_4, so either repaints alike.
- The melee pack includes `riot_shield`, a clear curved polycarbonate shield with rubber edging, an upright handle and an arm pad and strap on its back. It carries a `handling` block that holds it by its handle with its face ahead and its top up; its edging is the paint area `trim`.
- The explosives pack includes `rocket_launcher`, a closed disposable 66 mm anti-armour tube with raised sights, a trigger bar on top and end caps. It is held pointed ahead with its sights up, the hand on the tube under the trigger bar; its tube is the paint area `body`.
- The `skelly.boats` pack takes `rowboat`: a 3.7 m clinker-built wooden rowboat with a transom stern, three thwarts, bronze rowlocks, a pair of oars lying on the thwarts and a painter rove through a ring bolt on the stem and coiled on the bow thwart. Its keel sits on the ground with the stem toward +z. Its anchor `painter` is the bottom of the ring bolt's ring, where a line ties on; its planking and transom are the paint area `body`.
- The new pack `skelly.boats`, the shelf of the new taxonomy category `boats`, holds `sailing_dinghy`, a generic single-handed dinghy of 4.2 m, rigged and sailing: its mast stands 6 m above the deck, its daggerboard and kick-up rudder are down. Its bow faces +z and its keel sits at y = 0, so the board and rudder reach below the model's floor as they reach below the water; its anchor `keel` is where the keel rests amidships. Its parts are the `hull`, whose shell is the paint area `body`, the `rig` of mast, boom and sail, the `rigging` of wire and sheets, the `board` and the `rudder`.
- The structures pack includes `sandbag`, one filled 18 kg burlap sandbag lying flat as a slumped pillow, 0.48 m long, 0.27 m at its widest and 0.13 m high, with its tied end folded under it, for laying into walls and flood barriers. Its anchor `support` is the middle of its flat underside, it is carried as it lies, and its woven bag is the paint area `cloth`.
- The structures pack includes `sawhorse_barricade`, a 16 kg police sawhorse barricade: a 1.8 m rail striped orange and white in reflective sheeting on two folding steel A-frame legs. Its anchor `support` is the ground under its middle, and its orange stripes are the paint area `stripe`. The finishes include `reflective-orange` and `reflective-white` beside `reflective-yellow`.
- The boats pack, `skelly.boats`, ships `sea_kayak`, a single-seat touring kayak 5.2 m long and 0.55 m in the beam, and `kayak_paddle`, a 2.2 m double-bladed paddle. The kayak has a closed deck, a cockpit with coaming, an upswept bow, a rudder stowed on the aft deck, deck bungees and three hatches. Its anchor `seat` is the top of the seat pan, and its deck is the paint area `body`. The paddle is held by its shaft, and its blades are the paint area `body`.
- The gun authoring tool builds an SKS carbine traced from a side photo of an SKS-45, with its own semi-automatic action that holds open on empty. The integral magazine of its trigger group now satisfies the feed rule. The gun is not on the roster yet, and its folding bayonet is not built.
- The explosives pack includes `smoke_grenade`, a 0.54 kg straight canister with four vents open in its top, a coloured band, a spoon down its side and a pull ring, so it reads apart from the frag and stun grenades in the hand. Its canister is the paint area `body`.
- The traps pack includes `spike_strip`, a police tyre-deflation strip laid flat across a lane: hinged plastic segments carrying hollow steel spikes, with a pull cord at one end. Its anchor `support` is the middle of the underside of its middle segment, the face it lies on; its segments are the paint area `body`.
- The explosives pack includes `stun_grenade`, a 0.24 kg flash-bang whose steel sleeve is pierced by three rows of holes onto its inner canister, with a spoon down its side and a pull ring, so it reads apart from the frag grenade in the hand. Its sleeve is the paint area `body`.
- A second doll, `ual`, in `skelly.body`: a figure built on the skeleton of Quaternius's Universal Animation Library mannequin, so a game can play UAL's clips on it. Its parts, in `ual_bust`, `ual_arm`, `ual_leg` and `ual_thumb`, are named after the bones they move with and stand on those bones' joints. Its rig, `dolls/ual.rig.json`, uses UAL's bone names and rest rotations. The manifest's `dolls` lists it. No garment is fitted to it yet.
- The woodland trees, saplings, shrubs and deadwood, and the medieval stone and timber kit pieces, now carry keywords in the manifest (`tree`, `shrub`, `deadwood`, `building`, `castle`), so a search for those words finds them on the showcase and in a game's own filters.

### Changed

- The rest-poke and cover-gap checks run every garment on UAL as well as on the player, so a garment that pokes through or leaves bare UAL's body fails the build.
- Every mob's idle breathes about 7% slower, once every 3.75 s instead of 3.5 s, so its breath, sway, head turn and aggravated claw come round together every 30 s and each rigged idle animation loops in 30 s instead of 210 s.
- `player_bust` and the dolls built on it have shoulders that slope from the neck down to the deltoids instead of a flat, square chest top. Each deltoid is now a low cap, round from above, so the slope runs smoothly onto it instead of into a raised ball. Worn torso shells, hoods, armour chest plates and shoulder caps, vest and pack straps, and slings now follow that shape. The arm joints have not moved, and gear over the shoulders is now centred on them, 2 mm inward from where it sat.
- The `ual` doll's thighs, shins and feet take the player's girths, and its lower chest the player's taper below the armpit, so boots, leg garments and tops fit UAL without its flesh coming through.

### Fixed

- Building from source with the caches or `TMPDIR` on a setgid, group-writable disk keeps a build's own cache private, so its prune drops the entries the build did not use.
- On the UAL doll, a garment's body pieces sit on the chest and its pelvis pieces on the hips. They had stood 0.475 m and 0.077 m too high, because UAL's chest and pelvis turn about their own joints where the player's turn about the bust's base. A doll's slot may now give `origin`, where the player's part frame lies in its own part, and the manifest's UAL worn sites are placed there.

## 0.15.0 - 2026-11-20

### Breaking

- A gun part's motion can name any number of stops, not only `rest`, `unlocked` and `open`, and `open` is no longer always the last one. The compact SMG's charging handle now exports its turn into the notch as a last stop, `notched` at clock 1, with `open` at the end of its stroke; the gun generator also has a `fal-folding` stock that turns from `extended` to `folded`. A part may now hinge without being a bolt.
- The coach's door swings out on a pivot arm, as a touring coach's does, instead of folding: `coach_door_arm` turns out
  on a column at the doorway's rear end and carries `coach_door_leaf`, which stays parallel to the body and stops beside
  the doorway, behind it.
- Opening parts no longer sink into what stands beside them. A car door's glass ends short of the pillar behind it by
  the distance its leaning top corner swings back, so front door glass is 8 to 23 mm shorter and rear door glass 17 to
  29 mm shorter. The hearse's grille stands 9 mm proud of the bonnet's nose, which swings forward as it lifts, and its
  front belt trim is `hearse_front_door_brightwork`, riding each front door. The prison bus's door bar rails stop 15 mm
  short of the jamb panel's hinge.

### Upgrading from 0.14.0

- Read the SMG handle's `gun.action.parts[*].motion` as a slide then a hinge with the stops `rest`, `open` and `notched`. The timeline's legs are unchanged and never go to `notched`, so a handle posed from them plays as before; a reader that took clock 1 for `open` must look the stop up by name.
- Tell a bolt by its `unlocked` stop, never by a hinge: the SMG handle hinges and is no bolt.
- Place `coach_door_arm` where you placed `coach_door_jamb` and `coach_door_leaf` where you placed `coach_door_free`,
  the leaf riding the arm, at the coach's `door_arm_0` and `door_leaf_0` sites, and open them by playing their
  `motion`s on one clock.
- Place `hearse_front_door_brightwork` on each hearse front door, as the hearse's `front_door_brightwork_near` and
  `front_door_brightwork_far` sites do: `hearse_brightwork` keeps only the rear belts.

### Added

- The AR-15s now have moving parts. Each one has a bolt carrier and charging handle in `gun.action`, which draw back together through the 95.25 mm stroke at 700 rounds a minute. The charging handle rides back clear over the stock. A gun's `gun.moving` lists the parts that move outside its action, each with its node and motion. On the AR-15s these are the ejection port cover and, on the carbines, the collapsible stock. The upper is hollow, and its ejection port opens onto the carrier. The port cover turns out and down about 168° until it rests on the magazine well. The stock slides through stops `extended`, `position-5` to `position-2` and `collapsed`.
- The gun authoring tool builds two more modular AR-15 designs, `ar15-rifle-a2` (20 inch A2 rifle with carry handle and fixed stock) and `ar15-carbine-front-sight` (16 inch carbine with front sight base and rail rear sight), from the same lower and parts as the free-float carbine. Their front sight base comes as the forged A2 triangle, whose front is one face from its front strut down past the barrel and whose sling loop sits centred under that longer ring, or as a straight sight block. The free-float carbine's rail now stands about 2.2 mm lower, 1.6 mm over a measured flat-top's height so the charging handle's channel under it keeps a roof, with its handguard rail flush with the receiver's, and the rail rear sight keeps its aperture on the flat-top sight plane. Every AR-15's handguard, stock sleeve, front sight base ring, gas clamp, barrel, flash hider, buffer tube and castle nut is eight-sided across, as the other guns' round parts are, in the same side outline: the free-float handguard's top flat is as wide as the rail it carries, and the collapsible stock's bottom flat as wide as its toe. The A2 stock's body fills out under its sleeve's lower corners, so the two meet without a groove. No pack exports these AR-15 designs or their parts yet, so no pack id changes; they reach the packs when `rifle_assault` is built from them. The smooth pack's `revolver`, `revolver_cylinder`, `shotgun_pump` and `tube_magazine` files change in the same shape, since every gun's octagons now come from one builder: the pump's chamfered bands list their corners from another start, and the revolver's octagons differ in the last bit.
- A basic laser gun, `bolt_laser_gun`, joins the bolt guns: a triangular shroud with red-glowing slits, fed by a battery
  pack. Its red glow is a new finish, `crystal-glow-red`.
- The mobgen viewer offers the floater, the cinderling's body, so a flame elemental's glow can be judged where it
  is authored, beside the acid zombie's glowing sac and eyes (Dark scene shows glow as a light source).
- A voxel part's node may now also hold smooth pieces: primitives without `voxelGrain` in `extras`, drawn as authored meshes beside the part's voxels, because a piece read by its exact outline loses it to any grain. The AR-15 carbine is the first: its trigger blade is a smooth piece of the lower receiver. The piece moves, collides and is placed with its part as before.

### Changed

- STANAG magazines and the AR-15 magazine wells they seat in now declare the `ar15-magazine` port standard in their port `extras`, and the large AR frame's well and its SR-25 magazine declare `ar10-magazine`, so a magazine cut for one well no longer matches the other. This changes `magazine_stanag_20`, `magazine_stanag_30`, `lower_ar`, `lower_ar_large`, `rifle_assault` and the `archetype_ar`, `archetype_ar_free_float` and `archetype_ar_large` designs; their geometry is unchanged. Other exported magazines and wells declare no standard.
- The bolt guns have a smaller, lower stock and a gauntlet-sized trigger and guard; the carbine's lever, sight and
  magazine slot, the plasma caster's rails and the scattergun's shroud and pump are redrawn.
- The models in the skelly.armour, skelly.bolt-guns, skelly.ground-vehicles and skelly.wearables pack indexes now come in
  the catalogue's order, its row files by path. No model changed; look models up by id, not by index position.

### Fixed

- Every loose shoe, boot, sandal, skate and fin whose sole raises the foot declares its `soleLift`, so a figure wearing
  one stands on the sole instead of sinking through it. The sabatons and toecaps stand the heel on a new heel
  piece, and `sabaton` on the sole of the shoe it straps over, instead of leaving the heel or the whole foot on air.
- A melee clip's `held.at` now lands on the player arm's `grip` anchor, where a figure's fist holds an item, rather than
  two centimetres off it, and `held.turn` is written unit length. The `onehand` and `twohand` guards hold the weapon
  cocked back, loaded to swing, with the holding hands and the handle in a first-person view; the idle stays neutral. A
  strike may name a `drawn` key its recovery passes through halfway back to the guard, and the `onehand` overhead does,
  so its end still reaches farthest at the hit. The strikes keep their phases and hit timing.

## 0.14.0 - 2026-11-19

### Breaking

- The APC's cupola opens: its lid is an `apc_hatch` on the ring, swinging up as the roof hatches do, and the ring and
  the roof under it are open, so the raised lid shows the hull below.
- A gun's `gun.action.parts` each carry a `motion` (stages and stops, in the model file's axes and in metres, as a vehicle part's) instead of `axis`, `strokeMetres` and `turn`, and its `fire` and `hand` timelines name the stops they run through, as `legs`, instead of phase seconds. The glTF nodes no longer carry `extras.motion`; the sidecar is the one place a model's motion is read.
- A model's `motion` is an object: its stages under `stages`, and the named places on its clock under `stops`, `rest` at 0 and `open` at 1 for every vehicle part.

### Upgrading from 0.13.0

- Place `apc_hatch` wherever you place `apc_cupola`, as the APC's `cupola_lid` site does, and open it by playing its
  `motion`.
- Pose an action part with `poseAt(part.motion, clock)` from `@skelly/motion/motion`, with the clock from the timeline: each leg of `fire` or `hand` runs the clock linearly from the stop the part is at (`rest` to begin) to the stop named by `to`, in `seconds`; a leg to the stop it is at holds; after the last leg the part stays at rest until `durationSimSeconds`.
- Find the clock of a stop by its name in `part.motion.stops` (`rest`, `open`, and `unlocked` on a part that turns free); never assume clock 1 is `open`. Read a part's slide as its slide stage's `direction` times `travel`, not as the shift of `poseAt(part.motion, 1)`, which a hinge's swing adds to.
- Derive the timings you read from the legs. The open time is the sum of the legs through the last leg to `open`. The reach is the legs before the first leg to `open`, and the case is ejected at the reach plus `ejectAt` of that leg's seconds (`ejectAt` is a fraction of the first leg to `open`). The forward sound is at the end of the last leg to `open`. A bolt gun is one with a part that has an `unlocked` stop: a part may hinge without unlocking anything, as a charging handle turning into its notch.
- Read a part's motion from the sidecar's `gun.action.parts[*].motion`, matched to its glTF node by `node` (`<part>:<family>`, which the node's `extras.part` and `extras.family` give, since a loader rewrites node names), instead of the node's `extras.motion`.
- An SMG's charging handle exports its stroke only: the notch it turns into is not a step of the cycle, so its `motion` has the slide stage and the stops `rest` and `open`.
- Read a model's stages from `motion.stages`.
- Take the motion type and math from `@skelly/motion/motion` (which `npm install` links from the submodule's workspace), and place a fitting's motion with `transformMotion(motion, { ...(mirror ? reflection(0) : IDENTITY_RIGID), shift: at })` instead of thing-core's `mirrorMotion` plus shifting the hinge points.

### Added

- The doll walks holding what it wields: `doll_guns` gains `<gun>_<sneak|walk|run|crouch_walk>_<idle|guard>` and
  `doll_melee` gains `<class>_<sneak|walk|run|crouch_walk>_idle`. Each loops in place and is advanced as the empty walk
  of `doll_locomotion` is (`strideMetres`, `speedMetresPerSecond`), its legs that walk's, with `held` as the class's
  stance clips. A gun stays in both hands, at guard aimed ahead and tipped only as far as the walk leans the body, and a
  two-hand melee weapon stays in both hands as its idle holds it, while a one-hand weapon swings with its hand.
- The showcase site serves the shader lab as a page of its own, so the built models' looks can be judged, and tuned
  into a snippet to paste, without running the lab locally.
- A finish can carry a shader `surface` (bark or leaves, from `@skelly/surfaces`), exported in each GLB material's
  `extras.surface`, with the manifest's `surfaceContract` naming its version; the `bark` and `bark-birch` finishes now
  wear bark looks. A shader lab (`tools/packages/shader-lab`) shows the built models wearing their looks and retunes them
  live, so a look is judged by eye before it ships; the bark looks now have longer plates and finer birch marks.
- A Landsknecht two-handed greatsword, `zweihander`, joins the melee weapons. Its grip point seats the two-hand wield, and its anchors are `strike`, the point a thrust lands with, `edge`, a point on the cutting edge a swing lands with, and `ricasso`, where a hand closes on the leather above the cross to half-sword.

### Changed

- Picatinny rails now space their slots at the real 10.01 mm pitch, so rail optics and sights sit where they would on a real gun. Parts keep their places within a few millimetres, except the rear iron sights of the assault and anti-materiel rifles, which sit one slot further forward, and the guard stance's head aim, which follows the sight.

### Fixed

- Voxel firearms are now filled from the solids as authored rather than from their bevelled display meshes, which punched see-through pinholes where solids meet (the receiver of the pipe rifle) and shaved the corners of boxes. Forty-one firearm models change: their collision bounds grow by up to one voxel and their centres of mass move by up to about 9 mm (the sporter receiver). No other model changes, and the smooth copies keep their bevel.

## 0.13.0 - 2026-11-19

### Breaking

- Solid medicines and loose goods are no longer drawn each in its own container. Six generic holders, `pill_bottle`,
  `glass_vial`, `blister_card`, `small_tin`, `paper_sack` and `zip_bag`, mark their label paintable so one model serves
  every content of a form, and loose contents draw as a small heap of their form, such as `tablet_heap` or
  `powder_heap`. Tablets, capsules and gum are drawn smooth in the voxel file too, by a new part flag `smooth` in
  catalogue rows. The retired container models map to the holder their contents come in.
- The red 10 L plastic fuel can `jerrycan` is now `plastic_fuel_can`, titled "Plastic fuel can", so it is no longer
  mistaken for the pressed-steel `jerry_can`.

### Upgrading from 0.12.0

- Draw a packed content as its holder with the label repainted in the content's label finish, and a loose one as
  its form's heap.
- Map stored ids through the release's `renames.json`, which carries `jerrycan` to `plastic_fuel_can`.

### Added

- A one-handed knightly sword, `arming_sword`, joins the melee weapons. Its grip point seats the one-hand wield, and its anchors are `strike`, the point a thrust lands with, and `edge`, a point on the cutting edge a swing lands with.
- Add optional versioned building metadata for all 22 medieval timber and stone modules: qualified shared-node joins, floor levels, nominal rectangular/arched openings, roof/vault supports and repeats, exact stair risers, parapet runs and fitted static attachments. The manifest discovers canonical sidecars and kit definitions shared by voxel and smooth copies. Strict producer schemas and forward-tolerant readers keep unsupported assembly semantics separate from ordinary rendering; production/cache and rotated-composition tests protect propagation and placement. Geometry is unchanged; no navigation, collision policy or interaction is implied.
- The doll holds long guns: a new motions entry, `doll_guns` (`skelly.body/motions/doll.guns.json`, on the same rig as
  `doll_melee`), with `<gun>_stance_idle` (low ready) and `<gun>_stance_guard` (shouldered) for `rifle_assault`,
  `rifle_pipe` and `shotgun_pump`. Each clip's `held` seats that gun in the right hand by its `grip.at`, as the melee
  clips do, and the left hand lies on that gun's fore-end, so play each gun's own clips rather than another's.
- The doll walks: `skelly.body/motions/doll.locomotion.json` (the manifest's `doll_locomotion` motions, on the doll's
  rig) holds a stand, an idle, sneak, walk, run and crouch-walk loops with their `strideMetres`, and crouch, prone,
  downed and dead poses. The rig's root (`pelvis`) now pitches ±90° so a figure can lie down.
- `skelly.audio.impact` has a glass vial landing on concrete, `glass_vial_on_concrete`, with four takes, for a game that drops glass.
- A stocked gun's sidecar gains `anchors.butt`: the middle of the stock's rear face, where it meets the shoulder.
- A gun model's root `extras.gungen` now names its `platform` (`id` and frame `sizeClass`), and every port node names a `sizeClass` and a `swap` path (`slot`, or a `job` of kind `tool` or `bench`) in its `extras.port`. A part fits another gun's site when both guns are of one platform and the mount type, gender, size class and standard agree; geometry and sidecars are unchanged.
- A `katana` in the melee pack: a curved two-handed Japanese longsword, gripped by the rear hand near the kashira so a
  two-handed wield seats both hands on the tsuka.
- Added twelve modular medieval ashlar pieces to `skelly.structures`, with smooth counterparts: pier, wall, slit window, arched doorway, flagstone floor, stair flight, landing plinth, battlement, four-metre arch, barrel vault, vault end panel and buttress. They share the timber kit's bay/storey grid, with documented thicker stone joins, source examples of a vaulted passage and stair-accessed wall-walk, and exported-geometry regression checks.
- `skelly.structures` gains ten medieval timber-and-plaster building modules, including open door/window walls, a separate plank door, floor bays, gables and tiled roofs, with smooth copies. A shared 2 m grid and source cottage example document how the pieces fit together.
- Add a seventeen-piece temperate woodland starter kit to `skelly.nature` and its smooth counterpart: spreading and upright oaks, birch, pine, two saplings, a broken snag, cut and hollow stumps, fallen log, two shrubs, fern, grass and three large boulders. Include source-only grove and same-scale lineup compositions, authored ground-origin documentation and voxel/smooth export regression checks. Existing small nature props keep their ids and geometry.
- Builders on one host can share one export cache, so a fresh worktree reuses the models others built instead of
  generating the whole catalogue: `SKELLY_EXPORT_CACHE` names the folder, and a setgid, group-writable folder keeps
  every entry some build used in the last week.
- Worktrees and users on one host can share one Jsonnet twin store, so a fresh worktree takes the twins another already
  compiled rather than compiling the catalogue again. `JSONNET_TWIN_STORE` names the folder, and a setgid,
  group-writable folder keeps every entry some checkout still uses, as a shared export cache does.
- The showcase's model page has a Smooth switch that draws a model as its smooth copy instead of its voxels, keeping the
  camera where it is, and says when a model has no copy, as a mob or a severed part has none. The switch is kept in the
  page's link as `smooth=1`. `models.json` names each model's copy as `smooth: { file, bytes }`.
- A thing's `model.json` now carries its stowage ports as `stowage`: a locker part's `slots`, each with its `id` (the port id a load-out names), `accepts`, `envelope` and `frame`, and a stowable item's `seats`, each with its `standard` and `frame`, in the model frame and metres, as the GLB's stowage port nodes give them. The field is left out of a model without stowage ports, and the GLBs and every other field are unchanged.
- A sloped compound prism can set `terrace: n` to draw its voxel copy as level steps n voxel layers tall instead of a
  slope that shifts a fraction of a voxel on every layer. The smooth copy is unchanged, and no shipped model uses it yet.
- The boss walker `mech_walker_mob_1` limps and flinches. Each foot is now a cut point (its body's `severableParts`
  lists `foot.L` and `foot.R` under the leg regions), so a game hides a lost foot as it hides any cut part, and plays
  `limping.walk.left` or `limping.walk.right`, by the side that lost it: a walk loop with its `strideMetres` in which the
  stump bears on the ground where the heel stood. `standing.flinch` is a quick tilt back with its `peakAtSimSeconds`;
  play it only on a hit by one of the rounds its `heavyRounds` names (today `round_50_h_bmg`, `round_40x365r` and
  `round_120x570`, the heavy machine gun and anti-materiel round and heavier).

### Changed

- A warm build, the showcase build and `tools/check-sources.mjs` reuse what an earlier run measured of the vehicles'
  overlaps, the doll's grips and the garments' cover, so a run after a small edit no longer redoes them. What the checks
  find and what the build writes are unchanged.
- The vehicle swing check takes a fraction of the time it did, most of all for vehicles with many moving parts, and
  `tools/check-sources.mjs` reuses the sweeps the build keeps in the export cache (`--cache`, `--no-cache`) instead of
  sweeping every vehicle on each run. What the check finds is unchanged.
- The vocabulary, `models/taxonomy.json`, now holds the meanings of the showcase's Keyword and Form filters under
  `dimensions`, and `models.json` carries them in its `taxonomy`.
- Grow the woodland's trees and shrubs from species instead of drawing them piece by piece. `woodland_oak_spreading`, `woodland_oak_upright`, `woodland_birch`, `woodland_hazel` and `woodland_shrub_low` keep their ids with grown shapes and new sizes; `woodland_scots_pine` and `woodland_spruce` are added beside the drawn `woodland_pine`, which stays. The woodland grows them sparse (density 0.2, a content knob) and voxelizes them at the standard 0.5 m grain, so a tree's voxel file stays within about 1.1k triangles; the spreading oak is now an open crown 5.5 m across. Grown wood carries the `bark` (or `bark-birch`) material id and every leaf its foliage id, so a shader can tell them apart: until skelly draws bark and see-through foliage ([roobie/skelly#1903](https://github.com/roobie/skelly/issues/1903), and the shader pipeline coming to skelly-assets), the wood is plain and the leaves solid.
- The build refuses a part with a `hinge_a` or `hinge_b` anchor, so no model carries one: a part that opens moves only
  by its `motion`, and a part without one does not open.
- The press-check pose frames start and end at unsighted fire, with the bore level, instead of at low ready, and the
  charging handle and bolt carrier draw back a short pull, just far enough to show brass, instead of the full stroke.
- Clip sampling slerps rotations with its own quaternion code, so the pose page, the showcase viewer and the Node reader
  share one interpolation and the clip decode path no longer reaches three.js.
- The 40 mm and 120 mm rounds (`round_40x365r`, `round_120x570` and their cases) look like shells: a nose ogive with a
  fuze flat, a copper driving band on a new `band` material slot, and a primer sized to the case head, its cup inside
  an anvil ring. Small-arms primers take their trade size, and the 12-gauge shell gains a primer, for 80 triangles.
- The tools that read a model's sidecar from a built tree find it through one shared path helper instead of each spelling the path out.
- A definition that names its own `voxelGrain` now keeps the rest of its recipe class, so a class that gives thin parts
  the detail grain still does. No model changes: no row that names its own grain is in such a class. The rows that name
  their own grain on the vehicle class (the bus doors, the sleek security walker, the wheeled APC and the 120 mm tank
  gun) no longer carry a detail grain in their recipe, as the class has none; none has a part tagged for it.

### Fixed

- The APC turret now has continuously sloping armour plates in its smooth copy instead of seven broad staircase bands. Its roof sits between the walls without overlapping them, and the gun mask has a closed cheek where it meets the shell. The voxel copy steps the slopes in even terraces two voxel layers tall instead of a ragged layer-by-layer stair; fittings, gun ports, hatch motion, mass and placements are preserved.
  Its collision boxes change on purpose: each sloped plate is stacked in short courses so the boxes follow the slope, and the core's 109 boxes become 122, covering 15.1% of the open interior rather than 15.8% (the fused turret: 142 become 155, 21.5% becomes 20.8%).
- Corrected construction-mismatched titles, dominant-material filters and optional tags on 15 catalogue models, including the steel jerry can, plastic fuel can, cigarette pack, leather pouches and lid-on ember carrier. Model IDs, geometry and finishes are unchanged, except that `jerrycan` is renamed to `plastic_fuel_can`.
- The city car and electric city car now have continuously sloping glass and pillars in their smooth copies, rather than broad staircase bands, with glazing trimmed clear of the pillars and panel edges to avoid z-fighting. Their voxel copies are sampled from the same continuous solids. The cabin glass and pillars now sit one voxel further out at the waist: the old bands started already pulled in by a step there, and the continuous lean starts from the waist line itself. At the waist row the door glass moves from z 0.656–0.719 to 0.687–0.750.
- The showcase can open direct links to kit assemblies, such as `apc_turret_assembly`, so a turret can be reviewed with its separately exported fine-grain gun instead of the coarse fused model. These layouts do not duplicate entries in the catalogue grid or offer a nonexistent single-file download.
- The heavy and power leg guards no longer sink into the doll's hanging hand: their cuisses are trimmed on the outer
  side, and the power cuisse's outer piston runs only below the fingertips.

## 0.12.0 - 2026-11-16

### Added

- `tools/actorCompose.mjs` composes an actor's head yaw, `applyHeadYaw`, and its walk's cross-fade into the idle at low speed, `walkToIdle`, as a game plays them.

## 0.11.0 - 2026-11-16

### Added

- The skid-steer loader's open tail door shows an engine room: the engine cover is a shell, the engine and radiator are
  fitted as assemblies, and an oil cooler on the radiator, a hydraulic tank with its filter, coolant and hydraulic hoses
  and the battery stand where a mechanic reaches them through the door.
- Every built model except mobs and severed parts has a smooth copy, its authored shapes rather than voxels, in a `<pack>.smooth` pack named by the entry's `smooth: { pack, path }`; load that pack beside the model's to draw it smooth.
  The copy has the same part nodes, pieces and skin, and uses the entry's sidecar unchanged, so mass, anchors and collision are the voxel model's and sit within half its voxel grain of the smooth surface.

### Changed

- The build fails when the doll pokes through a fitted garment at rest, for every fitted garment; a poke a garment is
  allowed is listed, with its depth and why, in `models/rest-pokes.libsonnet`.
- The mob build refuses a row whose genome records a param outside that row's range, so every shipped genome is a draw
  the row's ranges allow.

## 0.10.0 - 2026-11-16

### Breaking

- The classic small car's doors and boot lid, the army 4x4's side rails and the school bus's rear exit now export a hinge
  motion on drawn round pins in place of their hinge anchors, so the showcase's Open view swings them and a game plays
  the swing the build proved clear. The army 4x4's side rails hang just outside the tub's side and swing out. The small car's boot lid is shorter, behind a
  fixed deck under the rear screen, and its door mirrors sit a little further aft and ride the doors.
- The tractor's and combine harvester's cab doors and the skid-steer loader's tail door now export a hinge motion on
  drawn pins in place of their hinge anchors, so the showcase's Open view swings them and a game plays the same swing
  the build proved clear. The tractor door's lower edge follows the rear fender, with a fixed skirt on the cab beneath
  it; the skid-steer's tail lamps ride its tail door. The skid-steer's front door and the small tractor's footboard stay
  shut and no longer carry hinge anchors.
- The doors of the military trucks, the military ambulance, the light tactical vehicle, the cab-over 4x4 and the SWAT
  truck's rear doors now export a hinge motion in place of their hinge anchors, so the showcase's Open view swings them
  and a game plays the swing the build proved clear. Each door turns on round pins at the outer end of its hinge leaves.
  The military trucks' A-posts reach back to the door, whose window frame no longer wraps forward past its hinge. The
  cab-over 4x4's tail lamps are narrower and sit further outboard, clear of the rear door, and its spare wheel rides the
  rear door.
- Severed parts are baked from the mobs: `skelly.body` holds, per cut point of each zombie type, its whole part and one part for each set of cut points below it a cut there may find already gone, so an arm cut after its hand weighs only what is left. Each is listed with `kind: severed-part` and a `cut` naming the type, the bone and those gone cut points, and its `severed/index.json` holds every cut point's parts by type and bone. The drawn `shambler_*` parts are gone.
- The skid-steer loader's front door now exports a hinge motion: it turns on drawn pins at its left front edge and
  swings forward a right angle over the lowered bucket, which the build proves clear. It hangs above a toe board on the
  cage, the lift arms' cross brace sits behind the cab, and the tilt rams run down the front of each arm to the bucket,
  all out of the door's sweep.
- The trailers' doors, ramps and tailgates now export a hinge motion on drawn round pins in place of their hinge anchors,
  so the showcase's Open view swings them and a game plays the swing the build proved clear; the ramps lower onto the
  ground, with their battens on the face the animals walk up.

### Upgrading from 0.9.0

- Open `classic_small_car_door`, `classic_small_car_boot_lid`, `army_jeep_side_rail` and `school_bus_rear_door` by
  playing their `motion`, not by swinging them on `hinge_a` and `hinge_b`.
- Have the classic small car's `door_mirror` ride `door` and place it where the placements export puts it.
- Open `tractor_cab_door`, `combine_harvester_cab_door` and `skid_steer_tail_door` by playing their `motion`, not by
  swinging them on `hinge_a` and `hinge_b`.
- Treat `skid_steer_door` and `small_tractor_footboard` as fixed parts.
- Have the skid-steer's tail lamps ride `tail_door`, as its placements do.
- Open `military_truck_door`, `military_ambulance_rear_door`, `light_tactical_vehicle_front_door`,
  `light_tactical_vehicle_rear_door`, `cab_over_field_car_cab_door`, `cab_over_field_car_side_door`,
  `cab_over_field_car_rear_door` and `swat_truck_rear_door` by playing their `motion`, not by swinging them on
  `hinge_a` and `hinge_b`.
- Have the cab-over 4x4's `spare_wheel` ride `rear_door` and place its tail lamps where the placements export puts
  them.
- Take the item a cut leaves from `severed/index.json`, by the actor's type, the bone it severs and the top-most cut points below it already severed, instead of by hit region.
- Drop `shambler_torso`, which has no successor; apply `renames.json` for the drawn arms and legs.
- Open `skid_steer_door` by playing its `motion`; it is no longer a fixed part.
- Open `horse_box_door`, `horse_box_ramp`, `horse_box_top_door`, `livestock_trailer_ramp`, `caravan_door`,
  `semi_trailer_rear_door`, `utility_trailer_tailgate` and `checkpoint_barrier_trailer_tailgate` by playing their
  `motion`, not by swinging them on `hinge_a` and `hinge_b`.

### Added

- A part of a compound model can declare the catalogue item it is, as `item` on the part in the model source, and the
  showcase links it to that item's page. `mannequin_decoy` declares its `doll` part is `talking_doll`. The build refuses
  a declared item no model has.
- A worn piece's and a slot-placed wearable's manifest entry names the doll part it sits on, `wornOn`, the part a bone of `skelly.body`'s doll rig binds, with `side` for a wearable on one copy of a limb's part, named as the rig's `bind.side`, `both` for one across both copies and `anchor` for one seated by an anchor, such as a hat at the brow; a piece worn over a jacket (`*_worn_jacket`) names its `*_worn` twin's part. You can stop restating which part each worn segment or body slot means. `baseball_cap` loses its `fit: worn` tag: it is a loose head item, seated at the brow like other hats.
- Two rat mobs in `skelly.bestiary`, `mutant_rat` and `rat_brute`: rigged actors that idle, scurry and bite, and
  flinch when hit and fall dead onto their left or right side (`death.left`, `death.right`).

### Changed

- Cartridge models are flat-sided prisms, as optic bodies are, so every drawn level of detail and the collision hull agree
  on the side count. The flats sit at the cartridge's diameter, so a round or case is a little wider across its corners
  than before, and a dropped case comes to rest on a flat instead of rolling.
- Folding bus doors' hinge pins are drawn as fine as their panels, so they no longer stand out of the door and pillar as
  knobs the size of a vehicle voxel.
- `helmet_trooper`, `helmet_heavy` and `helmet_power` lose their block shells: each shell slopes in to a chamfered crown,
  its skirt flares out over the nape and its brow is a shaped peak; their `brow` anchors still meet the hairline.
- Boots and the armour sets now declare `covers`: combat boots, rubber boots and the trooper's boots hide the doll's new `sole` region (the foot is cut into `ankle` and `sole`), the heavy and power boots and the plate sabatons the whole `foot`, the armour gloves the `palm`, the armour legguards the `shin`, and the armour bodies the `trunk`, so a consumer can drop its own list of what boots hide.
  The trooper armour body now covers `trunk` rather than `torso`, since its pauldrons leave the shoulders open underneath; a consumer hiding by the declaration keeps drawing the trooper's shoulders.

### Fixed

- Truck front axles no longer pass through the engine's sump: the heavy and medium steered axles are drop-centre I-beams
  whose middle runs under the sump, with goosenecks up to the spring seats and king pins, which keep their height.
- Nineteen models no longer have loose or paper-thin parts: the chest pouches' harness lies round the pouch, the circular
  saw's battery and front knob join the body, the butcher rack's hooks and chain touch it, and thin straps, lips, trims and
  wires on tools, a whistle, earrings, collars, dresses, the four sheet metal and scrap plate suits and the riot leg guards
  are at least a voxel thick.
- Engine parts no longer pass through truck frames: the heavy I6's intake clears the rails, military trucks' crossmembers
  clear the engine and gearbox and their battery tray stands between two of them, and the abandoned army truck's and
  overturned delivery van's engine bays fit their frames.
- Car shells have open rear wheel arches and a hollow transmission tunnel round the gearbox; the classic small car, convertible and hearse no longer run parts through each other; van noses, mirrors, bus bumpers and bus mirrors sit on their panels instead of in them, and the van and bus wrecks' damage is drawn as damage.
  
  The city, articulated, double-decker, open-top tour and shuttle buses carry their battery in a skirt locker behind the front wheel on the driver's side, behind a hinged flap with a part of its own (`city_bus_battery_flap` and the like), instead of inside the dash.

## 0.9.0 - 2026-11-16

### Added

- Every mob ships `actors/<id>.genome.json` beside its body, named by its manifest entry's `genome`: every value the generator drew for it. Compare two releases' genomes to tell a re-rolled mob from one rebuilt from the same draws.
- Every model in the `skelly.armour` and `skelly.bolt-guns` packs now ships its `things/<id>.model.json` sidecar and each
  pack a `things/index.json`, as the other thing packs do. `helmet_trooper`, `helmet_heavy`, `helmet_power` and
  `helmet_plate_armet` carry a `brow` anchor, the point that meets the hairline when the visor or slit is over the eyes.

### Changed

- Small catalogue items (keys, food, pill bottles and the like) draw at the 2 mm grain, so their shapes read; beans and soup draw a spilled serving rather than a thin disc. Pill bottles and opened tins weigh what they draw, and every non-vehicle catalogue row has facet tags.
- `tower_shield` and `kite_shield` are shields rather than recut oven doors: a curved oak tower shield with an iron rim,
  bands and boss, 11 kg, and a hide-faced kite shield bound in rawhide with a small boss, 2.9 kg. Both lie face up with
  their top toward -z.

### Fixed

- Cars' struts stand inboard of the tyres and end under the bonnet, SUVs lose struts that doubled their beam front axle, exhausts hang under the floor pan and the saloon, coupe, estate and police car fuel tanks sit level under the rear bench.

## 0.8.0 - 2026-11-16

### Breaking

- The animal control van's cage hatches open: each is a part of its own, hung on drawn round pins at its leading edge as
  the cab doors are, so the wind shuts one left unlatched, and its vent grille and latch swing with it. An open hatch
  shows its cage's barred gate, which now faces the hatch. Its side door is hung rather than sliding, because an open
  hatch stands in the sliding door's path. Every van's hung side door, the food truck's and the ice cream van's too, now
  stands its leading edge off the frame, so it no longer rubs the wall ahead as it swings.
- The armoured vehicles' ramps, doors and hatches now export a hinge motion on drawn round pins in place of their hinge
  anchors, so the showcase's Open view swings them and a game plays the swing the build proved clear; the ramps lower
  until their lips rest on the ground. The APC hatch and the turret hatches, which had no hinge before, open too. The
  CV9040's and the main battle tank's driver's hatches are rows of their own that swing aside level, as a tank's does,
  since the gun and the turret's front leave a raised lid no room, their lids a little thinner than the turret ring is
  high so the turret clears them, and their hinge pins stand in the post behind the periscopes. The APC's tow hitch sits
  lower, under the sill, so the lowered ramp clears it. The frames facing a door's free edge stand a few millimetres off
  it, so the door's inner corner clears them as it starts to swing: the half-track's bay sides at the cab doors and its
  rear jamb, the CV9040's rear post and sponson end, and the sci-fi APC's rear lintel, tail bevel and side jamb. The
  sci-fi APC's side doorway is 1 cm longer.
- The airport crash tender drives its front axle, `drive_axle_wide` in place of `steered_axle_wide`, through new parts
  `airport_crash_tender_transfer_case`, `airport_crash_tender_front_shaft` and `airport_crash_tender_rear_shaft`. It rides
  higher on lugged tyres, its engine's manifolds sit between its frame rails, and its engine is fitted as an assembly
  whose air box hangs under the near rail at its own `low_air_box` site.
- Every bus door leaf now folds in two: a jamb panel that turns out of the doorway and a free panel that rides it,
  each exporting a hinge motion in place of the leaf's hinge anchors. A panel's origin lies on its hinge pins, not at its
  centre, it is drawn on a finer grain than its vehicle, and its leaf stops clear of the other leaf of its doorway at
  every step of the fold. The prison bus's door bars ride the panels.
- The helicopters' hinged doors now export a hinge motion on drawn round pins in place of their hinge anchors, so the
  showcase's Open view swings them and a game plays the same swing the build proved clear. A side door's free edge rakes
  toward its hinge as the wall curves in, so that edge is cut to swing off the post it shuts against, and the post draws a lip that closes on it.
  The heavy cargo helicopter's crew door hangs just ahead of the cockpit bulkhead; its rear ramp is
  narrower, so it swings inside the tail, and is drawn raised shut, lowering onto the ground as it opens; and its load
  floor stops short of the ramp's knuckle. The air ambulance's clamshell doors stand just aft of the cabin's rear end.
  Seats give the doors room: the backs of `helicopter_seat` and the police helicopter's rear bench are narrower, and the
  news helicopter's front seats sit further inboard.
- The airport crash tender's and rescue truck's locker kit, and the rescue truck's rear compartment kit, are catalogue
  items in stowage slots, as on the fire engine; new fire, rescue and generic items fill them, and the chainsaw,
  cut-off saw and pike pole can be stowed. Only kit that only fire and rescue crews carry has the `firefighting` keyword.
- Roller shutters open onto stowed kit: each fire engine, rescue truck and airport crash tender locker holds its own
  stowage part, the rescue truck's rear shutter opens onto shelved kit, the cube van carries removal kit on its walls
  and the step van parcel shelves. The fire engine's lockers are deeper, and its body's rear wall is a part of its own.
- The bulldozer's and excavator's cab doors, the technical's doors and the utility 4x4's front and rear doors now export
  a hinge motion on drawn pins in place of their hinge anchors, so the showcase's Open view swings them and a game plays
  the same swing the build proved clear. Each door's free edge, the one away from its pins, stands off the body by the gap
  its swing needs, closed by a jamb on the body. The excavator's door now closes above the cab floor rather than over its
  edge. The technical's quarter light straddles its door's pin line, so the part ahead of the pins would swing into the
  windscreen; it is fixed glass on its windows. The utility 4x4's front doors hang on leaves out to the wing's face. The
  machine steps and the quad bike's footboard stay put and no longer carry hinge anchors.
- Vehicle roller shutters open by rolling up into their heads: the cube and step van rear doors, the rescue truck's
  rear shutter, and each fire engine and airport crash tender locker shutter, now a part of its own.
- The boss mob is exported as `mech_walker_mob_1` in the new pack `skelly.bestiary.mech`, with `standing.idle`, `standing.walk` (its stomp) and `standing.attack` (its twin-pod fire), and no far-LOD or limping sets. The security walker vehicle's id changes from `security_walker` to `mech_walker_vehicle_1`.
- Boots and shoes stand the wearer on their soles: each worn foot piece's sole lies under the bare foot instead of round
  it, so the piece reaches a sole's depth below the bare sole, and the model declares that depth as `soleLift`, in
  metres, in its model entry and the manifest. The fitted boots' uppers keep their fit, so their ground models stand a
  sole taller. The wheeled skates and heel-wheel sneakers declare the lift of their wheels and soles too.
- A fire engine's locker kit is catalogue items in stowage slots, so a game can loot it or stow more: a placements
  site's new `stowed` names the item in each slot of its part, and its new `behind` names the closure that hides it.
- The opening parts of the cars built from the shared car body now swing clear: their bonnets, tailgates and boot lids
  hinge on their top edges, boot lids are narrower to fit inside their opening, the front door glass ends short of the
  B-pillar, and parts on a door, lid or tailgate ride it: the SUV and classic 4x4 spare wheel, the hybrid badges, the
  sports car spoiler, the SUV and electric crossover rear arch flares, now split at the door, and the limousine, luxury
  saloon and taxi trims, now one model per door.
- The pickups', trucks' and hearse's tailgates and the light truck's dropsides now export a hinge motion on drawn round
  pins in place of their hinge anchors, so the showcase's Open view swings them and a game plays the swing the build
  proved clear; the bed gates drop level with the deck, and the technical's tail lamps ride its tailgate.
- The cab doors of the vans built on the shared van body now export a hinge motion in place of their hinge anchors, as
  the car doors do, so the showcase's Open view swings them and a game plays the same swing the build proved clear of the
  wing. The security van's quarter-light plate is a part of its own, `security_van_quarter_plate`, since it stays shut
  when the door opens; the riot and security vans' door grilles, door markings and cab plates ride the door.
- The vans' rear doors and hinged side doors, and the trucks' cab doors, crew doors and box rear doors, export a hinge
  motion on drawn round pins in place of their hinge anchors, and the vans' bonnets open, so the showcase's Open view
  swings them as a game will. None touches the body as it opens: each edge stands a swing gap off the sill and roof it
  slides across, and each trailing edge stands off the post behind it by a tail gap wide enough for its inner corner to
  circle the pins clear. A lip inside the post behind each hinged cab door and van side door keeps that
  gap from showing through the body. The rear doors open square to the body, and kit on an opening part rides it.

### Upgrading from 0.7.0

- Place `animal_control_van_hatch` at each `hatch<n>_near` and `hatch<n>_far` site in place of
  `animal_control_van_hatches`, and open it by playing its `motion`. `renames.json` maps the retired id to it.
- Open `animal_control_van_side_door` by playing its hinge `motion`, which no longer slides.
- Open `apc_ramp`, `apc_hatch`, `apc_scifi_wheeled_ramp`, `apc_scifi_wheeled_side_door`, `cv9040_rear_door`,
  `half_track_windscreen_armour`, `half_track_cab_door` and `half_track_rear_door` by playing their `motion`, not by
  swinging them on `hinge_a` and `hinge_b`.
- Open `turret_hatch`, `ifv_turret_hatch`, `mbt_turret_hatch`, `cv9040_driver_hatch` and `mbt_driver_hatch` by
  playing their `motion`.
- Fit `cv9040_driver_hatch` and `mbt_driver_hatch` at those vehicles' `driver_hatch` sites in place of `apc_hatch`,
  as the vehicles' placements do.
- Apply `renames.json`; `steered_axle_wide` maps to `drive_axle_wide`.
- In place of each `<bus>_door`, `<bus>_door_fwd` and `<bus>_door_aft`, place its `_jamb` and `_free` panels, the free
  panel riding the jamb panel, as the vehicles' placements do; `models/renames.json` maps each old id to its jamb panel.
- Place `prison_bus_door_bars` once on each prison bus door panel, riding it.
- Open each of these by playing its `motion`, not by swinging it on `hinge_a` and `hinge_b`: `light_helicopter_door`,
  `air_ambulance_front_door`, `air_ambulance_clamshell_door`, `heavy_cargo_helicopter_crew_door`,
  `heavy_cargo_helicopter_ramp`, `military_transport_helicopter_cockpit_door`, and the front and rear doors of the
  news and police helicopters.
- Expect `heavy_cargo_helicopter_ramp` shut at rest; play its motion to lower it.
- Load `skelly.melee` with `skelly.ground-vehicles`, which now depends on it for the crash tender's pike pole.
- For each crash tender and rescue truck site with `stowed`, place each named item in its slot as for the fire engine;
  their stowage parts no longer draw the kit.
- Place `fire_engine_rear_wall` wherever you place `fire_engine_body` on a fire engine, but not on a rescue truck,
  whose rear shutter opens where it stood.
- Place the new stowage parts as the vehicles' placements do: `<vehicle>_locker_stowage_<locker>` on both sides of
  the fire engine, rescue truck and crash tender, and `step_van_parcel_shelves` on both sides of the step van; place
  `rescue_truck_rear_stowage` and `cube_van_removal_stowage` once each.
- Open `bulldozer_cab_door`, `excavator_cab_door`, `technical_door`, `utility_4x4_front_door` and
  `utility_4x4_rear_door` by playing their `motion`, not by swinging them on `hinge_a` and `hinge_b`.
- Treat `beach_buggy_step`, `forklift_step`, `golf_cart_step`, `quad_bike_footboard`, `road_roller_step` and
  `trencher_step` as fixed parts.
- Have the technical's mirrors ride `door`, as its placements do.
- Draw the technical's quarter light from `technical_windows`, not `technical_door`.
- Open `cube_van_rear_door` and `step_van_rear_door` by playing their `motion`, not by swinging them on `hinge_a` and
  `hinge_b`, which they no longer carry. Hide whatever a stowing slide carries past its `stow` offset.
- Place `fire_engine_locker_shutter_<fore|mid|wheel|aft>` on both sides in place of `fire_engine_lockers`, and
  `airport_crash_tender_locker_shutter_<fore|mid|wheel_fore|wheel_aft|aft>` in place of
  `airport_crash_tender_lockers`, as the vehicles' placements do. `renames.json` maps each retired id to its fore
  shutter, so a saved reference still resolves to one of its parts.
- Place `rescue_truck_rear_shutter_frame` wherever you place `rescue_truck_rear_shutter`.
- Place `mech_walker_vehicle_1` wherever you placed the vehicle `security_walker`, and update any reference to it, such as an item-materials entry. Its parts keep their ids.
- Name the mob `mech_walker_mob_1`.
- Stand a figure higher by the largest `soleLift` among the models it wears, and raise its eyes with it; a barefoot
  figure, or one wearing nothing that declares a lift, stands as before.
- Load the packs `skelly.ground-vehicles` now depends on with it.
- For each fire engine site with `stowed`, place each named item in its slot, its seat mated to the slot as ports
  mate, and never mirror an item on a mirrored site; see `docs/decisions/0017-stowage-slots.md`.
- Read `behind` on a site, or ignore it to draw stowed kit whatever the shutter.
- Place the new rider models where the placements export puts them: `suv_rear_door_flare`,
  `electric_crossover_rear_door_cladding`, `limousine_rear_door_brightwork`, `luxury_saloon_rear_door_brightwork`
  and `taxi_rear_door_band`, and give the rear door models the same materials as their front door ones.
- Open `crew_pickup_bed_tailgate`, `light_4x4_truck_tailgate`, `light_4x4_truck_dropside`,
  `military_cargo_truck_tailgate`, `technical_tailgate` and `hearse_tailgate` by playing their `motion`, not by swinging
  them on `hinge_a` and `hinge_b`.
- The technical's panel below its tailgate now belongs to `technical_bed`, so the gate is shorter and lighter.
- The hearse's tailgate lifts on pins under a brow on `hearse_coach`, behind the shell roof, and carries the arms that
  reach back to them.
- Open each `<van>_front_door` by playing its `motion`, not by swinging it on `hinge_a` and `hinge_b`.
- Place `security_van_quarter_plate` once on each side, beside `security_van_cab_plate`, and have the door grilles,
  door markings and cab plates ride `front_door`, as the vehicles' placements do.
- Open each of these by playing its `motion`, not by swinging it on `hinge_a` and `hinge_b`: `<van>_rear_door`,
  `food_truck_side_door`, `ice_cream_van_side_door`, `<truck>_door`, `<truck>_crew_door` and `box_truck_rear_door`.
- Open `panel_van_bonnet` and `step_van_bonnet` by playing their `motion`.
- Have `animal_control_van_rear_hatches`, `ambulance_rear_markings`, `prisoner_van_rear_bars`, `riot_van_rear_grille`,
  `riot_van_rear_markings` and `security_van_rear_door_bars` ride `rear_door`, and `swat_truck_door_guard` ride `door`,
  as the vehicles' placements do.
- `fire_engine_cab_stripe` and `airport_crash_tender_cab_stripe` hold only the stripe between and ahead of the doors;
  place `<truck>_door_stripe` riding `door` and `<truck>_crew_door_stripe` riding `crew_door` for the rest, as the
  vehicles' placements do.

### Added

- The bulldozer's blade has a tilt cylinder, `bulldozer_tilt_cylinder`, on its near push arm and a pitch brace,
  `bulldozer_tilt_brace`, on its far one. It now carries its own engine, `engine_i6_off_highway_diesel`, in place of
  `engine_i6_heavy_diesel`, fitted as a core with salvageable plant accessories (`alternator_plant`,
  `starter_motor_plant`, `air_box_plant`, `fuel_pump_plant`, `drive_belt_plant`), and its truck radiator is fitted with
  its fan and hoses.
- The doll wields melee: unarmed, one-hand and two-hand stances and strikes, baked as clips in
  `skelly.body/motions/doll.melee.json` with the rig their frames turn, which the manifest's new `motions` lists. Each
  strike names its phases and the moment it hits, and a weapon class's clips name where the weapon sits in the hand.
- Impact sounds: `skelly.audio.impact` carries a 9 mm brass case landing on concrete, metal, wood and dirt, each as
  a few Ogg Vorbis takes with its synth row as data. The manifest's new `sounds` lists each with the object and
  surface it is the sound of, so a game picks the takes by the surface an object lands on.
- A short military transport helicopter, `short_military_transport_helicopter`, in the aircraft pack: no cockpit doors, so
  the crew board through the cabin, and a 1.7 m shorter cabin and hull on a longer tail boom.
- The showcase's model page has an Open view for every vehicle with parts that move. It puts each door, lid and shutter
  at its open stop, riders following their carriers, and hides what a stowing slide has taken in, as the swing check
  does. The view is kept in the page's link.
- A part's motion can stow: a slide stage may carry `stow`, an offset along its direction past which what the part
  shows is hidden, so a shutter can rise into its head. A placement site may name the site it `rides`, the carrier
  that poses it before its own motion.
- The build checks that every vehicle part that opens swings clear of the other parts and the ground, and each moving
  site's placements export gains `swing`, how much of its way it opens before it first touches something and what that is.
  A roller shutter is checked only where it shows, not where it rolls into its head.
- The vehicle authoring tool has a Vehicles view that shows each moving part's swing verdict from the build's check, and a
  Solve button that proposes a hinge-line move or a shorter stop for a part that swings into something. It needs the tool's
  dev server and writes nothing.

### Changed

- `rifle_anti_materiel` now ships with iron sights: a fixed post on its barrel shroud and a removable one-piece peep
  rear sight, attachment `rail-peep-rear-sight`, on its receiver rail. A scope fits that rail once the rear sight
  comes off.
- The armoured vehicles' roof hatches have round lids over round holes, so an open hatch shows a way into the hull or
  turret, and the hull roof is open inside the turret ring.
- Every folding bus door hides the gap its leaves leave at rest behind a black rubber edge strip on one free panel,
  lapping the other leaf of a pair or the pillar of a single leaf, and the strip folds clear with the door.
- The vehicle gallery, the gun viewer lists and the press check clip order their names by character code, so they no longer vary with the host locale. A new test refuses locale ordering in the tools and site.
- The tracked infantry fighting vehicle's rear roof has one wide rectangular troop hatch, `cv9040_troop_hatch` at site
  `troop_hatch`, over a matching hole, in place of the pair of round APC hatches at `troop_hatch_near` and `troop_hatch_far`.
- Every petrol car now fits its four, V6 or V8 as a core with salvageable light accessories (`alternator_light`,
  `starter_motor_light`, `air_box_light`, `fuel_pump_light`, `drive_belt_light`) in place of the bare fused engine. The
  V6 and V8 are drawn as vees, with the air box standing in the valley between the banks. The armed pickup carries a new
  light truck's four, `engine_i4_petrol_medium`, with medium accessories, in place of `engine_i4_petrol`. The fused
  `engine_v6_petrol` and `engine_v8_petrol` models look different too: the engine kit draws them, with the light
  accessories and the kit's finishes. `air_box_light` is smaller and lighter and stands lower beside the block, so it
  fits under a narrow bonnet; every fused light engine that draws it changes with it. The sports car's floor behind its
  seats is open over its engine and gearbox, which now stand lower in that bay.
- The military transport helicopter's doors open as they do on medium utility helicopters: each cabin door slides aft
  along its sill rail, clear of the engines above it, and leaves the cockpit door free to swing out on pins at its front
  edge. The cabin runs on at full section behind the cabin door for the door to slide its whole length clear of the
  doorway, so the fuselage and its tail are 1.7 m longer.
- Every separate iron sight part keeps a smooth mesh in the voxel model, as cartridges already did, so posts, notches
  and holes read cleanly at the eye. That covers the loose parts `front_sight_ak`, `front_sight_ar`,
  `front_sight_sporter`, `rear_sight_sporter`, `front_bead` and `rear_sight_ak`, the attachments `rail_front_sight`,
  `rail_rear_sight` and `rail_peep_rear_sight`, and the same sights fitted to a gun. Each sits slightly into the part it
  mounts on, a loose attachment too once fitted, and the attachments now take the gun grain. Sights built into another
  part, such as a pistol slide or a revolver frame, stay voxelized. The eyes and directions of guns sighted by a
  separate sight part move to the authored sight line; built-in sights keep theirs.
  
  `rail_rear_sight` is now one solid frame round its square hole, so the smooth mesh shows no joins at its corners. The
  AK rear notch is wider, so light shows either side of the front post however far the eye sits behind it.
- Van sliding side doors, the air ambulance's sliding doors and the military transport helicopter's cabin doors now
  export a staged motion, a slide out and then a slide along, in place of their hinge anchors. What a van carries on its
  side door rides it, and the security van's side door keeps only its lock bar, `security_van_side_door_lock_bar`, in
  place of the bars with hinge straps. The air ambulance's door rolls back to the cabin's rear end. The ice cream van and
  the food truck keep a side door that does not slide, because their serving counters stand in its path.

### Fixed

- The trucks' leaf springs are now drawn on both sides and sit on their axles' seats clear of the crossmembers and the
  rear underrun. On the trucks built on the shared truck chassis, no crossmember passes through an engine or gearbox. The
  conventional box truck's and SWAT truck's radiators stand as far forward as their front crossmembers let them. The
  hybrid refuse truck's motor stands behind the crossmember behind its gearbox, which leaves room for the smaller
  `traction_pack_car` in place of `traction_pack_van`.
- Fabric grain's slow mottle no longer stripes a stepped garment, such as the wizard robe's skirt, at mid distance, and
  the thing and gun authoring tools draw a fabric finish's grain beside its sheen. The shader moved to
  `tools/fabric.mjs`; a game that ported it ports the mottle's change too (`tools/fabric.mjs`, `wearFabric`).
- A build after a change to `models/finishes.jsonnet` writes the new colours into the manifest's `finishes` on the first
  run, where it used to write the previous build's until a second build.
- `riot_helmet` and `baseball_cap` are sized from the player bust's head instead of by hand, so they no longer stand
  loose round it; `riot_helmet` is about 26 mm lower at the crown, clears the hair and carries a `brow` anchor.
  `tank_crew_helmet` covers the hair and its headset lead hangs at the nape instead of jutting out back.
- The road roller's radiator stands ahead of its engine inside the hood, so its hoses run to the engine instead of
  out through the hood's rear panel.
- The vans' cab doors, bonnet and rear doors no longer touch their frames, lamps or neighbouring panels when shut or swinging.

## 0.7.0 - 2026-11-14

### Breaking

- Car and hatchback doors, bonnets, boot lids and tailgates, and the hoist door, carry a `motion` on their model: a
  non-empty list of stages from rest to the part's stop, each a hinge axis and signed angle or a slide direction and
  travel in the model frame, with its share of the clock. They no longer have `hinge_a` or `hinge_b` anchors, and each
  shows hinge pins in its own paint where it turns.

### Upgrading from 0.6.0

- Open these parts by playing their `motion` rather than deriving a hinge from `hinge_a` and `hinge_b`.
- Run the stages one after another, each linearly through its `share` of the clock. Nest the first stage outermost:
  every stage is given in the part's rest frame.
- For a part placed mirrored, reflect each stage across the model's x = 0 plane: negate the x of the hinge axis ends
  and the angle, or the x of a slide's direction.

### Added

- Two stone altars in the arcana pack: `temple_altar`, on a stepped dais with candlesticks, a bowl of embers and a cloth,
  and `wayside_altar`, a small one with an offering ledge, candles and an upright stone behind.
- A finish may carry a `clearcoat` (amount, roughness and the metalness to use under it) for renderers that draw a clear layer. Gloss paints and glass carry a glossy coat and flat paints a faint one; a renderer without coats draws the finish as before.
- A stash chest in the containers pack: a big iron-bound chest of weathered grey planks, padlocked shut as `stash_chest` and open and empty as `stash_chest_open`. Its lid is a separate part hung at the hinge line, so a game can swing it open. Its planks are a new finish, `wood-weathered`, which vehicle sites can name too.
- The build fails when parts at different sites of a vehicle overlap deeper than a grain, unless `models/vehicles/seating.libsonnet` lists the pair as a fit or the vehicle allows or marks it unjudged; unjudged overlaps print a note on every run.
- A stone statue of an armoured warrior on a plinth, `warrior_statue`, larger than life: the player's doll in plate
  harness and armet, one hand resting on a sword planted point-down and the other on a heater shield standing at its
  side. It carries the new curated keywords `statue` and `monument`.

### Fixed

- Car boot lids have underside hinge leaves and pivots.
- Vehicle parts no longer run through each other where they were misplaced:
  
  - the van, SUV and articulated bus exhausts pass under their axles;
  - the heavy trucks' exhausts run beside the gearbox, and the SWAT truck and APC exhausts end clear of the radiator;
  - the cab-over trucks' lower dashboard stops at the radiator instead of running through it;
  - the road roller's engine hood is a panelled bay, raised to clear the engine inside it;
  - the heavy truck gearbox sits under the frame's rail top, clear of the bodies standing on it, and the mobile crane's rides over its second axle;
  - the beach buggy's rear axle is a pair of half-shafts beside its engine, and its fuel tank sits on the transaxle;
  - the road roller's fuel tank sits along the spine ahead of the rear drum;
  - the convertible's and muscle car's exhausts run below the rear bench, the shuttle bus engine and gearbox stand ahead of its rear axle, the sports car engine ahead of its twist beam, the microcar engine off centre clear of the arch liner, and the fuel tanks of the air ambulance and light tactical vehicle clear of the skids and tailgate; the sleek security walker's radiator sits forward, clear of its carrier;
  - these tyres and springs no longer pass through their neighbours: the light 4x4 truck's spare hangs on the cab above the engine, the army jeep's spare rides above the tow hitch, the semi tractor's rear overhang reaches past its underrun bar's tyres, the classic 4x4 carries a two-seat bench between its arches, the crashed hatchback's bench sits ahead of its rear wheels, and the electric box truck's and hybrid refuse truck's traction packs end ahead of the rear springs;
  - frames clear their running gear: the light tactical vehicle's crossmembers arch over the prop shafts, the crew pickup's middle crossmember stands above its rear shaft, the trencher's track beams end at the tracks, and the skid steer's engine cover rests on the frame's sponsons;
  - the mobile crane's winch stands ahead of its counterweight, and the combine harvester's reel turns over the cutter bar, clear of the auger;
  - the tanker truck's saddles cradle the barrel's curve instead of stepping up into it, and the front saddle stands clear of the barrel's band;
  - the quad bike's front shocks mount under the fenders instead of through them, and a bus's instrument binnacle stands back from a windscreen raked over the dash;
  - the military transport helicopter's engines stand high enough for its full-length cabin doors to pass under them;
  - the medium engines' alternator rides high on the exhaust side, clear of the light 4x4 truck's springs and the half-track's frame rails;
  - cabin fittings clear their doors and walls: the light helicopter's seats sit inboard of the door frames, the news helicopter's rear bench back sits inside its doors, the minivan's third row is a two-seat bench between the arches, the air ambulance's locker stands behind the sliding door's leading edge, and the APC's ammo rack stops under the wall locker;
  - the hybrid saloon carries no starter or alternator, since its motor-generator does both jobs, and its inverter sits on the transaxle clear of the air box.

## 0.6.0 - 2026-11-12

### Breaking

- The CV9040 shares the main battle tank's armoured hull: its side skirts come off as `cv9040_side_skirt`, and its
  transmission is `cv9040_transmission`.
- The player doll's fingers bend at every joint and its thumb has three bones, so a pose can curl a hand round a grip.
  Gloves follow suit: each glove's single `_worn_fingers` shell is now one shell per finger bone and per thumb bone.

### Upgrading from 0.5.0

- Apply `renames.json`; `cross_drive_transmission` maps to `cv9040_transmission`.
- Where you dress a figure in a glove's `_worn_fingers` shell, dress it in the glove's per-bone shells instead, as the manifest lists them.

### Added

- Airport crash tender: a 6x6 lime-yellow fire truck with a roof water cannon, a bumper turret, roller-shutter lockers and separable tanks, pump and turrets. It brings a 14.00 R25 flotation wheel (`wheel_385_95r25`), wide driven and steered axles (`beam_axle_wide`, `steered_axle_wide`) and the `paint-lime-yellow` finish.
- The anti-materiel rifle exports as `rifle_anti_materiel`, a rifle in the firearms pack, without an optic: its receiver rail
  takes the pack's optics as attachments. It has a magazine slot, and its ten-round `50-bmg` magazine exports loose as
  `magazine_bmg_10`. The gun tool's anti-materiel template generates rifles chambered in `50-bmg`.
- Sci-fi wheeled carrier: `apc_scifi_wheeled`, a low, slab-sided armoured hull slung between four large 18.00 R25
  flotation wheels, its long glacis raked down to a wedge nose between two fenders like a bullet's point, every face
  flat, every outer joint bevelled. Its wheel wells are half octagons, and a wedge over the glacis closes each front well
  off from the nose. The hull is a hollow shell a crouching player can enter by a big rear ramp door or a side door on
  the kerb side, to troop benches along the walls, a driver's seat with controls behind a vision slit in the glacis and
  periscopes in the roof, a locker and an equipment rack. A boxy turret with a single cannon, a launcher pod on each
  cheek, a gunner's sight and a commander's panoramic sight turns all round over periscopes ringing the roof hatches;
  grab rails along the hull's sides and a stowage pannier complete it, all in flat dark earth paint. Its shell, roof,
  glacis, doors, seats, optics and fittings are separable rows of their own, tagged `sci-fi` and `armoured`, in the
  ground-vehicles pack.
  
  The kit gains the 18.00 R25 wheel `wheel_18_00r25` (tyre `tyre_18_00r25` on rim `rim_25_steel_wide`) and the darker
  flat dark earth vehicle paint `paint-fde`. Compound prisms can be cut by sloped planes, so armour plates need not lie
  along an axis; a plate's cut can bound a skin of armour behind it, so a hull can be hollow; and two cuts can be
  bevelled where they meet, so a joint is a flat chamfer.
- For game developers: a new bolt carbine variant, `bolt_carbine_drum`, fed from a rotary drum of rocket bolts in place
  of the box magazine.
- For game developers: a new vehicle, `bulldozer`, a 20-tonne crawler dozer in construction yellow with a high-drive
  track, a ROPS cab, a semi-U blade on push arms and a three-shank ripper. Its blade, push arms, cylinders, ripper,
  shanks, engine panels, doors and track wheels are parts of their own, and it reuses existing engine, gearbox, radiator,
  seat and lamp parts.
- For game developers: smooth rounds and cases for .338 Lapua Magnum, 7.62×54mmR, .50 BMG, the 40 mm Bofors L/70 shell
  and the 120 mm smoothbore tank shell (`round_`/`case_` plus `338_h_lapua_h_magnum`, `7_d_62x54r`, `50_h_bmg`,
  `40x365r`, `120x570`). The .308 Winchester round also serves 7.62×51mm, and the anti-materiel rifle chambers .50 BMG. The shells carry
  the new `cannon` weapon class.
- For game developers: the improvised and riot armour, wetsuits and swimwear, costumes, underwear, alchemy gear, and a few tools, medicines and supplies carry search keywords in their manifest entries, such as `diving`, `alchemy`, `police` and `cooking`.
- For game developers: catalogue models in the first 49 batches, such as ovens, propane tanks, medicines, cookware and
  instruments, carry search keywords, for example `cooking`, `fuel`, `painkiller` and `music`. The showcase's search
  finds them by those words.
- For game developers: models carry search keywords. The keyword vocabulary in `models/taxonomy.json` now gives each
  word its meaning, and zombies, dragons, elementals, insects, the pipe rifle and its parts, scopes and silencers are the
  first models to carry them.
- A galvanised steel trash can, `galvanised_trashcan`, with a lid that lifts off, and the same can kicked in,
  `galvanised_trashcan_dented`: its wall caved in, leaning and its lid knocked askew. Each is a `body` and a `lid` part.
- For game developers: the recreation pack gains gym equipment, tagged `place: gym`: hex, heavy and light dumbbells,
  an empty and a loaded standard 20 kg barbell, bumper and cast iron plates, three kettlebells, an adjustable weight bench, a
  power rack, a treadmill, an air rower, a flat and a rolled exercise mat, a plate tree and a dumbbell rack.
- `tools/packages/impact-synth` renders an object dropped on a surface to samples from a Jsonnet row, the same samples
  for the same row, seed and sample rate. The first rows, `brass-on-concrete` and `glass-on-concrete`, are in
  `models/sounds/impacts.jsonnet`.
- For game developers: more catalogue models carry search keywords for their use, common name or scene, such as `cooking`, `camping`, `metalworking`, `archery`, `military`, `improvised` and `toy`.
- For game developers: the catalogue's worn clothing, headwear, jewellery and bag models carry search keywords for the
  occasion or trade they belong to, such as `cold-weather`, `costume`, `firefighting`, `jewellery`, `luggage`, `military`,
  `religious` and `safety-gear`.
- A generic main battle tank, `main_battle_tank`, of about 60 t: its turret, 120 mm gun, sights, hatches, smoke
  dischargers, bustle basket, tracks, wheels, skirts, V12 engine and transmission each come off as their own part.
- Each release carries `model-history.json`: for every model, the release that introduced it, the release that last changed its file and the file's hash. The showcase shows these on each model, and marks a model that main has changed since the latest release.
- The showcase's footer names the version it shows: the latest release tag and the main commit it follows, each linked to GitHub, or just the tag when main sits exactly on a release.
- For game developers: a model's manifest entry can carry a `place` tag, where the thing is typically found (first term
  `gym`), and `keywords`, extra kebab-case search words. The gym bags are tagged `place: gym`, and the showcase's search
  finds models by their keywords.
- The pose page plays the press check as a clip: the doll carries the rifle through its eight key frames, the charging handle drawing and closing as it goes. Frames collected on the page keep what the hands held too, so a clip built across held poses moves the item's parts with it.
- For game developers: mobgen can generate a new boss-scale mob, `security-walker`, an armoured reverse-knee guard walker with a stomping walk, a servo-twitch idle and a twin-pod fire clip, in a slate, charcoal and warning-yellow finish. It is not yet in the exported mob packs.
- `security_walker_sleek` joins `skelly.ground-vehicles` as a separate security-walker derivative, with a shallow faceted upper hull, recessed rotary bearing, CV9040 optical fittings and rear cooling module. Each detachable weapon pod carries an ammo cassette and enclosed segmented gun feed. A floodlight and paired guarded headlamps sit on the fixed hull's front, with another headlamp pair on the turret. It reuses the original walker's legs, hydraulics and detachable weapon modules; the original assembly is unchanged. Its authored rotary interface and equipment are static geometry, without runtime articulation, animation, simulated lighting or ammunition transport.
- For game developers: a new vehicle, `security_walker`, an armoured walker on two reverse-knee legs with clawed feet, a
  sensor window in place of a cab, a weapon pod on each flank and warning stripes. Each leg's thigh, shin, tarsus, foot,
  hip drive, ram barrels, ram rods and hoses are parts of their own with `pivot`, joint and ram-eye anchors, so a rig can
  turn the joints and slide the rams; it reuses existing engine, radiator, fuel tank, battery, gun, hatch and lamp parts.
- The showcase tells an assembly, which is built from other models or from several components, from an atom, which is one piece. The model panel states it, and a Form filter picks either, kept in the link as `form=`. `models.json` carries it as each entry's `form`, derived from its sites and components rather than tagged.
- For mod authors: the showcase's viewer shows a model's mass and folds its metadata into a panel that lists its parts
  with their masses, linking each part that is a model of its own, beside its manifest entry and sidecar.
- The showcase's model panel shows a model's category, mass and density. The manifest now carries `massKg` and `volumeM3` (the volume of the voxels the model is drawn with) for every catalogue model; a vehicle's panel sums its parts.
- The showcase's header links its tools: the pose and model look pages and the mob, gun, thing and vehicle viewers.

### Changed

- For game developers: the bolt guns have a new skeleton stock with a raised comb, cheek pads, a brass butt plate and a
  rubber pad, which makes each gun about 0.1 m longer, and bevelled slabs in place of raw boxes. The bolt carbine's
  magazine is straight, square to the bore, and deeper fore and aft, because its rocket bolts are longer.
- 7.62×39mm and 7.62×54mmR rounds and cases now have grey polymer-coated steel cases; other cartridges stay brass. The viewer's brass and copper now use the content's matte finish.
- For game developers: every model now carries an authored `title`, the name a player would use, and the manifest, the
  showcase, the vehicle gallery and the thing export's label text read it. The build refuses a model without one. Ids
  are no longer turned into display names, so a printed label that named no text now reads the model's title.
- The `polymer-fde` finish is a darker, greyer flat dark earth instead of a pale tan, so the anti-materiel rifle's stock
  and grip and every catalogue item finished in it, such as ration pouches and the tan helmet, look darker.
- The manifest carries `massKg` for a gun, a gun part and any other model whose tool weighs its parts but gives no total, as the sum of the parts' masses; `volumeM3` stays out for them.
- For game developers: undead mobs carry the new keyword `undead`: every zombie, which keeps `zombie`, and the
  death-knight bestiary mob. The `place` facet gains `bathroom`, `farm`, `hospital`, `kitchen`, `laboratory`, `office`
  and `workshop`, applied to the household objects, tools, machines, appliances and instruments that clearly belong in
  them.
- The showcase opens on a handful of models chosen afresh each day instead of drawing all of them, and shows the rest only once a search, a category or a filter selects them, a page at a time. It gains a combobox for keywords and one for each tag facet, and the page keeps its whole state in the URL hash (filter, open model and its view, unfolded details), so any view can be shared as a link.
- The pose page's press check plays at a shooter's pace, each key frame at its own time with eased moves, about three and a half seconds in all. Seconds scales that timing.
- For game developers: rounds and spent cases are drawn as faceted lathes with the same side count as optic bodies,
  instead of voxels. Small features land unevenly on any voxel grain, so cartridges start smooth; voxelizing them is
  revisited if the clash with the voxel guns bothers players.

### Fixed

- The night vision goggles' and headlamp's straps follow the player bust's hair all round, one strap voxel off it, as a
  narrower band that sits lower on the goggles and higher on the headlamp; their strap anchors move with them, and the
  bust's crown hair sits a little further back.
- The showcase's model look page opens on a few of the day's models instead of an empty page, with a picker that draws the models you choose and keeps them in the page's link.
- The worn tank top's armholes stand clear of the arm, so no skin shows through its sides at rest; above the armpit only a front and a back panel rise to the straps. The player bust's lower chest is a touch narrower so the top's sides can enclose it inside the hanging arm.
- A thin gun part, such as the AR charging handle or a revolver trigger, draws at the fine detail grain and no longer zigzags between two voxel layers.
- The showcase's thing viewer opens again: it lists the thing models of each pack instead of failing on the pack's guns.

## 0.5.0 - 2026-11-11

### Breaking

- For game developers: `rifle_assault` now ships with iron sights, its A2 front post and a new removable rear aperture
  sight, attachment `rail-rear-sight` (model `rail_rear_sight`), on the upper's rail. The 1-6x scope is no longer fitted
  but still fits that rail once the rear sight comes off.
- Wheels can carry drum brakes: a drum and a shoe assembly at sites of their own, with backing plate, shoes and wheel
  cylinder as salvage rows. Trucks, buses, the half-track and the microcar's rear wheels choose disc or drum per axle,
  so some vehicles' brake parts, sites and masses change, and wheel assemblies are named for their brake.
- The worn shells of the jacket, hoodie, jeans, rubber boots and sneakers are named for their garment, as
  `<garment>_worn_<segment>`, so the showcase and the review sheets dress the doll in them. They are fitted round the
  player body by the worn-fit templates, so the body no longer shows through them at rest; their proportions follow
  the body's measures, each declares in `covers` the doll it encloses, and the sneakers are high-tops with a shaft of their own.
- The models that each sat in a hand-picked pack now ship in the pack their category routes to, as every other catalogue
  model does. No model id changes. Ten packs that held only such models are gone: `skelly.basic-recipes`,
  `skelly.deadvox.camp`, `skelly.deadvox.rural-sites`, `skelly.deadvox.scenario.gauntlet.city`,
  `skelly.deadvox.scenario.lock-test`, `skelly.deadvox.scenario.playtest`, `skelly.electric-power`, `skelly.flame-tools`,
  `skelly.fuel` and `skelly.packaged-foods`. `skelly.deadvox.actors` keeps its actors but no longer carries the severed
  shambler parts and flesh chunks.
- Vehicle part masses are rebalanced so each part weighs what its geometry could: truck frames are lighter, engines,
  axles, bodies and booms heavier, and heavy vehicles land in real curb-weight ranges. The bucket truck now fits
  `box_truck_chassis` and a new `bucket_truck_hydraulics` part; `bucket_truck_chassis` is retired.

### Upgrading from 0.4.2

- Register an item for the `rail_rear_sight` model, as for `rail_front_sight`, so the rifle's fitted rear sight has an
  item to become.
- Apply `renames.json`; axles drawn without their brakes now end in `_bare`.
- Offer the `<wheel>_brake_drum` and `<wheel>_brake_shoes` sites as loot alongside the disc brake's; keep turning only
  the wheel site.
- Read wheel assemblies as `<wheel>_disc_assembly` or `<wheel>_drum_assembly` in place of `<wheel>_assembly`.
- Apply `renames.json`; `worn_jacket_body` maps to `jacket_worn_body`, and so on for each shell.
- Dress the sneakers' new `sneakers_worn_shaft` on each shin hem, as the rubber boots' shaft is.
- Read these models from their new packs, and bundle those packs in place of the removed ones:
  - `skelly.basic-foods`: `beans`, `canned_beans`, `canned_soup`, `chocolate_bar`, `crackers`, `empty_can`,
    `empty_soda_can`, `juice_carton`, `opened_beans`, `opened_soda`, `opened_soup`, `soda`, `soda_can`, `soup`,
    `water_bottle` (from `skelly.packaged-foods`).
  - `skelly.body`: `flesh_chunk_large`, `flesh_chunk_medium`, `flesh_chunk_small`, `flesh_chunk_strip`,
    `shambler_head`, `shambler_left_arm`, `shambler_left_leg`, `shambler_right_arm`, `shambler_right_leg`,
    `shambler_torso` (from `skelly.deadvox.actors`).
  - `skelly.containers`: `gas_canister` (from `skelly.fuel`); `fanny_pack`, `hiking_backpack`, `school_backpack`
    (from `skelly.wearables`; their worn shells stay there).
  - `skelly.electronics`: `aa_battery`, `night_vision_goggles`, `portable_radio` (from `skelly.electric-power`).
  - `skelly.hand-tools`: `blowtorch` (from `skelly.flame-tools`); `hand_saw` (from `skelly.basic-recipes`);
    `bottle_jack`, `engine_hoist`, `scissor_jack` (from `skelly.ground-vehicles`).
  - `skelly.household`: `can_opener`, `kitchen_knife` (from `skelly.hand-tools`).
  - `skelly.keys`: `camp_armoury_key`, `camp_hq_safe_key` (from `skelly.deadvox.camp`); `pharmacy_key`,
    `police_armoury_key` (from `skelly.deadvox.rural-sites`); `gauntlet_lab_entry_card` (from
    `skelly.deadvox.scenario.gauntlet.city`); `shed_key` (from `skelly.deadvox.scenario.lock-test`); `dad_cabin_key`
    (from `skelly.deadvox.scenario.playtest`).
  - `skelly.light-sources`: `flashlight`, `headlamp` (from `skelly.electric-power`); `dead_desk_lamp` (from
    `skelly.electronics`).
  - `skelly.materials`: `wooden_plank` (from `skelly.basic-recipes`); `field_patch` (from `skelly.electronics`);
    `hinge_set` (from `skelly.structures`).
  - `skelly.wearables`: `baseball_cap` (from `skelly.deadvox.scenario.playtest`).
- Apply `renames.json` to saved and authored part ids; `bucket_truck_chassis` maps to `box_truck_chassis`.

### Added

- For game developers: the armoured personnel carrier fits its turret as a core at `turret` plus a 14.5 mm heavy machine
  gun, a coaxial 7.62 mm machine gun, a day sight, two periscopes, a hatch and six smoke launchers at sites of their own,
  each a lootable row; the guns are weapons. The whole turret is lighter, so the carrier weighs about 16.4 t.
- For game developers: a new vehicle, `cab_over_field_car`, a hard-top forward-control 4x4 on portal axles in olive
  paint, about 2.3 t empty and 4.35 m long. A petrol six sits between the front seats under a cover; it has two cab
  doors, a side door each side, and a single rear door carrying the spare. A new engine row, `i6_petrol`, comes with it.
- A conventional box truck, `conventional_box_truck`: the box truck's box behind a long-bonnet cab, as most Kodiak box
  trucks were built, on a longer wheelbase. Its cab, bonnet, wings, grille, front bumper and chassis are new parts named
  `conventional_box_truck_*`; it shares the box truck's box, rear doors, mudguard and rear underrun bar.
- For game developers: a CV9040 tracked infantry fighting vehicle, tagged armoured and military, with a two-man turret
  whose 40 mm Bofors autocannon, coaxial machine gun, sights, periscopes, hatches and smoke launchers are lootable rows,
  and a Scania V8 diesel on the engine assembly kit.
  Tracks fit as a band of links plus a sprocket, idler and road wheels at sites of their own, each a lootable row shared
  by its track class; the excavator and trencher gain them too, and a game can spin the wheel sites.
- For game developers: the saloon, taxi, estate, coupe and police car fit their engine as a core at `engine` plus an
  alternator, starter motor, air box, fuel pump and drive belt at sites of their own, each a lootable row shared by every
  light engine; other vehicles keep one fused engine model, with the same total mass.
- For game developers: the saloon and its derived cars, the estate, coupe, police car and semi tractor fit their exhaust, fuel tank and radiator as parts: a front pipe, catalytic converter, mid pipe, muffler and tailpipe, a tank body with filler neck and straps, a radiator core with fan and hoses.
  New lootable rows are `catalytic_converter_*`, `muffler_*`, `fuel_filler_neck_*`, `cooling_fan_*`, `radiator_hose_*` and each exhaust's pipes and tank's body and strap; `semi_tractor_stack` is now the pair of `exhaust_semi_tractor`, 20 kg heavier for its under-frame runs and mufflers, and the other fused rows keep their ids and masses.
- For game developers: each part node of a multi-part model, such as a gun, names its `mount` and `meets` in its
  extras, the port sites where it meets its neighbours, and port nodes carry their `standard`; nodes, meshes and masses
  are unchanged. The showcase and `tools/model-sheet.mjs` draw such models exploded into their components.
- For game developers: a WWII armoured half-track after the US M3, with a steered wheeled front axle, a tracked rear bogie, an open troop bay and a pedestal mount site. It weighs about 7.1 t rather than the real 8 t because crew kit, stowage, fuel, ammunition and the gun are not modelled.
- For game developers: a worn model can say which of the avatar's body it hides. The bust's torso is drawn as two
  primitives, marked `trunk` and `shoulders` in each primitive's `extras.piece`, each a closed surface. A worn model's
  sidecar and manifest entry may carry `covers`, naming the avatar part it is drawn on or regions of that part. Stop
  drawing those primitives of that part copy while the model is worn, so the skin under a close shell no longer
  flickers through it.
- For game developers: a new vehicle, `light_4x4_truck`, a civilian four-wheel-drive cargo truck with its cab over the
  engine and a dropside platform, about 3.1 t empty. It fits a new medium petrol V8, `engine_v8_petrol_medium`, as an
  assembly whose alternator, starter motor, air box, fuel pump and drive belt are new medium-class rows.
- For game developers: two new vehicles, `microcar`, a two-seat city car about 2.7 m long with its three-cylinder engine
  under the boot floor, about 815 kg empty, and its electric variant `electric_microcar`. They bring a new engine,
  `engine_i3_petrol`, its exhaust, staggered 15-inch wheels, a De Dion rear axle with drum brakes and a small traction pack.
- For game developers: a scavenged pipe rifle, `rifle_pipe`, a single-shot turn-bolt in 9x19 with a rusted pipe barrel
  strapped to a plank and a taped board stock; it loads one round by hand and carries no magazine.
- For mod and game authors: the showcase has a pose page that bends the default player avatar within its joint limits,
  plays the player's clips on it, shows where a worn garment lets the body through, and saves a pose as a player clip frame.
- For mod authors: `tools/model-sheet.mjs --views underside` draws a vehicle from below and behind, and `--sites` keeps
  only the sites whose ids start with the given prefixes, so an exhaust run, a fuel tank or a radiator can be reviewed
  without the body that hides it. Exhausts, fuel tanks and radiators are drawn on their own as kit assemblies too.
- For game developers: the saloon and its derived cars, the estate, coupe, police car and semi tractor have a brake disc and caliper at `<wheel>_brake_disc` and `<wheel>_caliper` beside each wheel; keep turning only the wheel site, and expect these cars to weigh 32 kg more.
  `wheel_205_55r16` and `wheel_295_80r22_5` keep their ids and masses with spoked rims, and new lootable rows are `tyre_*`, `rim_*`, `brake_disc_*` and `brake_caliper_*`, the tyre and rim being what a salvaged wheel yields.
- For mod authors: the showcase's viewer shows a wearable worn on the default player avatar as well as loose, and
  `tools/model-sheet.mjs` draws it worn beside its four loose views.
- For game developers: the tank top can be worn. `tank_top_worn_body` fits the doll's trunk under a shirt, in the folded
  tank top's heather grey, with a strap over each shoulder and the shoulders bare.
- For game developers: the wizard robe can be worn. `wizard_robe_worn_body`, `_pelvis`, `_upper`, `_fore`, `_thigh` and
  `_shin` fit the doll in the folded robe's navy, shimmer and gold; seat `_pelvis` on the hips so the skirt follows the legs.

### Changed

- For game developers: the armoured personnel carrier now weighs about 10.7 t empty (was 16.4 t). Its hull weighs its
  steel plate, its wheels and axles are heavier, and it fits a new, lighter `engine_v8_turbo_diesel` in place of
  `engine_i6_heavy_diesel`. It sits about 1.5 t under an empty BTR-80's 12.2 t because it is drawn about 15% smaller and
  does not model the water jet, winch, bulkhead and stiffeners, radios, filtration unit, batteries (it fits the shared
  14 kg car battery for the real two of 72 kg), tools and spares.
- For mod authors: the tables you tune now live under `models/`, with the content licence. This covers finishes, voxel
  grains, gun cartridges, designs, references and tables, mob templates and clips, vehicle blueprints, footwear proportions
  and the carton, vessel, tin and key defaults. Exported models are unchanged.
- For mod authors: `tools/model-sheet.mjs` draws each vehicle exploded beside its four views, and each kit assembly, such
  as an engine with its fittings, a turret or a wheel with its brake, on its own and exploded about its own centre. The
  showcase explodes a vehicle by the same rule, which now moves every part clear of the others, an engine's accessories
  included.
- For game developers: cloth, leather, felt, knit and rubber finishes now carry a `fabric` grain and a sheen, exported
  as `KHR_materials_sheen` with the grain in the material's extras, and garments that wore plastic or paint finishes now
  wear fabric ones. Drawing the grain is optional; see `docs/decisions/0013-fabric-finishes.md`, "What a game does".
- For game developers: the fire engine's empty water tank weighs what a polypropylene booster tank does, and the weight
  it shed sits in the pump, the locker body and the stowed equipment, so the fire engine still weighs about 13.6 t empty.
  The rescue truck, which shares the locker body, is about 1.5 t heavier.
- The box truck, tow truck, bucket truck and street sweeper weigh as 1990s Chevrolet Kodiak and GMC T-series builds: the
  shared medium diesel weighs as a Caterpillar 3126B, the shared chassis and cab are lighter, the bucket truck's aerial
  device weighs as an Altec AT37G, and the sweeper is heavier.
- For game developers: the military cargo truck and military ambulance carry their weight in a V8 diesel, a heavy
  gearbox, a new transfer case and three new driven axles instead of their frame; the cargo truck still weighs about
  9.3 t empty. New parts: `engine_v8_diesel`, `military_truck_transfer_case`, `military_truck_front_axle`,
  `military_truck_axle`.
- For game developers: the military cargo truck now weighs its sourced kerb weight, about 8.4 t empty (was 9.3 t), and
  the military ambulance about 8.9 t (was 9.8 t). The truck has its own wheels and a winch at their real weights, a
  lighter frame and cab, and a front drive shaft from the transfer case to the driven front axle. New parts:
  `military_truck_wheel`, `military_truck_winch`, `military_truck_front_shaft`.
- For mod authors: a row file that is not plain data, with a function, a hidden field or a field that reads `self` or
  `super`, now fails the Jsonnet build with the file and the field path instead of building differently from its source.
- For game developers: the player doll (`player_bust`, `player_arm`, `player_leg`) is shaped as a body within the
  measures its worn pieces are fitted to: rounded torso, shoulders, limbs, hands with fingers and feet with toes, and a
  domed head with a face, ears and hair. The head's eyes take a new `body-eye-white` finish beside `body-eye`.
- For mod authors: the firearms pack's gun roster (`models/guns/roster.libsonnet`), the body slot each worn shell
  covers (`models/worn-slots.libsonnet`) and the thing builders' default holds (`models/measures/handling.libsonnet`)
  now live under `models/`, with the content licence. Exported models are unchanged.
- For game developers: the guns a turret fits at their own sites, `kpvt_heavy_machine_gun`, `pkt_machine_gun`,
  `bofors_40mm_l70_autocannon` and `ksp_m39_machine_gun`, are drawn on the 4 mm gun grain, as hand-held firearms are,
  so their barrels read round instead of as blocks. The fused turrets still draw them on the vehicle grain.
- For game developers: the wizard hat (`wizard_hat`, also `wizard_hat_costume`) is round again and 420 mm tall: its foot
  widens to 250 mm, near upright for the height of the head, under its original cone and brim, so the doll's head and
  hair stay inside it with the brim at the brow. The bust gains a `brow` anchor at the hairline, and the showcase seats a
  head-slot item's origin there instead of sinking it into the head by half its height.

### Fixed

- For game developers: the electric saloon no longer keeps the alternator, starter motor, air box, fuel pump and drive belt sites of its parent's engine.
- For game developers: the worn hoodie covers the doll's shoulders and ribs, and the hoodie and jacket upper sleeves
  rise over the deltoids, so no skin shows through them at the shoulders or the sides.

## 0.4.2 - 2026-11-09

### Changed

- Documentation only: the docs now point to a product's source by the product and the symbol, with no file path, and
  the bone-to-region map and the fused-mass note are reworded to match. The assets are unchanged, so moving a pin
  from 0.4.1 needs no step.

## 0.4.1 - 2026-11-09

### Breaking

- Vehicle part rows that differed only in paint are merged: a taxi, a police car or a camper van now fits the shared
  pressing, and the site that fits it names the paint in a new `finish`. Part models mark the materials that take paint,
  as `paintable` slots in each part's `*.model.json` and `paintable` in each glTF material's extras.

### Upgrading from 0.4.0

- Apply `renames.json` to saved and authored part ids; the retired rows map to the shared pressing.
- Read `finish` from each site in `vehicles/<vehicle>.placements.json` and from fittings built on them, and when the
  vehicle is spawned put that finish's material from `finishes.json` in place of each material of that copy of the part
  marked `paintable`, never the rest of the part; a site without one keeps the part's own materials.
- Keep the paint with the copy of the part afterwards rather than with the vehicle or the model.

### Added

- The release ships the finish library as `finishes.json`, also the manifest's `finishes`: each finish a vehicle site may
  name, as the glTF material a painted surface in it carries.

### Changed

- A build from source reuses every model whose source and generator code are unchanged, so a rebuild after an edit
  takes seconds rather than minutes. Exported files are unchanged.

## 0.4.0 - 2026-11-09

### Breaking

- Every model is now in glTF's frame: +z forward, +y up, +x the model's left. Held models put their working end on
  +z, vehicle placements are in the model frame with far-side twins mirrored across x, actors face +z, and guns lie
  with their bore along +z and their right along -x.
- Ambiguous model fronts are settled by one rule: a model's front, +z, is where its user faces while using it.
  Things lying on their back, such as garments and mattresses, put their head end at -z, and arm and leg guards,
  sleeves, plates, tails and the kite shield lie lengthways along z. Things with no front in use, such as sheets, tape,
  cut stock, kits and slings, lie with their longest side along x. Held poses are unchanged: the grip turns carry
  the new lay.

### Upgrading from 0.3.2

- Drop any axis conversion on import; every kind of model needs the same turn, none for a consumer in glTF's frame.
- Held models: a grip turn now carries the file onto held axes with the working end +z and up +y, so the
  forward hold turns +z, not +x, to the view's front (in skelly, the half turn about y replaces the quarter turn
  in `prepareModel` and `modelToView`), and the upright hold raises +z (a quarter turn about x instead of z).
- Apply `roll` about +z, not +x, and stand an upright `rest` on its -z end. A lens defaults to the middle of the
  +z end.
- Mirror a left-handed hold across the model's x, not z (in skelly, `mirrorModelZ`).
- Vehicles: lay out blueprints in the model frame, forward +z and the near side at -x: a site at x, y, z in the old
  vehicle frame is now at -z, y, x. Mirror a far-side twin across x (in skelly, `pair()` and `place()`). A view
  that turned a vehicle's front from +x (in skelly, `FORWARD_TO_FRONT`) turns it from +z instead.
- Actors face +z: take yaw as `atan2(facing[0], facing[2])` instead of `atan2(-facing[0], -facing[2])`
  (in skelly, `yawOf` and the other actor yaws).
- Guns: read a gun's anchors, hands, collision and round seats with the bore along +z; the default export's grip
  turn is none. A gun exported outside this repository takes the same turn, `FILE_FROM_GUNGEN` in
  `tools/packages/gun-authoring-tool/src/gun/exportFrame.ts`.
- A magazine round's `tilt` is now about the file's -x, the magazine's right, instead of its +z.
- Cite the frame decision at `docs/decisions/0002-model-frame.md`, renamed from `0002-deadvox-model-frame.md`.
- Drop any turn you added to place or hold one of these models the right way round.

### Added

- Each release's notes now say what it changes for consumers, breaking changes first, and `CHANGELOG.md` keeps them
  for every version.
- Each release ships `renames.json`, also the manifest's `renames`: every model id an earlier release held and this one
  retired, mapped to its current id, so a pin moved over several releases maps saved ids in one lookup.

### Changed

- A cold build from source exports models about three times faster. Exported files are unchanged.

## 0.3.2 - 2026-11-09

### Breaking

- Vehicle parts that were identical to another part are merged into one model, and every vehicle that used
  them now places the surviving part; for example `prison_bus_windscreen` is now `coach_windscreen`, and
  `police_car_dashboard` and `taxi_dashboard` are now `saloon_dashboard`.
- For those who read the sources: model rows and the values authors tune move from
  `tools/packages/thing-authoring-tool/` to `models/`, and the libraries left in `tools/` export only their
  builder functions. Released files are unchanged.

### Upgrading from 0.3.1

- Map stored ids through `renames.json` (also the manifest's `renames`). This release does not ship it yet;
  take it from any later release, whose map is cumulative and covers these ids.
- Read model rows from the file of the same name under `models/` instead of
  `tools/packages/thing-authoring-tool/`; three take new names: `models/shambler-parts.libsonnet`,
  `models/worn-clothing.libsonnet` and `models/flesh-chunks.libsonnet`.
- Read measures from `models/measures/` (`arm`, `leg`, `bust`, `jacket`, `bags`, `container-masses`) and the
  item settings from `models/item-settings.libsonnet`.
- The cans library no longer exports `shellMassKg`; it is local to `models/cans.libsonnet`, so a consumer that
  imported it keeps its own value.

### Added

- Placements for eleven electric and hybrid vehicles, so they can be assembled: `electric_box_truck`,
  `electric_city_bus`, `electric_city_car`, `electric_minibus`, `electric_panel_van`,
  `electric_saloon`, `hybrid_ambulance`, `hybrid_double_decker`, `hybrid_refuse_truck`,
  `hybrid_saloon` and `hybrid_suv`. Each ships in its parent's pack and carries its parent's tags.

### Changed

- `jerry_can` is now a pressed-steel 20 L can instead of a placeholder carton. The plastic `jerrycan`
  and `jerrycan_backpack` are unchanged.
- Vehicle tags: `prison_bus` has the role `utility` instead of `emergency`; `utility_4x4` is also
  `armoured`; `military_ambulance` is a `truck` body instead of `van`, as are its part models, and
  gains the role `emergency`. `battery_tray` carries no `vehicle-body` tag.
- Building from source is incremental: an edit recompiles only the sources it reaches, and
  `tools/build.mjs <id>…` builds any model by id at its pack path.

### Fixed

- `road_flare` marks its striker as its glowing part (`emissiveMaterial` in its model entry).

## 0.3.1 - 2026-11-09

### Breaking

- Catalogue ids are renamed to plain English; for example `binder_top` is now `chest_binder` and
  `helmet_bronze` is now `bronze_helmet`.
- Some models move pack to match their category: `cutting_board`, `iron_pot` and `pan` from
  `skelly.containers` to `skelly.household`, `oven_door` from `skelly.structures` to `skelly.electronics`, and
  `chest_binder` from `skelly.arcana` to `skelly.wearables`.
- For those who read the sources: the catalogue moves from `tools/packages/thing-authoring-tool/catalogue/` to
  `models/catalogue/`.

### Upgrading from 0.3.0

- Map stored ids through `renames.json` (also the manifest's `renames`). This release does not ship it yet;
  take it from any later release, whose map is cumulative and covers these ids.
- Bundle the new pack of each moved model.
- Read catalogue sets from `models/catalogue/sets/` and the worn templates from `models/catalogue/worn.libsonnet`
  instead of `tools/packages/thing-authoring-tool/catalogue/`.

### Added

- About 2,200 ordinary world items from the catalogue, each in the pack of its category, including
  the new packs `skelly.household`, `skelly.furniture`, `skelly.machinery`, `skelly.nature`,
  `skelly.keys` and `skelly.recreation`. Worn weapon gear (holsters, sheaths, slings) is in
  `skelly.wearables`.
- Classical alchemy gear: glassware such as `alembic`, `retort` and `pelican`, heating ware such as
  `athanor` and `sand_bath`, bench tools, instruments and a `grimoire`.
- 105 vehicles that can be assembled from their parts: cars, vans, trucks, buses, military
  vehicles, work and farm machines, trailers and bikes in `skelly.ground-vehicles`, helicopters in
  the new pack `skelly.aircraft`, and wrecks in the new pack `skelly.vehicle-wrecks`.
- Vehicle placements: each vehicle ships `<pack>/vehicles/<vehicle>.placements.json`, listing the
  part model at each site, its offset in the vehicle frame and whether it is a mirrored far-side
  twin. The manifest gains a top-level `vehicles` list.
- Each manifest pack entry gains `dependsOn`: load those packs with it. `skelly.aircraft` depends
  on `skelly.ground-vehicles`, and `skelly.vehicle-wrecks` on `skelly.aircraft`.
- Printed labels: a packaged item's model entry and manifest entry can carry `label`, the text and
  the rectangle it fills. The GLB has no lettering; the consumer draws the text.

### Changed

- `cord_coil` and `small_spring` hold their turns together with a rod.
- Building from source is faster: model exports run in parallel, unchanged Jsonnet sources are not
  recompiled, and the Node version is pinned in `.node-version`.

### Fixed

- The utility vest worn over a jacket no longer cuts into the hoodie beneath it.

## 0.3.0 - 2026-11-09

### Breaking

- `lame_saber` and `sun_shield` move from `skelly.melee` to `skelly.wearables`.
- For those who read the sources: the vehicle part rows move from
  `tools/packages/thing-authoring-tool/vehicle-parts.libsonnet` to `models/vehicle-parts.libsonnet`.

### Upgrading from 0.2.0

- Bundle `skelly.wearables` for `lame_saber` and `sun_shield`.
- Read the vehicle part rows from `models/vehicle-parts.libsonnet`, and the vehicle kits and shared parts from
  `models/vehicles/`.

### Added

- Every manifest model entry carries a `category` and facet `tags` from the vocabulary in
  `models/taxonomy.json`.
- The `leaper` mob in `skelly.bestiary`, with the clips `run`, `pounce` and `flinch`, the gaits
  `limping.walk.left`, `limping.walk.right` and `dragging.walk` chosen by the cuts its body has
  taken, and event timings on its finite clips.
- Four flesh chunks in `skelly.deadvox.actors`: `flesh_chunk_small`, `flesh_chunk_medium`,
  `flesh_chunk_large` and `flesh_chunk_strip`.
- Vehicle parts in `skelly.ground-vehicles`: the shared kit parts and the parts of the saloon (with
  its electric and hybrid noses), the taxi and the crew pickup.

### Fixed

- Symmetric parts no longer voxelize a voxel lopsided, which changes the bytes of most voxelized
  models; pack contents are unchanged.

## 0.2.0 - 2026-11-08

### Added

- `kite_shield` and `tower_shield` in `skelly.melee`.
