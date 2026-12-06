// Traced from one side photo; see `packages/gun-authoring-tool/docs/sks-export.md`. The gas block and cylinder and the
// front sight are the AKM's families, drawn to the SKS's dimensions through its barrel's section.
local own = {
  receiver: ['barrel', 'bolt-carrier', 'lower', 'stock', 'rear-sight'],
  'gas-cylinder': ['handguard'],
};
{
  format: 1,
  template: 'sks-carbine',
  platform: { id: 'sks', sizeClass: 'sks' },
  calibre: '7.62x39',
  finish: { furniture: 'wood-walnut', metal: 'steel-blued' },
  // The stock and handguard are made in wood and in polymer to one shape, so a copy chooses.
  paintable: ['furniture'],
  assembly: {
    name: 'sks-carbine',
    description: 'Simonov SKS-45 carbine: one-piece walnut stock, fixed ten-round magazine, wooden handguard over the gas cylinder, tangent rear sight, AKM-pattern front sight.',
    root: 'receiver',
    parts: { receiver: { family: 'sks-receiver' } } +
           { [slot]: { family: 'sks-' + slot } for on in std.objectFields(own) for slot in own[on] } +
           {
             'gas-cylinder': { family: 'gas-cylinder' },
             'gas-block': { family: 'gas-block' },
             'front-sight': { family: 'front-sight', params: { style: 'ak' } },
           },
    connections: [{ from: on + '.' + slot, to: slot + '.mount' } for on in std.objectFields(own) for slot in own[on]] + [
      { from: 'receiver.gas-cylinder', to: 'gas-cylinder.rear' },
      { from: 'barrel.gas-block', to: 'gas-block.barrel' },
      { from: 'gas-block.gas-cylinder', to: 'gas-cylinder.front' },
      { from: 'barrel.front-sight', to: 'front-sight.base' },
    ],
  },
  locks: { params: {}, optionalParts: [] },
  status: 'published',
}
