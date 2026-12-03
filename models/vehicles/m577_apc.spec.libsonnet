// Reference-led silhouette study, not surveyed M577 dimensions. +x forward, +y up, +z near.
local r = import 'm577_apc.reference.json';
local scale = r.scale.nominalWheelDiameterM / r.scale.wheelDiameterPx;
local mid = (r.side.frontWheel[0] + r.side.rearWheel[0]) / 2;
{
  local s = self,
  reference: r,
  paint: 'steel-plate',
  grain: 0.02,
  metresPerPixel: scale,
  wheel: { radius: r.scale.nominalWheelDiameterM/2, width: 0.58, rim: 0.55, z: 1.43 },
  axles: [(mid-r.side.frontWheel[0])*scale, (mid-r.side.rearWheel[0])*scale],
  front: (mid-r.side.noseTip[0])*scale,
  rear: (mid-r.side.rearBody[0])*scale,
  half: 1.55, // Width is a perspective-view hypothesis, not a side-view measurement.
  belly: 0.24,
  cab: 3.60,
  sideHeight(x):: if x <= 0.95 then 1.78 else if x < 1.30 then 1.78-(x-0.95)/0.35*0.16
    else if x <= self.cab then 1.62 else 1.62-(x-self.cab)/(self.front-self.cab)*0.60,
  arches: [
    { x: s.axles[0], half: 0.86, crownHalf: 0.45, shoulder: 1.05, crown: 1.55 },
    { x: s.axles[1], half: 0.86, crownHalf: 0.45, shoulder: 1.05, crown: 1.70 },
  ],
  nose: { footX: 4.46, footY: 0.35, tipY: 1.02, glassLow: 1.43, glassHigh: 1.62 },
  // A compact rear bend clears the roof corner; the running path sits above the deck on feet.
  rail: { x: s.rear+0.06, y: 1.80, inner: [0.28,0.24], outer: [0.43,0.30], z: 0.42, low: 0.24 },
  turret: { x: -1.80, bottom: 2.28, top: 2.76 },
  // The supplied image shows the source -z side; the unshown opposite flank is provisional.
  visibleSide: -1,
}
