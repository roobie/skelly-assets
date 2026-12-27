// A high-clearance bonneted six-wheeled army cargo truck after the Ural-4320: 7.37 m long, 2.5 m wide, 2.72 m to the
// cab roof and 3.0 m to the tilt, about 8.4 t unladen. Its axles stand 3.525 m and 1.4 m apart on a 2.0 m track, under
// tyres 1.14 m across, with 1.22 m of overhang at each end, and its bed is 3.89 m long and 2.33 m wide inside.
{
  rear: -4.046, nose: 3.1, front: 3.32, frontAxle: 2.1, rearAxles: [-1.425, -2.825], r: 0.57, wheelZ: 1.0, tyreWidth: 0.36,
  railBottom: 0.9825, railTop: 1.2425, railZ: 0.44, runnerTop: 1.3025, deckBottom: 1.4625, deckTop: 1.53125,
  bedRear: -4.006, bedFront: -0.066, bedSide: 1.205, boardHeight: 0.6, tiltTop: 3.005, mudguardTop: 1.2625,
  cabBack: 0.35, doorRear: 0.42, doorFront: 1.42, cabFront: 1.62, floor: 1.2825, waist: 1.9825, roof: 2.715, side: 1.02, skin: 0.98, seatZ: 0.52,
  bonnetBack: 2.0825, bonnetFront: 2.0225, bonnetLow: 1.1425, bonnetZ: 0.56, wingZ: 1.2, wingTop: 1.7025,
  boardY: 1.0425, stepY: 0.6825, bumperLow: 1.0425, bumperTop: 1.2625,
  // The headlamps' centres, low in the wings' front faces.
  lampY: 1.4625, lampZ: 0.86,
  engineX: 2.4, engineY: 1.0825,
  tankX: -0.13, tankZ: 0.76, lockerX: [-0.72, 0.2], lockerY: [0.6225, 0.9225],
  // The masses sum to 8614 kg, the Ural's 8050 kg kerb plus its winch's ~500 kg. Its kerb sits 56.5% on the front
  // axle (4550 kg) and 43.5% on the bogie (3500 kg); ours sits about 50% front. The cab, an all-metal Ural one, and
  // the steered, driven front axle with its hubs and steering are weighed up to what such parts plausibly weigh, and
  // the frame, bed and floor down by as much, which moved the split from 47% front. Matching the Ural fully would move
  // about 700 kg more forward than any part's own weight justifies, so the split is left short rather than invented.
  chassisMass: 1100, spareCarrierMass: 30, shellMass: 600, frontAxleMass: 900, axleMass: 649, transferCaseMass: 178,
  wheelMass: 175, winchMass: 387, frontShaftMass: 15,
  bedMass: 280, bedFloorMass: 220, tiltMass: 180,
  // Degrees, so the dropped tailgate lies level with the deck.
  tailgateOpen: 90,
}
