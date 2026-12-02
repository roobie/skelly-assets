// A 14 ft riveted aluminium jon boat: a flat bottom swept up into a raked square bow, flared slab sides and a square
// transom, open inside but for its ribbed floor and three bench seats. The sides are planes, so each one is a slab of
// a plane clipped to the side outline, and everything inside is clipped to the hull's planes to reach the skin. The
// bare hull and the hull rigged with a small tiller outboard are two rows of one boat, so the motor stays optional.
local h = import 'packages/thing-authoring-tool/compound.libsonnet';
local paintable = import 'packages/thing-authoring-tool/paintable.libsonnet';
local v = h.vec;

// Metres, the bow on +z and the ground at y = 0 under the bottom's skids.
local measures = {
  transom: -2.1,
  bow: 2.2,
  // The skin is drawn thicker than the sheet so the item voxel grain keeps it whole.
  skin: 0.02,
  skid: 0.012,
  // The flared sides: the chine's and the gunwale's half-widths in the parallel midbody, the gunwale's at the bow, and
  // where the midbody ends and the sides start to close in.
  chineHalf: 0.56,
  gunwaleHalf: 0.75,
  bowHalf: 0.52,
  taperFrom: 0.5,
  // The sheer runs straight from the transom's top to the bow's.
  sheer: { transom: 0.43, bow: 0.52 },
  // The bottom's rise above the flat as [z, lift], from where the flat ends to the bow plate's foot.
  rake: [[0.8, 0], [1.25, 0.025], [1.6, 0.08], [1.85, 0.15], [2.05, 0.24], [2.2, 0.36]],
  transomThick: 0.045,
  ribs: { from: -1.85, to: 0.75, pitch: 0.3, width: 0.04, height: 0.025, sideDepth: 0.02 },
  keels: [0, -0.32, 0.32],
  rivetPitch: 0.15,
  seat: { top: 0.34, thick: 0.03, knee: 0.15, at: [[-1.6, 0.3], [-0.2, 0.25], [1.1, 0.25]] },
  bowDeck: 0.28,
  mass: { hull: 82, outboard: 27 },
};

local finish = { paint: 'paint-olive', trim: 'alu-bare', seat: 'alu-bare', wood: 'wood-pine' };
local outboardFinish = { body: 'paint-charcoal', leg: 'paint-charcoal', metal: 'steel-grey', prop: 'alu-bare', grip: 'rubber-black' };

local m = measures;
local floor = m.skid;
local sheerAt(z) = m.sheer.transom + (m.sheer.bow - m.sheer.transom) * (z - m.transom) / (m.bow - m.transom);
local plane(n, p) = local u = v.unit(n); { normal: u, offset: v.dot(u, p) };
local flip(p) = { normal: v.mul(p.normal, -1), offset: -p.offset };
local inset(p, d) = p { offset: p.offset - d };
// The midbody side of side `s` (+1 the boat's left, +x) through its chine and its gunwale where the taper starts.
local midPlane(s) = plane([s * (sheerAt(m.taperFrom) - floor), -(m.gunwaleHalf - m.chineHalf), 0], [s * m.chineHalf, floor, 0]);
// The bow side: the midbody's knuckle line where the taper starts and the gunwale at the bow.
local fwdPlane(s) =
  local p1 = [s * m.chineHalf, floor, m.taperFrom], p2 = [s * m.gunwaleHalf, sheerAt(m.taperFrom), m.taperFrom];
  local n = v.cross(v.sub(p2, p1), v.sub([s * m.bowHalf, m.sheer.bow, m.bow], p1));
  plane(if n[0] * s > 0 then n else v.mul(n, -1), p1);
local hull = [midPlane(1), midPlane(-1), fwdPlane(1), fwdPlane(-1)];
// The midbody side's half-width at height y.
local midHalf(y) = m.chineHalf + (m.gunwaleHalf - m.chineHalf) * (y - floor) / (sheerAt(m.taperFrom) - floor);
local inHull(id, slot, lo, hi, planes=[]) = h.clipped(id, slot, lo, hi, hull + planes);
// Fittings stop at the skin's inner face, so none shows through the outside.
local inSkin(id, slot, lo, hi, planes=[]) = h.clipped(id, slot, lo, hi, [inset(p, m.skin) for p in hull] + planes);
local sides = [{ s: 1, name: 'left' }, { s: -1, name: 'right' }];
// Stations `pitch` apart from `from` up to `to`, each with its index for the piece's id.
local steps(from, to, pitch) = [{ i: i, z: from + pitch * i } for i in std.range(0, std.floor((to - from) / pitch + 1e-9))];
local ribs = steps(m.ribs.from, m.ribs.to, m.ribs.pitch);
local rivets = steps(m.transom + 0.08, m.taperFrom - 0.05, m.rivetPitch);

// The hull's side outline as [z, y], round from the transom's foot under the bottom and up the bow to the sheer.
local outline = [[m.transom, floor]] + [[p[0], floor + p[1]] for p in m.rake] + [[m.bow, m.sheer.bow], [m.transom, m.sheer.transom]];
local bowFoot = floor + m.rake[std.length(m.rake) - 1][1];

local skin =
  [
    piece { clip: hull }
    for piece in h.bend('bottom', 'paint', [[floor + m.skin / 2, m.transom]] + [[floor + p[1] + m.skin / 2, p[0]] for p in m.rake], m.skin, -1, 1, 'x')
  ]
  + [
    h.prism('side-%s-%s' % [side.name, part.name], 'paint', 'x', [[p[1], p[0]] for p in outline], if side.s > 0 then 0 else -1, if side.s > 0 then 1 else 0)
    + { clip: [part.face, flip(inset(part.face, m.skin)), part.other] }
    for side in sides
    for part in [
      { name: 'mid', face: midPlane(side.s), other: fwdPlane(side.s) },
      { name: 'bow', face: fwdPlane(side.s), other: midPlane(side.s) },
    ]
  ]
  + [
    inHull('transom', 'paint', [-1, floor, m.transom], [1, m.sheer.transom, m.transom + m.transomThick]),
    inHull('bow-plate', 'paint', [-1, bowFoot - m.skin, m.bow - m.skin], [1, m.sheer.bow, m.bow]),
  ];

local trim =
  [
    inHull('transom-cap', 'trim', [-1, m.sheer.transom - 0.01, m.transom - 0.01], [1, m.sheer.transom + 0.02, m.transom + m.transomThick + 0.01]),
    inHull('bow-deck', 'trim', [-1, m.sheer.bow - 0.02, m.bow - m.bowDeck], [1, m.sheer.bow, m.bow]),
    h.rod('bow-handle', 'trim', 0.012, -0.12, 0.12, m.sheer.bow + 0.05, m.bow - 0.08),
  ]
  + [
    h.box('bow-handle-post-%s' % side.name, 'trim', [side.s * 0.11 - 0.012, m.sheer.bow, m.bow - 0.092], [side.s * 0.11 + 0.012, m.sheer.bow + 0.05, m.bow - 0.068])
    for side in sides
  ]
  + [h.box('keel-%d' % i, 'trim', [m.keels[i] - 0.02, 0, m.transom], [m.keels[i] + 0.02, floor, m.rake[0][0]]) for i in std.range(0, std.length(m.keels) - 1)]
  + [
    inSkin('floor-rib-%d' % rib.i, 'trim', [-1, floor + m.skin, rib.z - m.ribs.width / 2], [1, floor + m.skin + m.ribs.height, rib.z + m.ribs.width / 2])
    for rib in ribs
  ]
  + std.flattenArrays([
    local face = inset(midPlane(side.s), m.skin), lo = if side.s > 0 then 0 else -1, hi = if side.s > 0 then 1 else 0;
    [
      // A rib standing up the inside of the side at each floor rib.
      h.clipped('side-rib-%s-%d' % [side.name, rib.i], 'trim', [lo, floor + m.skin, rib.z - m.ribs.width / 2], [hi, sheerAt(rib.z), rib.z + m.ribs.width / 2],
                [face, flip(inset(face, m.ribs.sideDepth))])
      for rib in ribs
      if rib.z < m.taperFrom
    ] + [
      // The chine strip riveted along the outside of the side's foot.
      h.clipped('chine-%s' % side.name, 'trim', [lo, floor, m.transom], [hi, floor + 0.05, m.taperFrom],
                [inset(midPlane(side.s), -0.006), flip(inset(midPlane(side.s), 0.002))]),
    ] + [
      local y = floor + 0.025, x = midHalf(y);
      h.rod('rivet-%s-%d' % [side.name, rivet.i], 'trim', 0.006, if side.s > 0 then x else -x - 0.012, if side.s > 0 then x + 0.012 else -x, y, rivet.z)
      for rivet in rivets
    ] + h.bentBar('gunwale-%s' % side.name, 'trim', [
      [side.s * (midHalf(m.sheer.transom) - 0.01), m.sheer.transom + 0.012, m.transom],
      [side.s * (m.gunwaleHalf - 0.01), sheerAt(m.taperFrom) + 0.012, m.taperFrom],
      [side.s * (m.bowHalf - 0.01), m.sheer.bow + 0.012, m.bow],
    ], 0.05, 0.03)
    for side in sides
  ]);

// Bench seats spanning side to side, each end on a triangular knee riveted to the side.
local seats = std.flattenArrays([
  local z = m.seat.at[i][0], depth = m.seat.at[i][1], under = m.seat.top - m.seat.thick, foot = under - m.seat.knee;
  [inSkin('seat-%d' % i, 'seat', [-1, under, z - depth / 2], [1, m.seat.top, z + depth / 2])]
  + [
    local wall = midHalf(foot), inner = midHalf(under) - 0.14;
    inSkin('seat-%d-knee-%s' % [i, side.name], 'seat', [if side.s > 0 then inner else -1, foot, z - 0.008], [if side.s > 0 then 1 else -inner, under, z + 0.008], [
      plane([side.s * (foot - under), -(wall - inner), 0], [side.s * inner, under, 0]),
    ])
    for side in sides
  ]
  for i in std.range(0, std.length(m.seat.at) - 1)
]);

local hullPieces = skin + trim + seats + [
  h.box('motor-pad', 'wood', [-0.25, m.sheer.transom - 0.25, m.transom + m.transomThick], [0.25, m.sheer.transom - 0.01, m.transom + m.transomThick + 0.025]),
];

// Where the outboard's clamp sits: the middle of the transom cap's top.
local clampSeat = [0, m.sheer.transom + 0.02, m.transom + m.transomThick / 2];

// A small tiller outboard in its own frame, the middle of its clamp's seat on the transom cap at the origin, aft on
// -z: a cowled powerhead over a leg down to an anti-cavitation plate level with the hull bottom, and a tiller reaching
// forward over the transom.
local outboard =
  local plate = floor - clampSeat[1];
  [
    h.box('clamp-top', 'metal', [-0.09, 0, -0.065], [0.09, 0.025, 0.055]),
    h.box('clamp-back', 'metal', [-0.09, -0.16, -0.065], [0.09, 0, -0.035]),
    h.box('swivel', 'leg', [-0.05, -0.2, -0.13], [0.05, 0.03, -0.065]),
    h.box('exhaust-housing', 'leg', [-0.1, -0.08, -0.3], [0.1, 0.06, -0.06]),
    h.taperedBlock('cowl', 'body', [-0.15, 0.06, -0.48], [0.15, 0.4, -0.06], 0.05, [0.03, 0.02, 0.04], 0.04),
    h.box('leg', 'leg', [-0.045, plate, -0.21], [0.045, -0.08, -0.11]),
    h.box('cavitation-plate', 'leg', [-0.12, plate - 0.015, -0.36], [0.12, plate, -0.09]),
    h.box('strut', 'leg', [-0.025, plate - 0.06, -0.26], [0.025, plate - 0.015, -0.12]),
    h.turned('gearcase', 'leg', 'z', [[0, 0], [0, 0.03], [0.04, 0.045], [0.18, 0.045], [0.22, 0.02], [0.22, 0]], [0, plate - 0.08, -0.31]),
    h.box('skeg', 'leg', [-0.008, plate - 0.19, -0.24], [0.008, plate - 0.08, -0.12]),
    h.turned('prop-hub', 'metal', 'z', [[0, 0], [0, 0.018], [0.04, 0.03], [0.04, 0]], [0, plate - 0.08, -0.35]),
    h.slantBar('tiller', 'body', [0, 0.2, -0.08], [0, 0.26, 0.32], 0.045, 0.035, [0, 1, 0]),
    h.turned('tiller-grip', 'grip', 'z', [[0, 0], [0, 0.022], [0.14, 0.022], [0.14, 0]], [0, 0.265, 0.3]),
  ] + [
    h.turned('clamp-screw-%s' % side.name, 'metal', 'z', [[0, 0], [0, 0.008], [0.04, 0.008], [0.04, 0]], [side.s * 0.06, -0.1, 0.03])
    for side in sides
  ] + [
    local a = 2 * std.pi * i / 3, c = std.cos(a), s = std.sin(a), y = plate - 0.08;
    local at(r, w) = [r * c - w * s, y + r * s + w * c];
    h.prism('prop-blade-%d' % i, 'prop', 'z', [at(0.015, -0.025), at(0.1, -0.03), at(0.1, 0.03), at(0.015, 0.025)], -0.34, -0.325)
    for i in [0, 1, 2]
  ];

local boat(id, title, rigged) = paintable.compound({
  id: id,
  title: title,
  exportMass: 'parts',
  parts: [
    h.part('hull', 'compound', m.mass.hull, { pieces: hullPieces }, finish, if rigged then [h.port('outboard', 'female', clampSeat, [0, 1, 0])] else []),
  ] + (if rigged then [h.part('outboard', 'compound', m.mass.outboard, { pieces: outboard }, outboardFinish, [h.port('transom', 'male', [0, 0, 0], [0, -1, 0])])] else []),
  connections: if rigged then [{ from: 'hull.outboard', to: 'outboard.transom' }] else [],
  anchors: { transom: { part: 'hull', solid: 'transom-cap', fraction: [0.5, 1, 0.5] } },
  taxonomy: { category: 'boats', tags: { material: ['metal'], setting: ['modern'] } },
}, ['paint', 'body']);

[
  boat('jon_boat', 'Jon boat', false),
  boat('jon_boat_outboard', 'Jon boat with outboard', true),
]
