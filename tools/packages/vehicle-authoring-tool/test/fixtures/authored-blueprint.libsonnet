// A blueprint authored with the helper shapes of `models/vehicles/site.libsonnet`: a mirrored pair
// and one height shared by three fittings.
local fitting(id, part, at, supportedBy=[]) =
  { id: id, part: part, at: at, supportedBy: supportedBy };
local pair(id, part, at, shared) = [
  fitting(id + '_near', part, at, shared),
  fitting(id + '_far', part, [at[0], at[1], 0 - at[2]], shared) + { mirror: true },
];

{
  blueprint(height):: {
    id: 'vat_fx_authored',
    name: 'VAT authored fixture',
    fittings: [
      fitting('frame', 'vat_fx_frame', [0, 0, 0]),
      fitting('rail', 'vat_fx_panel', [0.5, height, 0], ['frame']),
    ] + pair('plate', 'vat_fx_panel', [1, height, 0.4], ['frame']),
  },
}
