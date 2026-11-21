// Traced from one side photo; see `packages/gun-authoring-tool/docs/sks-export.md`. The gas block and cylinder are the
// AKM's, fitted to the SKS barrel through its section.
local own = {
  receiver: ['barrel', 'bolt-carrier', 'lower', 'stock', 'rear-sight'],
  barrel: ['front-sight'],
  'gas-cylinder': ['handguard'],
};
{
  format: 1,
  template: 'sks-carbine',
  platform: { id: 'sks', sizeClass: 'sks' },
  calibre: '7.62x39',
  finish: { furniture: 'wood-walnut', metal: 'steel-blued' },
  assembly: {
    name: 'sks-carbine',
    description: 'Simonov SKS-45 carbine: one-piece walnut stock, fixed ten-round magazine, wooden handguard over the gas cylinder, tangent rear sight, hooded front sight.',
    root: 'receiver',
    parts: { receiver: { family: 'sks-receiver' } } +
           { [slot]: { family: 'sks-' + slot } for on in std.objectFields(own) for slot in own[on] } +
           { 'gas-cylinder': { family: 'gas-cylinder' }, 'gas-block': { family: 'gas-block' } },
    connections: [{ from: on + '.' + slot, to: slot + '.mount' } for on in std.objectFields(own) for slot in own[on]] + [
      { from: 'receiver.gas-cylinder', to: 'gas-cylinder.rear' },
      { from: 'barrel.gas-block', to: 'gas-block.barrel' },
      { from: 'gas-block.gas-cylinder', to: 'gas-cylinder.front' },
    ],
  },
  locks: { params: {}, optionalParts: [] },
  status: 'published',
}
