local h = import 'packages/thing-authoring-tool/compound.libsonnet';
local paintable = import 'packages/thing-authoring-tool/paintable.libsonnet';
// A one-person door ram 610 mm long and 16 kg, lying along x with its striking face at +x: a 100 mm steel tube
// welded to a wider, heavier flat-faced head, and two looped handles on top over its rear two thirds, so the user
// swings it level from the hip, hands one behind the other, with the head well clear of them. The head and rear cap
// stand proud of the tube so it rests on their rims, not on the handles.
local axis = 0.07, tubeTop = axis + 0.05, gripY = tubeTop + 0.075;
// A loop handle over the tube from `x0` to `x1`, its rubber grip sleeve along the top run.
local handle(id, x0, x1) = h.pipe(id, 'handle', [[x0, tubeTop - 0.008], [x0 + 0.022, gripY], [x1 - 0.022, gripY], [x1, tubeTop - 0.008]], 0.011)
                           + [h.cylinder(id + '-grip', 'grip', 'x', 0.017, x0 + 0.028, x1 - 0.028, [gripY, 0])];
local pieces = [
  h.cylinder('tube', 'body', 'x', 0.05, -0.29, 0.24, [axis, 0]),
  h.turned('rear-cap', 'cap', 'x', [[0, 0], [0, 0.048], [0.005, 0.056], [0.016, 0.056], [0.016, 0]], [-0.305, axis, 0]),
  // The head: a tapered weld neck flaring from the tube into a 140 mm striking block chamfered at its face.
  h.turned('neck', 'face', 'x', [[0, 0], [0, 0.052], [0.025, 0.066], [0.025, 0]], [0.23, axis, 0]),
  h.turned('face', 'face', 'x', [[0, 0], [0, 0.07], [0.04, 0.07], [0.05, 0.062], [0.05, 0]], [0.255, axis, 0]),
] + handle('rear-handle', -0.275, -0.125) + handle('fore-handle', -0.045, 0.105);
local ram = h.compound('door_ram', 16, pieces, {
  body: 'paint-charcoal', cap: 'steel-grey', face: 'steel-bright', handle: 'steel-grey', grip: 'rubber-black',
});
[
  paintable.compound(ram, ['body']) + {
    title: 'Door ram',
    forward: '+x',
    // Its grip and swing fit no class; widegrip is the closer stand-in.
    handling: { part: 'door_ram', solid: 'rear-handle-grip', fraction: [0.5, 0.5, 0.5], turn: [0, 0, 0], hold: 'forward', roll: 0, wield: 'widegrip' },
    anchors: { strike: { part: 'door_ram', solid: 'face', fraction: [1, 0.5, 0.5] } },
    voxelGrain: 0.004,
    taxonomy: { category: 'tools', keywords: ['police'], tags: { material: ['metal'], setting: ['modern'] } },
  },
]
