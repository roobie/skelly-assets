local h = import 'packages/thing-authoring-tool/compound.libsonnet';
local paintable = import 'packages/thing-authoring-tool/paintable.libsonnet';
local v = h.vec;
// A steel anti-tank obstacle: three 1.9 m lengths of 120 x 12 mm angle crossed square to one another at their middles,
// standing on three ends with the other three raised. It stands taller than a tank's belly is off the ground, so a tank
// that drives onto it rides up and is lifted off its tracks.
local length = 1.9, flange = 0.12, thick = 0.012;
// Square to one another, each beam rises 1/sqrt(3) of its length, so the beam axes top out at 1.1 m, and the
// flanges stand (flange + thick) / sqrt(3) above them: the obstacle is about 1.2 m tall.
local height = length / std.sqrt(3);
local centre = [0, height / 2, 0];
// Three angles of mild steel, to the kilogram.
local steelDensity = 7850;
local massKg = std.round(3 * length * (2 * flange - thick) * thick * steelDensity);
// The three beams' rising directions, a third of a turn apart round the vertical.
local beam(i) =
  local a = std.pi / 2 + 2 * std.pi * i / 3;
  v.add([0, 1 / std.sqrt(3), 0], v.mul([std.cos(a), 0, std.sin(a)], std.sqrt(2 / 3)));
// An angle along beam `i`: its corner on the beam's axis, and its two flanges along the other two beams, so the angles
// overlap where they cross, as if welded, and every flange opens upward from the ends the obstacle stands on.
local angle(i) =
  local d = beam(i), p = beam((i + 1) % 3), q = beam((i + 2) % 3);
  local ends = [v.sub(centre, v.mul(d, length / 2)), v.add(centre, v.mul(d, length / 2))];
  local flangeBar(name, normal, out) =
    local off = v.add(v.mul(out, flange / 2), v.mul(normal, thick / 2));
    h.slantBar('beam-%d-%s' % [i, name], 'body', v.add(ends[0], off), v.add(ends[1], off), flange, thick, normal);
  [flangeBar('a', p, q), flangeBar('b', q, p)];
local hedgehog = h.compound('czech_hedgehog', massKg, std.flattenArrays([angle(i) for i in std.range(0, 2)]), {
  body: 'steel-grey',
});
[
  paintable.compound(hedgehog, ['body']) + {
    title: 'Czech hedgehog',
    // Set down on its three standing ends, so it is placed by the point on the ground under its crossing.
    anchors: { support: { part: 'czech_hedgehog', at: [0, 0, 0] } },
    voxelGrain: 0.006,
    taxonomy: { category: 'structures', tags: { material: ['metal'], setting: ['modern'] }, keywords: ['military'] },
  },
]
