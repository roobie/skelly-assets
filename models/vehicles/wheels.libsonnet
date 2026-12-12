// The wheels built as a tyre on a rim, each braked by a brake of its class; see `wheel-kit.libsonnet`. A wheel is keyed
// by the id of its fused row, the tyre and rim as one model, which weighs what its tyre and rim do.
// The axis is z with +z outboard; a rim's `face` is where its spokes start, outboard of the hub's centre, and the brake
// sits inside the barrel behind it.
{
  wheel_205_55r16: {
    title: 'Wheel 205/55R16',
    class: 'light',
    tyre: { id: 'tyre_205_55r16', title: 'Tyre 205/55R16', massKg: 9, width: 0.205, outer: 0.316 },
    rim: { id: 'rim_16_alloy', title: '16-inch alloy rim', massKg: 9, radius: 0.203, width: 0.165, wall: 0.02, face: 0.03, faceThickness: 0.03, hub: 0.085, spokes: 5, spokeWidth: 0.05, finish: 'paint-silver' },
  },
  // Reusable 205/55R16 pressed-steel wheel with an integrated full-face plastic wheel trim (light brake class).
  // Local mount datum: hub centre at [0, 0, 0], axle along z (+z outboard), brake hat/drum bolts to z = rim.face (0.03 m).
  // Fit assumptions: retains the 0.316 m outer radius, 0.205 m tyre width, 0.183 m barrel bore and 0.03 m brake face of
  // `wheel_205_55r16` as a compatibility choice, with the plastic trim seated flush on the steel face (z = 0.054 m) and
  // inside the barrel bore (r = 0.183 m), reaching z = 0.095 m inside the tyre half-width (0.1025 m). The trim is carried
  // on `rim_16_steel` so salvaging the wheel keeps the tyre + rim contract.
  // Provenance: shares the inherited `tyre_205_55r16` (9 kg) so one tyre row serves both alloy and steel wheels without
  // altering alloy consumers; steel rim and plastic trim masses are geometry-derived estimates from pressed steel
  // (7850 kg/m^3, 2.8 mm drop-centre barrel at 1.45x width, 4.0 mm stamped nave) and moulded ABS/PP plastic
  // (1050 kg/m^3, 3.0 mm wall, 1.3x retention ribs/clips).
  wheel_205_55r16_steel: {
    title: 'Steel wheel 205/55R16 with trim',
    class: 'light',
    tyre: { id: 'tyre_205_55r16', title: 'Tyre 205/55R16', massKg: 9, width: 0.205, outer: 0.316 },
    rim: {
      id: 'rim_16_steel',
      title: '16-inch trimmed steel rim',
      radius: 0.203,
      width: 0.165,
      wall: 0.02,
      face: 0.03,
      faceThickness: 0.024,
      hub: 0.088,
      cap: false,
      nave: { face: 0.034, dishOuter: 0.132, ringInner: 0.162, webs: 12, webSpan: 18 },
      finish: 'paint-charcoal',
      weigh: { steelKgPerM3: 7850, barrelThickness: 0.0028, barrelFlangeFactor: 1.45, naveThickness: 0.004 },
    },
    trim: {
      id: 'wheel_trim_16',
      face: 0.054,
      centreOut: 0.086,
      hub: 0.094,
      ringInner: 0.156,
      spokes: 8,
      spokeSpan: 22,
      lipOuter: 0.201,
      lipDepth: 0.0125,
      capRadius: 0.036,
      capDepth: 0.008,
      finish: 'plastic-grey',
      capFinish: 'plastic-charcoal',
      weigh: { plasticKgPerM3: 1050, wallThickness: 0.003, ribFactor: 1.3 },
    },
  },
  // The 2014-2019 smart fortwo's staggered 15-inch alloys, narrower in front. Tyre and rim masses are estimates for
  // their sizes.
  wheel_165_65r15: {
    title: 'Wheel 165/65R15',
    class: 'light',
    tyre: { id: 'tyre_165_65r15', title: 'Tyre 165/65R15', massKg: 7, width: 0.165, outer: 0.298 },
    rim: { id: 'rim_15_alloy_narrow', title: 'Narrow 15-inch alloy rim', massKg: 6.5, radius: 0.1905, width: 0.127, wall: 0.02, face: 0.03, faceThickness: 0.03, hub: 0.075, spokes: 6, spokeWidth: 0.04, finish: 'paint-silver' },
  },
  wheel_185_60r15: {
    title: 'Wheel 185/60R15',
    class: 'light',
    tyre: { id: 'tyre_185_60r15', title: 'Tyre 185/60R15', massKg: 7.5, width: 0.185, outer: 0.3015 },
    rim: { id: 'rim_15_alloy', title: '15-inch alloy rim', massKg: 7, radius: 0.1905, width: 0.14, wall: 0.02, face: 0.03, faceThickness: 0.03, hub: 0.075, spokes: 6, spokeWidth: 0.04, finish: 'paint-silver' },
  },
  // A steel disc wheel: its wide spokes leave the hand holes between them.
  wheel_295_80r22_5: {
    title: 'Wheel 295/80R22.5',
    class: 'heavy',
    tyre: { id: 'tyre_295_80r22_5', title: 'Tyre 295/80R22.5', massKg: 58, width: 0.295, outer: 0.522 },
    rim: { id: 'rim_22_5_steel', title: '22.5-inch steel rim', massKg: 27, radius: 0.286, width: 0.21, wall: 0.025, face: 0.04, faceThickness: 0.03, hub: 0.14, spokes: 8, spokeWidth: 0.08, finish: 'steel-grey' },
  },
  // A 14.00 R25 flotation tyre on a 25-inch steel disc wheel, as off-road crash tenders run, with a lugged tread for
  // soft ground off the runway. Masses are estimates for the size.
  wheel_385_95r25: {
    title: 'Wheel 385/95R25',
    class: 'heavy',
    tyre: { id: 'tyre_385_95r25', title: 'Tyre 385/95R25', massKg: 150, width: 0.385, outer: 0.685, tread: { lugs: 24, depth: 0.035 } },
    rim: { id: 'rim_25_steel', title: '25-inch steel rim', massKg: 85, radius: 0.3175, width: 0.254, wall: 0.03, face: 0.05, faceThickness: 0.035, hub: 0.16, spokes: 10, spokeWidth: 0.08, finish: 'steel-grey' },
  },
  // An 18.00 R25 flotation tyre on a wide 25-inch steel disc wheel, as heavy cranes and container handlers run. Masses
  // are estimates for the size.
  wheel_18_00r25: {
    title: 'Wheel 18.00R25',
    class: 'heavy',
    tyre: { id: 'tyre_18_00r25', title: 'Tyre 18.00R25', massKg: 420, width: 0.498, outer: 0.8075 },
    rim: { id: 'rim_25_steel_wide', title: 'Wide 25-inch steel rim', massKg: 180, radius: 0.3175, width: 0.33, wall: 0.035, face: 0.06, faceThickness: 0.04, hub: 0.18, spokes: 10, spokeWidth: 0.09, finish: 'steel-grey' },
  },
  // The M3 half-track's 8.25-20 combat tyre on a six-stud steel disc wheel. Masses are estimates for the size.
  wheel_8_25_20: {
    title: 'Wheel 8.25-20',
    class: 'medium',
    tyre: { id: 'tyre_8_25_20', title: 'Tyre 8.25-20', massKg: 45, width: 0.21, outer: 0.464 },
    rim: { id: 'rim_20_steel', title: '20-inch steel rim', massKg: 30, radius: 0.254, width: 0.17, wall: 0.025, face: 0.04, faceThickness: 0.03, hub: 0.12, spokes: 6, spokeWidth: 0.09, finish: 'paint-olive' },
  },
}
