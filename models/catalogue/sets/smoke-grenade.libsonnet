local h = import 'packages/thing-authoring-tool/compound.libsonnet';
local paintable = import 'packages/thing-authoring-tool/paintable.libsonnet';
// A smoke can reads by its plain straight canister and the vents in its top, which tell it from the frag grenade's
// ball and the stun grenade's pierced sleeve. The deck is drawn as a hub and spokes so the four vents are real openings
// onto the dark filling, and the vents sit off the spoon so it lies over solid deck.
local radius = 0.032, deck = [0.104, 0.112], vent = [0.0135, 0.0245], ventDegrees = 32;
local round = { sides: null };
local ring(id, slot, r0, r1, y0, y1) = h.turned(id, slot, 'y', [[0, r0], [0, r1], [y1 - y0, r1], [y1 - y0, r0], [0, r0]], [0, y0, 0]) + round;
local spokes = std.flattenArrays([
  local mid = i * 90;
  // Each spoke reaches a millimetre into the hub and the rim, whose round edges its straight chords would leave gaps at.
  h.crescent('spoke-%d' % i, 'body', vent[0] - 0.001, vent[1] + 0.001, mid - 45 + ventDegrees / 2, mid + 45 - ventDegrees / 2, 4, deck[0] + 0.002, deck[1])
  for i in std.range(0, 3)
]);
local pieces = [
  h.disc('body', 'body', radius, 0, deck[0]) + round,
  ring('foot-chime', 'body', radius - 0.003, radius + 0.0015, 0, 0.005),
  ring('deck-rim', 'body', vent[1], radius, deck[0], deck[1]),
  ring('top-chime', 'body', radius - 0.0025, radius + 0.0015, deck[0] + 0.002, deck[1] + 0.003),
  h.disc('filling', 'filling', vent[1], deck[0], deck[0] + 0.002) + round,
  h.disc('hub', 'body', vent[0], deck[0], deck[1]) + round,
  h.disc('band', 'band', radius + 0.0005, 0.082, 0.094) + round,
  h.disc('fuze-neck', 'fuze', 0.008, deck[1], 0.118) + round,
  h.disc('fuze', 'fuze', 0.0115, 0.118, 0.136) + round,
  h.disc('striker', 'fuze', 0.007, 0.136, 0.141) + round,
  h.turned('pin', 'metal', 'z', [[0, 0], [0, 0.0015], [0.0245, 0.0015], [0.0245, 0]], [0.004, 0.128, -0.004]),
  h.turned('pull-ring', 'metal', 'x', [[0, 0.008], [0, 0.0105], [0.0025, 0.0105], [0.0025, 0.008], [0, 0.008]], [0.003, 0.128, 0.0295]) + round,
] + spokes
// The spoon runs from over the striker, past the top chime, down the can on +x.
+ h.bentBar('spoon', 'spoon', [[-0.007, 0.142, 0], [0.012, 0.142, 0], [0.0215, 0.128, 0], [0.0355, 0.116, 0], [0.0355, 0.050, 0]], 0.002, 0.013);
local grenade = h.compound('smoke_grenade', 0.54, pieces, {
  body: 'paint-olive', band: 'paint-red', filling: 'plastic-matte-black', fuze: 'steel-grey', spoon: 'steel-grey', metal: 'steel-bright',
});
[
  paintable.compound(grenade, ['body']) + h.inHand('smoke_grenade', 'body') + {
    title: 'Smoke grenade',
    voxelGrain: 0.002,
    taxonomy: { category: 'weapons', tags: { weapon: ['explosive'], material: ['metal'], setting: ['modern'] } },
  },
]
