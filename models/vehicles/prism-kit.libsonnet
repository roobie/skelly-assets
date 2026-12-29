// A periscope fitted through an armoured roof: an outer head over a sealed insert, and an inner hood under it whose
// dark pane one looks into. The fitting's origin is on the roof under the head's centre, x forward, y up. The insert is
// the roof's own, so taking the fitting out leaves the roof closed; the head and the hood, or the tube the hood hangs
// by, cover it by more than half a voxel, so it is hidden however the roof's lattice falls.
local k = import 'kit.libsonnet';
local box = k.box;

local insert = { x: [-0.09, -0.04], z: [-0.09, 0.09] };

// The head's and the hood's footprint across.
local half = 0.14;
local headLength = 0.11;
local headHeight = 0.1;
local glassThick = 0.01;

// How far the picture looks down and, on a side prism, how far out, in degrees, and the angle of a side head's facet
// from its front.
local down = 5;
local out = 40;
local facet = 30;
local field = { horizontalDegrees: 70, verticalDegrees: 30 };

// The hood's pane: its middle this far under the insert, recessed behind a lip that hides it from an eye off its axis.
local paneDrop = 0.06;
local pane = { half: [0.03, 0.1], back: -0.11, face: -0.12, mouth: -0.16 };

local sin(degrees) = std.sin(k.rad(degrees));
local cos(degrees) = std.cos(k.rad(degrees));
// The picture's direction and top, `yaw` degrees out toward +z and `down` degrees down.
local picture(yaw) = {
  direction: [cos(yaw) * cos(down), -sin(down), sin(yaw) * cos(down)],
  up: [cos(yaw) * sin(down), cos(down), sin(yaw) * sin(down)],
};

// The outside head, square to the front, its glass `rise` m higher than on a plain one and its housing that much taller.
local forwardHead(rise=0) = [
  box('housing', 'steel', [-headLength, 0, -half], [headLength, headHeight + rise, half]),
  box('window', 'glass', [headLength, 0.02 + rise, -0.11], [headLength + glassThick, 0.08 + rise, 0.11]),
];

// A head of the same footprint whose front corner toward +z is bevelled into a facet facing out, its glass on it. A y
// prism's profile is (z, x).
local facetedHead(rise) =
  local start = -0.02;
  local length = (half - start) / cos(facet);
  local along(u) = [start + u * cos(facet), headLength - u * sin(facet)];
  local proud(p) = [p[0] + glassThick * sin(facet), p[1] + glassThick * cos(facet)];
  local ends = [along(0.015), along(length - 0.015)];
  [
    k.yPrism('housing', 'steel', [[-half, -headLength], [half, -headLength], along(length), along(0), [-half, headLength]], [0, headHeight + rise]),
    k.yPrism('window', 'glass', ends + [proud(ends[1]), proud(ends[0])], [0.02 + rise, 0.08 + rise]),
  ];

local hood(drop) =
  local middle = -drop - paneDrop;
  local bottom = middle - paneDrop;
  local lip = 0.02;
  [
    box('hood_body', 'steel', [pane.back, bottom, -half], [-0.02, -drop, half]),
    box('hood_brow', 'steel', [pane.mouth, -drop - lip, -half], [pane.back, -drop, half]),
    box('hood_sill', 'steel', [pane.mouth, bottom, -half], [pane.back, bottom + lip, half]),
    box('hood_cheek_near', 'steel', [pane.mouth, bottom + lip, half - lip], [pane.back, -drop - lip, half]),
    box('hood_cheek_far', 'steel', [pane.mouth, bottom + lip, -half], [pane.back, -drop - lip, -half + lip]),
    box('pane', 'pane', [pane.face, middle - pane.half[0], -pane.half[1]], [pane.back, middle + pane.half[0], pane.half[1]]),
  ];

// The optical tube from the insert down to a hood that hangs `stem` below it, where the eye sits far under the roof.
local tube(drop, stem) =
  if stem == 0 then [] else [box('stem', 'steel', [pane.back, -drop - stem, -0.11], [-0.02, -drop, 0.11])];

// A box turned a quarter about y, so what faced +x faces +z.
local quarter(piece) = piece { min: [-piece.max[2], piece.min[1], piece.min[0]], max: [-piece.min[2], piece.max[1], piece.max[0]] };

local row(id, title, massKg, pieces, inward, facing, direction) =
  local fitting = k.compound(id, massKg, pieces, { steel: 'steel-parkerized', glass: 'glass-grey', pane: 'glass-dark' });
  fitting {
    title: title,
    // Drawn as authored: its faces are what the eye is aimed at, so no voxel lattice may move them.
    parts: [fitting.parts[0] { smooth: true }],
    observations: [{
      id: 'glass',
      eyepiece: { solid: 'pane', normal: inward, up: [0, 1, 0] },
      aperture: { solid: 'window', normal: facing, up: [0, 1, 0] },
      eyeReliefMetres: 0.1,
      field: field,
    } + direction],
  };

local insertBox(id, x, z, y, over) = box(id, 'steel', [x + over.x[0], y[0], z + over.z[0]], [x + over.x[1], y[1], z + over.z[1]]);
local holeAt(x, z, over) = { x: [x + dx for dx in over.x], z: [z + dz for dz in over.z] };
local turnedInsert = { x: [-insert.z[1], -insert.z[0]], z: insert.x };

{
  // The roof hole under a fitting at (x, z), for `k.holed`, and the armoured optical relay that fills it, from the
  // roof's underside `y[0]` to its top `y[1]`. A beam fitting's are turned with it.
  hole(x, z): holeAt(x, z, insert),
  relay(id, x, z, y): insertBox(id, x, z, y, insert),
  beamHole(x, z): holeAt(x, z, turnedInsert),
  beamRelay(id, x, z, y): insertBox(id, x, z, y, turnedInsert),
  // The rows of a prism looking ahead and of one looking out toward +z, mirrored for the other side, for an insert
  // `drop` m deep. `id` and `title` start theirs. `rise` lifts the pictures' glass over what stands ahead of it.
  rows(id, title, drop, stem=0, rise=0):
    local lower = tube(drop, stem) + hood(drop + stem);
    [
      row(id + '_prism', title + ' periscope', 6, forwardHead(rise) + lower, [-1, 0, 0], [1, 0, 0], picture(0)),
      row(id + '_side_prism', title + ' side periscope', 6, facetedHead(rise) + lower, [-1, 0, 0],
          [cos(facet), 0, sin(facet)], picture(out)),
    ],
  // The row of a prism looking square out toward +z, its eyepiece facing across the vehicle, mirrored for the other
  // side: what one sitting along a wall looks into.
  beamRow(id, title, drop):
    row(id + '_prism', title + ' periscope', 6, [quarter(piece) for piece in forwardHead() + hood(drop)],
        [0, 0, -1], [0, 0, 1], picture(90)),
}
