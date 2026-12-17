// The fitted worn family: each template builds an item's worn shells around the player body's measures, so a
// garment's worn look is a short spec beside its ground row rather than hand-placed geometry. Each template returns
// `rows`, the worn models for the export, so the segment, frame and coverage contract has one source: each shell's
// coverage is declared once, on `shell`.
local h = import 'compound.libsonnet';
local bust = import 'models/measures/bust.libsonnet';
local arm = import 'models/measures/arm.libsonnet';
local leg = import 'models/measures/leg.libsonnet';
local hand = import 'models/measures/hand.libsonnet';
local armRest = import 'models/arm-rest.libsonnet';
local headBand = import 'models/head-band.libsonnet';

// How far each layer stands off the skin. An outer layer clears every inner one on the same segment.
local layers = { under: 0.003, normal: 0.012, over: 0.024, cloak: 0.036 };

// How many points round each of the head's plans a head piece is drawn to hold (`headPoints`), and how many times the
// range a head piece's stretch is sought in is halved (`headStretch`), finding it to within a 256th of its authored
// size.
local planSamples = 36, growthHalvings = 8;

// The thigh's frame stands at the hip joint, which lies inside the pelvis, so a thigh piece is placed from where the
// thigh shows: the hips' foot (`crotch`), and `downThigh(share)`, that share of the way from there to the knee.
local crotch = -leg.hip[1];
local downThigh(share) = crotch - share * (leg.thighLength + crotch);
// The knee and the ankle need not stand under the hip, and a segment's flesh stands halfway along its bone, so a thigh
// or shin piece, authored about its joint's upright, is moved onto the line its segment's flesh stands about.
local onThigh(pieces) = h.moved(pieces, leg.thighAxis);
local onShin(pieces) = h.moved(pieces, leg.shinAxis);

// The plan outline of an octagon `w` across x and `d` along z, corners cut by `c`, as a y prism's [z, x] points.
local outline(w, d, c) = [
  [-d / 2 + c, -w / 2], [d / 2 - c, -w / 2], [d / 2, -w / 2 + c], [d / 2, w / 2 - c],
  [d / 2 - c, w / 2], [-d / 2 + c, w / 2], [-d / 2, w / 2 - c], [-d / 2, -w / 2 + c],
];

// An upright octagonal shell from y0 to y1, `w` across x and `d` along z, corners cut by `c`.
local oct(id, slot, y0, y1, w, d, c, cx=0, cz=0) = h.prism(id, slot, 'y', [[p[0] + cz, p[1] + cx] for p in outline(w, d, c)], y0, y1);

// How far out from the thigh's centre line a piece about the thigh may reach on its outer side, a few millimetres short
// of the hand hanging beside the thigh at rest (models/arm-rest.libsonnet), which a bulkier piece would sink into.
local handClear = armRest.handInner - 0.006 - leg.hip[0];
// An `oct` whose outer side (local -x: the right leg is the reference, the left its mirror) stops at `handClear`, while
// its inner side and its depth keep their bulk.
local besideHand(id, slot, y0, y1, w, d, c) = oct(id, slot, y0, y1, w / 2 + handClear, d, c, (w / 2 - handClear) / 2);

// A chamfered outline set out by `g` stays parallel when its cut grows by g (2 - sqrt 2).
local around(c, g) = c + g * (2 - std.sqrt(2));

// An open octagonal band, `wall` thick inside the outline of `oct`, as one prism per side, since prisms must be
// convex. Its open middle lets a body part rise through it without the band passing through that part.
local ring(id, slot, y0, y1, w, d, c, wall) =
  local outer = outline(w, d, c), inner = outline(w - 2 * wall, d - 2 * wall, around(c, -wall));
  [
    h.prism('%s-%d' % [id, i], slot, 'y', [inner[i], outer[i], outer[(i + 1) % 8], inner[(i + 1) % 8]], y0, y1)
    for i in std.range(0, 7)
  ];

// The shoulders as the bust draws them, so a shell over them follows the body's own shape.
local girdle = (import 'models/girdle.libsonnet')(bust);
local chestTop = girdle.chestTop;
local deltoid = girdle.deltoid;
local trapezius = girdle.trapezius;
local slopeY = girdle.slopeY;
local deltoidY = girdle.deltoidY;
// How far down the thigh's frame the hanging hand's fingertips reach.
local fingertips = deltoid.y - leg.hip[1] - (arm.upperLength + arm.foreLength + arm.palmLength + arm.fingerLength);
// A sleeve's head covers the deltoid, so its depth follows the deltoid's rather than the arm's, eased so the cloth
// hangs loose over it.
local sleeveEase = 0.018;
local sleeveHeadDepth = 2 * deltoid.radius + sleeveEase;
// Where an upper sleeve ends: past the ball the upper arm carries at the elbow, which reaches no further below the
// joint than half the forearm's depth (src/families/avatarLimbs.ts, `elbow`). The forearm's sleeve swings off the ball
// as the elbow bends, so only a piece on the upper arm keeps it covered.
local upperSleeveEnd = -arm.upperLength - arm.foreWidth / 2 - arm.foreDepthExtra;
// The highest the shoulder, slope or deltoid, set out by `rise` reaches over [x0, x1] on one side: the slope falls
// outward, so it is highest at the inner end, and the deltoid at its centre.
local shoulderY(xs, rise) =
  local inner = std.min(std.abs(xs[0]), std.abs(xs[1])), outer = std.max(std.abs(xs[0]), std.abs(xs[1]));
  local over = [inner, outer] + (if inner < deltoid.x && deltoid.x < outer then [deltoid.x] else []);
  std.foldl(std.max, [slopeY(inner, rise)] + [y for y in [deltoidY(x, rise) for x in over] if y != null], -1e9);
// A z prism across [x0, x1] whose bottom and top at x are `low(x)` and `high(x)`, straight lines each, as a strap lying
// over the slope is.
local slopeQuad(id, slot, xs, zs, low, high) =
  h.prism(id, slot, 'z', [[xs[0], low(xs[0])], [xs[1], low(xs[1])], [xs[1], high(xs[1])], [xs[0], high(xs[0])]], zs[0], zs[1]);
// A cap over the deltoid on `side` (1 the figure's left, +x), set out by `rise`: its crown the set-out deltoid's, over
// a round bowl as deep as the cap is wide, which hangs over the arm's top where the low crown would leave it bare.
// Its sides' flats lie on the set-out shape, and its profile and its turn are cut in finer steps than the body's, so
// it clears the body's facets.
local deltoidCap(id, slot, side, rise) =
  local steps = 16;
  local crown = deltoid.halfHeight + rise, r = deltoid.radius + rise;
  h.turned(id, slot, 'y', [[0, 0]] + [
    local t = std.pi * i / steps;
    [(if i <= steps / 2 then r else crown) * -std.cos(t) + r, r * std.sin(t)]
    for i in std.range(1, steps - 1)
  ] + [[r + crown, 0]], [side * deltoid.x, deltoid.y - r, deltoid.z]) + { sides: steps };

// A hood lying down on the upper back, sunk a centimetre into the body shell, its lining showing at the open top.
// A shallow hood's corners and lining shrink with it, so its outlines stay convex. Both follow the trapezius's slope,
// so gear over the shoulders clears them; the lining's foot sinks into the hood as far as the slope drops under it.
local hood(slot, lining, chestD, depth) =
  local cz = -chestD / 2 + 0.01 - depth / 2;
  local liningD = depth - 2 * std.min(0.0125, depth / 4);
  local top = 0.03, liningT = 0.006, liningW = 0.22;
  [
    oct('hood', slot, chestTop - 0.2, chestTop + top - liningT, 0.26, depth, std.min(0.025, depth / 3), cz=cz)
    + { clip: trapezius(top - liningT) },
    oct('hood-lining', lining, slopeY(liningW / 2, top - 2 * liningT), chestTop + top, liningW, liningD, std.min(0.02, liningD / 3), cz=cz)
    + { clip: trapezius(top) },
  ];

local shellGrain = 0.004;
// The doll's skin is voxelised past its measures by up to half the doll's grain, and a shell may stop short of its own
// by half its grain, so a shell meant to enclose the skin stands at least this far past the measures.
local voxelReach = (bust.voxelGrain + shellGrain) / 2;
local row(id, pieces, finish) = h.compound(id, 0.1, pieces, finish) + { voxelGrain: shellGrain };

// A worn shell's row. `covers` names the doll parts or regions the shell encloses at rest, which a consumer stops
// drawing while it is worn, so it lists nothing the shell leaves showing. An armour's upper-arm piece does not enclose
// its part: the elbow's ball reaches below the piece's end, where the forearm's takes over.
// A shell is titled for its garment and the part it covers, as `named(garment title, part label)`; the label is
// authored beside the shell it names. A template given no garment title leaves its shells untitled.
local named(garment, label) = if garment == null then null else garment + ', ' + label;
local shell(model, pieces, finish, covers, title=null) =
  row(model, pieces, finish) + (if covers == [] then {} else { covers: covers }) + (if title == null then {} else { title: title });
local fitted(shells) = { rows: shells };

// The ids of the turned pieces of `pieces` that do not stand in exactly one of `shares`, the lists they were cut into: a
// cut hands a turned piece whole to one side, so one dropped from every share would go missing, and one kept in two
// would be drawn twice.
local unshared(pieces, shares) = [
  p.id
  for p in pieces
  if p.kind == 'turned' && std.sum([std.length([q for q in share if q.id == p.id]) for share in shares]) != 1
];

// A body shell's pieces shared out among the spine parts of a doll that bends its trunk, cut where the bust is, at the
// belly's and the body's joints, so each shell bends with the flesh it lies on, and each moved into its part's frame.
// Each hides what it encloses, but where a sleeveless body (`bare`) leaves the chest above the armpit showing.
local spineShells(id, pieces, finish, spine, bare, title) =
  local ribs = spine.belly.origin[1], chest = spine.body.origin[1];
  // A round piece the cut crosses, such as a deltoid's cap, goes whole to the band holding its middle.
  local cutAt(at, keep, from=pieces) = h.cut(from, 'y', at, keep, whole=true);
  local bands = [
    { segment: 'waist', pieces: cutAt(ribs, -1), encloses: true },
    { segment: 'belly', pieces: cutAt(chest, -1, cutAt(ribs, 1)), encloses: true },
    { segment: 'body', pieces: cutAt(chest, 1), encloses: !bare },
  ];
  local lost = unshared(pieces, [band.pieces for band in bands]);
  assert lost == [] : '%s: the cut left %s in none or in several of its parts' % [id, lost];
  [
    local part = spine[band.segment];
    shell(id + '_worn_' + band.segment, h.moved(band.pieces, [-c for c in part.origin]), finish, if band.encloses then part.covers else [],
          title=named(title, band.segment))
    for band in bands
    if band.pieces != []
  ];

// The player's arms hang from clavicles that lift the shoulder girdle off the trunk (models/dolls/player/doll.libsonnet),
// so a body shell's pieces over the girdle are shared out as the body is: above the clavicles' cut and past the neck's
// foot they ride the right clavicle, moved into its frame, and the left one's share is dropped, since the clavicle is
// drawn mirrored there; the rest rides the trunk. A round piece the cut crosses, such as a deltoid's cap, goes whole to
// the side holding its middle. Only pieces that follow the girdle are shared, since a detail on one side would be
// mirrored onto the other. Each share reaches `voxelReach` past a cut into the other's side, as the skin each encloses
// does, so neither leaves a seam of it showing.
local clavicleJoint = [-bust.joints.clavicle[0], bust.joints.clavicle[1], bust.joints.clavicle[2]];
local girdleShares(id, pieces) =
  // The side `keep` of the plane `axis = at`, reaching `reach` past it; a turned piece still goes whole by the plane
  // itself, so every share draws it once.
  local cut(from, axis, at, keep, reach=voxelReach) =
    [p for p in h.cut(from, axis, at, keep, whole=true) if p.kind == 'turned']
    + h.cut([p for p in from if p.kind != 'turned'], axis, at - keep * reach, keep);
  local below = cut(pieces, 'y', bust.clavicleCut, -1), above = cut(pieces, 'y', bust.clavicleCut, 1);
  local right = cut(above, 'x', -girdle.neckFoot, -1), left = cut(above, 'x', girdle.neckFoot, 1);
  // The trunk's own share above the cut starts where the share below it ends.
  local middle = cut(cut(cut(pieces, 'y', bust.clavicleCut, 1, -voxelReach), 'x', -girdle.neckFoot, 1), 'x', girdle.neckFoot, -1);
  local lost = unshared(pieces, [below, right, middle, left]);
  assert lost == [] : '%s: the clavicles\' cut left %s in none or in several of its shares' % [id, lost];
  // A piece cut both below the clavicles and between them stays one shell's twice, so the part between is told apart.
  { trunk: below + [p { id: p.id + '-yoke' } for p in middle], clavicle: h.moved(right, [-c for c in clavicleJoint]) };
// A body shell of `pieces` and the pieces `over` that lie over the girdle, with its clavicles' share of those. Given
// `shoulders`, the two enclose their parts; otherwise the body encloses only the trunk and the clavicles' share nothing.
local bodyShells(id, pieces, over, finish, shoulders, title) =
  local shares = girdleShares(id, over);
  [shell(id + '_worn_body', pieces + shares.trunk, finish, if shoulders then ['torso'] else ['trunk'], title=named(title, 'body'))]
  + (if shares.clavicle == [] then []
     else [shell(id + '_worn_clavicle', shares.clavicle, finish, if shoulders then ['clavicle'] else [], title=named(title, 'shoulder'))]);

// How far the trooper's cuirass stands off the shoulders, and how far its pauldron's top stands above the shoulder
// joint it is worn about. The cuirass's deltoid caps stay `pauldronClear` under that top, more than one of the rows'
// voxels, so at rest no cap shows through a pauldron.
local trooperShoulderRise = 0.02, trooperPauldronTop = 0.085, pauldronClear = 0.005;
assert deltoid.halfHeight + trooperShoulderRise <= trooperPauldronTop - pauldronClear : 'the trooper caps show through its pauldrons';

// A garment's collar stands this wide round the neck, square in plan.
local collarWidth = bust.neckWidth + 0.06;

// Where a torso shell's hem falls on the bust, from the hips' bottom: 'waist' at the waist's foot.
local hems = { hip: 0.04, waist: bust.pelvisHeight, thigh: -0.1 };

{
  layers: layers,
  oct: oct,
  handClear: handClear,
  besideHand: besideHand,
  crotch: crotch,
  downThigh: downThigh,
  onThigh: onThigh,
  onShin: onShin,
  fingertips: fingertips,
  // A fitted row drawn from other pieces, at voxel grain `grain`, that keeps what the row declares: its title, what it
  // covers and its sole lift. A set restyling a template's shells keeps their enclosure, so their declarations stand;
  // the showcase build's check refuses one a restyle opens (docs/decisions/0012-hidden-body.md).
  refit(r, pieces, grain=shellGrain):: row(r.id, pieces, r.parts[0].finish) + { voxelGrain: grain }
                                  + { [k]: r[k] for k in ['title', 'covers', 'soleLift'] if std.objectHas(r, k) },

  // A shell over the shoulders follows the bust's: `trapezius(rise)` cuts a piece to the slope set out by `rise`,
  // `deltoidCap` covers a deltoid, and `slopeY`, `shoulderY` and the straps below seat gear on them, so all of it
  // follows the body as its measures change.
  deltoid: deltoid,
  trapezius: trapezius,
  slopeY: slopeY,
  shoulderY: shoulderY,
  deltoidCap: deltoidCap,
  // The trunk's and the clavicles' shares of a body shell's pieces over the girdle, for a set drawing its own.
  girdleShares: girdleShares,
  // How far out from the centre line a garment's collar reaches, so a strap over the shoulders can run clear of it.
  collarHalf: collarWidth / 2,
  // A strap across [x0, x1] and `zs` lying over the slope, between it set out by `rises[0]` and by `rises[1]`.
  slopeBand(id, slot, xs, zs, rises):: slopeQuad(id, slot, xs, zs, function(x) slopeY(x, rises[0]), function(x) slopeY(x, rises[1])),
  // A strap across [x0, x1] and `zs` hanging down a face from the slope set out by `rise` to the height `foot`.
  slopeHung(id, slot, xs, zs, foot, rise):: slopeQuad(id, slot, xs, zs, function(x) foot, function(x) slopeY(x, rise)),
  // How far a set keeping the trooper's deltoid caps stands its own chest off the shoulders: a quarter of the way out
  // to the caps, so they stand proud of it.
  trooperChestRise: trooperShoulderRise / 4,

  // The torso shell's levels for `layer`, in the bust's frame from the hips' bottom, each corner cut by `chamfer`
  // grown by `round`. One level covers the hips and waist, as wide as the wider of them. Gear worn over a torso shell
  // is seated on these (models/kits/worn-carry.libsonnet), so it follows the shell as the body changes. The ribs and
  // chest levels are drawn from their `foot`, a lap below the level under them, so the shell shows no seam between
  // levels; gear stepping out over the shell steps out below it.
  torsoLevels(layer, round=0)::
    local g = layers[layer];
    local lap = 0.01;
    local waistTop = bust.pelvisHeight + bust.waistHeight;
    local ribTop = waistTop + bust.ribHeight;
    local cut = bust.torsoChamfer / 2 + round;
    local low = { width: std.max(bust.pelvisWidth, bust.waistWidth) + 2 * g, depth: std.max(bust.pelvisDepth, bust.waistDepth) + 2 * g, chamfer: cut };
    {
      pelvis: low { y: [0, bust.pelvisHeight] },
      waist: low { y: [bust.pelvisHeight, waistTop] },
      ribs: { y: [waistTop, ribTop], foot: waistTop - lap, width: bust.ribWidth + 2 * g, depth: bust.ribDepth + 2 * g, chamfer: cut },
      // The chest level stands off the body's top by the layer, so no face lies on it: flat over the neck's foot and
      // cut to the slope by `trapezius(rise)` beyond it.
      chest: { y: [ribTop, chestTop + g], foot: ribTop - lap, rise: g, width: bust.chestWidth + 2 * g, depth: bust.chestDepth + 2 * g, chamfer: bust.chestChamfer / 2 + round },
    },

  // A jacket, shirt, hoodie or coat: a body shell over the bust and, unless `sleeves` is 'none', upper and fore
  // sleeves. `sleeveLayer`, by default the body's, lets a loose body keep close sleeves, so a hanging arm's sleeve
  // stays clear of the hips. `round` softens every corner, for a garment of soft cloth. `hood` lays a hood `hood` deep on the back.
  // `pockets` are 'welt' slits at the hips, a 'patch' pocket either side of the closure, a 'kangaroo' pocket across
  // the belly, or 'none'. `top` 'yoke' covers the shoulders, the chest cut to the trapezius's slope and a cap over
  // each deltoid, under a collar; 'straps' cuts the body off at a neckline between the trunk's top and the shoulders,
  // held up by a strap over each trapezius, for a tank top, and draws no collar. `slots` names the ground row's finish
  // slots the shells reuse: `body`, `trim` and `fastener`, and with a hood `hood` and `lining`. `spine`, for a doll
  // whose trunk bends at its spine, shares the body shell out among the spine's parts (`spineShells`): for each of
  // `waist`, `belly` and `body`, the `origin` in the bust's frame of the doll part it lies on, where the bust is cut
  // below it, and what of the doll it `covers`.
  torso(id, finish, spec, title=null)::
    local s = { layer: 'normal', sleeveLayer: self.layer, hem: 'hip', top: 'yoke', round: 0, sleeves: 'long', collar: 'band', zipX: 0, belt: false, pockets: 'welt', hood: null,
                spine: null, slots: { body: 'cloth', trim: 'cloth', fastener: 'zip' } } + spec;
    assert std.member(['yoke', 'straps'], s.top) : 'torso %s: top %s is neither yoke nor straps' % [id, s.top];
    local straps = s.top == 'straps';
    local g = layers[s.layer];
    local sl = s.slots;
    local l = self.torsoLevels(s.layer, s.round);
    local hem = hems[s.hem];
    local neckline = l.ribs.y[1] + 0.65 * bust.chestHeight;
    local bodyTop = if straps then neckline else l.chest.y[1];
    // A sleeveless body's sides stand off the lower chest, inside the hanging arm, so the arm's skin never lies over
    // them, and stop just above the armpit; above it only a front and a back panel, clear of the arm, rise to the
    // neckline.
    local armpit = l.ribs.y[1] + bust.armpit * bust.chestHeight + g;
    local sideX = bust.chestWidth / 2 * bust.chestLowShare + g;
    local armInner = armRest.innerAt(armpit);
    assert !straps || sideX <= armInner : 'a sleeveless body\'s side at %g lies under the hanging arm, whose inner face is at %g' % [sideX, armInner];
    local chest = if straps then l.chest { width: 2 * sideX } else l.chest;
    local panel(name, side) =
      local w = chest.width, d = chest.depth, c = chest.chamfer, inner = arm.upperDepth / 2 + g;
      local front = [[inner, -w / 2], [d / 2 - c, -w / 2], [d / 2, -w / 2 + c], [d / 2, w / 2 - c], [d / 2 - c, w / 2], [inner, w / 2]];
      h.prism('panel-' + name, sl.body, 'y', if side > 0 then front else std.reverse([[-p[0], p[1]] for p in front]), armpit, neckline);
    local collar = if straps then 'none' else s.collar;
    local level(id, v, y0, y1) = oct(id, sl.body, y0, y1, v.width, v.depth, v.chamfer);
    local front(y) = (if y < l.waist.y[1] then l.waist else if y < l.ribs.y[1] then l.ribs else l.chest).depth / 2;
    local lowFront = l.waist.depth / 2;
    local pocketReach = l.waist.width / 2 - 0.03;
    local sideName(side) = if side < 0 then 'l' else 'r';
    local pockets = {
      none: [],
      welt: [
        h.box('pocket-' + sideName(side), sl.fastener, [side * 0.13 - 0.04, 0.2, lowFront], [side * 0.13 + 0.04, 0.208, lowFront + 0.004])
        for side in [-1, 1]
      ],
      patch: [
        local xs = [side * 0.04, side * pocketReach];
        h.box('pocket-' + sideName(side), sl.trim, [std.min(xs[0], xs[1]), l.waist.y[1] - 0.18, lowFront], [std.max(xs[0], xs[1]), l.waist.y[1] - 0.09, lowFront + 0.006])
        for side in [-1, 1]
      ],
      kangaroo: [h.box('pocket', sl.trim, [-pocketReach, l.waist.y[1] - 0.16, lowFront], [pocketReach, l.waist.y[1] - 0.07, lowFront + 0.006])],
    };
    // A strap lies on the chest's front and back faces and over the trapezius, following its slope.
    local strapX = bust.chestWidth / 4, strapHalf = 0.018, strapT = 0.006;
    local strapFace = l.chest.depth / 2;
    local strap(name, side) =
      local xs = [side * strapX - strapHalf, side * strapX + strapHalf];
      [
        $.slopeHung('strap-front-' + name, sl.trim, xs, [strapFace - strapT, strapFace], neckline - 0.01, g + strapT),
        $.slopeBand('strap-top-' + name, sl.trim, xs, [-strapFace, strapFace], [g, g + strapT]),
        $.slopeHung('strap-back-' + name, sl.trim, xs, [-strapFace, -strapFace + strapT], neckline - 0.01, g + strapT),
      ];
    // A sleeveless body's panels and straps stay on the trunk, whose declaration leaves the shoulders bare beneath
    // them; a share of them on the clavicles could declare nothing, so would be taken to cover the skin it lies on.
    local over = if straps then [] else [
      level('chest', chest, l.chest.foot, bodyTop) + { clip: trapezius(l.chest.rise) },
      deltoidCap('shoulder-left', sl.body, 1, g),
      deltoidCap('shoulder-right', sl.body, -1, g),
    ];
    local body = (if straps then [
      level('chest', chest, l.chest.foot, armpit),
      panel('front', 1),
      panel('back', -1),
    ] + strap('l', -1) + strap('r', 1) else []) + [
      level('low', l.waist, hem, l.waist.y[1]),
      level('ribs', l.ribs, l.ribs.foot, l.ribs.y[1]),
    ] + (if collar == 'none' then [] else [
      oct('collar', sl.trim, chestTop - 0.01, chestTop + 0.05, collarWidth, collarWidth, 0.02, cz=-0.01),
    ]) + (if collar == 'lapel' then [
      h.prism('lapel-' + side, sl.trim, 'z', [[side * 0.03, chestTop], [side * 0.13, chestTop - 0.02], [side * 0.04, chestTop - 0.15]],
              l.chest.depth / 2, l.chest.depth / 2 + 0.008)
      for side in [-1, 1]
    ] else []) + (if s.zipX == null then [] else [
      // The closure runs down each level's front face.
      h.box('zip-' + v[0], sl.fastener, [s.zipX - 0.005, v[1], front(v[1])], [s.zipX + 0.005, v[2], front(v[1]) + 0.004])
      for v in [['low', hem, l.waist.y[1]], ['ribs', l.ribs.y[0], l.ribs.y[1]], ['chest', l.chest.y[0], bodyTop - 0.02]]
    ]) + pockets[s.pockets] + (if s.belt then [
      oct('belt', sl.body, hem, hem + 0.035, l.waist.width + 0.008, l.waist.depth + 0.008, l.waist.chamfer),
      h.box('buckle', sl.fastener, [0.1, hem + 0.002, lowFront + 0.004], [0.135, hem + 0.033, lowFront + 0.008]),
    ] else []) + (if s.hood == null then [] else hood(sl.hood, sl.lining, l.chest.depth, s.hood));
    local gs = layers[s.sleeveLayer];
    local upper = [oct('sleeve', sl.body, upperSleeveEnd, 0.03, arm.upperWidth + 2 * gs + 0.01, sleeveHeadDepth + 2 * gs, 0.02 + s.round)];
    // The cuff reaches past the wrist, so its end does not lie on the forearm's.
    local fore = [
      oct('sleeve', sl.body, -arm.foreLength + 0.01, arm.seamOverlap, arm.foreWidth + 2 * gs + 0.008, arm.upperDepth + 2 * gs + 0.004, 0.02 + s.round),
      oct('cuff', sl.trim, -arm.foreLength - 0.004, -arm.foreLength + 0.03, arm.foreWidth + 2 * gs + 0.012, arm.upperDepth + 2 * gs + 0.008, 0.02 + s.round),
    ];
    fitted((if s.spine == null then bodyShells(id, body, over, finish, !straps, title)
            else spineShells(id, body + over, finish, s.spine, straps, title))
           + (if s.sleeves == 'none' then [] else [
                shell(id + '_worn_upper', upper, finish, [], title=named(title, 'upper sleeve')),
                shell(id + '_worn_fore', fore, finish, ['fore'], title=named(title, 'forearm sleeve')),
              ])),

  // A long robe: a body shell from the waist up, with a hood lying on the back; a pelvis shell over the hips, with a
  // cord round them, so the robe's lower part stays with the legs when a game twists the chest off the hips; wide
  // sleeves that hug the arm on the body side, so a hanging arm's sleeve clears the hips, and flare outwards and fore
  // and aft; and the skirt as a bell on each thigh and shin, since a skirt hung from the hips would have to stand far
  // out fore and aft to hold a striding leg. `hem` is how far below the knee the skirt falls. `stars` are [x, y] on
  // the chest's front and `moon` the [x, y, radius] of a crescent there. `slots` names the ground row's finish slots:
  // `cloth`, `hood`, `lining` and `trim`.
  robe(id, finish, spec, title=null)::
    local s = { layer: 'normal', hem: 0.22, stars: [], moon: null,
                slots: { cloth: 'cloth', hood: 'hood', lining: 'lining', trim: 'gold' } } + spec;
    local g = layers[s.layer], sl = s.slots;
    local cut = bust.torsoChamfer / 2;
    local waistTop = bust.pelvisHeight + bust.waistHeight;
    local ribTop = waistTop + bust.ribHeight;
    local lowW = bust.pelvisWidth + 2 * g, lowD = bust.pelvisDepth + 2 * g;
    local chestW = bust.chestWidth + 2 * g, chestD = bust.chestDepth + 2 * g;
    // The pelvis shell's hem covers the tops of the thigh bells however far a leg swings. The cord sits below the
    // body shell's overlap, so a twisted waist does not cut through it.
    local hem = -0.08;
    local cordY = bust.pelvisHeight - 0.04;
    local star(i, p) = [
      h.box('star-%d-a' % i, sl.trim, [p[0] - 0.014, p[1] - 0.004, chestD / 2], [p[0] + 0.014, p[1] + 0.004, chestD / 2 + 0.003]),
      h.box('star-%d-b' % i, sl.trim, [p[0] - 0.004, p[1] - 0.014, chestD / 2], [p[0] + 0.004, p[1] + 0.014, chestD / 2 + 0.003]),
    ];
    // A crescent upright on the chest's front, built from convex quads because prisms must be convex.
    local moon(m) =
      local steps = 6, a0 = 200, a1 = 340;
      local ang(i) = (a0 + (a1 - a0) * i / steps) * std.pi / 180;
      local pt(r, i) = [m[0] + r * std.sin(ang(i)), m[1] + r * std.cos(ang(i))];
      [
        h.prism('moon-%d' % i, sl.trim, 'z', [pt(m[2], i), pt(m[2], i + 1), pt(m[2] * 0.6, i + 1), pt(m[2] * 0.6, i)], chestD / 2, chestD / 2 + 0.003)
        for i in std.range(0, steps - 1)
      ];
    local pelvis = [
      oct('hips', sl.cloth, hem, bust.pelvisHeight + 0.01, lowW, lowD, cut),
      oct('cord', sl.trim, cordY, cordY + 0.014, lowW + 0.01, lowD + 0.01, cut),
    ] + [
      h.box('cord-end-%d' % i, sl.trim, [0.05 + 0.025 * i, cordY - 0.16 + 0.03 * i, lowD / 2], [0.06 + 0.025 * i, cordY, lowD / 2 + 0.008])
      for i in [0, 1]
    ];
    local body = [
      oct('waist', sl.cloth, bust.pelvisHeight - 0.01, waistTop, bust.waistWidth + 2 * g, bust.waistDepth + 2 * g, cut),
      oct('ribs', sl.cloth, waistTop - 0.01, ribTop, bust.ribWidth + 2 * g, bust.ribDepth + 2 * g, cut),
      oct('collar', sl.trim, chestTop - 0.01, chestTop + 0.04, collarWidth, collarWidth, 0.02, cz=-0.01),
    ] + hood(sl.hood, sl.lining, chestD, 0.07) + std.flattenArrays([star(i, s.stars[i]) for i in std.range(0, std.length(s.stars) - 1)])
      + (if s.moon == null then [] else moon(s.moon));
    local over = [
      oct('chest', sl.cloth, ribTop - 0.01, chestTop + g, chestW, chestD, bust.chestChamfer / 2) + { clip: trapezius(g) },
      deltoidCap('shoulder-left', sl.cloth, 1, g),
      deltoidCap('shoulder-right', sl.cloth, -1, g),
    ];
    // On the model arm, a right arm, the body side is +x, so a sleeve flares towards -x.
    local uw = arm.upperWidth + 2 * g + 0.01, ud = sleeveHeadDepth + 2 * g;
    local upper = [
      oct('sleeve', sl.cloth, -arm.upperLength / 2, 0.03, uw, ud, 0.02),
      oct('sleeve-flare', sl.cloth, upperSleeveEnd, -arm.upperLength / 2 + 0.01, uw + 0.02, ud + 0.03, 0.025, cx=-0.01),
    ];
    // The forearm sleeve widens in tiers to a bell past the wrist; each tier keeps its body-side face just off the
    // forearm, so the hanging sleeve clears the hip.
    local tiers = 4, reach = arm.foreLength + 0.02, inner = arm.foreWidth / 2 + 0.006;
    local tier(k) =
      local outer = arm.foreWidth / 2 + g + 0.02 * k;
      { y0: -reach * (k + 1) / tiers, y1: if k == 0 then arm.seamOverlap else -reach * k / tiers + 0.01,
        w: inner + outer, d: arm.upperDepth + 2 * g + 0.045 * k, cx: (inner - outer) / 2 };
    local last = tier(tiers - 1);
    local fore = [
      local t = tier(k);
      oct('sleeve-%d' % k, sl.cloth, t.y0, t.y1, t.w, t.d, 0.02, cx=t.cx)
      for k in std.range(0, tiers - 1)
    ] + [
      oct('cuff', sl.trim, -reach, -reach + 0.025, last.w + 0.008, last.d + 0.008, 0.022, cx=last.cx),
      oct('cuff-lining', sl.lining, -reach - 0.003, -reach + 0.003, last.w - 0.012, last.d - 0.012, 0.018, cx=last.cx),
    ];
    // The bells, turned about the leg, stay inside the hanging arm, which swings fore and aft but never sideways:
    // beside the sleeve the thigh's bell is narrower than the sleeve stands off the hip, and the pelvis shell covers
    // the thigh there. Below the sleeve it widens to just inside the hanging hand, below the fingertips it flares,
    // and the shin's bell flares on to the hem.
    // The shoulder joint is the deltoid cap's centre.
    local jointX = deltoid.x;
    local sleeveClear = jointX - inner - 0.012 - leg.hip[0];
    // Heights in the thigh's frame: the sleeve's end, lowest at its deep back edge, which dips as the elbow bends, and
    // the pelvis shell's hem.
    local sleeveEnd = deltoid.y - leg.hip[1] - arm.upperLength - reach - 0.03;
    local thighHem = crotch + hem;
    local bell(id, slot, rings) = h.turned(id, slot, 'y', [[rings[0][0], 0]] + rings + [[rings[std.length(rings) - 1][0], 0]]);
    local kneeR = handClear + 0.035, hemR = kneeR + 0.04;
    local thigh = onThigh([
      bell('skirt', sl.cloth, [[-leg.thighLength - 0.05, kneeR], [fingertips - 0.02, handClear], [thighHem - 0.01, handClear],
                               [sleeveEnd, sleeveClear], [0.03, sleeveClear - 0.01]]),
    ]);
    local shin = onShin([
      bell('skirt', sl.cloth, [[-s.hem, hemR], [0.06, kneeR - 0.015]]),
      bell('hem', sl.trim, [[-s.hem, hemR + 0.006], [-s.hem + 0.02, hemR + 0.006 - 0.004]]),
    ]);
    // The thigh's bell is narrow by the hip, where the pelvis shell covers the leg, and the shin's ends at the hem, so
    // neither encloses its part.
    fitted(bodyShells(id, body, over, finish, true, title) + [
      shell(id + '_worn_pelvis', pelvis, finish, ['pelvis'], title=named(title, 'hips')),
      shell(id + '_worn_upper', upper, finish, [], title=named(title, 'upper sleeve')),
      shell(id + '_worn_fore', fore, finish, ['fore'], title=named(title, 'forearm sleeve')),
      shell(id + '_worn_thigh', thigh, finish, [], title=named(title, 'thigh')),
      shell(id + '_worn_shin', shin, finish, [], title=named(title, 'shin')),
    ]),

  // Heavy trooper armour: a broad cuirass of stacked belly bands under a slab breastplate with a chevron, a high
  // collar open at the throat, a power pack with exhaust stacks on the back, a webbing belt with pouches and two
  // tasset lames; on the arms, oversized flat-topped pauldrons with a comb, and ribbed vambraces. `ground` is the
  // cuirass standing on the floor, for the item's ground model. Slots: `plate`, `trim`, `strap`, `rivet`, `insignia`.
  trooper(id, finish, spec={}, title=null)::
    local s = { layer: 'cloak' } + spec;
    local g = layers[s.layer];
    local cut = bust.torsoChamfer / 2;
    local waistTop = bust.pelvisHeight + bust.waistHeight;
    local ribTop = waistTop + bust.ribHeight;
    local chestTop = ribTop + bust.chestHeight;
    local lowW = bust.pelvisWidth + 2 * g, lowD = bust.pelvisDepth + 2 * g;
    local chestW = bust.chestWidth + 2 * g + 0.03, chestD = bust.chestDepth + 2 * g + 0.03;
    local bandBase = waistTop - 0.07;
    local front = chestD / 2, back = -chestD / 2;
    local slabFront = front + 0.012;
    local chevronY = ribTop + 0.05;
    local beltY = bandBase - 0.03;
    local body = [
      // Belly bands, each overlapping the one below and wider towards the chest.
      oct('band-%d' % i, 'plate', bandBase + i * 0.055, bandBase + i * 0.055 + 0.065,
          bust.waistWidth + 2 * g + 0.012 + 0.012 * i, bust.ribDepth + 2 * g + 0.006 + 0.008 * i, cut)
      for i in [0, 1, 2]
    ] + [
      h.prism('slab', 'plate', 'z', [[-0.16, ribTop - 0.02], [0.16, ribTop - 0.02], [0.19, chestTop - 0.03], [-0.19, chestTop - 0.03]],
              front - 0.004, slabFront),
    ] + [
      // The chevron, point down, as two convex arms.
      h.prism('chevron-%d' % i, 'insignia', 'z', [
        [side * 0.07, chevronY + 0.03], [0, chevronY - 0.02], [0, chevronY + 0.005], [side * 0.07, chevronY + 0.055],
      ], slabFront - 0.002, slabFront + 0.005)
      for i in [0, 1]
      for side in [[-1, 1][i]]
    ] + [
      // The collar wraps the back and sides of the neck, clear of the head, and stays open at the throat; a yellow
      // lip caps it.
      piece
      for c in [['collar', 'trim', 0.12, 0.098, 0.03, chestTop, chestTop + 0.085], ['collar-lip', 'insignia', 0.124, 0.096, 0.035, chestTop + 0.075, chestTop + 0.09]]
      for piece in [
        h.box(c[0] + '-back', c[1], [-c[2], c[5], -c[2]], [c[2], c[6], -c[3]]),
        h.box(c[0] + '-left', c[1], [-c[2], c[5], -c[3]], [-c[3], c[6], c[4]]),
        h.box(c[0] + '-right', c[1], [c[3], c[5], -c[3]], [c[2], c[6], c[4]]),
      ]
    ] + [
      // The power pack, finned at the back, its exhaust stacks rising past the shoulders.
      h.box('pack', 'plate', [-0.13, ribTop - 0.02, back - 0.1], [0.13, chestTop - 0.01, back + 0.01]),
    ] + [
      h.box('fin-%d' % i, 'trim', [-0.11, ribTop + 0.01 + i * 0.03, back - 0.115], [0.11, ribTop + 0.025 + i * 0.03, back - 0.1])
      for i in [0, 1, 2, 3]
    ] + [
      h.cylinder('stack-%d' % i, 'trim', 'y', 0.022, chestTop - 0.05, chestTop + 0.08, [[-0.09, 0.09][i], back - 0.05])
      for i in [0, 1]
    ] + [
      h.cylinder('stack-cap-%d' % i, 'rivet', 'y', 0.027, chestTop + 0.08, chestTop + 0.092, [[-0.09, 0.09][i], back - 0.05])
      for i in [0, 1]
    ] + [
      oct('belt', 'strap', beltY, beltY + 0.045, lowW + 0.01, lowD + 0.01, cut),
      h.box('buckle', 'rivet', [-0.025, beltY + 0.005, lowD / 2 + 0.004], [0.025, beltY + 0.04, lowD / 2 + 0.01]),
    ] + [
      h.box('pouch-%d' % i, 'strap', [[-0.18, 0.09][i], beltY - 0.02, lowD / 2], [[-0.09, 0.18][i], beltY + 0.05, lowD / 2 + 0.04])
      for i in [0, 1]
    ] + [
      oct('tasset-%d' % i, 'plate', beltY - 0.06 * (i + 1) - 0.01, beltY - 0.06 * i + 0.005, lowW + 0.02 + 0.01 * i, lowD + 0.02 + 0.01 * i, cut)
      for i in [0, 1]
    ] + [
      h.box('rivet-%d-%d' % [i, k], 'rivet', [[-0.16, 0.14, -0.01][k], ribTop - 0.02 + i * 0.1, slabFront - 0.002],
            [[-0.14, 0.16, 0.01][k], ribTop + i * 0.1, slabFront + 0.004])
      for i in [0, 1]
      for k in [0, 1]
    ];
    local over = [
      oct('chest', 'plate', ribTop - 0.03, chestTop + trooperShoulderRise, chestW, chestD, 0.05) + { clip: trapezius(trooperShoulderRise) },
      deltoidCap('shoulder-left', 'plate', 1, trooperShoulderRise),
      deltoidCap('shoulder-right', 'plate', -1, trooperShoulderRise),
    ];
    local uw = arm.upperWidth + 2 * g, ud = arm.upperDepth + 2 * g;
    local upper = [
      // The pauldron stands well proud of the shoulder: a flat top, a stepped plate, a comb and a broad rim.
      oct('pauldron', 'plate', -0.03, 0.07, uw + 0.15, ud + 0.13, 0.045),
      oct('pauldron-top', 'plate', 0.07, trooperPauldronTop, uw + 0.12, ud + 0.1, 0.04),
      oct('pauldron-rim', 'insignia', -0.045, -0.03, uw + 0.158, ud + 0.138, 0.047),
      h.box('comb', 'trim', [-0.01, trooperPauldronTop, -(ud + 0.09) / 2], [0.01, 0.11, (ud + 0.09) / 2]),
    ] + [
      oct('pauldron-lame-%d' % k, 'plate', -0.045 - k * 0.04, -0.035 - (k - 1) * 0.04, uw + 0.11 - 0.02 * k, ud + 0.09 - 0.02 * k, 0.035)
      for k in [1, 2]
    ] + [
      h.box('pauldron-rivet-%d' % i, 'rivet', [-0.04 + i * 0.04 - 0.006, 0.02, (ud + 0.13) / 2], [-0.04 + i * 0.04 + 0.006, 0.032, (ud + 0.13) / 2 + 0.005])
      for i in [0, 1, 2]
    ] + [
      oct('rerebrace', 'plate', -arm.upperLength - arm.seamOverlap, -0.12, uw + 0.012, ud + 0.012, 0.02),
    ];
    local fw = arm.foreWidth + 2 * g, fd = arm.upperDepth + 2 * g;
    local fore = [
      oct('couter', 'plate', -0.04, 0.04, fw + 0.04, fd + 0.04, 0.03),
      h.turned('couter-boss', 'trim', 'z', [[0, 0], [0, 0.03], [0.008, 0.024], [0.014, 0]], [0, 0, -(fd + 0.04) / 2 - 0.004]),
      oct('vambrace', 'plate', -arm.foreLength + 0.012, -0.035, fw + 0.016, fd + 0.014, 0.022),
    ] + [
      oct('vambrace-rib-%d' % i, 'trim', -0.08 - i * 0.05, -0.068 - i * 0.05, fw + 0.026, fd + 0.024, 0.022)
      for i in [0, 1, 2]
    ] + [
      oct('vambrace-rim', 'insignia', -arm.foreLength + 0.012, -arm.foreLength + 0.028, fw + 0.024, fd + 0.022, 0.022),
    ];
    // The vambrace stops short of the wrist. The body encloses the trunk but not the deltoid caps: the pauldrons over
    // them ride the upper arm, a different part copy, so the shoulders stay drawn.
    fitted(bodyShells(id, body, over, finish, false, title) + [
      shell(id + '_worn_upper', upper, finish, [], title=named(title, 'upper arm')),
      shell(id + '_worn_fore', fore, finish, [], title=named(title, 'forearm')),
    ]) + { ground: h.lifted(body + over, -(beltY - 0.13)) },

  // Heavy trooper leg armour: thick cuisses with a front plate, a square knee guard over a domed cop, and greaves with
  // a front ridge. `ground` stands one thigh and shin on the floor. Slots as `trooper`.
  trooperLegs(id, finish, spec={}, title=null)::
    local s = { layer: 'cloak' } + spec;
    local g = layers[s.layer];
    local shinLength = leg.length - leg.thighLength - leg.shoeHeight;
    local tw = leg.thighWidth + 2 * g, td = leg.thighDepth + 2 * g;
    local sw = leg.shinWidth + 2 * g, sd = leg.shinDepth + 2 * g;
    local kneeD = sd + 0.035;
    local thigh = onThigh([
      oct('cuisse', 'plate', -leg.thighLength + 0.03, crotch - 0.03, tw + 0.016, td + 0.02, leg.thighChamfer / 2 + 0.012),
      h.box('cuisse-plate', 'plate', [-tw * 0.4, -leg.thighLength + 0.07, (td + 0.02) / 2 - 0.004], [tw * 0.4, crotch - 0.06, (td + 0.02) / 2 + 0.012]),
      oct('cuisse-rim', 'insignia', crotch - 0.045, crotch - 0.03, tw + 0.024, td + 0.028, leg.thighChamfer / 2 + 0.012),
    ] + [
      oct('strap-%d' % i, 'strap', y, y + 0.025, tw + 0.022, td + 0.026, leg.thighChamfer / 2 + 0.012)
      for i in [0, 1]
      for y in [downThigh([0.375, 0.725][i])]
    ]);
    local shin = onShin([
      oct('knee', 'plate', -0.065, 0.06, sw + 0.03, kneeD, 0.025),
      h.box('knee-guard', 'plate', [-0.055, -0.07, kneeD / 2 - 0.004], [0.055, 0.075, kneeD / 2 + 0.02]),
      h.dome('knee-cop', 'trim', 0.035, 0.018, 0.006, 'z', [0, 0, kneeD / 2 + 0.02]),
      oct('greave', 'plate', -shinLength - leg.ankleOverlap, -0.05, sw + 0.012, sd + 0.012, leg.shinChamfer / 2 + 0.012),
      h.prism('greave-ridge', 'trim', 'y', [[(sd + 0.012) / 2 - 0.002, -0.014], [(sd + 0.012) / 2 + 0.012, 0], [(sd + 0.012) / 2 - 0.002, 0.014]],
              -shinLength + 0.03, -0.08),
      oct('greave-rim', 'insignia', -shinLength - leg.ankleOverlap, -shinLength + 0.01, sw + 0.02, sd + 0.02, leg.shinChamfer / 2 + 0.012),
    ]);
    // The cuisse leaves the hip and the knee's cap bare.
    fitted([
      shell(id + '_worn_thigh', thigh, finish, [], title=named(title, 'thigh')),
      shell(id + '_worn_shin', shin, finish, ['shin'], title=named(title, 'shin')),
    ]) + { ground: h.lifted(shin, shinLength + leg.ankleOverlap) + h.lifted(thigh, shinLength + leg.ankleOverlap + leg.thighLength) },

  // Trousers: a seat over the hips under a waistband, and a leg on each thigh and shin. The shin's leg stops above the
  // ankle bone and an open cuff carries it down to the instep, so the hem reaches the shoe without passing through
  // the foot. `ease` stands the shin's leg further off than the layer, so it clears a bent knee. `slots` names the
  // ground row's finish slots: `cloth` and `trim`.
  trousers(id, finish, spec={}, title=null)::
    local s = { layer: 'normal', ease: 0.004, slots: { cloth: 'cloth', trim: 'trim' } } + spec;
    local g = layers[s.layer], sl = s.slots;
    local cut = bust.torsoChamfer / 2;
    local seatW = bust.pelvisWidth + 2 * g, seatD = bust.pelvisDepth + 2 * g;
    local pelvis = [
      oct('seat', sl.cloth, -0.01, bust.pelvisHeight + 0.015, seatW, seatD, around(cut, g)),
      oct('waistband', sl.trim, bust.pelvisHeight - 0.02, bust.pelvisHeight + 0.02, seatW + 0.006, seatD + 0.006, around(cut, g + 0.003)),
    ];
    local thigh = onThigh([
      oct('leg', sl.cloth, -leg.thighLength - 0.02, 0.025, leg.thighWidth + 2 * g, leg.thighDepth + 2 * g, around(leg.thighChamfer / 2, g)),
    ]);
    // In the knee's frame the ankle sits a shin below. The cuff stands taller than the ankle bone rises above the
    // ankle and ends a centimetre above it, clear of the instep.
    local ankle = leg.shinBone[1];
    local cuff = [ankle + 0.01, ankle + 0.07];
    local shinW = leg.shinWidth + 2 * (g + s.ease), shinD = leg.shinDepth + 2 * (g + s.ease), shinCut = around(leg.shinChamfer / 2, g + s.ease);
    local shin = onShin([oct('leg', sl.cloth, cuff[1] - 0.005, 0.025, shinW, shinD, shinCut)]
                        + ring('cuff', sl.cloth, cuff[0] + 0.03, cuff[1], shinW, shinD, shinCut, 0.008)
                        + ring('hem', sl.trim, cuff[0], cuff[0] + 0.03, shinW + 0.004, shinD + 0.004, around(shinCut, 0.002), 0.01));
    // The knee's cap reaches below the thigh's leg, where the shin's takes over, and the cuff stops above the ankle, so
    // neither leg encloses its part.
    fitted([
      shell(id + '_worn_pelvis', pelvis, finish, ['pelvis'], title=named(title, 'hips')),
      shell(id + '_worn_thigh', thigh, finish, [], title=named(title, 'thigh')),
      shell(id + '_worn_shin', shin, finish, [], title=named(title, 'shin')),
    ]),

  // Leg harness: cuisses on the thighs, knee cops and greaves on the shins. `slots` names the ground row's finish
  // slots: `shell`, `cop`, `rim` and `strap`.
  legs(id, finish, spec={}, title=null)::
    local s = { layer: 'over', greaves: true, slots: { shell: 'shell', cop: 'cop', rim: 'rim', strap: 'strap' } } + spec;
    local g = layers[s.layer], sl = s.slots;
    local shinLength = leg.length - leg.thighLength - leg.shoeHeight;
    local tw = leg.thighWidth + 2 * g, td = leg.thighDepth + 2 * g;
    local sw = leg.shinWidth + 2 * g, sd = leg.shinDepth + 2 * g;
    local thigh = onThigh([
      oct('cuisse', sl.shell, -leg.thighLength + 0.02, crotch - 0.04, tw, td, leg.thighChamfer / 2 + 0.01),
      oct('cuisse-rim', sl.rim, crotch - 0.055, crotch - 0.04, tw + 0.008, td + 0.008, leg.thighChamfer / 2 + 0.01),
    ] + [
      oct('strap-%d' % i, sl.strap, y, y + 0.02, tw + 0.006, td + 0.006, leg.thighChamfer / 2 + 0.01)
      for i in [0, 1]
      for y in [downThigh([0.35, 0.7][i])]
    ]);
    local shin = onShin([
      // The knee cop bulges forward over the joint, with a fan on the outside.
      oct('poleyn', sl.cop, -0.05, 0.05, sw + 0.02, sd + 0.02, 0.025),
      h.turned('poleyn-boss', sl.cop, 'z', [[0, 0], [0, 0.045], [0.012, 0.035], [0.02, 0]], [0, 0, (sd + 0.02) / 2]),
    ] + (if s.greaves then [
      oct('greave', sl.shell, -shinLength - leg.ankleOverlap, -0.045, sw, sd, leg.shinChamfer / 2 + 0.01),
      oct('greave-rim', sl.rim, -shinLength - leg.ankleOverlap, -shinLength + 0.005, sw + 0.008, sd + 0.008, leg.shinChamfer / 2 + 0.01),
    ] else []));
    // The cuisse leaves the hip and the knee's cap bare.
    fitted([
      shell(id + '_worn_thigh', thigh, finish, [], title=named(title, 'thigh')),
      shell(id + '_worn_shin', shin, finish, if s.greaves then ['shin'] else [], title=named(title, 'shin')),
    ]),

  // Gloves: a palm and cuff on the wrist, a piece on each phalanx and on each thumb bone, so a curled hand bends its
  // glove at every joint. `cuff` is how far the cuff reaches up the forearm; `fingers` false leaves stubs on the knuckle
  // phalanges only. The model arm is a right arm whose palm faces +x, so the back of the hand, where `back` details go,
  // is -x. A finger piece follows the doll's hand at the glove's layer, so gloves at one layer share their finger shapes
  // on purpose and tell themselves apart by their `hand` finish and what they add to the palm.
  hands(id, finish, spec, title=null)::
    local s = { layer: 'under', cuff: 0.05, flare: 0.006, hem: 0.006, fingers: true, backRidges: 0,
                slots: { hand: 'hand', cuff: 'cuff', hem: 'hem', ridge: 'stitch' } } + spec;
    // A glove hugs the hand, so a layer thinner than the voxel reach would let the skin through it.
    local g = std.max(layers[s.layer], voxelReach), sl = s.slots;
    local palmX = arm.palmThickness / 2 + g, palmZ = arm.palmWidth / 2 + g;
    local wristX = arm.wristWidth / 2 + g, wristZ = arm.wristWidth / 2 + arm.wristDepthExtra + g;
    local fingerX = arm.palmThickness * arm.fingerThicknessShare / 2 + g, fingerZ = hand.width / 2 + g;
    local thumbX = arm.palmThickness * arm.thumbThicknessShare / 2;
    // The palm ends along the knuckle row, which slants back toward the little finger, so the glove's palm follows it
    // rather than standing square past the little finger's root, where a curled finger would come out through it.
    local last = std.length(hand.fingers) - 1;
    local knuckleY(i) = hand.knuckle(i)[1] - g;
    local knuckleZ(i) = hand.knuckle(i)[2];
    local edgeY(from, to, z) = knuckleY(from) + (knuckleY(to) - knuckleY(from)) * (z - knuckleZ(from)) / (knuckleZ(to) - knuckleZ(from));
    local outline = [[arm.handOverlap, palmZ], [edgeY(0, 1, palmZ), palmZ]]
                    + [[knuckleY(i), knuckleZ(i)] for i in std.range(1, last - 1)]
                    + [[edgeY(last, last - 1, -palmZ), -palmZ], [arm.handOverlap, -palmZ]];
    local palm = [
      h.prism('palm', sl.hand, 'x', outline, -palmX, palmX),
      oct('cuff', sl.cuff, 0, s.cuff, 2 * (wristX + s.flare), 2 * (wristZ + s.flare), 0.012),
    ] + (if s.hem > 0 then [oct('cuff-hem', sl.hem, s.cuff - s.hem, s.cuff + 0.002, 2 * (wristX + s.flare) + 0.004, 2 * (wristZ + s.flare) + 0.004, 0.012)] else [])
      + [
        h.box('ridge-%d' % i, sl.ridge, [-palmX - 0.003, -arm.palmLength + 0.02, -0.02 + i * 0.02 - 0.002], [-palmX, 0, -0.02 + i * 0.02 + 0.002])
        for i in std.range(0, s.backRidges - 1)
      ];
    // A phalanx piece in its phalanx's frame: a sleeve down its length; a stub glove ends the knuckle phalanx short.
    // Its root end stands past the skin's, which reaches into the bone above to close the joint, so a curled joint
    // shows glove at its back rather than the skin's end face.
    local phalanx(i, k) =
      local length = if s.fingers then hand.length(i, k) else 0.02;
      [h.box('finger', sl.hand, [-fingerX, -length - g, -fingerZ], [fingerX, arm.handOverlap + g, fingerZ])]
      + (if s.fingers then [] else [h.box('stub-hem', sl.hem, [-fingerX - 0.001, -length - g, -fingerZ - 0.001], [fingerX + 0.001, -length - g + 0.006, fingerZ + 0.001])]);
    local phalanges = if s.fingers then std.range(0, hand.phalanges - 1) else [0];
    local fingerPieces = [
      { id: id + '_worn_' + hand.part(hand.fingers[i], k), pieces: phalanx(i, k),
        label: hand.fingers[i] + ' finger' + (if k == 0 then '' else ' ' + (k + 1)) }
      for i in std.range(0, std.length(hand.fingers) - 1)
      for k in phalanges
    ];
    // A thumb piece in its bone's frame, down the bone's length; the root piece ends just past the root, the rest reach
    // into the bone above, each past the skin's end for the same reason as a phalanx's. It is its bone's flesh a layer
    // out, the bones beyond the root a shade slimmer as the doll's are (the arm family's thumb), and it turns with the
    // thumb, which each doll rests on its hand in its own way.
    local thumbPiece(k) =
      local slim = if k == 0 then 1 else arm.thumbSlimShare;
      local x = thumbX * slim + g, z = arm.thumbWidth / 2 * slim + g;
      [h.box('thumb', sl.hand, [-x, -hand.thumbLength(k) - g, -z], [x, (if k == 0 then 0 else arm.handOverlap) + g, z])];
    local thumbPieces = [
      { id: id + '_worn_' + hand.thumbPart(k), label: 'thumb' + (if k == 0 then '' else ' ' + (k + 1)), pieces: thumbPiece(k) }
      for k in std.range(0, hand.thumbBones - 1)
    ];
    // The loose glove's fingers, one block across the knuckles, for the ground model.
    local fingerLength = if s.fingers then arm.fingerLength else 0.02;
    local fingers = [
      h.box('fingers', sl.hand, [-fingerX, -fingerLength - g, -arm.palmWidth / 2 - g], [fingerX, arm.handOverlap, arm.palmWidth / 2 * arm.fingerFrontShare + g]),
    ] + (if s.fingers then [] else [h.box('stub-hem', sl.hem, [-fingerX - 0.001, -fingerLength - g, -arm.palmWidth / 2 - g - 0.001], [fingerX + 0.001, -fingerLength - g + 0.006, arm.palmWidth / 2 * arm.fingerFrontShare + g + 0.001])]);
    // No phalanx or thumb piece encloses its part: each doll bone reaches into the bone above past the piece's root.
    fitted([shell(id + '_worn_palm', palm, finish, ['palm'], title=named(title, 'palm'))]
           + [shell(piece.id, piece.pieces, finish, [], title=named(title, piece.label)) for piece in thumbPieces + fingerPieces]) + {
      // One glove standing on its fingertips, cuff up, for a ground model; the fingers hang from the palm's end.
      ground: h.lifted(palm, fingerLength + g + arm.palmLength) + h.lifted(fingers, fingerLength + g),
    },

  // Boots and shoes from the ground row's own boot spec `b`: width w, sole s, the toe cap's height `toe` over the bare
  // sole, laces, and what follows the foot it is worn on: `room`, how much longer the boot is than the foot's reach,
  // and the rises of the vamp's `instep` and the shaft's `top` above the ankle, so a longer foot or a higher ankle takes
  // the same boot. The foot rides the ankle; a shaft above the ankle rides the knee so a flexed ankle does not pierce it,
  // and it widens to clear the shin whatever the ground boot's proportions, and by `ease` more for a loose boot worn over
  // trousers. A shoe whose top stays below the ankle has no shaft. The sole lies under the bare foot, not round it, so
  // the foot piece declares the sole as the lift a consumer stands the shod figure on. `covers` is what of the foot the
  // vamp encloses at rest, which depends on how high it rises: the foot's 'sole' region past the bare instep, the whole
  // 'foot' past the ankle's cap too. The shaft declares nothing: the shin rises above its collar to the knee. The foot
  // bends at the ball, so the toes are cut off the foot piece as a `toe` piece that bends with them; `ball` gives the
  // ball's `joint` in the foot's frame and `part`, the doll part beyond it, which the toe encloses when the vamp covers
  // the sole it belongs to.
  feet(id, finish, b, spec={}, title=null)::
    local s = { layer: 'normal', ease: 0, covers: [], ball: { joint: leg.footBone, part: 'ball' } } + spec;
    local g = layers[s.layer];
    local ankleY = -leg.shoeHeight - b.s;  // The sole's floor, from the ankle: a sole under the bare foot's.
    local footZ = leg.toeReach - (leg.toeReach + leg.heelReach) / 2;  // The body foot's centre, ahead of the ankle.
    local l = leg.toeReach + leg.heelReach + b.room;
    local instep = leg.shoeHeight + b.instep;  // The vamp's height over the bare sole.
    local z0 = footZ - l / 2, zt = footZ + l / 2 - b.w / 2, zs = z0 + 0.12;
    local y(v) = ankleY + v;
    local foot = [
      h.box('sole', 'sole', [-b.w / 2 - 0.004, y(0), z0 - 0.004], [b.w / 2 + 0.004, y(b.s), zt]),
      h.cylinder('sole-toe', 'sole', 'y', b.w / 2 + 0.004, y(0), y(b.s), [0, zt]),
      h.box('heel', 'sole', [-b.w / 2 - 0.004, y(0), z0 - 0.006], [b.w / 2 + 0.004, y(b.s + 0.01), z0 + 0.07]),
      h.prism('vamp', 'upper', 'x', [[y(b.s), z0], [y(b.s), zt], [y(b.s + b.toe), zt], [y(b.s + instep), zs], [y(b.s + instep), z0]], -b.w / 2, b.w / 2),
      h.turned('toe', 'toe', 'y', [[0, 0], [0, b.w / 2], [b.toe * 0.6, b.w / 2], [b.toe, b.w * 0.3], [b.toe, 0]], [0, y(b.s), zt]),
    ] + (if b.laces == 0 then [] else [
      local zl = zs + f * (zt - zs) * 0.6, yl = y(b.s + instep + f * 0.6 * (b.toe - instep));
      h.box('instep-lace-%d' % i, 'laces', [-b.w * 0.28, yl - 0.004, zl - 0.004], [b.w * 0.28, yl + 0.002, zl])
      for i in [0, 1]
      for f in [[0.35, 0.75][i]]
    ]);
    // The shaft, in the knee's frame, about the shin: the ankle sits a shin below the knee.
    local ankle = leg.shinBone[1];
    local shaftW = std.max(b.w * 0.92, leg.shinWidth + 2 * (g + s.ease)), shaftD = std.max(0.116, leg.shinDepth + 2 * (g + s.ease));
    // The shaft reaches below the ankle, past the shin's end, so no skin shows over a low vamp.
    local base = ankle - leg.ankleOverlap - 0.004, top = ankle + b.top;
    local rise = top - 0.02 - (ankle + ankleY + b.s + instep);
    local shaft = onShin([
      oct('shaft', 'upper', base, top - 0.02, shaftW, shaftD, 0.02),
      oct('collar', 'collar', top - 0.02, top, shaftW + 0.008, shaftD + 0.008, 0.022),
    ] + (if b.laces == 0 then [] else [
      h.box('tongue', 'upper', [-b.w * 0.2, base, shaftD / 2], [b.w * 0.2, top + 0.012, shaftD / 2 + 0.006]),
    ] + [
      local yl = base + 0.01 + i * rise / (b.laces - 1);
      h.box('lace-%d' % i, 'laces', [-b.w * 0.3, yl, shaftD / 2 + 0.006], [b.w * 0.3, yl + 0.004, shaftD / 2 + 0.009])
      for i in std.range(0, b.laces - 1)
    ]));
    local shafted = top > ankle;
    local footFinish = { lining: 'paint-charcoal' } + finish;
    // The foot and toe pieces each reach the voxel reach past the ball to enclose the skin of their part, overlapping
    // one another there as the doll's parts do. A turned piece is not sliced but handed whole to the side of the ball
    // holding its middle, so it lands in only one of them.
    local cutAtBall(keep) = std.flattenArrays([
      h.cut([p], 'z', s.ball.joint[2] - (if p.kind == 'turned' then 0 else keep * voxelReach), keep, whole=true)
      for p in foot
    ]);
    local footPieces = cutAtBall(-1), toePieces = cutAtBall(1);
    local split = unshared(foot, [footPieces, toePieces]);
    assert split == [] : '%s: the cut left %s in none or in both of its foot and toe' % [id, split];
    // A turned piece handed to the rigid foot would stay put while the toes bend under it.
    local stiff = [p.id for p in footPieces if p.kind == 'turned'];
    assert stiff == [] : '%s: %s stand behind the ball, where the toes would bend under them' % [id, stiff];
    local shod = shell(id + '_worn_foot', footPieces, footFinish, s.covers, title=named(title, 'foot'));
    local toe = shell(id + '_worn_toe', h.moved(toePieces, [-c for c in s.ball.joint]), footFinish,
                      if std.member(s.covers, 'sole') || std.member(s.covers, 'foot') then [s.ball.part] else [], title=named(title, 'toe'));
    fitted([shod { soleLift: b.s }, toe]
           + (if shafted then [shell(id + '_worn_shaft', shaft, finish, [], title=named(title, 'shaft'))] else [])) + {
      // One boot on the floor, the shaft brought from the knee's frame to the ankle's, for a ground model.
      ground: h.lifted(foot, -ankleY) + (if shafted then h.lifted(h.moved(shaft, [-c for c in leg.shinBone]), -ankleY) else []),
    },

  // The head a rigid head piece seated at `base` encloses, in that seat's frame: the hair's plan half-widths, deeper
  // by the hair's sweep back; the heights of the chin, the eyes, the hairline and the hair's top; and the hair dome's
  // layers, each with its top and its section. The layers follow the bust's dome (`src/families/body.ts`, `dome`): each
  // takes the section at its own top, shrunk on a quarter ellipse.
  headroom(base):: {
    local above(height) = height - bust.neckOverlap - base,
    halfX: foot.halfX,
    halfZ: foot.halfZ + bust.hairSweep,
    chin: above(0),
    eyes: above(bust.headHeight * bust.eyeShare),
    brow: above(bust.headHeight - bust.hairCover),
    top: above(bust.headHeight + bust.hairRise),
    local foot = { halfX: bust.headWidth / 2 + bust.hairThickness, halfZ: bust.headDepth / 2 + bust.hairThickness, cz: -bust.hairSweep },
    local crown = { halfX: bust.headWidth / 2 * bust.hairCrownShare, halfZ: bust.headDepth / 2 * bust.hairCrownShare, cz: -bust.hairCrownBack },
    local brow = self.brow, local top = self.top,
    hair: [
      local t = (i + 1) / bust.hairLayerCount;
      local share = 1 - std.sqrt(1 - t * t);
      local section(key) = foot[key] + (crown[key] - foot[key]) * share;
      {
        top: brow + (top - brow) * t,
        halfX: section('halfX'),
        halfZ: section('halfZ'),
        cz: section('cz'),
      }
      for i in std.range(0, bust.hairLayerCount - 1)
    ],
    // The plans a head piece closing round the whole head holds, bottom to top, each a superellipse of the face's
    // power with half-widths halfX and halfZ about z = cz at height y: the face's from the jaw's top to the eyes, bare
    // in front and with the hair lying on the skull at the sides and back; the hair lying round the whole head where
    // the fringe hangs, from below the hairline to over it, with the hair's foot at the hairline; then each of the
    // hair's layers at its top. The jaw and chin below draw in.
    local pelt = { halfX: bust.headWidth / 2 + bust.hairThickness, halfZ: bust.headDepth / 2 + bust.hairThickness, cz: 0 },
    plans: std.sort(
      [pelt { y: y, halfZ: bust.headDepth / 2 + bust.hairThickness / 2, cz: -bust.hairThickness / 2 } for y in [above(bust.jawHeight), self.eyes]]
      + [pelt { y: y } for y in [brow - bust.fringeDrop, brow + bust.fringeRise]]
      + [foot { y: brow }]
      + [{ y: layer.top, halfX: layer.halfX, halfZ: layer.halfZ, cz: layer.cz } for layer in self.hair],
      function(plan) plan.y,
    ),
    // How far out from the head's middle the ears reach, either side.
    earReach: bust.headWidth / 2 + bust.earOut,
    // What stands off the plans, each as the box that bounds it: the ears at the sides, the nose in front, and the rows
    // of the ring of hair the bust draws as whole voxels just over the hairline (models/head-band.libsonnet).
    local eyes = self.eyes,
    local earReach = self.earReach,
    local ring = headBand.hairRing,
    local inBust(height) = above(height - girdle.chestTop - bust.neckHeight),
    features: [
      {
        min: [if side > 0 then bust.headWidth / 2 else -earReach, eyes - bust.earDrop - bust.earHalfHeight, -bust.earBack - bust.earHalfDepth],
        max: [if side > 0 then earReach else -bust.headWidth / 2, eyes - bust.earDrop + bust.earHalfHeight, -bust.earBack + bust.earHalfDepth],
      }
      for side in [-1, 1]
    ] + [{
      min: [-bust.noseHalfWidth, eyes - bust.noseDrop, bust.headDepth / 2],
      max: [bust.noseHalfWidth, eyes + bust.noseBridgeRise, bust.headDepth / 2 + bust.noseOut],
    }] + [
      { min: [-row[2], inBust(ring.bottom), row[0]], max: [row[2], inBust(ring.top), row[1]] }
      for row in ring.rows
    ],
  },
  // The room a head piece drawn at voxel grain `grain` keeps off the head: drawing moves a surface up to half a voxel,
  // the piece's and the bust's, and an under layer's padding lies between them.
  headSlack(grain):: (grain + bust.voxelGrain) / 2 + layers.under,
  // The points of the head a head piece seated with its own height `seat.y` at the head's `seat.at` (a field of
  // `headroom(0)`: 'eyes' for a sight, 'brow' for a rim) keeps `room` off, in the piece's frame: each of the head's
  // plans (`headroom`, `plans`) grown by `room`, the hair's top `room` higher and the chin's point `room` lower, so a
  // piece closing over the crown or under the chin keeps its room there too, and the corners of the ears' and the
  // nose's boxes grown by `room`. `above` and `below` part them at the seat.
  //
  // The points sample the head, and only at its plans' heights: between the chin's point and the jaw's top nothing is
  // held, so a piece holding these points may still pinch the head between them. The built piece's mesh against the
  // bust's (tools/head-fit.mjs) is the authority on whether it holds the head; these points only size it.
  headPoints(seat, room)::
    local head = self.headroom(0), at = head[seat.at], lift = seat.y - at;
    local top = head.plans[std.length(head.plans) - 1];
    local levels = [{ y: head.chin - room, halfX: 0, halfZ: 0, cz: 0 }]
                   + head.plans
                   + [top { y: top.y + room, halfX: top.halfX - room, halfZ: top.halfZ - room }];
    local p = 2 / bust.facePower;
    local ring = [
      [std.sign(std.cos(t)) * std.pow(std.abs(std.cos(t)), p), std.sign(std.sin(t)) * std.pow(std.abs(std.sin(t)), p)]
      for i in std.range(0, planSamples - 1)
      for t in [2 * std.pi * i / planSamples]
    ];
    local points =
      [[(level.halfX + room) * u[0], level.y + lift, (level.halfZ + room) * u[1] + level.cz] for level in levels for u in ring]
      + [
        [[box.min[0] - room, box.max[0] + room][i], [box.min[1] - room, box.max[1] + room][j] + lift, [box.min[2] - room, box.max[2] + room][k]]
        for box in head.features
        for i in [0, 1]
        for j in [0, 1]
        for k in [0, 1]
      ];
    { above: [q for q in points if q[1] > seat.y], below: [q for q in points if q[1] <= seat.y] },
  // Whether a head piece whose plan at its own height y is `plan(y)` holds every one of `points`. A plan is whether
  // the piece encloses a point [x, z] at that height (`roundPlan`, `ellipsePlan`, `wallsPlan`), or null where it holds
  // none of the head, as under a rim.
  holdsPoints(plan, points)::
    local outside(q) =
      local encloses = plan(q[1]);
      encloses != null && !encloses([q[0], q[2]]);
    !std.any([outside(q) for q in points]),
  // The plan inside a round of radius `r` about the axis, or none where `r` is null.
  roundPlan(r):: if r == null then null else function(q) q[0] * q[0] + q[1] * q[1] <= r * r,
  // The plan inside an ellipse of half-widths `a` across x and `b` along z about z = cz.
  ellipsePlan(a, b, cz):: function(q) a > 0 && b > 0 && std.pow(q[0] / a, 2) + std.pow((q[1] - cz) / b, 2) <= 1,
  // A wall standing from y[0] to y[1] whose inside face runs through the [x, z] points `corners` in turn, as
  // `wallsPlan` takes it.
  wall(y, corners):: { y: y, corners: corners },
  // The wall a crescent of inner radius `r` from bearing a0 to a1 (0 points to +z) in `steps` flat sides about
  // [0, cz] stands as from y0 to y1, as compound's `crescent` draws it.
  arcWall(r, a0, a1, steps, y0, y1, cz=0)::
    $.wall([y0, y1], [
      local a = (a0 + (a1 - a0) * i / steps) * std.pi / 180;
      [r * std.sin(a), cz + r * std.cos(a)]
      for i in std.range(0, steps)
    ]),
  // The plan inside the `walls` (`wall`) standing at each height, the nearest of them on each line out from the axis
  // closing it there: it encloses a point if a line from the axis out through it meets a wall, and meets none before
  // it. Where no wall stands it holds none of the head. The axis must lie inside the walls: outside them, a point
  // between the axis and a wall would be held. For an `open` piece, a shell that only has to keep clear of the head and
  // whose walls leave gaps round it, a line through a gap meets no wall that could cut the head, so it holds the point.
  wallsPlan(walls, open=false)::
    local cross(a, b) = a[0] * b[1] - a[1] * b[0];
    // How far out along q, as a share of q, the run from p0 to p1 is met, or null where it is not.
    local meets(q, p0, p1) =
      local run = [p1[0] - p0[0], p1[1] - p0[1]], d = cross(q, run);
      if std.abs(d) < 1e-12 then null
      else
        local s = cross(p0, run) / d, u = cross(p0, q) / d;
        if s > 0 && u >= 0 && u <= 1 then s else null;
    function(y)
      local here = [w for w in walls if w.y[0] <= y && y < w.y[1]];
      if here == [] then null
      else function(q)
        local hits = [
          s
          for w in here
          for i in std.range(0, std.length(w.corners) - 2)
          for s in [meets(q, w.corners[i], w.corners[i + 1])]
          if s != null
        ];
        q == [0, 0] || (if hits == [] then open else std.foldl(std.min, hits, hits[0]) >= 1),
  // The plan of the solid `pieces`, boxes and prisms each cut by its clip planes as drawn (compound.libsonnet, `prism`,
  // `taperedBlock`): whether a point [x, z] at height y lies in one of them, for a solid piece held by its outside,
  // such as a moulded helmet. Where none of them stands it holds none of the head, so a piece closed round the whole
  // head must reach under the chin.
  solidsPlan(pieces)::
    local index = { x: 0, y: 1, z: 2 };
    // A prism's outline's axes, as compound.libsonnet lays them.
    local across = { x: ['y', 'z'], y: ['z', 'x'], z: ['x', 'y'] };
    // Whether [u, v] lies in a counterclockwise convex outline, as `prism` keeps every outline.
    local inOutline(outline, p) =
      local n = std.length(outline);
      std.all([
        local a = outline[i], b = outline[(i + 1) % n];
        (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) >= 0
        for i in std.range(0, n - 1)
      ]);
    // The piece's own bounds first, then its clip planes, which most points never reach.
    local inside(piece, p) =
      (
        if piece.kind == 'box' then std.all([piece.min[i] <= p[i] && p[i] <= piece.max[i] for i in [0, 1, 2]])
        else if piece.kind == 'prism' then
          local along = p[index[piece.axis]], uv = across[piece.axis];
          piece.start <= along && along <= piece.end && inOutline(piece.profile, [p[index[uv[0]]], p[index[uv[1]]]])
        else error '%s: a solid plan takes boxes and prisms, not a %s piece' % [piece.id, piece.kind]
      )
      && std.all([c.normal[0] * p[0] + c.normal[1] * p[1] + c.normal[2] * p[2] <= c.offset for c in std.get(piece, 'clip', [])]);
    function(y) function(q) std.any([inside(piece, [q[0], y, q[1]]) for piece in pieces]),
  // A head piece's stretch about its own height `seat`: drawn `across` times wider in plan, and `up` and `down` times
  // taller above and below the seat, then raised `lift`. A family draws its plan sizes (radii, half-widths, a detail's
  // place round the piece) through `r` and its heights through `y`, and its walls' thickness and its details' sizes
  // as authored, so a wall keeps its gauge and a rivet its size however far the piece is stretched.
  stretch(seat, across=1, up=1, down=1):: {
    seat: seat,
    across: across,
    up: up,
    down: down,
    lift: 0,
    r(v):: across * v,
    y(v):: self.lift + (if v >= seat then seat + up * (v - seat) else seat - down * (seat - v)),
    // The height as authored that `y` draws at height v, for a family that looks its shape up by height.
    unY(v)::
      local at = v - self.lift;
      if at >= seat then seat + (at - seat) / up else seat - (seat - at) / down,
    // A detail's heights `ys`, a slit's or a rail's, moved with their middle and kept as far apart as authored.
    band(ys)::
      local middle = (ys[0] + ys[1]) / 2;
      [self.y(middle) - (middle - ys[0]), self.y(middle) + (ys[1] - middle)],
    // A path of [height, radius] points standing at height y0, as drawn.
    path(p, y0=0):: [[self.y(q[0] + y0), self.r(q[1])] for q in p],
  },
  // The stretch (`stretch`) a head piece is drawn at to hold the head, seated with its own height `seat.y` at the
  // head's `seat.at` with the room its voxel grain `grain` asks (`headPoints`, `headSlack`). `planOf(f)` is the plan
  // the piece drawn at stretch f encloses at its own height y (`holdsPoints`); `span`, its foot's and its top's heights
  // as authored, weighs a taller piece against a wider one, and of the stretches that hold the head the one that
  // draws the least volume is taken, so one roomy enough already is never shrunk. It is raised so the foot stays at its
  // authored height, the piece standing as it is found. A piece drawn bigger still depicts the real object, so it keeps
  // the real object's mass. Over that stretch it gives:
  // - base: the height of the head's frame (`headroom(0)`) in the piece's, for what is drawn to the head as worn
  // - underChin: the height in the piece's frame its room under the chin ends at, where a chin strap runs
  // - brow: the point of the piece the seat puts at the hairline
  // - anchorAt(id): the `brow` anchor as that point of part `id`, placed exactly where the seat puts it
  headStretch(seat, planOf, span, grain)::
    local head = self.headroom(0), room = self.headSlack(grain);
    local points = self.headPoints(seat, room);
    local holds(f, qs) = $.holdsPoints(planOf(f), qs);
    local bisect(ok, lo, hi, n) =
      local mid = (lo + hi) / 2;
      if n == 0 then hi else if ok(mid) then bisect(ok, lo, mid, n - 1) else bisect(ok, mid, hi, n - 1);
    // The least growth from 1 to 2 that `ok` takes, or null if twice is too little.
    local least(ok) = if ok(1) then 1 else if !ok(2) then null else bisect(ok, 1, 2, growthHalvings);
    local above = span[1] - seat.y, below = seat.y - span[0], all = points.above + points.below;
    // The least stretch above and below that holds the head at breadth `across`, each solved with the piece on the
    // seat's other side as authored, and the volume it draws.
    local candidate(across) =
      local up = least(function(g) holds($.stretch(seat.y, across, g, 1), points.above));
      local down = least(function(g) holds($.stretch(seat.y, across, 1, g), points.below));
      { across: across, up: up, down: down, volume: if up == null || down == null then null else across * across * (up * above + down * below) };
    local leastOf(candidates) = std.sort([c for c in candidates if c.volume != null], function(c) c.volume);
    // Breadths a twentieth apart, then a fortieth either side of the best of them.
    // Each test of the whole head is costly, so each is made once.
    local asAuthored = holds($.stretch(seat.y), all);
    local coarse = leastOf([candidate(1 + 0.05 * i) for i in std.range(0, 10)]);
    assert asAuthored || coarse != [] : 'a head piece stretched twice its height and half again its breadth still cannot hold the head: its plan or seat is wrong';
    local apart =
      if asAuthored then { across: 1, up: 1, down: 1 }
      else leastOf([coarse[0]] + [candidate(coarse[0].across + d) for d in [-0.025, 0.025] if coarse[0].across + d >= 1])[0];
    local apartHolds = asAuthored || holds($.stretch(seat.y, apart.across, apart.up, apart.down), all);
    // A run of the plan crossing the seat follows both stretches, so where the two solved apart do not hold the head
    // together, the stretch above is solved again with the one below as found, and the one below with that.
    local best =
      if apartHolds then apart
      else
        local up = least(function(g) holds($.stretch(seat.y, apart.across, g, apart.down), points.above));
        apart { up: up, down: if up == null then null else least(function(g) holds($.stretch(seat.y, apart.across, up, g), points.below)) };
    assert best.up != null && best.down != null && (apartHolds || holds(self.stretch(seat.y, best.across, best.up, best.down), all)) : 'a head piece stretched above and below its seat, each solved against the other, still does not hold the head: its plan must follow its stretch';
    local pivoted = self.stretch(seat.y, best.across, best.up, best.down);
    // Raised so its foot stays where it was authored, standing as it is found.
    local f = pivoted { lift: (best.down - 1) * (seat.y - span[0]) };
    local brow = [0, f.y(seat.y) + head.brow - head[seat.at], -bust.hairSweep];
    f {
      base: f.y(seat.y) - head[seat.at],
      underChin: self.base + head.chin - room,
      brow: brow,
      anchorAt(id):: { brow: { part: id, at: brow } },
    },
  // The inside's radius at height y of a dome `a` across its rim, `ht` tall and `t` thick standing at height y0, as
  // `compound.libsonnet`'s `dome` draws it.
  domeInside(a, ht, t, y0, y)::
    local R = (a * a + ht * ht) / (2 * ht);
    std.sqrt(std.max(0, std.pow(R - t, 2) - std.pow(y - y0 - ht + R, 2))),
  // The seat that puts the middle of a sight, its slit's heights `slit`, over the eyes.
  sight(slit):: { y: (slit[0] + slit[1]) / 2, at: 'eyes' },
  // How far in, as a share of its radius, an arc drawn over `span` degrees in `steps` flat sides comes between corners.
  chord(span, steps):: std.cos(std.pi * span / steps / 360),
  // The plan `headStretch` takes of a piece turned about y from `profile`, [height, radius] points from its foot up
  // standing at height `y0`: none of the piece above the top, and below the foot none of the head, as under a cap's
  // rim, or, for a piece `closed` round the whole head, none of the piece, so its foot must reach under the chin.
  profilePlan(profile, y0=0, closed=false)::
    local n = std.length(profile);
    function(y)
      local at = y - y0;
      if at < profile[0][0] then (if closed then $.roundPlan(0) else null)
      else if at > profile[n - 1][0] then $.roundPlan(0)
      else
        local i = [j for j in std.range(0, n - 2) if profile[j][0] <= at && at <= profile[j + 1][0]][0];
        local a = profile[i], b = profile[i + 1];
        $.roundPlan(if b[0] == a[0] then std.max(a[1], b[1]) else a[1] + (b[1] - a[1]) * (at - a[0]) / (b[0] - a[0])),
  // The least inside radius of the `rings`, each [inside radius, foot, top], that stand at height y, or 1 where none
  // does: the linings and pads a head piece holds the head in.
  ringsInside(rings, y):: std.foldl(std.min, [ring[0] for ring in rings if ring[1] <= y && y < ring[2]], 1),
  // The base that seats a head piece with height `y` of it over the eyes, such as a visor's slit.
  eyesAt(y):: self.headroom(0).eyes - y,
  // A head piece's `brow` anchor, the point of it at height `y` that the showcase seats at the bust's, the hairline on
  // the hair's plan centre (models/dressing.libsonnet); `headroom(base).brow` seats it. It
  // is given as a share of the bounds `min`..`max` of its solid `solid`, which must hold that point; the share is
  // rounded, so a point on the solid's face does not fall outside it by a float's error.
  browAnchor(part, solid, min, max, y)::
    local point = [0, y, -bust.hairSweep];
    { part: part, solid: solid, fraction: [std.round(1e9 * (point[i] - min[i]) / (max[i] - min[i])) / 1e9 for i in [0, 1, 2]] },
}
