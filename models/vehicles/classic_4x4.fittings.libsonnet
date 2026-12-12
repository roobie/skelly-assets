// The classic 4x4's small fittings that no part draws, each weighed with the drawn piece it is fixed to
// (`kit.libsonnet`, `weigh`, `itemsKg`). Each is weighed from the shape and material it is made in, at sizes, gauges
// and fills that are estimates for its kind of fitting, as no source weighs the early two-door's. Sizes are in
// millimetres (`classic_4x4.materials.libsonnet`, `blockKg` and its neighbours).
local m = import 'classic_4x4.materials.libsonnet';
local d = m.density;
{
  // A horn: a pressed steel bowl 100 mm across and 40 mm deep of 0.8 mm sheet, a 0.3 mm steel diaphragm across it, an
  // iron core 20 mm across and 30 mm long in a copper coil 50 mm across and 20 mm long that fills half its ring, and a
  // 25 by 2 mm steel bracket 100 mm long. Two, on the slam panel.
  local horn =
    m.sheetKg(d.steel, std.pi * (0.05 * 0.05 + 0.1 * 0.04), 0.8)
    + m.steelDiscKg(90, 0, 0.3)
    + m.steelDiscKg(20, 0, 30)
    + 0.5 * m.discKg(d.copper, 50, 20, 20)
    + m.blockKg(d.steel, [100, 25, 2]),
  horns: 2 * horn,
  // A sun visor, a 3 mm board 400 by 150 mm at the plastic's density in a vinyl cover of the upholstery's weight a square
  // metre on both faces, on a steel rod 6 mm across and 300 mm long; the interior mirror, 4 mm glass 200 by 60 mm in a
  // plastic case of that size 25 mm deep with 2 mm walls on a steel stem 10 mm across and 80 mm long; and a grab
  // handle, a moulded bar 300 by 25 by 20 mm half solid. Two visors, the mirror and the handle, on the headlining.
  local visor = m.blockKg(d.plastic, [400, 150, 3]) + 2 * 0.4 * 0.15 * m.upholstery.kgPerM2 + m.steelDiscKg(6, 0, 300),
  local mirror = m.blockKg(d.glass, [200, 60, 4]) + m.boxShellKg(d.plastic, [200, 60, 25], 2) + m.steelDiscKg(10, 0, 80),
  local handle = m.blockKg(d.plastic, [300, 25, 20], 0.5),
  roofTrim: 2 * visor + mirror + handle,
  // A front door's window frame and its quarter vent's frame, about 2.7 m of an 80 mm² steel section, on its glass; and
  // on its trim, its armrest and pull, a moulded box 250 by 60 by 60 mm with 3 mm walls, and its check strap, a
  // 25 by 4 mm steel strap 200 mm long.
  doorFrames: 2.7 * 80e-6 * d.steel,
  doorTrim: m.boxShellKg(d.plastic, [250, 60, 60], 3) + m.blockKg(d.steel, [200, 25, 4]),
  // A front seat's lap and diagonal belt, 3.2 m of polyester webbing 48 mm wide and 1.1 mm thick; its buckle, a steel
  // case 60 by 30 by 15 mm three tenths full; its tongue, a 50 by 30 mm plate 2.5 mm thick; three 60 by 30 mm anchor
  // plates 4 mm thick; and three bolts 11 mm across and 30 mm long. On the seat's anchorages.
  belt:
    m.blockKg(d.polyester, [3200, 48, 1.1])
    + m.blockKg(d.steel, [60, 30, 15], 0.3)
    + m.blockKg(d.steel, [50, 30, 2.5])
    + 3 * m.blockKg(d.steel, [60, 30, 4])
    + 3 * m.steelDiscKg(11, 0, 30),
  // The windscreen washer: a polythene bottle 150 by 100 by 100 mm with 1.5 mm walls two thirds full of water, a pump
  // whose plastic body 40 mm across and 60 mm long is three tenths solid, and 2 m of PVC tube 6 mm across round a 4 mm
  // bore. On the wiper motor.
  washer:
    m.boxShellKg(d.polythene, [150, 100, 100], 1.5)
    + 2 / 3 * m.blockKg(d.water, [150, 100, 100])
    + 0.3 * m.discKg(d.plastic, 40, 0, 60)
    + m.discKg(d.pvc, 6, 4, 2000),
  // The brakes' and the clutch's hydraulics: two plastic reservoirs 60 mm across and 80 mm long with 1.5 mm walls, two
  // thirds full of fluid, and the fluid in about 8 m of line round its 3.36 mm bore; what the cylinders and hoses hold
  // is not counted. On the brake's master cylinder.
  local reservoir = m.canShellKg(d.plastic, 60, 80, 1.5) + 2 / 3 * m.discKg(d.brakeFluid, 60, 0, 80),
  hydraulics: 2 * reservoir + m.discKg(d.brakeFluid, 3.36, 0, 8000),
  // The cooling system's expansion tank, a closed steel can 100 mm across and 200 mm long of 0.8 mm sheet; the coolant
  // in it is not counted. On the radiator's near side tank.
  expansionTank: m.canShellKg(d.steel, 100, 200, 0.8),
  // The battery's two cables, 2.5 m in all of 25 mm² copper in a 1.5 mm PVC sheath 8.6 mm across, and their four
  // clamps and lugs, each a brass block 40 by 20 by 10 mm half solid. On the engine bay's loom.
  batteryCables: 2.5 * 25e-6 * d.copper + m.discKg(d.pvc, 8.6, 5.6, 2500) + 4 * m.blockKg(d.brass, [40, 20, 10], 0.5),
  // The throttle, choke and speedometer cables, about 5 m in all, each a steel inner 1.5 mm across in an outer of
  // coiled steel wire 5 mm across round a 2 mm bore, eight tenths solid, under a PVC sheath 6.5 mm across; and the
  // throttle's linkage, a 6 mm steel rod 600 mm long and a 60 by 40 by 3 mm bellcrank. On the pedals' box.
  local cable(lengthMm) = m.steelDiscKg(1.5, 0, lengthMm) + 0.8 * m.steelDiscKg(5, 2, lengthMm) + m.discKg(d.pvc, 6.5, 5, lengthMm),
  controlCables: cable(5000) + m.steelDiscKg(6, 0, 600) + m.blockKg(d.steel, [60, 40, 3]),
  // A number plate, 520 by 111 mm of 1 mm aluminium, and four steel screws 6 mm across and 16 mm long with their nuts,
  // taken as as much again. On each bumper's bar.
  numberPlate: m.blockKg(d.aluminium, [520, 111, 1]) + 2 * 4 * m.steelDiscKg(6, 0, 16),
  // The facia's six switches, each a moulded body 20 by 30 by 30 mm half solid with brass contacts 10 by 10 by 5 mm;
  // the clock, a 0.5 mm steel can 80 mm across and 50 mm long round a movement filling a tenth of it in brass; four
  // panel lamps, each a brass cap 10 mm across and 20 mm long half solid; the fuse box, a moulded block 100 by 60 by
  // 30 mm three tenths solid; and the flasher unit, a 0.3 mm steel can 30 mm across and 50 mm long. On the facia.
  facia:
    6 * (m.blockKg(d.plastic, [20, 30, 30], 0.5) + m.blockKg(d.brass, [10, 10, 5]))
    + m.canShellKg(d.steel, 80, 50, 0.5) + 0.1 * m.discKg(d.brass, 80, 0, 50)
    + 4 * 0.5 * m.discKg(d.brass, 10, 0, 20)
    + m.blockKg(d.plastic, [100, 60, 30], 0.3)
    + m.canShellKg(d.steel, 30, 50, 0.3),
}
