local h = import 'packages/thing-authoring-tool/compound.libsonnet';
local paintable = import 'packages/thing-authoring-tool/paintable.libsonnet';
// A directional mine reads by its case bowed out toward its target, which tells it from a buried pressure mine. It
// faces its target, so its convex face is its front on +z, and it stands on scissor legs with the sight and the two
// detonator wells on top, where its user aims and arms it.
local length = 0.216, height = 0.083, thick = 0.035, bow = 0.012, strips = 11;
local bottom = 0.060, top = bottom + height;
// The case's middle along z at x: its faces bow forward by `bow` at the centre against its ends.
local mid(x) = bow * (1 - std.pow(2 * x / length, 2)) - bow / 2;
// Prisms must be convex, so the bowed case is drawn as upright strips whose faces follow the bow.
local strip(i) =
  local xa = -length / 2 + i * length / strips, xb = xa + length / strips;
  h.prism('case-%d' % i, 'body', 'y', [
    [mid(xa) - thick / 2, xa],
    [mid(xb) - thick / 2, xb],
    [mid(xb) + thick / 2, xb],
    [mid(xa) + thick / 2, xa],
  ], bottom, top);
local well(id, x) = [
  h.cylinder(id + '-collar', 'body', 'y', 0.0085, top - 0.001, top + 0.004, [mid(x), x]) + { sides: null },
  h.cylinder(id + '-plug', 'plug', 'y', 0.0065, top + 0.004, top + 0.011, [mid(x), x]) + { sides: null },
];
// Each pair of legs crosses at its pivot under the case and splays fore and aft to its feet.
local legX = 0.084, pivot = bottom - 0.004, splay = 0.034;
local legs(id, x) = [
  h.slantBar(id + '-fore', 'legs', [x, bottom + 0.006, mid(x) - 0.004], [x, 0, mid(x) + splay], 0.009, 0.003, [0, 0, 1]),
  h.slantBar(id + '-aft', 'legs', [x, bottom + 0.006, mid(x) + 0.004], [x, 0, mid(x) - splay], 0.009, 0.003, [0, 0, 1]),
  h.cylinder(id + '-pivot', 'legs', 'x', 0.003, x - 0.007, x + 0.007, [pivot, mid(x)]) + { sides: null },
];
local pieces = [strip(i) for i in std.range(0, strips - 1)]
+ well('left-well', 0.062) + well('right-well', -0.062)
+ legs('left-legs', legX) + legs('right-legs', -legX)
+ [
  // A slit sight: two leaves along z on a base, the slit between them laid on the target.
  h.box('sight-base', 'sight', [-0.008, top - 0.001, mid(0) - 0.008], [0.008, top + 0.003, mid(0) + 0.008]),
  h.box('sight-left', 'sight', [0.002, top + 0.003, mid(0) - 0.007], [0.006, top + 0.014, mid(0) + 0.007]),
  h.box('sight-right', 'sight', [-0.006, top + 0.003, mid(0) - 0.007], [-0.002, top + 0.014, mid(0) + 0.007]),
];
local mine = h.compound('directional_mine', 1.58, pieces, {
  body: 'polymer-od-green', plug: 'plastic-matte-black', sight: 'plastic-matte-black', legs: 'steel-parkerized',
});
[
  paintable.compound(mine, ['body']) + h.inHand('directional_mine', 'case-%d' % std.floor(strips / 2)) + {
    title: 'Directional mine',
    // The ground between its four feet, where it is set down.
    anchors: { support: { part: 'directional_mine', at: [0, 0, mid(legX)] } },
    voxelGrain: 0.002,
    taxonomy: { category: 'weapons', tags: { weapon: ['explosive', 'trap'], material: ['plastic', 'metal'], setting: ['modern'] } },
  },
]
