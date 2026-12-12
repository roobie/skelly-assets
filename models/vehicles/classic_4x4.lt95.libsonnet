// The LT95, the classic 4x4's four-speed gearbox with its transfer case built on (`changes/`), for the gearbox's and the
// transfer case's rows: the walls of its castings and the gears, shafts and bearings inside them. Each case is drawn
// closed round what it holds, so the parts inside are weighed as items it carries rather than drawn, as drawn they would
// show nothing. Its main and lay shafts stand 95 mm apart, which its name gives, so each pair of their gears' pitch
// diameters sums to 190 mm, split by that pair's share of the gearbox's ratios once the input's constant mesh takes its
// share; the transfer gears are split by its high and low ratios the same way. The constant mesh's and the transfer's
// first stage's ratios, the transfer's centres, and every face width, bore, shaft, bearing and wall are estimates.
local m = import 'classic_4x4.materials.libsonnet';
local gear(dMm, boreMm, faceMm=25) = m.steelDiscKg(dMm, boreMm, faceMm);
local shaft(dMm, lengthMm) = m.steelDiscKg(dMm, 0, lengthMm);
// A pair of gears on shafts `centresMm` apart, the driven one turning `ratio` times slower: their pitch diameters.
local pair(centresMm, ratio) = { driver: 2 * centresMm / (1 + ratio), driven: 2 * centresMm * ratio / (1 + ratio) };
local sum(kgs) = std.foldl(function(total, kg) total + kg, kgs, 0);

local ratios = { first: 4.0691, second: 2.448, third: 1.5049, reverse: 3.6643, high: 1.174, low: 3.3206 };
local constantMesh = 1.5;
local input = pair(95, constantMesh);
// The mainshaft's gears, each driven from the layshaft.
local speed(ratio) = pair(95, ratio / constantMesh);
// The transfer's first stage, from the mainshaft's transfer gear to the intermediate shaft, and its high and low pairs
// on to the differential's output gears.
local transferCentres = 105;
local firstStage = 4 / 3;
local stage = pair(transferCentres, firstStage);
local range(ratio) = pair(transferCentres, ratio / firstStage);
{
  // The castings' wall, as one gauge for each of them.
  wallMm: 6,
  // The main gearbox's insides: the input shaft and its pinion, the mainshaft with its first, second, third and
  // reverse gears riding on it and its two synchromesh units, the layshaft and its cluster of gears, the reverse idler,
  // and their bearings. Reverse's pair is sized as if it meshed direct rather than through its idler.
  gearboxItems: {
    // 285 mm is the listed length of the 101's primary pinion (FRC1341), taken as an estimate for this car's.
    inputShaft: shaft(35, 285) + gear(input.driver, 35),
    mainshaft: shaft(40, 450),
    mainshaftGears: sum([gear(speed(ratios[g]).driven, 50) for g in ['first', 'second', 'third', 'reverse']]),
    synchromesh: 2 * gear(100, 45, 30),
    layshaft: shaft(30, 400) + sum([gear(d, 30) for d in [input.driven] + [speed(ratios[g]).driver for g in ['first', 'second', 'third', 'reverse']]]),
    reverseIdler: gear(60, 20) + shaft(20, 80),
    bearings: m.bearingKg(90, 40, 23) + m.bearingKg(80, 40, 21) + 2 * m.bearingKg(62, 30, 17),
  },
  // The transfer case's insides: the mainshaft's transfer gear, the intermediate shaft and its three gears, the centre
  // differential (its case, a cast-iron can, its two side gears and four pinions on two cross shafts) with the high
  // and low output gears on it, the rear output shaft, and their bearings; the front output shaft and its bearing are
  // in the front output's housing.
  transferItems: {
    transferGear: gear(stage.driver, 40),
    intermediate: shaft(30, 250) + gear(stage.driven, 30) + gear(range(ratios.high).driver, 30) + gear(range(ratios.low).driver, 30),
    outputGears: gear(range(ratios.high).driven, 60) + gear(range(ratios.low).driven, 60),
    differential: m.ironTubeKg(150, 130, 120) + 2 * m.ironTubeKg(150, 40, 10) + 2 * gear(70, 25) + 4 * gear(40, 15, 20) + 2 * shaft(15, 130),
    rearOutput: shaft(35, 250),
    bearings: 2 * m.bearingKg(90, 45, 25) + m.bearingKg(80, 35, 21),
  },
  frontOutputItems: {
    frontOutput: shaft(35, 200),
    bearings: m.bearingKg(80, 35, 21),
  },
  // The kg of each set of items.
  kg(items): sum(std.objectValues(items)),
  // The area of the face two boxes' bounds meet on, which is one wall between them rather than two.
  sharedM2(a, b):
    local overlap = [std.min(a.max[i], b.max[i]) - std.max(a.min[i], b.min[i]) for i in [0, 1, 2]];
    local touching = [i for i in [0, 1, 2] if std.abs(overlap[i]) < 1e-9];
    assert std.length(touching) == 1 && std.all([overlap[i] > 0 for i in [0, 1, 2] if i != touching[0]]) : 'the boxes do not meet face to face';
    std.foldl(function(area, i) area * (if i == touching[0] then 1 else overlap[i]), [0, 1, 2], 1),
}
