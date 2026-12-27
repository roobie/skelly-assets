// A wide, squat military light 4x4 on portal hubs.
{
  rear: -2.51875, nose: 2.26, front: 2.36, frontAxle: 1.65, rearAxle: -1.95, hub: 0.47, wheelZ: 0.92,
  railZ: 0.52, railLow: 0.52, railTop: 0.62, floor: 0.66, waist: 1.24, roof: 1.94, roofTop: 1.98,
  lowerSkin: 0.98, lowerIn: 0.94, upperSkin: 0.93, upperIn: 0.89, panelIn: 0.98, panel: 1.03, flare: 1.08, wellIn: 0.76,
  cabBack: -1.38, cabFront: 0.78, bPost: -0.13, topFront: 0.66, panelLow: 0.62, archTop: 1.05, archBase: 0.52, archChamfer: 0.22,
  bonnetBack: 0.74, bonnetFlat: 2.02, bonnetUnder: 1.2, bedUnder: 0.84375, bedTop: 0.90625, bedRear: -2.48, bedZ: 0.72, deckFoot: -1.58,
  noseUnder: 1.02, noseTop: 1.06,
  // The face's top is a lattice plane under the nose slope: any higher and the face and the lid draw the same voxels.
  faceTop: 1.03125,
  // The lid's rear edge stands straight under its pins' axis, so no point of it dips as it opens. The pins stand at its
  // top face, this far ahead of the glass: any further back, a pin's drawn voxels turn into the windscreen.
  lidBack: 0.84375, bonnetPin: [self.lidBack, 1.25], bonnetPinZ: 0.90625, pinUnder: 1.21875, bonnetOpens: 55,
  // The crown stands over the opening in the lid's panel, a lattice plane above the panel where the engine ends.
  crown: { x: [0.9375, 1.92], y: [1.25, 1.28125], halfZ: 0.24 },
  // The opening reaches a grain past the engine's top at each end and side, so the lid's edges clear it as they turn.
  engineHole: { x: [0.96875, 1.78125], halfZ: 0.21875 },
  ring: -0.45, seatZ: 0.58, frontSeat: 0.2, rearSeat: -0.88, hullMass: 666, frameMass: 226, doorOpens: 65,
  // The rim round the roof hatch stands from the roof to a lattice plane, so the lid lies flat on it once drawn.
  rimRadius: 0.46, rimTop: 2.03125, hatch: { radius: 0.38, thickness: 0.04, open: 105, massKg: 16 },
}
