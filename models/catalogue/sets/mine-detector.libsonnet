local h = import 'packages/thing-authoring-tool/compound.libsonnet';
local paintable = import 'packages/thing-authoring-tool/paintable.libsonnet';
// A handheld military mine detector extended to 1.2 m, laid out along x with its search head at +x, resting as it is
// set down: the flat oval head on the ground and the pole sloping up from its yoke to the arm cuff, propped on its
// grip. The head lies across the pole, wider side to side than fore and aft, as it sweeps; the electronics box rides
// the pole ahead of the grip and its cable runs down beside the pole to the head.
local head = { x: 0.50, along: 0.10, across: 0.15 };
local pivot = [0.45, 0.056], butt = [-0.58, 0.165];
local slope = (butt[1] - pivot[1]) / (pivot[0] - butt[0]);
local yAt(x) = pivot[1] + (pivot[0] - x) * slope;
local at(x) = [x, yAt(x)];
// The pole's up direction in the x-y plane, for what rides on top of it.
local up = local n = std.sqrt(1 + slope * slope); [slope / n, 1 / n];
local above(x, by) = [x + up[0] * by, yAt(x) + up[1] * by, 0];
local oval(k) = [
  local t = 2 * std.pi * i / 24;
  [head.across * k * std.cos(t), head.x + head.along * k * std.sin(t)]
  for i in std.range(0, 23)
];
local pieces = [
  h.prism('head-skid', 'bumper', 'y', oval(1), 0, 0.006),
  h.prism('head-shell', 'body', 'y', oval(0.985), 0.006, 0.030),
  h.prism('head-top', 'body', 'y', oval(0.9), 0.030, 0.036),
  h.box('head-boss', 'collar', [0.41, 0.036, -0.025], [0.49, 0.040, 0.025]),
  // The yoke: a cheek either side of the pole's foot, pinned through.
  h.box('yoke-near', 'metal', [0.425, 0.036, 0.012], [0.475, 0.070, 0.018]),
  h.box('yoke-far', 'metal', [0.425, 0.036, -0.018], [0.475, 0.070, -0.012]),
  h.turned('yoke-pin', 'metal', 'z', [[0, 0], [0, 0.006], [0.044, 0.006], [0.044, 0]], [pivot[0], pivot[1], -0.022]),
]
+ h.pipe('pole-lower', 'pole', [at(pivot[0]), at(-0.06)], 0.011)
+ h.pipe('lock-collar', 'collar', [at(-0.04), at(-0.085)], 0.018)
+ h.pipe('pole-upper', 'pole', [at(-0.06), at(butt[0])], 0.016)
+ h.pipe('end-cap', 'collar', [at(butt[0]), at(butt[0] - 0.015)], 0.017)
+ h.pipe('cable', 'cable', [at(-0.13), at(0.36), [0.40, 0.040]], 0.003, 0.022)
+ [
  // The electronics box on top of the pole, its control knob and signal lamp on top and its battery cap behind.
  h.slantBar('electronics', 'body', above(-0.32, 0.046), above(-0.12, 0.046), 0.090, 0.060, [0, 1, 0]),
  local knob = above(-0.16, 0.076); h.disc('control-knob', 'knob', 0.012, knob[1] - 0.004, knob[1] + 0.012, knob[0], 0),
  local lamp = above(-0.27, 0.076); h.disc('signal-lamp', 'lamp', 0.004, lamp[1] - 0.003, lamp[1] + 0.004, lamp[0], 0.025),
  local cap = above(-0.32, 0.046); h.turned('battery-cap', 'knob', 'x', [[0, 0], [0, 0.018], [0.016, 0.018], [0.016, 0]], [cap[0] - 0.016, cap[1], 0]),
  // The pistol grip under the pole and its search switch.
  h.slantBar('grip', 'grip', [-0.43, yAt(-0.43), 0], [-0.47, 0.012, 0], 0.032, 0.036, [1, 0, 0]),
  h.box('search-switch', 'switch', [-0.418, yAt(-0.418) - 0.045, -0.006], [-0.408, yAt(-0.418) - 0.020, 0.006]),
  // The arm cuff over the butt: a moulded half shell under the forearm and a strap closing it on top.
  h.box('cuff-bracket', 'cuff', [-0.600, yAt(-0.545), -0.012], [-0.545, 0.190, 0.012]),
]
+ h.crescent('cuff', 'cuff', 0.045, 0.051, 90, 270, 8, -0.610, -0.540, 0, 0.235, 'x')
+ h.crescent('cuff-strap', 'strap', 0.047, 0.050, 270, 450, 8, -0.600, -0.550, 0, 0.235, 'x');
local detector = h.compound('mine_detector', 3.6, pieces, {
  body: 'polymer-od-green', bumper: 'rubber-black', collar: 'polymer-black', metal: 'steel-parkerized', pole: 'alu-anodized-black',
  cable: 'rubber-black', knob: 'plastic-black', lamp: 'plastic-red', grip: 'rubber-black', switch: 'plastic-yellow', cuff: 'polymer-black',
  strap: 'webbing-olive-dark',
});
[
  paintable.compound(detector, ['body']) + h.gripOn('mine_detector', 'grip') + {
    // Swept low ahead of the user rather than raised like a tool, so it holds unrolled with its head forward.
    handling+: { hold: 'forward', roll: 0 },
    title: 'Mine detector',
    voxelGrain: 0.002,
    taxonomy: { category: 'electrical', keywords: ['military'], tags: { material: ['plastic', 'metal'], setting: ['modern'] } },
  },
]
