// The classic 4x4's engine: the shared light V8's core as drawn (`engine-kit.libsonnet`), weighed as the reference car's
// all-aluminium V8 (`changes/`) rather than at the shared row's dressed mass, which is an estimate for a car's V8 of
// its size, with the flywheel and clutch behind it. The accessories at their own sites stay the shared ones.
//
// The crankcase and the banks (the cylinders' barrels and the heads over them) weigh the aluminium share of their
// drawn volume that a casting of their kind fills (an estimate), round the iron and steel parts each holds, item by
// item: the crankcase the crankshaft, connecting rods and camshaft, each bank its four liners and its half of the
// rocker gear and followers. Those parts are the ones weighed off a Rover V8 for a kit car's build (Tony Cory,
// `changes/`) but the liners, which are sized: the 3.5-litre's bore (the engine's overhaul manual), in a tube the wall
// and length of the top-hat liner for a 3.9-litre conversion, the nearest one listed with its size (Rimmer Bros; an
// estimate for the 3.5's). Each bank also holds its eight valves, springs and pushrods, sized rather than weighed, as no
// source weighs them apart from the heads.
//
// The intake is an aluminium manifold; the sump and the valve covers pressed steel trays; the exhaust manifolds
// cast-iron pipes; the pulleys cast iron (estimates). The flywheel is the cast-iron disc a 10.5-inch clutch bolts to
// (the early car's clutch size, Rimmer Bros), its ring gear the 156-tooth one a 3.5's manual flywheel carries, at the
// diameter and width measured on such a ring (estimates for this one's), and its body 25 mm deep (an estimate).
//
// The timing cover, which carries the oil pump, stands on the block's front face with the water pump on it, and the
// pulleys, their belt and the alternator stand forward of them by their depth, the crank's pulley on a hub; this
// engine's sites place the belt and alternator (`classic_4x4.placements.libsonnet`). The two weigh what the same
// kit car's build weighed them at, as the drawn boxes hold; their sizes are estimates, their depths what the shared
// radiator's fan leaves room for.
//
// The distributor stands at the front of the vee, and carries the ignition coil beside it; the timing cover carries the
// oil filter on its pump. The carburettors are not drawn or weighed: the air cleaner at its own site stands on the
// intake's top, where they would be, up to the bonnet.
local k = import 'kit.libsonnet';
local m = import 'classic_4x4.materials.libsonnet';
local core = [r for r in import 'models/vehicles/shared.libsonnet' if r.id == 'engine_v8_petrol_core'][0].parts[0];
local shared = std.parseJson(core.params.pieces);
local bounds(id) = k.bounds([p for p in shared if p.id == id][0]);
local size(id) = local b = bounds(id); [b.max[a] - b.min[a] for a in [0, 1, 2]];
local volume(id) = local s = size(id); s[0] * s[1] * s[2];
// The crank's axis runs along the sump's joint with the block, and its rear end at the block's rear face.
local crank = bounds('block').min[1];
local rear = bounds('block').min[0];
local face = bounds('block').max[0];
local flywheel = { radius: 0.156, ring: { radius: 0.3323 / 2, width: 0.01 }, depth: 0.025 };
local clutch = { radius: 0.2665 / 2, depth: 0.055 };
// The cover's outline round the crank and the pump's axis, the pump's body and the crank pulley's hub.
local pumpAxis = bounds('pump_pulley');
local pump = { y: (pumpAxis.min[1] + pumpAxis.max[1]) / 2, radius: 0.06, depth: 0.03 };
local cover = { depth: 0.04, below: 0.08, above: 0.07, half: 0.12, top: pump.y + self.above };
local forward = cover.depth + pump.depth;
// The distributor stands on the timing cover's top at the front of the vee, as wide as the gap between the intake's
// front face and the cover's, its body and cap `height` tall (an estimate).
local intakeFront = bounds('intake').max[0];
local distributor = { x: (intakeFront + face + cover.depth) / 2, radius: (face + cover.depth - intakeFront) / 2, height: 0.16 };
local moved = ['crank_pulley', 'pump_pulley', 'alternator_boss'];
local pieces = [if std.member(moved, p.id) then k.moved(p, [forward, 0, 0]) else p for p in shared] + [
  k.box('timing_cover', 'casting', [face, crank - cover.below, -cover.half], [face + cover.depth, cover.top, cover.half]),
  k.turned('water_pump', 'casting', 'x', k.disc(pump.radius, face + cover.depth, face + forward), [0, pump.y, 0]) + { sides: 12 },
  k.turned('crank_hub', 'pulley', 'x', k.disc(0.035, face + cover.depth, face + forward), [0, crank, 0]) + { sides: 12 },
  k.turned('flywheel', 'flywheel', 'x', [
    [rear - flywheel.depth, 0],
    [rear - flywheel.depth, flywheel.radius],
    [rear - flywheel.ring.width, flywheel.radius],
    [rear - flywheel.ring.width, flywheel.ring.radius],
    [rear, flywheel.ring.radius],
    [rear, 0],
    [rear - flywheel.depth, 0],
  ], [0, crank, 0]),
  k.turned('clutch', 'clutch', 'x', k.disc(clutch.radius, rear - flywheel.depth - clutch.depth, rear - flywheel.depth), [0, crank, 0]),
  k.turned('distributor', 'distributor', 'y', k.disc(distributor.radius, cover.top, cover.top + distributor.height), [distributor.x, 0, 0]) + { sides: 12 },
];
local drawn(id) = [p for p in pieces if p.id == id][0];
// The iron and steel parts inside the crankcase and each bank, in kg.
local weighed = { crankshaft: 18.2, connectingRods: 4.5, camshaft: 2.7, rockerGear: 2.7, followers: 1.6 };
local bore = 88.9;
local linerWall = (99.06 - 94) / 2;
local liner = m.ironTubeKg(bore + 2 * linerWall, bore, 135.64);
// A valve is a stem 8.7 mm across and 115 mm long under a head 36 mm across and 3 mm thick, its spring 6 turns of 4 mm
// wire round a 30 mm mean diameter, and its pushrod an 8 mm rod 200 mm long (all estimates).
local valveTrain =
  local valve = m.steelDiscKg(8.7, 0, 115) + m.steelDiscKg(36, 0, 3);
  local spring = m.steelDiscKg(4, 0, 6 * std.pi * 30);
  local pushrod = m.steelDiscKg(8, 0, 200);
  valve + spring + pushrod;
local inside = {
  block: weighed.crankshaft + weighed.connectingRods + weighed.camshaft,
  bank: 4 * liner + (weighed.rockerGear + weighed.followers) / 2 + 8 * valveTrain,
};
// The coil, a can 55 mm across and 140 mm long of 0.5 mm steel round an iron core 15 mm across and windings of copper
// filling half the rest (estimates).
local coilKg =
  m.canShellKg(m.density.steel, 55, 140, 0.5) + m.steelDiscKg(15, 0, 120) + 0.5 * m.discKg(m.density.copper, 45, 15, 110);
// The oil filter, a closed can 90 mm across and 100 mm long of 0.5 mm steel on a 3 mm base plate, round its element: a
// ring of pleated paper 80 mm across, bored 40 mm and 90 mm long that the paper fills a quarter of, two 0.3 mm steel end
// caps, and a 0.5 mm steel centre tube half cut away in holes (estimates); the oil in it is not counted.
local filterKg =
  local element = 0.25 * m.discKg(m.density.paper, 80, 40, 90) + 2 * m.steelDiscKg(80, 40, 0.3) + 0.5 * m.steelDiscKg(40, 39, 90);
  m.canShellKg(m.density.steel, 90, 100, 0.5) + m.steelDiscKg(90, 20, 3) + element;
local materials = {
  sump: m.tray(size('sump'), 1.2),
  block: m.castingRound(0.12, inside.block, volume('block')),
  intake: m.casting(0.15, 0),
  bank_near: m.castingRound(0.15, inside.bank, volume('bank_near')),
  bank_far: m.castingRound(0.15, inside.bank, volume('bank_far')),
  cover_near: m.tray(size('cover_near'), 1),
  cover_far: self.cover_near,
  exhaust_near: m.casting(0, 0.25),
  exhaust_far: self.exhaust_near,
  crank_pulley: m.casting(0, 0.5),
  pump_pulley: self.crank_pulley,
  crank_hub: self.crank_pulley,
  alternator_boss: m.casting(1, 0),
  flywheel: m.casting(0, 1),
  clutch: m.clutch,
  // Weighed: the timing cover with its oil pump, and the water pump.
  timing_cover: m.weighedWhole(3.4, k.measure(drawn('timing_cover')).volume) + { itemsKg: filterKg },
  water_pump: m.weighedWhole(2.5, k.measure(drawn('water_pump')).volume),
  // An aluminium body round its steel shaft and its moulded cap (an estimate).
  distributor: m.casting(0.3, 0.1) + { itemsKg: coilKg },
};
local finish = core.finish + { flywheel: 'steel-spall-black', clutch: 'steel-grey', distributor: 'plastic-black' };
{
  // How far the pulleys, and so the belt and the alternator, stand forward of the shared core's.
  forward: forward,
  row: k.compound('classic_4x4_engine', k.weigh(pieces, {}, materials), pieces, finish) + { title: 'Classic 4x4 V8 engine core' },
}
