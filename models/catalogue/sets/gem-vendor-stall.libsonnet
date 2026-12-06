// A gem vendor's market stall: a plank counter under a striped awning on four posts, its gems set out on a velvet
// runner and a stepped riser, with crystals standing behind them. It is a fixture a merchant stands behind, so it
// faces +z, stands on y = 0 and is centred on its footprint. Every measure is in `stall`, so the counter, the frame
// and the awning move together.
local taxonomy = import 'tools/jsonnet/lib/taxonomy.libsonnet';
local h = import 'packages/thing-authoring-tool/compound.libsonnet';
local box = h.box;

// Metres and kilograms.
local stall = {
  // The footprint the posts stand on, and their section.
  width: 1.5, depth: 1.0, post: 0.06,
  // The posts' heights: the awning falls from the back pair to the front pair.
  back: 2.14, front: 1.88,
  // The counter stands between the front posts and runs `counter.depth` back from them. Its top overhangs its frame.
  counter: { height: 0.9, depth: 0.56, top: 0.04, over: 0.03, leg: 0.06, apron: 0.1, plank: 0.02, planks: 7, shelf: 0.3 },
  // The awning's cloth, how far it overhangs the frame at the front, back and sides, its stripes across the width and
  // the valance hanging from its front edge in as many tongues.
  awning: { thick: 0.02, front: 0.16, back: 0.04, side: 0.06, stripes: 9, valance: 0.14 },
  // A rail joins each pair of posts under the cloth.
  rail: 0.05,
  // The velvet runner along the counter's top, and the riser of two steps at its back.
  runner: { width: 1.1, depth: 0.42, thick: 0.01 },
  riser: { width: 0.9, depth: 0.12, height: 0.08 },
  mass: 64,
};

local w = stall.width / 2, d = stall.depth / 2, p = stall.post;
local c = stall.counter;
// The counter's frame runs from the front posts back.
local counterBack = d - c.depth;
local top = c.height;

// A post standing at a corner of the footprint, `sx` and `sz` choosing which, `tall` high.
local post(sx, sz, tall) =
  box('post-%d-%d' % [(sx + 1) / 2, (sz + 1) / 2], 'frame',
      [std.min(sx * w, sx * (w - p)), 0, std.min(sz * d, sz * (d - p))],
      [std.max(sx * w, sx * (w - p)), tall, std.max(sz * d, sz * (d - p))]);

// The awning's slope: its underside's height at depth `z`, falling from the back posts' tops to the front posts'.
local fall = (stall.back - stall.front) / (stall.depth - p);
local under(z) = stall.back - fall * (z + d - p);
// The slope's unit normal, upward.
local slope = { local n = std.sqrt(1 + fall * fall), up: [0, 1 / n, fall / n], offset(y, z): (y + fall * z) / n };

// One stripe of the awning, from x0 to x1: a slab lying on the slope, cut square at the front and back.
local stripe(i, x0, x1) =
  local a = stall.awning, z0 = -d - a.back, z1 = d + a.front;
  h.clipped('awning-%d' % i, if i % 2 == 0 then 'cloth' else 'stripe',
            [x0, under(z1) - 0.01, z0], [x1, under(z0) + a.thick + 0.01, z1], [
              { normal: slope.up, offset: slope.offset(under(0) + a.thick, 0) },
              { normal: [-v for v in slope.up], offset: -slope.offset(under(0), 0) },
            ]);

// A cut gem standing on its table, crown down, as a jeweller shows a loose stone: `r` at its girdle. Slot: its own.
local gem(id, slot, x, z, y0, r) =
  h.turned(id, slot, 'y', [[0, 0], [0, r * 0.55], [r * 0.28, r], [r * 0.4, r], [r * 1.25, 0]], [x, y0, z]) + { sides: 8 };
// A crystal point `tall`, eight-sided and `r` across, standing on y0.
local crystal(id, slot, x, z, y0, r, tall) =
  h.turned(id, slot, 'y', [[0, 0], [0, r], [tall * 0.72, r], [tall, 0]], [x, y0, z]) + { sides: 8 };

taxonomy.inherit({ category: 'furniture', tags: { material: ['wood', 'fabric'], setting: ['medieval', 'fantasy'] } }, [
  // A gem vendor's stall on a footprint of 1.5 by 1 m, 2.16 m to the awning's back edge: a counter 0.9 m tall across the
  // front, a striped awning falling toward the customer, and on the counter a velvet runner with six cut gems on a
  // riser and in front of it, a cluster of glowing crystals at one end and a brass-bound coffer at the other.
  local a = stall.awning, r = stall.runner, s = stall.riser;
  local runnerTop = top + r.thick;
  // The riser stands at the back of the runner; the gems on its two steps and in a row before it.
  local riserBack = counterBack + c.over + 0.04;
  local stepTop(i) = runnerTop + s.height * (2 - i) / 2;
  local stepZ(i) = riserBack + s.depth * (i + 0.5);
  local frontRow = riserBack + 2 * s.depth + 0.08;
  h.compound('gem_vendor_stall', stall.mass, [
    post(sx, -1, stall.back)
    for sx in [-1, 1]
  ] + [
    post(sx, 1, stall.front)
    for sx in [-1, 1]
  ] + [
    // The rails under the cloth: one across the back, one across the front and one down each side on the slope.
    box('rail-back', 'frame', [-w + p, stall.back - stall.rail, -d], [w - p, stall.back, -d + p]),
    box('rail-front', 'frame', [-w + p, stall.front - stall.rail, d - p], [w - p, stall.front, d]),
  ] + [
    h.clipped('rail-side-%d' % ((sx + 1) / 2), 'frame',
              [std.min(sx * w, sx * (w - p)), stall.front - stall.rail - 0.01, -d + p],
              [std.max(sx * w, sx * (w - p)), stall.back + 0.01, d - p], [
                { normal: slope.up, offset: slope.offset(under(0), 0) },
                { normal: [-v for v in slope.up], offset: -slope.offset(under(0) - stall.rail, 0) },
              ])
    for sx in [-1, 1]
  ] + [
    local span = (stall.width + 2 * a.side) / a.stripes, x0 = -w - a.side + i * span;
    stripe(i, x0, x0 + span)
    for i in std.range(0, a.stripes - 1)
  ] + [
    // The valance: a tongue under each stripe, in the other colour, the outer ones shorter.
    local span = (stall.width + 2 * a.side) / a.stripes, x0 = -w - a.side + i * span, z1 = d + a.front;
    local drop = a.valance * (if i % 2 == 0 then 1 else 0.7);
    box('valance-%d' % i, if i % 2 == 0 then 'stripe' else 'cloth',
        [x0, under(z1) - drop, z1 - a.thick], [x0 + span, under(z1) + a.thick / 2, z1])
    for i in std.range(0, a.stripes - 1)
  ] + [
    // The counter: a leg at each back corner, the front posts for its front legs, an apron under the top, a front of
    // upright planks, a shelf below for stock and the top board.
    box('leg-%d' % ((sx + 1) / 2), 'frame',
        [std.min(sx * (w - p), sx * (w - p - c.leg)), 0, counterBack], [std.max(sx * (w - p), sx * (w - p - c.leg)), top - c.top, counterBack + c.leg])
    for sx in [-1, 1]
  ] + [
    box('apron-back', 'frame', [-w + p + c.leg, top - c.top - c.apron, counterBack], [w - p - c.leg, top - c.top, counterBack + c.plank]),
    box('shelf', 'board', [-w + p, c.shelf, counterBack], [w - p, c.shelf + c.plank, d - p - c.plank]),
    box('top', 'board', [-w - c.over, top - c.top, counterBack - c.over], [w + c.over, top, d + c.over]),
  ] + [
    box('side-%d' % ((sx + 1) / 2), 'board',
        [std.min(sx * (w - p), sx * (w - p + c.plank)) - (if sx > 0 then c.plank else 0), 0.04, counterBack + c.leg],
        [std.max(sx * (w - p), sx * (w - p + c.plank)) - (if sx > 0 then c.plank else 0), top - c.top, d - p])
    for sx in [-1, 1]
  ] + [
    // The front's planks stand a hair apart, so the joints between them show, and alternate between two depths.
    local span = (stall.width - 2 * p) / c.planks, x0 = -w + p + i * span;
    box('plank-%d' % i, 'board', [x0 + 0.004, 0.04, d - p - c.plank - (if i % 2 == 0 then 0 else 0.006)], [x0 + span - 0.004, top - c.top, d - p - (if i % 2 == 0 then 0 else 0.006)])
    for i in std.range(0, c.planks - 1)
  ] + [
    box('runner', 'velvet', [-r.width / 2, top, riserBack - 0.02], [r.width / 2, runnerTop, riserBack - 0.02 + r.depth]),
    // The runner's ends hang over nothing: gold fringe closes each.
    box('fringe-0', 'gilt', [-r.width / 2 - 0.02, top, riserBack - 0.02], [-r.width / 2, runnerTop, riserBack - 0.02 + r.depth]),
    box('fringe-1', 'gilt', [r.width / 2, top, riserBack - 0.02], [r.width / 2 + 0.02, runnerTop, riserBack - 0.02 + r.depth]),
    box('riser-0', 'velvet-dark', [-s.width / 2, runnerTop, riserBack], [s.width / 2, stepTop(0), riserBack + s.depth]),
    box('riser-1', 'velvet-dark', [-s.width / 2, runnerTop, riserBack + s.depth], [s.width / 2, stepTop(1), riserBack + 2 * s.depth]),
    // Six cut gems, fist-sized so they read from a game's camera: three on the riser's high step, two on its low one and the largest alone at the front.
    gem('gem-ruby', 'ruby', -0.3, stepZ(0), stepTop(0), 0.053),
    gem('gem-sapphire', 'sapphire', -0.08, stepZ(0), stepTop(0), 0.06),
    gem('gem-emerald', 'emerald', 0.14, stepZ(0), stepTop(0), 0.053),
    gem('gem-amethyst', 'amethyst', -0.2, stepZ(1), stepTop(1), 0.06),
    gem('gem-citrine', 'citrine', 0.04, stepZ(1), stepTop(1), 0.053),
    gem('gem-diamond', 'diamond', -0.06, frontRow, runnerTop, 0.075),
    // A cluster of glowing crystal points at the customer's right of the riser, on a slab of their mother rock.
    box('cluster-rock', 'rock', [0.3, runnerTop, riserBack + 0.02], [0.5, runnerTop + 0.03, riserBack + 0.2]),
    crystal('crystal-0', 'glow', 0.4, riserBack + 0.1, runnerTop + 0.03, 0.03, 0.22),
    crystal('crystal-1', 'glow', 0.34, riserBack + 0.15, runnerTop + 0.03, 0.022, 0.14),
    crystal('crystal-2', 'glow', 0.46, riserBack + 0.07, runnerTop + 0.03, 0.02, 0.12),
    crystal('crystal-3', 'glow-blue', 0.45, riserBack + 0.16, runnerTop + 0.03, 0.018, 0.09),
    // A small coffer at the other end, its lid shut and bound in brass.
    box('coffer', 'coffer', [-0.62, top, counterBack + 0.06], [-0.4, top + 0.1, counterBack + 0.22]),
    box('coffer-lid', 'coffer', [-0.63, top + 0.1, counterBack + 0.05], [-0.39, top + 0.14, counterBack + 0.23]),
    box('coffer-band-0', 'gilt', [-0.585, top, counterBack + 0.055], [-0.565, top + 0.145, counterBack + 0.225]),
    box('coffer-band-1', 'gilt', [-0.455, top, counterBack + 0.055], [-0.435, top + 0.145, counterBack + 0.225]),
    box('coffer-lock', 'gilt', [-0.525, top + 0.07, counterBack + 0.22], [-0.495, top + 0.11, counterBack + 0.232]),
  ], {
    frame: 'wood-walnut',
    board: 'wood-oak',
    cloth: 'cloth-crimson',
    stripe: 'cloth-cream',
    velvet: 'velvet-red',
    'velvet-dark': 'velvet-black',
    gilt: 'brass-polished',
    ruby: 'gem-red',
    sapphire: 'gem-blue',
    emerald: 'gem-green',
    amethyst: 'gem-purple',
    citrine: 'gem-citrine',
    diamond: 'gem-clear',
    rock: 'stone-grey',
    glow: 'crystal-glow-violet',
    'glow-blue': 'crystal-glow-blue',
    coffer: 'wood-walnut',
  }) + { title: "Gem vendor's stall", voxelGrain: 0.01 },
])
