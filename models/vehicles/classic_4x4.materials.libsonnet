// What the classic 4x4's own parts are made of, for `kit.libsonnet`, `weigh`: each a solid's density times the share of
// its drawn volume it fills, or a sheet's thickness times its density. The early two-door hangs magnesium-aluminium
// outer panels (wings, door skins, body sides, roof) on a steel frame, and its bonnet and tailgate are steel (the
// body construction section of the workshop manual, `changes/`). A thickness or a fill marked as an estimate is the
// usual one for its kind of part, not one measured on the car.
local k = import 'kit.libsonnet';
local shared = import 'densities.libsonnet';
local density = { steel: shared.steel, castIron: 7200, aluminium: 2700, glass: 2500, plastic: 1200, rubber: 1200, brass: 8500, copper: 8960, pvc: 1400, polythene: shared.polythene, paper: 700, polyester: 1380, water: 1000, brakeFluid: 1050 };
local sheet(thickMm, kgPerM3) = { kgPerM2: thickMm / 1000 * kgPerM3 };
local solid(kgPerM3, fill=1) = { kgPerM3: kgPerM3 * fill };
{
  density: density,
  // The outer panels' alloy, at the 18-gauge the maker's earlier alloy bodies are usually given (an estimate).
  alloySkin: sheet(1.2, density.aluminium),
  // The steel frame and inner panels, at the gauge their repair panels are pressed in.
  steelPanel: sheet(1.2, density.steel),
  // An alloy outer panel on the steel frame behind it, where that frame is not drawn. The frame weighs as a whole sheet
  // behind the skin, an estimated full-sheet surrogate for its rails, returns and reinforcements.
  bodySide: { kgPerM2: $.alloySkin.kgPerM2 + $.steelPanel.kgPerM2 },
  // A pillar, sill or rail of the steel frame, a closed box of its pressings the size it is drawn, at the inner panels'
  // gauge, spot-welded along two flanges, each two sheets 15 mm wide, with a bead of PVC sealer of about 20 mm² along each
  // (all estimates).
  local flanges = 2 * 2 * 0.015 * $.steelPanel.kgPerM2,
  local sealer = 2 * 20e-6 * density.pvc,
  frameMember: { closedKgPerM2: $.steelPanel.kgPerM2, kgPerM: flanges + sealer },
  // The same member with an alloy panel over its outer face, as the body's sides are hung.
  skinnedMember: $.frameMember + { kgPerM2: $.alloySkin.kgPerM2 },
  // A bumper's pressed steel (an estimate), and its bar, a channel of it open behind, drawn as the solid bar it closes
  // round: its face `height` tall and its top and bottom returns `depth` deep, run along the bar's length.
  local bumperMm = 3,
  bumperSteel: sheet(bumperMm, density.steel),
  bumperChannel(depth, height): self.steelRun((height + 2 * depth) * bumperMm * 1000),
  // A seat's pressed steel side frames and pan (an estimate), and the heavier plate its belts anchor to (an estimate).
  seatFrame: sheet(2, density.steel),
  anchorage: sheet(4, density.steel),
  // The rear body's floor, corrugated aluminium (Rover's 1972 brochure, `changes/`), 1.6 mm thick, its corrugations
  // running a fifth longer than the floor they span (estimates).
  corrugatedFloor: sheet(1.6 * 1.2, density.aluminium),
  // Toughened glass, as the doors, quarters and tailgate have it, and the windscreen taken to, since laminated was its
  // option from 1971 (`changes/`), not its standard; its thickness is an estimate.
  toughenedGlass: sheet(5, density.glass),
  // A pane in its glazing rubber, a section of about 150 mm² round its edge (an estimate).
  sealedGlass: $.toughenedGlass + { edgeKgPerM: 150e-6 * density.rubber },
  // A door's or a tailgate's hollow rubber seal round its edge, about 80 mm² of rubber in its section (an estimate).
  doorSeal: { edgeKgPerM: 80e-6 * density.rubber },
  // A body panel under its paint, a coat of about 130 µm (two 20 µm coats of primer under 90 µm of colour) at about
  // 1,400 kg/m³ over its outer face (estimates).
  painted(material): material + { kgPerM2: std.get(material, 'kgPerM2', 0) + 130e-6 * 1400 },
  // Moulded trim, lenses and the facia's crash roll (an estimate).
  plasticTrim: sheet(3, density.plastic),
  // Rubber matting on the floor and pedal pads (estimates).
  floorMat: sheet(4, density.rubber),
  pedalPad: sheet(10, density.rubber),
  // A vinyl headlining on its backing (an estimate).
  headlining: { kgPerM2: 0.8 },
  // Latex foam on springs under a vinyl cover (estimates). The cover weighs over the cushion's broad face only, an
  // allowance for the whole of it rather than the vinyl's own weight per square metre.
  upholstery: solid(80) + { kgPerM2: 1.2 },
  // Moulded solids drawn at their size: the instruments' faces, needles and lamps.
  moulded: solid(density.plastic),
  // The steering wheel's rim, spokes and boss, weighed as solid moulding (an estimate): no source gives the wheel's
  // mass, and the steel ring and spokes moulded inside them and the steel hub on the column's splines are not drawn,
  // so it likely weighs light.
  steeringWheel: solid(density.plastic),
  bezel: solid(density.steel),
  instrumentBoard: sheet(1, density.steel),
  // The steering column, a tube round its shaft, and the pedals' flat arms, drawn as square bars they fill about a
  // fifth of.
  steelBar: solid(density.steel, 0.2),
  // A small cast-iron case of gears, as a differential or a steering box is, its walls, gears and shafts about three
  // tenths of the box it is drawn as, the rest oil and air (an estimate).
  gearCase: solid(density.castIron, 0.3),
  // A gear case cast in iron, drawn as the closed box `size` ([x, y, z]) its walls and covers close round: its six faces,
  // less `sharedM2` of face that is a neighbouring case's wall, `wallMm` thick, and the `itemsKg` of gears, shafts and
  // bearings it carries inside, spread over the box.
  castCase(size, wallMm, itemsKg, sharedM2=0):
    local area = 2 * (size[0] * size[1] + size[1] * size[2] + size[2] * size[0]) - sharedM2;
    { kgPerM3: (area * wallMm / 1000 * density.castIron + itemsKg) / (size[0] * size[1] * size[2]) },
  // A cast-iron wall `wallMm` thick drawn `drawn` m thick, as the bell housing is assumed to be.
  castWall(wallMm, drawn): solid(density.castIron, wallMm / 1000 / drawn),
  // The kg of a disc of `kgPerM3` `dMm` across, bored `boreMm` across and `widthMm` thick, and of a steel one, as a gear
  // is at its pitch diameter and a shaft is end on.
  discKg(kgPerM3, dMm, boreMm, widthMm): kgPerM3 * std.pi / 4 * (std.pow(dMm / 1000, 2) - std.pow(boreMm / 1000, 2)) * widthMm / 1000,
  steelDiscKg(dMm, boreMm, widthMm): self.discKg(density.steel, dMm, boreMm, widthMm),
  // The kg of a small part not drawn, from the shape it is made in, in millimetres: a block `size` ([x, y, z]) that its
  // material fills `fill` of; a closed box of that size, or a closed can `dMm` across and `lengthMm` long, of sheet
  // `wallMm` thick; and a flat sheet `areaM2` of it.
  blockKg(kgPerM3, size, fill=1): kgPerM3 * fill * size[0] * size[1] * size[2] / 1e9,
  boxShellKg(kgPerM3, size, wallMm): kgPerM3 * 2 * (size[0] * size[1] + size[1] * size[2] + size[2] * size[0]) / 1e6 * wallMm / 1000,
  canShellKg(kgPerM3, dMm, lengthMm, wallMm): kgPerM3 * std.pi * (dMm * lengthMm + dMm * dMm / 2) / 1e6 * wallMm / 1000,
  sheetKg(kgPerM3, areaM2, wallMm): kgPerM3 * areaM2 * wallMm / 1000,
  // The kg of a rolling bearing `outerMm` across, bored `boreMm` and `widthMm` wide, its races and rollers about six
  // tenths of the ring they fill (an estimate).
  bearingKg(outerMm, boreMm, widthMm): 0.6 * self.steelDiscKg(outerMm, boreMm, widthMm),
  // A prop shaft's tube, 2 mm thick (an estimate), drawn as the solid rod it wraps: its wall fills about twice its
  // thickness over its radius.
  propTube(radius): solid(density.steel, 2 * 0.002 / radius),
  // A steel pipe `radius` round with `wallMm` walls, drawn as the solid rod it wraps, as an exhaust's is.
  pipe(radius, wallMm): solid(density.steel, 1 - std.pow(1 - wallMm / 1000 / radius, 2)),
  // A welded steel box section `width` by `depth` over its walls, drawn as the solid bar it closes round: its steel's
  // section over the bar's, or, for a member drawn as a solid of `volume` that slopes or tapers, its steel's section
  // along its centreline's `length` over that volume.
  local boxSteel(width, depth, wallMm) = local t = wallMm / 1000; 2 * (width + depth) * t - 4 * t * t,
  boxSection(width, depth, wallMm): solid(density.steel, boxSteel(width, depth, wallMm) / (width * depth)),
  boxMember(width, depth, wallMm, length, volume): solid(density.steel, boxSteel(width, depth, wallMm) * length / volume),
  // The chassis's rails and crossmembers, in the 2 mm (14 swg) steel the workshop manual gives the maker's other box-
  // section ladder chassis of the period (an estimate for this one), and the axles' locating links, of heavier plate
  // (an estimate).
  chassisWallMm: 2,
  linkWallMm: 4,
  // A coil spring of `coils` turns of round wire `wireMm` across, drawn as the solid cylinder `diameter` across and
  // `height` tall that it winds round: each turn is a ring of wire on the coil's mean diameter, so it fills
  // coils π (D - d) d² / (height D²) of the cylinder, however far it is drawn compressed.
  coilSpring(diameter, height, wireMm, coils):
    local d = wireMm / 1000;
    solid(density.steel, coils * std.pi * (diameter - d) * d * d / (height * diameter * diameter)),
  // A round steel tube `outerMm` across with `wallMm` walls, or a round bar `outerMm` across, drawn as a square bar
  // `side` across that it fills the share of its section of.
  local round(mm) = std.pi * std.pow(mm / 1000, 2) / 4,
  tube(outerMm, wallMm, side): solid(density.steel, (round(outerMm) - round(outerMm - 2 * wallMm)) / (side * side)),
  roundBar(outerMm, side): solid(density.steel, round(outerMm) / (side * side)),
  // A rolled or pressed steel section of `mm2` square millimetres, as a channel or a flat bar is, along the length of the
  // piece it is drawn as; a round tube `outerMm` across with `wallMm` walls; and a zig-zag spring of round wire `wireMm`
  // across, whose wire runs `wirePerLength` times the length it spans.
  steelRun(mm2): { kgPerM: density.steel * mm2 / 1e6 },
  tubeRun(outerMm, wallMm): self.steelRun(1e6 * (round(outerMm) - round(outerMm - 2 * wallMm))),
  zigzag(wireMm, wirePerLength): self.steelRun(1e6 * round(wireMm) * wirePerLength),
  // A steel plate, as a window winder's backplate is pressed (an estimate).
  plate: sheet(1.5, density.steel),
  // A steel part drawn as the box it fills `fill` of, as a door lock's case or a hinge's leaves and knuckle are.
  steelFill(fill): solid(density.steel, fill),
  // A rubber hose `outerMm` across round a `boreMm` bore, drawn as a square bar `side` across.
  hose(outerMm, boreMm, side): solid(density.rubber, (round(outerMm) - round(boreMm)) / (side * side)),
  // A forged arm, drawn at about its section.
  forged: solid(density.steel),
  // A closed box of steel sheet `wallMm` thick, drawn as the solid box `size` ([x, y, z]) it encloses: its six faces'
  // steel over the box's volume; and the same box moulded in plastic, as a mirror's case is.
  local shell(kgPerM3, size, wallMm) =
    local area = 2 * (size[0] * size[1] + size[1] * size[2] + size[2] * size[0]);
    solid(kgPerM3, area * wallMm / 1000 / (size[0] * size[1] * size[2])),
  hollowBox(size, wallMm): shell(density.steel, size, wallMm),
  plasticShell(size, wallMm): shell(density.plastic, size, wallMm),
  // A closed shell of steel sheet `wallMm` thick round the drawn prism `piece`, holding `baffles` sheets of its section,
  // as a muffler or a fuel tank is pressed: its faces' and baffles' steel over the prism's volume.
  shellPrism(piece, wallMm, baffles=0):
    local profile = piece.profile;
    local perimeter = std.sum([
      local a = profile[i];
      local b = profile[(i + 1) % std.length(profile)];
      std.sqrt(std.pow(b[0] - a[0], 2) + std.pow(b[1] - a[1], 2))
      for i in std.range(0, std.length(profile) - 1)
    ]);
    local length = piece['end'] - piece.start;
    local volume = k.measure(piece).volume;
    solid(density.steel, (perimeter * length + (2 + baffles) * volume / length) * wallMm / 1000 / volume),
  // A steel tray, the same box open on top, as a sump or a valve cover is pressed.
  tray(size, wallMm):
    local area = size[0] * size[2] + 2 * (size[0] * size[1] + size[1] * size[2]);
    solid(density.steel, area * wallMm / 1000 / (size[0] * size[1] * size[2])),
  // A casting drawn as the solid it fills `aluminium` of in aluminium and `iron` of in cast iron and steel, as an engine's
  // aluminium block fills its outline round its iron crank and liners.
  casting(aluminium, iron): { kgPerM3: aluminium * density.aluminium + iron * density.castIron },
  // An aluminium casting drawn as the solid `volume` it fills `aluminium` of, round the `ironKg` of iron and steel
  // parts it holds, each of those weighed or sized on its own.
  castingRound(aluminium, ironKg, volume): { kgPerM3: aluminium * density.aluminium + ironKg / volume },
  // A part weighed whole at `kg`, spread over the solid `volume` it is drawn as.
  weighedWhole(kg, volume): { kgPerM3: kg / volume },
  // The kg of a cast-iron tube `outerMm` and `innerMm` across and `lengthMm` long, as a cylinder liner is.
  ironTubeKg(outerMm, innerMm, lengthMm): density.castIron * std.pi / 4 * (std.pow(outerMm / 1000, 2) - std.pow(innerMm / 1000, 2)) * lengthMm / 1000,
  // A clutch's cover, diaphragm, pressure plate and driven plate, drawn as the solid disc they fill about a quarter of
  // (an estimate).
  clutch: solid(density.steel, 0.25),
  // A closed steel can `radius` round and `length` long, of sheet `wallMm` thick, drawn as the solid cylinder it
  // encloses, as a brake servo's shells are.
  can(radius, length, wallMm): solid(density.steel, (2 * radius * length + 2 * radius * radius) * wallMm / 1000 / (radius * radius * length)),
  // A cast-iron cylinder `radius` round, bored `boreMm` across along its length, drawn as the solid one, as a
  // master cylinder is.
  boredIron(radius, boreMm): solid(density.castIron, 1 - std.pow(boreMm / 2000 / radius, 2)),
  // An electric motor, its iron and copper about half the cylinder it is drawn as (an estimate).
  motor: solid(density.steel, 0.5),
  // A heater's matrix of brass tubes and copper fins, about a tenth of the block it fills (an estimate).
  matrix: solid(density.brass, 0.1),
  // A copper-and-brass radiator core drawn as the solid block its tubes and fins fill. Its flattened brass tubes run
  // across the core between its side tanks, 11 mm apart up its height, and are taken as their two broad walls, 0.15 mm
  // thick, their narrow edges and the headers left out; the copper fins between them are 0.075 mm thick, 12 to the inch
  // across its width (all estimates).
  radiatorCore: { kgPerM3: 12 / 0.0254 * 0.075e-3 * density.copper + 2 * 0.15e-3 / 0.011 * density.brass },
  // A radiator's side tank, brass sheet 0.8 mm thick (an estimate) round the box it is drawn as, with its two ends
  // `length` apart, the tubes' and hoses' openings in it not taken out.
  radiatorTank(length):
    local kgPerM2 = 0.8e-3 * density.brass;
    { closedKgPerM2: kgPerM2, kgPerM3: 2 * kgPerM2 / length },
  // A radiator's moulded plastic fan, its blades 3 mm thick and its hub solid as drawn, inside a plastic shroud whose wall
  // is 3 mm thick where it is drawn `drawn` m thick (all estimates, as is the plastic, the class drawing's finish).
  fanBlade: sheet(3, density.plastic),
  plasticWall(wallMm, drawn): solid(density.plastic, wallMm / 1000 / drawn),
  // A coolant hose, rubber 5 mm thick round its bore, as a listed radiator hose of its size is (`changes/`), drawn as the solid cylinder `radius` round it wraps.
  coolantHose(radius): solid(density.rubber, 1 - std.pow((radius - 0.005) / radius, 2)),
  // A wiring loom, a round bundle `diaMm` across drawn as a square bar `side` across: its wires packed to three
  // quarters of the bundle, each about a third copper and the rest its PVC insulation (estimates).
  loom(diaMm, side): { kgPerM3: 0.75 * (0.35 * density.copper + 0.65 * density.pvc) * round(diaMm) / (side * side) },
  // An axle's welded steel casing, a tube `wallMm` thick, drawn as the solid rod `radius` round it wraps, with the
  // two half shafts, round bars `shaftMm` across, inside it.
  axleCasing(radius, wallMm, shaftMm):
    local t = wallMm / 1000;
    solid(density.steel, 1 - std.pow((radius - t) / radius, 2) + std.pow(shaftMm / 2000 / radius, 2)),
  // A wheel's hub and brake, its castings, bearings and the stub axle they turn on, about three tenths of the drum they
  // are drawn as (an estimate).
  hub: solid(density.castIron, 0.3),
  // A steered axle's swivel housing, drawn as the closed ball it is: the ball, the housing round it and the joint and
  // swivel pins inside, at the hub's three tenths of cast iron (an estimate).
  swivel: solid(density.castIron, 0.3),
  // A solid cast-iron brake disc, 14 mm thick (`changes/`).
  brakeDisc: sheet(14, density.castIron),
  // A disc brake's caliper, its two cast-iron halves and their pistons about seven tenths of the box it is drawn as,
  // the rest the slot the disc runs in (an estimate).
  caliper: solid(density.castIron, 0.7),
  // A body mount's rubber bush, drawn at its size.
  bush: solid(density.rubber),
  // A telescopic damper drawn as the solid rod of its outer tube's `radius`: the outer and pressure tubes' 1.5 mm walls
  // (estimates), and oil in half its bore.
  damper(radius): solid(density.steel, 2 * 2 * 0.0015 / radius) + { kgPerM3+: 0.5 * $.fluids.oil },
  // The liquids it carries, in kg/m³: petrol, engine and gear oil, and a half-and-half antifreeze coolant.
  fluids: { petrol: shared.petrol, oil: shared.oil, gearOil: shared.gearOil, coolant: shared.coolant },
}
