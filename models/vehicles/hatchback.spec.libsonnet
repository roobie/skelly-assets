// The intact hatchback's figures that its parts (models/kits/vehicle-parts.libsonnet) and blueprint
// (models/vehicle-blueprints/hatchback.json) do not draw.
{
  // The coolant boxes sit one grain inside the block and a quarter of the core thickness inside the
  // radiator. Cap their separation distances here so other vehicles keep their own seating limits.
  coolantDepth: { engine: 0.28875, radiator: 0.046875 },
  // Built fittings without declared ballast, to a tenth of a kilogram. Refresh both when a row or its position
  // changes. tools/test/vehicle-kerb.test.mjs checks them against the exported centres.
  weighed: { kg: 829.6, frontKg: 485.7 },
  // The kerb weight the car is held to, and the range of its total and of the share on its front axle the owner ruled
  // (D-SUJLSJ5KRKNZAG55): the middle of its DIN class's kerb band (D-AI5TEANXXWCOXNEN), not a named reference.
  kerb: { kg: 1084, range: [1068, 1100], frontShare: [0.60, 0.63] },
}
