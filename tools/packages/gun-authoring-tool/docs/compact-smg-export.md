---
read_if:
  - you build or tune the compact SMG or its telescoping or fixed stock
  - you change trigger-guard validation and its authority over a reference trace
  - you add or change the compact SMG's sights
  - you retrace the compact SMG from its reference photo
  - you change the forward cocking tube or sliding handle that the compact SMG reuses
  - you add the 9x19 cartridge or the compact SMG's roster entry
  - you choose the reference drawing or photos a Gungen design is traced from
  - you separate a traced design's appearance profile from a generator fixture
  - you change the structured Deadvox export recipe or choose shipped compact-SMG variants
---

# Compact SMG export

The compact SMG is traced from a side photo of an MP5A3 with simple shapes and then built in the Gungen engine, as the hunting rifle was. It must read as an MP5 from the side: the receiver and end cap, the drum rear sight and hooded front sight, the slim handguard under the cocking tube, the charging handle in its notch, the curved magazine, the grip and trigger group, and the telescoping stock. The build produces each one as real geometry and not as a decal or substitute part.

## Reference trace

The reference is the [DWS MP5 photo](https://dwsuk.org/WebRoot/Store15/Shops/057184c7-2fa2-4321-880c-a30e87657239/69C7/6D80/385B/37A6/29EB/0A48/355D/84FE/DSCF7535-Photoroom.jpg), kept outside the repository. It shows the same gun twice, with the stock collapsed and extended. The traced table is `src/gun/compactSmgProportions.ts`, `COMPACT_SMG_PROPORTIONS`; each value there is a photo estimate in the gun frame, so a retrace changes the table and nothing else.

The photo is not dimensioned, so it is scaled from a published length: the extended gun's overall length, from the threaded muzzle tip to the butt pad's rear face, is the MP5A3 specification's 700 mm. The two guns are pictured at different sizes, so the collapsed gun takes its scale from the extended one through the body landmarks both share, which the stock's pose does not move. Measured at that transferred scale, the collapsed gun comes out about 4% shorter than the specification's 550 mm. That gap is the trace's residual uncertainty, from landmark picking and the photo's perspective; it does not confirm the scale. The published lengths rule, so the collapsed stock sits at 550 mm and not where the photo puts it. The barrel length is the specification's 225 mm, measured back from the threaded muzzle tip, which places the breech.

The bore line runs through the muzzle axis and is horizontal in the photo, so the registration has no slope. The origin is the receiver's front face, where the handguard starts, matching the sporter's receiver/barrel datum (`docs/bolt-action-export.md`, "Reference registration"). Parts are traced around that fixed bore and datum and never moved to cover the photo, for the same reason given there. Depth, wall thickness and clearances are not recoverable from a side view and stay authoring choices.

A traced shape yields to a gun rule where the two disagree. The trigger guard is the main case: finger clearance and connected guard geometry take precedence over the traced curve; see `src/gun/rules.ts`, `triggerGuardGeometryFits`. The front-sight post likewise yields to a sight line parallel to the bore rather than the photo's apparent height; see [Sights](#rulings).

The receiver narrows toward its top, as the MP5's pressed-steel receiver does under its claw-mount top. The side photo shows where the taper starts, as the first upward-facing band, but not how wide the top is. The table gives that width as a share of the receiver's, so it stays a proportion of whatever width the receiver is traced to rather than a dimension the photo cannot support.

The rear sight is the MP5's rotary drum diopter, because a bump on the receiver reads as no sight at all. The side photo shows only the ears: rounded at the rear over the drum, the axle's end at the drum's centre, and a front sloping down from their peak. The drum, its axle and the clamp's jaws are hidden behind them, so they are sized to fit what the photo shows: the drum fills the ears' rounded rear, and the clamp grips the tapered top that the sight sits on. The aperture crosses the drum at its centre, so the axle stops at the drum's sides rather than blocking the sight line. The drum is only a few gun voxels across, so the voxel export keeps its hole open but squares off its round.

Some photo detail is beyond the build's primitives and stays a known difference. The hood is a ring around the bore's axis, so from the side it shows square corners where the photo's hood is rounded and tapers toward the top. Knurling on the knob and the sight wheel is finer than the gun voxel grain (`src/gun/gunVoxel.json`), so those surfaces are smooth.

## Parts and joins

The design sits on the `compactSmg` template; see `src/gun/templates.ts`, `compactSmg`. Its traced parts come from the traced-SMG builders in `src/gun/parts.ts`, which read the section's table through `src/gun/tracedSmgSections.ts`, `TRACED_SMG_SECTIONS`:

- **Receiver and end cap.** The receiver's section ties its outline and cavity to the table; see `RECEIVER_SECTION` and `tracedSmgReceiverDetails`. The receiver carries the gun's sight axis, since the drum rear sight is part of it; see `tracedSmgSightAxis`. The section forces the `smg` carrier pattern (`carrierPatternFor`), because the other patterns' carriers do not fit its cavity. The bolt rides on the bore and closes on the breech. Its size is the table's, not the receiver's interior: a bolt that fills the shell reads as oversized. See `tracedSmgCarrierEnvelope`. The receiver's floor is traced low enough for a bolt of the size the gun's internals suggest to sit centred on the bore, which is where it feeds and fires. The photo shows only the left side, which has no ejection port. The port is therefore proportioned as on the polymer SMG's drawing, over the bolt and the spent case at full recoil, rather than sized from the case alone. A case-sized port read as too small beside the bolt on the polymer SMG.
- **Barrel and front sight.** The barrel carries the front sight and muzzle collar; see `tracedSmgBarrelDetails`. The hood ring stands between the drum aperture and the post, so its bore must leave the aiming line from the aperture to the post tip clear.
- **Cocking tube.** Its walls are open, so the handle stem rides in a real slot; see `smgCockingTube`.
- **Handguard.** It hangs below the cocking tube and leaves the magazine well clear.
- **Muzzle.** A threaded, suppressor-ready muzzle on the existing thread mount (see `src/gun/mounts.ts`, `muzzle`), and a plain stub whose length is the model's own design. The barrel's `muzzle` param picks the variant, and the port id stays `muzzle` so the anchor sits at the tip of either.
- **Lower.** The trigger housing, magazine well, trigger and guard; see `tracedSmgLower`. The housing's flat bottom is the grip's mount face.
- **Grip.** Traced pieces turned onto the grip's lean; see `tracedGrip`. Its front meets the guard's rear wall.
- **Magazine.** Traced, curved and forward-raked; see `tracedSmgMagazine`. Its top hides in the well. The photo's magazine bends steadily forward, so a straight box could not both match it and stay out of the trigger housing: one leaning at the average rake pushes the hugging well into the housing. Its straight top is the part the well hugs, leaning as the photo's rear face does at the mouth, and the bend below the mouth follows the photo. The bolt's recoil follows from the magazine's rearmost corner, because the next round rises in front of the bolt's face.
- **Stock.** The telescoping stock is traced from the photo: a butt pad on two struts, with the latch housing and lever on the end cap; see `compactSmgTelescopingStock`. Its `pose` param picks extended or collapsed. The photo has no fixed stock, so the fixed stock is the generic straight style at its published length.

Joins keep the shared receiver frame, so struts, tube and lower cannot drift from the receiver when it is retuned. The struts and their butt pad are one group, so the pad cannot be left behind at either pose.

## Rulings

- **Calibre and game entry.** The gun is chambered for a new 9x19 cartridge and ships in Deadvox. An existing pistol-class cartridge would misstate the gun, and a Gungen-only model would leave it out of play.
- **Stock.** Telescoping and fixed stocks are both built, as design variants. Each is a recognisable configuration of the gun, and variants keep the choice in content rather than in the firing model.
- **Handle lock-back.** The slot has a notch, and the handle has a held-back state in it. Holding the bolt open is part of how this gun is loaded and cleared, so travel alone would be incomplete.
- **Reference length.** Each stock has its published overall length: 680 mm for the fixed stock ([Swedish Wikipedia MP5 article](https://sv.wikipedia.org/wiki/Heckler_%26_Koch_MP5)), and 700 mm extended and 550 mm collapsed for the telescoping stock (the MP5A3 specification). A published length outranks the photo, because the photo is only scaled from one of them.
- **Sights.** The gun carries the MP5's own sights, traced as receiver and barrel solids, and no add-on sight parts. A sight is allowed only when it looks like this gun's sight: a generic sight would make the gun read as something else, so no sight is better than a wrong one. Sight solids that look right must also work, so a sight that only looks like one cannot ship as a sightless gun. The authored sight axis runs parallel to the bore because the domain's sight rule rejects a tilted one. Voxels move the drum's hole and the post's top, so the voxel export aims from the hole it draws at the post top it draws, as for any rear sight; see `src/gun/exportGlb.ts`, `drawnIronSightLine`.
- **Muzzle.** The threaded muzzle provides a suppressor mount; the plain stub keeps an unthreaded authoring alternative.

## Motion

Each mover is certified with the swept-clearance check, not exempted by family; see `src/gun/cycle.ts`, `sweepMovingPart`.

- **Charging handle.** The knob slides back along its slot in the cocking tube; the slot length bounds the travel. At the rear end it turns into the notch and stays there, which is the held-back state, until it is released forward. The handle is hand-only and does not move with each shot, so its pairing references the hand timeline only; see `src/gun/actionDescription.ts`, `coupledParts`. The hand turns it in and out inside the rear dwell, so the carrier stays back and never turns. The timeline rejects a turn duration that is not positive or does not fit inside the dwell. A held hand stops the cycle clock at the hold point until released; the viewer's hold toggle drives that clock. See `src/gun/cycle.ts`, `advanceCycleClock`. The stop sweep certifies the knob into the notch; see `src/gun/stopSweep.ts`, `sweepStops`. The export keeps the notch turn as the handle's last stop, `notched`, which no timeline leg goes to, because it is a held state and not a cycle step: a reader that shows the handle held back needs the turn, while the legs, which are what a cycle plays, stay as they were. See `src/gun/parts.ts`, `smgSlidingHandle`.
- **Stock.** The telescoping stock's pose is a configuration state, not part of the firing cycle, so it is a design param and not on the action timeline. The fixed stock does not move.

## Export contract for Deadvox

The export uses the shared model envelope rather than adding a compact-SMG channel: hand, loading and sight relationships belong to fitted geometry, not invented gameplay coordinates. See `src/gun/exportGlb.ts`, `DeadvoxModelEntry`, and `src/gun/anchorData.ts`, `GUN_ANCHORS`. Distinct stock and muzzle choices keep separate export identities, so the playable model needs no configuration-specific channel.

The compact SMG is not shipped: no entry in `models/guns/roster.libsonnet`, "designs", exports it, so it stays Gungen-only until a pack wants it. Shipping it is a roster edit of one threaded-muzzle entry per stock, so both stock configurations are available and each accepts a suppressor; the plain-muzzle variants stay Gungen-only. Each shipped variant is its own roster entry so the consumption boundary cannot silently omit a variant or infer equipment from another gun. Only the telescoping stock has a threaded design, `models/guns/designs/compact-smg.jsonnet`, so a fixed-stock entry needs its design first. The exporter writes model records, not gameplay tuning, which belongs to the consumer; see `src/cli/exportRecipe.ts`, `loadExportRecipe`.

## Content tunables

No source dimensions the slot, the handle's travel or the knob's reach from the tube. The slot ends where the knob's hand space meets the front-sight block, because the hand cannot pull the knob from further forward; see `src/gun/parts.ts`, `smgTubeFor`. The knob's reach clears the handguard's side, which the side photo cannot show. The notch turn is an engineering choice. The rear aperture is the smallest hole the gun voxel grain keeps open, and the eye relief is an estimate of where the cheek rests on the stock. A cocking tube without a traced notch takes a design-estimate slot length; see `src/gun/smgHandleProportions.ts`, `SMG_HANDLE_PROPORTIONS`.

Profiles, the slot's ends, notch placement and turn duration, and stock lengths are content values in `COMPACT_SMG_PROPORTIONS`, not named constants in code, and design params are enumerated choices only. The traced builders and the telescoping stock style are mechanisms in code, so a modded design can reuse them without a code edit (https://github.com/roobie/skelly, `PILLARS.md`, "Content forward compatibility"). The 9x19 cartridge is content beside the other cartridges in `models/guns/cartridges/`. The proportions table owns silhouette defaults independently of any shipped design, as the sporter table does.

## Archetype decision

Keep the traced compact SMG separate from the `archetype-smg` design. Replacing the design would change output that other checks rely on; extending it in place would bend the generic design toward one traced gun. A design of its own, on the `compact-smg` template, keeps that boundary explicit: it takes that template's profile rather than a generator fixture's; see `models/guns/designs/compact-smg.jsonnet`, `template`, and `src/gun/designLoader.ts`, `designAppearance`.

## Build split

The build rounds run in order. Every build round must pass these checks: validate reports no geometry issues for each design variant, every mover passes its swept-clearance check, and the export passes the shared firearm model contract. A round only adds checks of its own.

1. **Silhouette.** `models/guns/designs/compact-smg.jsonnet` and `models/guns/designs/compact-smg-plain.jsonnet` on the `compactSmg` template, traced part by part against the reference photo; their datum and muzzle checks are `test/compactSmgReference.test.ts`.
2. **Charging handle.** The slotted tube, the notch and its held-back turn, the `smg` action and the hand-only handle pairing; their checks are `test/smgChargingHandle.test.ts` and the viewer hold case in `test/cycleView.test.ts`.
3. **Stocks.** Ship the telescoping stock's two poses and the fixed stock as design variants. Its own checks: the struts clear the end cap and lower at both poses, and the grip datum moves with neither the pose nor the choice of variant.
4. **Cartridge and roster entry.** Add the 9x19 cartridge as content, chamber the gun and its magazine for it, then ship the two threaded-muzzle variants, one per stock, in `models/guns/roster.libsonnet`, "designs". Its own checks: the cartridge validates, and both shipped entries export.
5. **Details.** The selector, magazine release and rear sling tab on the lower, and the ejection port on the receiver's right side. Its own checks: the ejection port opens the receiver wall without cutting into the bolt's swept path.
