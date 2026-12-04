local h = import 'packages/thing-authoring-tool/compound.libsonnet';
// A 21-inch friction-lock baton opened out, the common patrol length: 534 mm and about half a kilogram, its three
// steel sections stepping down from a 22 mm handle tube to a 12 mm solid tip shaft under a 19 mm tip. Each tube's lip
// stands a little proud of the section drawn out of it, so the telescoping reads where a plain rod would not.
local axis = 0.0138; // the foam grip's radius, so the baton lies on its grip
local section(id, slot, x0, profile) = h.turned(id, slot, 'x', profile, [x0, axis, 0]);
local pieces = [
  section('butt-cap', 'cap', -0.2665, [[0, 0], [0, 0.009], [0.003, 0.0125], [0.014, 0.0125], [0.014, 0]]),
  section('grip', 'grip', -0.2525, [[0, 0], [0, 0.0125], [0.004, 0.0138], [0.150, 0.0138], [0.154, 0.0122], [0.154, 0]]),
  section('handle', 'steel', -0.2545, [[0, 0], [0, 0.011], [0.1865, 0.011], [0.1865, 0.0118], [0.1915, 0.0118], [0.1935, 0.0098], [0.1935, 0]]),
  section('middle', 'steel', -0.064, [[0, 0], [0, 0.0085], [0.176, 0.0085], [0.176, 0.0091], [0.180, 0.0091], [0.182, 0.0075], [0.182, 0]]),
  section('shaft', 'steel', 0.114, [[0, 0], [0, 0.006], [0.140, 0.006], [0.140, 0]]),
  section('tip', 'tip', 0.248, [[0, 0], [0, 0.0075], [0.004, 0.0095], [0.012, 0.0095], [0.016, 0.0080], [0.019, 0.0045], [0.0195, 0]]),
];
[
  h.compound('expandable_baton', 0.5, pieces, {
    cap: 'plastic-matte-black', grip: 'rubber-black', steel: 'steel-gunmetal', tip: 'steel-blued',
  }) + { forward: '+x' } + h.gripOn('expandable_baton', 'grip') + {
    // Unrolled as the baseball bat is, the hand in the middle of the foam.
    handling+: { roll: 0, wield: 'onehand' },
    title: 'Expandable baton',
    anchors: { strike: { part: 'expandable_baton', solid: 'tip', fraction: [1, 0.5, 0.5] } },
    voxelGrain: 0.002,
    taxonomy: { category: 'weapons', tags: { weapon: ['blunt'], material: ['metal', 'rubber'], setting: ['modern'] }, keywords: ['police', 'melee'] },
  },
]
