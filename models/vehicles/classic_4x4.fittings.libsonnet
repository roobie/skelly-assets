// The classic 4x4's small fittings that no part draws, each weighed with the drawn piece it is fixed to
// (`kit.libsonnet`, `weigh`, `itemsKg`). Every figure is an estimate for its kind of fitting, as no source weighs the
// early two-door's.
local density = (import 'classic_4x4.materials.libsonnet').density;
{
  // Two horns behind the grille, on the slam panel.
  horns: 2 * 0.45,
  // The two sun visors (0.25 kg each), the interior mirror (0.25 kg) and a grab handle (0.1 kg), on the headlining.
  roofTrim: 2 * 0.25 + 0.25 + 0.1,
  // A front door's window frame and its quarter vent's frame, about 2.7 m of an 80 mm² steel section, on its glass;
  // and its armrest and pull (0.3 kg) and check strap (0.2 kg), on its trim.
  doorFrames: 2.7 * 80e-6 * density.steel,
  doorTrim: 0.3 + 0.2,
  // A front seat's lap and diagonal belt, 3.2 m of polyester webbing 48 mm wide and 1.1 mm thick at 1,380 kg/m³, with
  // its buckle, tongue and plates (0.7 kg), on the seat's anchorages.
  belt: 3.2 * 0.048 * 0.0011 * 1380 + 0.7,
  // The windscreen washer's bottle (0.2 kg) and pump (0.15 kg) and a litre of water in it, on the wiper motor.
  washer: 0.2 + 0.15 + 1,
  // The brakes' and the clutch's fluid, about 0.6 l at 1,050 kg/m³, and their two reservoirs (0.1 kg), on the brake's
  // master cylinder.
  hydraulics: 0.6e-3 * 1050 + 0.1,
  // The cooling system's expansion tank, on the radiator's near side tank.
  expansionTank: 0.4,
  // The battery's two cables, 2.5 m of 25 mm² copper in all, with their insulation and clamps (0.2 kg), on the engine
  // bay's loom.
  batteryCables: 2.5 * 25e-6 * density.copper + 0.2,
  // The throttle, choke and speedometer cables, about 5 m in all at 0.08 kg/m, and the throttle's linkage (0.3 kg), on
  // the pedals' box.
  controlCables: 5 * 0.08 + 0.3,
  // A number plate, 520 by 111 mm of 1 mm aluminium, and its fixings (0.05 kg), on each bumper's bar.
  numberPlate: 0.52 * 0.111 * 0.001 * density.aluminium + 0.05,
  // The facia's switches, clock, panel lamps, fuse box and flasher unit, on the facia.
  facia: 0.8,
}
