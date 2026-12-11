// What the classic 4x4's own parts are made of, for `kit.libsonnet`, `weigh`: each a solid's density times the share of
// its drawn volume it fills, or a sheet's thickness times its density. The early two-door hangs magnesium-aluminium
// outer panels (wings, door skins, body sides, roof) on a steel frame, and its bonnet and tailgate are steel (the
// body construction section of the workshop manual, `changes/`). A thickness or a fill marked as an estimate is the
// usual one for its kind of part, not one measured on the car.
local density = { steel: 7850, castIron: 7200, aluminium: 2700, glass: 2500, plastic: 1200, rubber: 1200 };
local sheet(thickMm, kgPerM3) = { kgPerM2: thickMm / 1000 * kgPerM3 };
local solid(kgPerM3, fill=1) = { kgPerM3: kgPerM3 * fill };
{
  // The outer panels' alloy, at the 18-gauge the maker's earlier alloy bodies are usually given (an estimate).
  alloySkin: sheet(1.2, density.aluminium),
  // The steel frame and inner panels, at the gauge their repair panels are pressed in.
  steelPanel: sheet(1.2, density.steel),
  // An alloy outer panel on the steel frame behind it, as the body's sides, roof and door skins are hung. The frame
  // weighs as a whole sheet behind the skin, which is the most it can be, since a frame of rails and bows is lighter.
  bodySide: { kgPerM2: $.alloySkin.kgPerM2 + $.steelPanel.kgPerM2 },
  // A bumper's pressed steel channel (an estimate).
  bumperSteel: sheet(3, density.steel),
  // A seat's pressed steel frame and pan (an estimate).
  seatFrame: sheet(2, density.steel),
  // A laminated windscreen and toughened door, quarter and tailgate glass (estimates).
  laminatedGlass: sheet(6, density.glass),
  toughenedGlass: sheet(5, density.glass),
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
  // Moulded solids drawn at their size: the wheel's boss and the instruments' faces, needles and lamps; the wheel's
  // round rim stands in square boxes, so it fills a quarter circle of each.
  moulded: solid(density.plastic),
  rim: solid(density.plastic, std.pi / 4),
  bezel: solid(density.steel),
  instrumentBoard: sheet(1, density.steel),
  // The steering column, a tube round its shaft, and the pedals' flat arms, drawn as square bars they fill about a
  // fifth of.
  steelBar: solid(density.steel, 0.2),
  // A cast-iron gear case, its walls, gears and shafts about three tenths of the box it is drawn as, the rest oil and air
  // (an estimate).
  gearCase: solid(density.castIron, 0.3),
  // A prop shaft's tube, 2 mm thick (an estimate), drawn as the solid rod it wraps: its wall fills about twice its
  // thickness over its radius.
  propTube(radius): solid(density.steel, 2 * 0.002 / radius),
  // A welded steel box section `width` by `depth`, drawn as the solid bar it closes round: its four walls fill their
  // perimeter times their thickness of the section.
  boxSection(width, depth, wallMm): solid(density.steel, 2 * (width + depth) * wallMm / 1000 / (width * depth)),
  // The chassis's rails and crossmembers, in the 2 mm (14 swg) steel the workshop manual gives the maker's other box-
  // section ladder chassis of the period (an estimate for this one), and the axles' locating links, fabricated from
  // heavier plate (an estimate).
  chassisWallMm: 2,
  linkWallMm: 4,
  // A coil spring of round wire `wireMm` across, drawn as the solid cylinder `diameter` across that it winds round: each
  // turn is a ring of wire on the coil's mean diameter, one pitch p apart, so it fills π (D - d) d² / (p D²) of the
  // cylinder. A spring's coils stand about three wires apart at ride height (an estimate), so p = 3 d.
  coilSpring(diameter, wireMm):
    local d = wireMm / 1000;
    solid(density.steel, std.pi * (diameter - d) * d / (3 * diameter * diameter)),
  // A telescopic damper drawn as the solid rod of its outer tube's `radius`: the outer and pressure tubes' 1.5 mm walls
  // (estimates), and oil in half its bore.
  damper(radius): solid(density.steel, 2 * 2 * 0.0015 / radius) + { kgPerM3+: 0.5 * $.fluids.oil },
  // The liquids it carries, in kg/m³: petrol, engine and gear oil, and a half-and-half antifreeze coolant.
  fluids: { petrol: 745, oil: 870, gearOil: 880, coolant: 1070 },
}
