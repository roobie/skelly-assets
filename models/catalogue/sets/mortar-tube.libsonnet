local h = import 'packages/thing-authoring-tool/compound.libsonnet';
local paintable = import 'packages/thing-authoring-tool/paintable.libsonnet';
local v = h.vec;
// A light 60 mm infantry mortar set up to fire: a 1.0 m tube at 60 degrees seated in a round base plate, held up by
// a bipod whose traverse screw runs across under the tube's collar and whose elevation column stands on the legs'
// joint. It is laid out along x, the way it fires, so its tube's rise reads in the x-y plane.
local elevationDeg = 60, tubeLength = 1.0, bore = 0.03, wall = 0.009;
local plateRadius = 0.21, plateThick = 0.014;
local along = [std.cos(elevationDeg * std.pi / 180), std.sin(elevationDeg * std.pi / 180), 0];
// Square to the tube in its plane, pointing forward and down, toward the bipod.
local under = [along[1], -along[0], 0];
local breech = [0, 0.075, 0];
local at(s) = v.add(breech, v.mul(along, s));
local below(s, d) = v.add(at(s), v.mul(under, d));
// A round bar from `p` to `q` at any slant: two square bars, the second turned an eighth, so its section is eight-sided.
local slantRod(id, slot, p, q, r) =
  local d = v.unit(v.sub(q, p));
  local side = v.unit(v.cross(d, if std.abs(d[2]) < 0.9 then [0, 0, 1] else [1, 0, 0]));
  local up = v.cross(side, d);
  [
    h.slantBar(id + '-a', slot, p, q, 2 * r * std.cos(std.pi / 8), 2 * r * std.cos(std.pi / 8), side),
    h.slantBar(id + '-b', slot, p, q, 2 * r * std.cos(std.pi / 8), 2 * r * std.cos(std.pi / 8), v.unit(v.add(side, up))),
  ];
// A hollow round tube from `s0` to `s1` along the mortar's axis, `r` across and `t` thick: a ring of `sides` flat staves,
// so the bore stays open where a solid bar would fill it.
local barrel(prefix, slot, s0, s1, r, t, sides=12) =
  local side = [0, 0, 1], up = v.cross(side, along);
  [
    local a = 2 * std.pi * i / sides;
    local n = v.add(v.mul(up, std.cos(a)), v.mul(side, std.sin(a)));
    local off = v.mul(n, r - t / 2);
    h.slantBar('%s-%d' % [prefix, i], slot, v.add(at(s0), off), v.add(at(s1), off), 2 * r * std.tan(std.pi / sides) + 0.002, t, n)
    for i in std.range(0, sides - 1)
  ];
// The bipod: the traverse screw's housing across under the collar, the elevation column down from it to the legs'
// joint, and two legs spread to their feet.
local traverse = below(0.6, 0.075);
local joint = [0.45, 0.24, 0];
local foot(sz) = [0.56, 0.012, sz * 0.25];
local legAt(sz, f) = v.add(joint, v.mul(v.sub(foot(sz), joint), f));
local pieces = [
  // The base plate: a round plate crowned toward its middle with a rolled rim, ribs out from the socket the tube's base
  // cap turns in, and a carrying handle at its back.
  h.turned('plate', 'plate', 'y', [[0, 0], [0, plateRadius], [plateThick, plateRadius], [plateThick + 0.012, plateRadius - 0.05], [plateThick + 0.012, 0]]) + { sides: 24 },
  h.turned('plate-rim', 'plate', 'y', [[0, plateRadius - 0.012], [0, plateRadius + 0.004], [plateThick + 0.006, plateRadius + 0.004], [plateThick + 0.006, plateRadius - 0.012], [0, plateRadius - 0.012]]) + { sides: 24 },
  h.cylinder('socket', 'fitting', 'y', 0.055, plateThick, 0.06),
  h.ball('socket-cup', 'fitting', 0.045, 0, 0.065, 0, 0.6),
  h.cylinder('carry-handle-post', 'fitting', 'y', 0.008, plateThick, 0.05, [0, -plateRadius + 0.03]),
  h.box('carry-handle', 'fitting', [-plateRadius + 0.022, 0.05, -0.06], [-plateRadius + 0.038, 0.06, 0.06]),
]
+ [
  local a = std.pi * (i + 0.5) / 3;
  local r0 = 0.05, r1 = plateRadius - 0.01;
  h.slantBar('rib-%d' % i, 'plate', [r0 * std.cos(a), plateThick + 0.008, r0 * std.sin(a)], [r1 * std.cos(a), plateThick + 0.008, r1 * std.sin(a)], 0.012, 0.016, [0, 1, 0])
  for i in std.range(0, 5)
]
// The tube: a base cap seated in the socket, the bore, cooling rings round its breech end and a reinforced muzzle.
+ slantRod('base-cap', 'fitting', at(-0.01), at(0.09), 0.042)
+ barrel('tube', 'body', 0.09, tubeLength, bore + wall, wall)
+ std.flattenArrays([barrel('fin-%d' % k, 'body', 0.14 + k * 0.045, 0.155 + k * 0.045, bore + wall + 0.007, 0.012) for k in std.range(0, 5)])
+ barrel('muzzle', 'fitting', tubeLength - 0.03, tubeLength, bore + wall + 0.004, wall + 0.004)
// The collar clamped round the tube and the two recoil cylinders either side of it that tie it to the bipod.
+ barrel('collar', 'bipod', 0.56, 0.66, bore + wall + 0.012, 0.014)
+ std.flattenArrays([
  slantRod('recoil-' + side[0], 'bipod', v.add(below(0.5, 0.035), [0, 0, side[1] * 0.055]), v.add(below(0.64, 0.035), [0, 0, side[1] * 0.055]), 0.014)
  for side in [['left', -1], ['right', 1]]
])
+ [
  h.slantBar('yoke', 'bipod', below(0.6, 0.03), traverse, 0.09, 0.03, [0, 0, 1]),
  h.turned('traverse', 'bipod', 'z', [[0, 0], [0, 0.02], [0.24, 0.02], [0.24, 0]], v.add(traverse, [0, 0, -0.12])),
  h.turned('traverse-wheel', 'bipod', 'z', [[0, 0], [0, 0.038], [0.01, 0.038], [0.01, 0]], v.add(traverse, [0, 0, 0.12])),
  h.box('traverse-crank', 'grip', v.add(traverse, [0.02, -0.004, 0.13]), v.add(traverse, [0.032, 0.008, 0.165])),
]
+ slantRod('elevation', 'bipod', traverse, joint, 0.017)
+ [
  h.turned('elevation-wheel', 'bipod', 'y', [[0, 0], [0, 0.035], [0.01, 0.035], [0.01, 0]], v.add(joint, [0, 0.02, 0])),
  h.box('elevation-crank', 'grip', v.add(joint, [0.024, 0.03, -0.006]), v.add(joint, [0.036, 0.065, 0.006])),
]
+ std.flattenArrays([
  slantRod('leg-' + side[0], 'bipod', joint, foot(side[1]), 0.013)
  + [h.box('foot-' + side[0], 'bipod', v.add(foot(side[1]), [-0.025, -0.012, -0.02]), v.add(foot(side[1]), [0.025, 0.0, 0.02]))]
  for side in [['left', -1], ['right', 1]]
])
// The spread chain that keeps the legs from splaying, and the sight on the left of the yoke.
+ [
  h.slantBar('spread-chain', 'bipod', legAt(-1, 0.6), legAt(1, 0.6), 0.012, 0.008, [0, 1, 0]),
  h.box('sight-mount', 'bipod', v.add(traverse, [-0.012, -0.012, -0.15]), v.add(traverse, [0.012, 0.03, -0.12])),
  h.box('sight', 'sight', v.add(traverse, [-0.04, 0.03, -0.165]), v.add(traverse, [0.03, 0.075, -0.125])),
  h.cylinder('sight-scope', 'sight', 'x', 0.012, traverse[0] - 0.07, traverse[0] - 0.04, [traverse[1] + 0.06, traverse[2] - 0.145]),
];
local mortar = h.compound('mortar_tube', 21, pieces, {
  body: 'paint-olive', fitting: 'steel-parkerized', plate: 'paint-olive', bipod: 'steel-parkerized',
  grip: 'polymer-black', sight: 'polymer-black',
});
[
  paintable.compound(mortar, ['body']) + {
    forward: '+x',
    title: 'Light mortar',
    // Set up on the ground, so it is placed by the middle of the base plate's underside.
    anchors: { support: { part: 'mortar_tube', solid: 'plate', fraction: [0.5, 0, 0.5] } },
    voxelGrain: 0.004,
    taxonomy: { category: 'weapons', tags: { weapon: ['cannon'], material: ['metal'], setting: ['modern'] }, keywords: ['military'] },
  },
]
