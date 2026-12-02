// A generic single-handed sailing dinghy of about 4.2 m, rigged and sailing: a closed-deck hull with an open cockpit,
// a cat rig held by thin shrouds and a forestay, a daggerboard down through its trunk and a kick-up
// rudder down on the transom. Bow on +z, keel at y = 0, so the board and rudder reach below the frame's floor as they do
// below the waterline. The rig stands 6 m above the deck, so the hull, the spars and sail, the foils and the thin
// rigging are parts of their own: one part spanning all of them would voxelize a box of tens of millions of cells.
local h = import 'packages/thing-authoring-tool/compound.libsonnet';
local paintable = import 'packages/thing-authoring-tool/paintable.libsonnet';

// Metres. Each hull station is its half-beam at the sheer `b`, keel height `keel` and sheer height `sheer` at `z`, from
// the transom to the stem; the keel rockers up toward the bow and a little toward the transom.
local measures = {
  stations: [
    { z: -2.1, b: 0.5, keel: 0.07, sheer: 0.36 },
    { z: -1.6, b: 0.6, keel: 0.035, sheer: 0.365 },
    { z: -1.0, b: 0.67, keel: 0.01, sheer: 0.37 },
    { z: -0.4, b: 0.69, keel: 0, sheer: 0.375 },
    { z: 0.2, b: 0.68, keel: 0, sheer: 0.38 },
    { z: 0.7, b: 0.63, keel: 0.015, sheer: 0.39 },
    { z: 1.2, b: 0.53, keel: 0.045, sheer: 0.4 },
    { z: 1.6, b: 0.4, keel: 0.09, sheer: 0.415 },
    { z: 1.9, b: 0.25, keel: 0.15, sheer: 0.43 },
    { z: 2.1, b: 0.03, keel: 0.27, sheer: 0.45 },
  ],
  // A section's side from keel to sheer as [share of half-beam, share of depth]: a flat bilge amidships, a vee forward,
  // blended between `vee.from` and `vee.to` along z. The deck crowns `crown` over the sheer on the centre line.
  section: {
    flat: [[0, 0], [0.45, 0.07], [0.8, 0.22], [0.96, 0.48], [1, 1]],
    vee: [[0, 0], [0.4, 0.2], [0.72, 0.42], [0.92, 0.68], [1, 1]],
    from: 0.6,
    to: 2.1,
  },
  crown: 0.025,
  // The rubbing strake round the sheer: its share of depth below the sheer, and how proud it stands.
  strake: { from: 0.88, proud: 0.02 },
  // The cockpit well between its aft and fore ends on z, `half` its half-width, its floor at `floor`.
  cockpit: { aft: -1.45, fore: 0.45, half: 0.32, floor: 0.19, sole: 0.012 },
  // The daggerboard's trunk at the cockpit's fore end, and the board through it, `chord` long on z.
  board: { aft: 0.11, chord: 0.3, half: 0.014, top: 0.5, tip: -0.85, trunk: { wall: 0.03, half: 0.045, top: 0.36 } },
  // The mast stands at `mast.z`; the boom's gooseneck sits at `boom.y` and its end reaches `boom.end`.
  mast: { z: 1.2, foot: 0.3, top: 6.4, radius: 0.032, tipRadius: 0.02, taperFrom: 4 },
  boom: { y: 1.15, end: -1.55, radius: 0.03 },
  // The sail's tack, clew and head as [y, z], its leech pushed out `roach` at its middle, `half` its half-thickness:
  // two voxels thick, so it lands evenly on the item grain.
  sail: { tack: [1.2, 1.17], clew: [1.22, -1.5], head: [6.3, 1.17], roach: 0.12, half: 0.01 },
  // Shrouds from the chainplates at `chainplate` on z to the mast at `hounds` height; the forestay from the stem head.
  rigging: { chainplate: 0.95, hounds: 4.55, wire: 0.005, sheet: 0.008 },
  rudder: { transom: -2.1, head: { aft: -2.3, low: 0.05, high: 0.48, half: 0.035 }, half: 0.0125, tip: -0.62, pivot: [0.22, -2.22] },
  mass: { hull: 57, rig: 11, rigging: 1, board: 3.5, rudder: 3.5 },
};

local lerp(a, b, t) = a + (b - a) * t;
local clamp01(t) = std.max(0, std.min(1, t));
local station(z) =
  local s = measures.stations, i = [k for k in std.range(0, std.length(s) - 2) if z <= s[k + 1].z][0];
  local t = (z - s[i].z) / (s[i + 1].z - s[i].z);
  { z: z, b: lerp(s[i].b, s[i + 1].b, t), keel: lerp(s[i].keel, s[i + 1].keel, t), sheer: lerp(s[i].sheer, s[i + 1].sheer, t) };
// A station's near side from keel to sheer as [x, y] points.
local side(st) =
  local sec = measures.section, t = clamp01((st.z - sec.from) / (sec.to - sec.from));
  [[st.b * lerp(sec.flat[k][0], sec.vee[k][0], t), lerp(st.keel, st.sheer, lerp(sec.flat[k][1], sec.vee[k][1], t))] for k in std.range(0, std.length(sec.flat) - 1)];
// The hull's whole section at a station, deck crown included, counterclockwise from the keel.
local hullSection(st) =
  local near = side(st);
  near + [[0, st.sheer + measures.crown]] + std.reverse([[-p[0], p[1]] for p in near[1:]]);
// Where the near side stands at a share of depth `v` between its points, as [x, y].
local sideAt(st, v) =
  local y = lerp(st.keel, st.sheer, v), near = side(st);
  local k = [i for i in std.range(0, std.length(near) - 2) if y <= near[i + 1][1]][0];
  local a = near[k], c = near[k + 1], t = (y - a[1]) / (c[1] - a[1]);
  [lerp(a[0], c[0], t), y];
// The strake on side `s` (1 near, -1 far) at a station: a band from its foot to the sheer, standing proud.
local strakeSection(st, s) =
  local foot = sideAt(st, measures.strake.from), top = [st.b, st.sheer], out = measures.strake.proud;
  [[s * p[0], p[1]] for p in [foot, [foot[0] + out, foot[1]], [top[0] + out, top[1]], top]];
local stationsOf(section) = [{ at: st.z, section: section(st) } for st in measures.stations];

local c = measures.cockpit, bd = measures.board, m = measures.mast, bm = measures.boom, sl = measures.sail;
local renamed(pieces, suffix) = [p { id: p.id + suffix } for p in pieces];
local between(pieces, axis, lo, hi) = h.cut(h.cut(pieces, axis, lo, 1), axis, hi, -1);
// The hull's shell, cut open over the cockpit: the well's sides stand as side decks, its floor a non-slip sole.
local shell = h.loft('hull', 'body', stationsOf(hullSection));
local well = between(shell, 'z', c.aft, c.fore);
local hullPieces =
  renamed(h.cut(shell, 'z', c.aft, -1), '-aft')
  + renamed(h.cut(shell, 'z', c.fore, 1), '-fore')
  + renamed(h.cut(well, 'y', c.floor - c.sole, -1), '-under')
  + renamed([p { slot: 'sole' } for p in between(well, 'y', c.floor - c.sole, c.floor)], '-sole')
  + renamed(h.cut(h.cut(well, 'y', c.floor, 1), 'x', c.half, 1), '-near-deck')
  + renamed(h.cut(h.cut(well, 'y', c.floor, 1), 'x', -c.half, -1), '-far-deck')
  + h.loft('strake-near', 'strake', stationsOf(function(st) strakeSection(st, 1)))
  + h.loft('strake-far', 'strake', stationsOf(function(st) strakeSection(st, -1)));
local deckAt(z) = local st = station(z); st.sheer + measures.crown;
local t = bd.trunk;
// The mainsheet's block, on the trunk's aft wall under the boom: a centre sheet leads clear of the tiller.
local sheetBlock = { y: t.top + 0.05, z: bd.aft - t.wall / 2 };
local fittings = [
  // The daggerboard trunk standing up from the cockpit sole at its fore end.
  h.box('trunk', 'trunk', [-t.half, c.floor, bd.aft - t.wall], [t.half, t.top, bd.aft + bd.chord + t.wall]),
  h.disc('mast-collar', 'metal', m.radius + 0.012, deckAt(m.z) - 0.01, deckAt(m.z) + 0.02, 0, m.z),
  h.box('bow-fitting', 'metal', [-0.015, deckAt(2.04) - 0.01, 1.98], [0.015, deckAt(2.04) + 0.025, 2.08]),
  // The hiking strap along the cockpit sole.
  h.box('hiking-strap', 'strap', [-0.025, c.floor, c.aft + 0.1], [0.025, c.floor + 0.02, bd.aft - 0.05]),
  h.box('sheet-block', 'metal', [-0.025, t.top, sheetBlock.z - t.wall / 2], [0.025, sheetBlock.y, sheetBlock.z + t.wall / 2]),
] + [
  h.box('cleat-%s' % name, 'metal', [s * 0.2 - 0.02, deckAt(0.6) - 0.005, 0.52], [s * 0.2 + 0.02, deckAt(0.6) + 0.025, 0.68])
  for s in [1, -1]
  for name in [if s > 0 then 'near' else 'far']
];

// The rig in the boat's frame: a tapered mast stepped through the deck, the boom off its gooseneck and the mainsail
// between them, its luff just behind the mast.
local leechMid = [(sl.clew[0] + sl.head[0]) / 2, (sl.clew[1] + sl.head[1]) / 2];
local leech = h.vec.unit([sl.head[0] - sl.clew[0], sl.head[1] - sl.clew[1], 0]);
local roach = [leechMid[0] + leech[1] * sl.roach, leechMid[1] - leech[0] * sl.roach];
local rigPieces = [
  h.turned('mast', 'spar', 'y', [[0, 0], [0, m.radius], [m.taperFrom - m.foot, m.radius], [m.top - m.foot, m.tipRadius], [m.top - m.foot, 0]], [0, m.foot, m.z]),
  h.turned('boom', 'spar', 'z', [[0, 0], [0, bm.radius], [m.z - m.radius - bm.end, bm.radius], [m.z - m.radius - bm.end, 0]], [0, bm.y, bm.end]),
  h.box('gooseneck', 'metal', [-0.02, bm.y - 0.03, m.z - m.radius - 0.03], [0.02, bm.y + 0.03, m.z - m.radius + 0.005]),
  h.box('boom-end', 'metal', [-0.035, bm.y - 0.035, bm.end - 0.01], [0.035, bm.y + 0.035, bm.end + 0.06]),
  h.prism('sail', 'sail', 'x', [sl.tack, sl.clew, roach, sl.head], -sl.half, sl.half),
];

// Wire and rope too thin for the item grain, kept as authored meshes: two shrouds, the forestay, the kicker and the
// mainsheet down to its block. The rigging hangs from the hull's stem head, so each other line stops its own
// thickness short of the spars and fittings it meets rather than nesting into them.
local rg = measures.rigging, chain = station(rg.chainplate);
local rope(id, p, q, thickness, normal) = h.slantBar(id, 'wire', p, q, thickness, thickness, normal);
local stemTop = deckAt(2.04) + 0.025, boomUnder = bm.y - bm.radius - rg.sheet;
local riggingPieces = [
  rope('shroud-%s' % name, [s * (chain.b - 0.03), chain.sheer + 0.01, rg.chainplate], [s * (m.radius + rg.wire), rg.hounds, m.z], rg.wire, [0, 0, 1])
  for s in [1, -1]
  for name in [if s > 0 then 'near' else 'far']
] + [
  rope('forestay', [0, stemTop, 2.04], [0, rg.hounds + 0.05, m.z + m.radius + rg.wire], rg.wire, [1, 0, 0]),
  rope('kicker', [0, deckAt(m.z) + 0.15, m.z - m.radius - rg.sheet], [0, boomUnder, 0.55], rg.sheet, [1, 0, 0]),
  rope('mainsheet', [0, boomUnder, sheetBlock.z], [0, sheetBlock.y + rg.sheet, sheetBlock.z], rg.sheet, [1, 0, 0]),
];

local boardPieces = [
  h.prism('board', 'foil', 'x', [[bd.top, bd.aft], [bd.top, bd.aft + bd.chord], [bd.tip + 0.07, bd.aft + bd.chord], [bd.tip, bd.aft + bd.chord - 0.05], [bd.tip, bd.aft + 0.06], [bd.tip + 0.05, bd.aft]], -bd.half, bd.half),
  h.box('board-handle', 'strap', [-0.02, bd.top - 0.01, bd.aft + 0.08], [0.02, bd.top + 0.03, bd.aft + bd.chord - 0.08]),
];

// The kick-up rudder hung on the transom: a stock between two pintles, the blade down on its pivot bolt and the tiller
// rising forward over the aft deck into the cockpit.
local r = measures.rudder, rh = r.head;
local rudderPieces = [
  h.box('stock', 'stock', [-rh.half, rh.low, rh.aft], [rh.half, rh.high, r.transom - 0.03]),
  h.prism('blade', 'foil', 'x', [[rh.high - 0.18, r.transom - 0.06], [r.tip + 0.07, r.transom - 0.06], [r.tip, r.transom - 0.12], [r.tip, rh.aft], [r.tip + 0.07, rh.aft - 0.06], [rh.high - 0.18, rh.aft - 0.1]], -r.half, r.half),
  h.turned('pivot', 'metal', 'x', [[0, 0], [0, 0.02], [2 * rh.half + 0.01, 0.02], [2 * rh.half + 0.01, 0]], [-rh.half - 0.005, r.pivot[0], r.pivot[1]]),
  h.slantBar('tiller', 'tiller', [0, rh.high - 0.03, (rh.aft + r.transom) / 2], [0, rh.high + 0.09, -1.25], 0.04, 0.035, [1, 0, 0]),
] + [
  h.box('pintle-%d' % i, 'metal', [-0.02, y - 0.015, r.transom - 0.03], [0.02, y + 0.015, r.transom])
  for i in [0, 1]
  for y in [[0.12, 0.36][i]]
];

local up = [0, 1, 0], down = [0, -1, 0];
local step = [0, deckAt(m.z), m.z], stemHead = [0, deckAt(2.04), 2.04];
local trunkTop = [0, t.top, bd.aft + bd.chord / 2], transomPort = [0, 0.24, r.transom];
local finish = {
  body: 'paint-white', sole: 'paint-cream', strake: 'paint-drum-blue', trunk: 'paint-white', metal: 'steel-stainless',
  strap: 'webbing-black', spar: 'alu-bare', sail: 'cloth-bright-white', wire: 'steel-stainless', foil: 'plastic-charcoal',
  stock: 'alu-anodized-black', tiller: 'wood-oak',
};
local only(slots) = { [s]: finish[s] for s in slots };
local dinghy = {
  id: 'sailing_dinghy',
  exportMass: 'parts',
  parts: [
    h.part('hull', 'compound', measures.mass.hull, { pieces: hullPieces + fittings }, only(['body', 'sole', 'strake', 'trunk', 'metal', 'strap']), [
      h.port('rig', 'female', step, up),
      h.port('rigging', 'female', stemHead, [0, 0, 1]),
      h.port('board', 'female', trunkTop, up),
      h.port('rudder', 'female', transomPort, [0, 0, -1]),
    ]),
    h.part('rig', 'compound', measures.mass.rig, { pieces: rigPieces }, only(['spar', 'metal', 'sail']), [h.port('hull', 'male', step, down)]),
    h.part('rigging', 'compound', measures.mass.rigging, { pieces: riggingPieces }, only(['wire']), [h.port('hull', 'male', stemHead, [0, 0, -1])]) + { smooth: true },
    h.part('board', 'compound', measures.mass.board, { pieces: boardPieces }, only(['foil', 'strap']), [h.port('hull', 'male', trunkTop, down)]),
    h.part('rudder', 'compound', measures.mass.rudder, { pieces: rudderPieces }, only(['stock', 'foil', 'metal', 'tiller']), [h.port('hull', 'male', transomPort, [0, 0, 1])]),
  ],
  connections: [{ from: 'hull.%s' % p, to: '%s.hull' % p } for p in ['rig', 'rigging', 'board', 'rudder']],
};
[
  paintable.compound(dinghy, ['body']) + {
    title: 'Sailing dinghy',
    // Where the hull's keel rests amidships, so a placer can stand it on a trolley or set it at a waterline.
    anchors: { keel: { part: 'hull', at: [0, 0, -0.1] } },
    taxonomy: { category: 'boats', tags: { material: ['plastic', 'fabric'], setting: ['modern'] } },
  },
]
