// Parts real vehicles share. Each has its own frame, so any blueprint can place it: x forward, y up from the
// part's base, centred on x and z unless a comment says otherwise.
local frame = import 'frame.libsonnet';
local k = import 'kit.libsonnet';
local m = import 'machine-kit.libsonnet';
local wheelKit = import 'wheel-kit.libsonnet';
local gearboxes = import 'gearboxes.libsonnet';
local tractionMotors = import 'traction-motors.libsonnet';
local driveline = import 'driveline.libsonnet';
local plainEngines = import 'plain-engines.libsonnet';
local spareCarrier = import 'spare-carrier.libsonnet';
local box = k.box;
local tyreProfile(width, rim, outer) = k.tyreProfile(width, rim, outer, 0.1);
// A turned row's eight default flats read as an octagon at the vehicle grain, so wheels take more.
local roundSides = 24;
local wheelPieces(width, rim, outer, sides=roundSides) = [
  k.turned('tyre', 'tyre', 'z', tyreProfile(width, rim, outer)) + { sides: sides },
  k.turned('rim', 'rim', 'z', k.disc(rim, -width * 0.35, width * 0.35)) + { sides: sides },
];
local wheel(id, massKg, width, rim, outer, sides=roundSides) =
  k.compound(id, massKg, wheelPieces(width, rim, outer, sides), { tyre: 'rubber-black', rim: 'steel-grey' }, { hub: ['rim', [0.5, 0.5, 0.5]] });
// Farm tyres read by their bar lugs (`kit.libsonnet`, `shoulderLugs`), and a dark centre breaks up the rim.
local farmWheel(id, massKg, width, rim, outer, count) = k.compound(id, massKg, [
  k.turned('tyre', 'tyre', 'z', tyreProfile(width, rim, outer - 0.04)) + { sides: roundSides },
  k.turned('rim', 'rim', 'z', k.disc(rim, -width * 0.35, width * 0.35)) + { sides: roundSides },
  k.turned('centre', 'centre', 'z', k.disc(rim * 0.62, -width * 0.39, width * 0.39)) + { sides: roundSides },
  k.turned('boss', 'rim', 'z', k.disc(rim * 0.26, -width * 0.44, width * 0.44)) + { sides: 12 },
] + k.shoulderLugs(width, outer - 0.05, outer, count), { tyre: 'rubber-black', rim: 'steel-grey', centre: 'paint-charcoal' }, { hub: ['rim', [0.5, 0.5, 0.5]] });
// Two wheels on one hub, with the origin on the hub between them.
local twinWheel(id, massKg, width, rim, outer) = k.compound(id, massKg, [
  k.turned('spacer', 'rim', 'z', k.disc(rim * 0.6, -width * 0.2, width * 0.2)) + { sides: roundSides },
] + k.bothSides([
  k.turned('tyre', 'tyre', 'z', tyreProfile(width, rim, outer), [0, 0, width / 2 + 0.003]) + { sides: roundSides },
  k.turned('rim', 'rim', 'z', k.disc(rim, -width * 0.35, width * 0.35), [0, 0, width / 2 + 0.003]) + { sides: roundSides },
]), { tyre: 'rubber-black', rim: 'steel-grey' }, { hub: ['spacer', [0.5, 0.5, 0.5]] });
local wheel265 = spareCarrier.wheels.wheel_265_75r16;
local wheel205 = spareCarrier.wheels.wheel_205r16;
// The 205 R16 wheel weighs what it draws: its tyre the 13.2 kg the classic 4x4's Michelin XM+S is listed at
// (`changes/`), and its rim pressed steel, a band round the drawn disc's edge 3 mm thick whose section, with its flanges
// and well, runs one and a half times the disc's width, and a centre disc 5 mm thick across the disc's face (estimates).
// The tyre is tubed, as that car's are (`changes/`): its inner tube is a rubber skin 1.5 mm thick round the tyre's drawn
// section less 10 mm of the tyre's own carcass all round, taken as an ellipse (estimates).
local wheel205Kg =
  local pieces = wheelPieces(wheel205.width, wheel205.rim, wheel205.outer);
  local piece(id) = [p for p in pieces if p.id == id][0];
  local rim = k.bounds(piece('rim'));
  local steel = 7850;
  local rubber = 1200;
  local rimKg = steel * (2 * std.pi * wheel205.rim * (rim.max[2] - rim.min[2]) * 1.5 * 0.003 + std.pi * std.pow(wheel205.rim, 2) * 0.005);
  local tubeKg =
    local carcass = 0.01;
    local a = wheel205.width / 2 - carcass;
    local b = (wheel205.outer - wheel205.rim) / 2 - carcass;
    local perimeter = std.pi * (3 * (a + b) - std.sqrt((3 * a + b) * (a + 3 * b)));
    perimeter * 2 * std.pi * (wheel205.rim + wheel205.outer) / 2 * 0.0015 * rubber;
  k.weigh(pieces, { tyre: { kgPerM3: (13.2 + tubeKg) / k.measure(piece('tyre')).volume }, rim: { kgPerM3: rimKg / k.measure(piece('rim')).volume } });
local militaryWheel16 = spareCarrier.wheels.wheel_military_16;
// A spare carrier for `wheel`, on a rear face (`spare-carrier.libsonnet`).
local carrier(id, wheel) = k.compound(id, 10, [spareCarrier.plate(0.12, 'steel')], { steel: 'steel-grey' })
                           + spareCarrier.slot(wheel);
// An estimate: a clamp plate on a load space's near-side wall whose arm holds `wheel` upright, standing it inboard of
// the wheel arch that bulges from the wall; lighter than a rear carrier.
local wallCarrier(id, wheel, reach=0.1875) =
  k.compound(id, 4, spareCarrier.wallBracket(0.12, reach, 'steel'), { steel: 'steel-grey' })
  + spareCarrier.wallSlot(wheel, reach);
// An engine with its crank along x; `length` is along the crank. The intake manifold bolts to the head's ports, so it
// stands on the block's deck against the head's side rather than down the block, where a truck's frame rails run.
local inline(id, massKg, length, width, height) =
  local deck = height * 0.72;
  local headHalf = width * 0.44;
  k.compound(id, massKg, [
    box('sump', 'casting', [-length / 2, 0, -width * 0.42], [length / 2, height * 0.2, width * 0.42]),
    box('block', 'casting', [-length / 2, height * 0.2, -width / 2], [length / 2, deck, width / 2]),
    box('head', 'casting', [-length * 0.47, deck, -headHalf], [length * 0.47, height * 0.92, headHalf]),
    box('cover', 'cover', [-length * 0.43, height * 0.92, -width * 0.36], [length * 0.43, height, width * 0.36]),
    box('intake', 'casting', [-length * 0.38, deck, headHalf], [length * 0.38, height * 0.82, width * 0.68]),
  ], { casting: 'steel-grey', cover: 'paint-charcoal' });
// A vee has two rows of cylinders, so it reads wider and lower than an inline of the same mass.
local vee(id, massKg, length, width, height) = k.compound(id, massKg, [
  box('sump', 'casting', [-length / 2, 0, -width * 0.3], [length / 2, height * 0.22, width * 0.3]),
  box('block', 'casting', [-length / 2, height * 0.22, -width * 0.32], [length / 2, height * 0.55, width * 0.32]),
  box('intake', 'cover', [-length * 0.42, height * 0.55, -width * 0.14], [length * 0.42, height, width * 0.14]),
] + k.bothSides([
  box('bank', 'casting', [-length / 2, height * 0.55, width * 0.14], [length / 2, height * 0.9, width / 2]),
]), { casting: 'steel-grey', cover: 'paint-charcoal' });
local gearbox(id, massKg, length, width, height) = k.compound(id, massKg, [
  box('case', 'casting', [-length / 2, 0, -width / 2], [length / 2, height, width / 2]),
], { casting: 'steel-grey' });
// A straight run along x from `-length / 2` to the tail at x = 0 is the wrong way round for a blueprint to place,
// so the origin is the silencer's centre and the pipe runs forward to `pipe`.
local exhaust(id, massKg, pipe, tail, silencer, tip='steel-stainless', steel='steel-spall-black') = k.compound(id, massKg, [
  box('pipe', 'steel', [silencer[0] / 2, 0.04, -0.03], [pipe, 0.1, 0.03]),
  box('silencer', 'steel', [-silencer[0] / 2, 0, -silencer[1] / 2], [silencer[0] / 2, 0.14, silencer[1] / 2]),
  box('tailpipe', 'steel', [-silencer[0] / 2 - tail + 0.0625, 0.04, -0.03], [-silencer[0] / 2, 0.1, 0.03]),
  box('tip', 'tip', [-silencer[0] / 2 - tail, 0.04, -0.03], [-silencer[0] / 2 - tail + 0.0625, 0.1, 0.03]),
], { steel: steel, tip: tip });
// Stands out of a hull side: the mount is at the origin on the skin, +z points out and the pipe turns up clear of the hull.
local exhaustSideHigh = k.compound('exhaust_side_high', 16, [
  box('flange', 'steel', [-0.09, -0.09, 0], [0.09, 0.09, 0.03125]),
  box('elbow', 'steel', [-0.05, -0.05, 0.03125], [0.05, 0.05, 0.16]),
  k.turned('pipe', 'steel', 'y', k.disc(0.05, -0.05, 0.94), [0, 0, 0.11]) + { sides: 12 },
  k.turned('silencer', 'steel', 'y', k.disc(0.09, 0.2, 0.7), [0, 0, 0.11]) + { sides: 12 },
  k.turned('lip', 'steel', 'y', k.disc(0.065, 0.9, 0.94), [0, 0, 0.11]) + { sides: 12 },
], { steel: 'steel-spall-black' }) + { title: 'High side exhaust' };
// MacPherson strut, near side, about the hub. The damper stands inboard of the tyre's inner wall, which its site puts
// 0.05 m outboard of the origin, and the knuckle reaches in to it; it is short enough to end under the lowest bonnet
// that covers it. A beam axle carries both wheels at `track` / 2 from the centre plane.
local strut(id, massKg) = k.compound(id, massKg, [
  box('lower_arm', 'steel', [-0.14, -0.1, -0.27], [0.14, -0.05, -0.04]),
  box('knuckle', 'steel', [-0.05, -0.06, -0.12], [0.05, 0.06, 0]),
  k.turned('damper', 'spring', 'y', k.disc(0.035, 0, 0.4), [0, 0.06, -0.1]),
], { steel: 'steel-grey', spring: 'paint-charcoal' }, { hub: ['knuckle', [0.5, 0.5, 1]] });
// An axle's spring seat (`driveline.libsonnet`, `axles`), resting on its beam's top at `beamTop`.
local springSeat(id, beamTop, halfLength) =
  local seat = driveline.axles[id].seat;
  assert seat.y[0] <= beamTop && seat.y[1] > beamTop : id + "'s spring seats must rest on its beam";
  box('spring_seat', 'steel', [-halfLength, seat.y[0], seat.z[0]], [halfLength, seat.y[1], seat.z[1]]);
// A beam axle's differential housing unless its `driveline.libsonnet` axle gives its own `diff`: `x` its half length,
// `below` and `above` how far it stands under and over the hub, and `half` its half width about its `diffZ`.
local centredDiff = { x: 0.14, below: 0.13, above: 0.13, half: 0.13 };
// `seats` names the `driveline.libsonnet` axle whose seats and differential it carries, which a bare twin shares. A
// `steered` axle carries a swivel housing inboard of each drum, which its wheel's stub axle turns on.
local beamAxle(id, massKg, track, radius, height, drums=true, seats=id, steered=false) =
  local axle = driveline.axles[seats];
  local diff = std.get(axle, 'diff', centredDiff);
  local diffZ = std.get(axle, 'diffZ', 0);
  k.compound(id, massKg, [
    k.turned('beam', 'steel', 'z', k.disc(radius, -track / 2, track / 2), [0, height, 0]) + { sides: 12 },
    box('diff', 'steel', [-diff.x, height - diff.below, diffZ - diff.half], [diff.x, height + diff.above, diffZ + diff.half]),
  ] + k.bothSides([
    springSeat(seats, height + radius, 0.09),
  ] + (if drums then [
    k.turned('drum', 'steel', 'z', k.disc(radius * 2.4, -0.06, 0.06), [0, height, track / 2 - 0.1]) + { sides: 12 },
  ] else []) + (if steered then [
    k.turned('knuckle', 'steel', 'z', k.disc(radius * 1.6, track / 2 - 0.25, track / 2 - 0.16), [0, height, 0]) + { sides: 12 },
  ] else [])), { steel: 'steel-grey' });
// An undriven axle has no differential; its frame matches `beamAxle`, so hubs sit at `height` above the base.
local trailerAxle(id, massKg, track, radius, height, drums=true) = k.compound(id, massKg, [
  k.turned('beam', 'steel', 'z', k.disc(radius, -track / 2, track / 2), [0, height, 0]),
] + k.bothSides([
  box('spring_seat', 'steel', [-0.08, height + radius, track / 2 - 0.36], [0.08, height + radius + 0.04, track / 2 - 0.26]),
] + (if drums then [
  k.turned('drum', 'steel', 'z', k.disc(radius * 2.2, -0.05, 0.05), [0, height, track / 2 - 0.1]),
] else [])), { steel: 'steel-grey' });
// A steered I-beam of square section `half` either side of its line, at `height` from king pin to king pin, whose middle
// drops to `seats`' `drop` (`driveline.libsonnet`, `axles`) through a gooseneck under each spring seat, so the engine's
// sump clears it while the seats keep their height. The middle runs out to just inboard of the seats, so a sump narrow
// enough to stand between the rails over them clears the goosenecks too.
local neck = 0.01;
local steeredBeam(seats, halfTrack, height, half) =
  local seat = driveline.axles[seats].seat;
  local drop = driveline.axles[seats].drop;
  local middle = seat.z[0] - neck;
  [
    box('beam', 'steel', [-half, drop.y[0], -middle], [half, drop.y[1], middle]),
  ] + k.bothSides([
    k.xPrism('gooseneck', 'steel', [[drop.y[1], middle], [height + half, seat.z[0]], [height + half, seat.z[1]], [height - half, seat.z[1]], [drop.y[0], middle]], [-half, half]),
    box('arm', 'steel', [-half, height - half, seat.z[1]], [half, height + half, halfTrack]),
  ]);
// A steered I-beam for 295 wheels, in `beamAxle`'s frame: the king pins stand at the beam's ends.
local steeredAxle(id, massKg, halfTrack, height, seats, drums=true) = k.compound(id, massKg, steeredBeam(seats, halfTrack, height, 0.06) + k.bothSides([
  springSeat(seats, height + 0.06, 0.09),
  box('king_pin', 'steel', [-0.08, height - 0.12, halfTrack - 0.1], [0.08, height + 0.12, halfTrack + 0.05]),
] + (if drums then [
  k.turned('drum', 'steel', 'z', k.disc(0.2, halfTrack + 0.05, halfTrack + 0.18), [0, height, 0]) + { sides: 12 },
] else [])), { steel: 'steel-grey' });
// An axle drawn with its drums, and its twin drawn without them for wheels carrying the kit's brakes at sites of their
// own (`wheel-kit.libsonnet`, `axle`). The twin is lighter by the kit's drum brake of `class` at each end, so a vehicle
// braked by those weighs what it does on the drawn drums.
local withBare(draw, id, title, bareTitle, massKg, class) = [
  draw(id, massKg, true) + { title: title },
  draw(wheelKit.axle(id, 'drum'), massKg - 2 * wheelKit.brakeMass(class, 'drum'), false) + { title: bareTitle },
];
local truckDriveAxle = 430;
local truckSteeredAxle = 350;
// For 8 R19.5 wheels: lighter section, its spring seats under a medium truck's rails.
local steeredAxleMedium = k.compound('steered_axle_medium', 200, steeredBeam('steered_axle_medium', 0.95, 0.43, 0.045) + k.bothSides([
  springSeat('steered_axle_medium', 0.475, 0.07),
  box('king_pin', 'steel', [-0.06, 0.33, 0.87], [0.06, 0.53, 1.0]),
  k.turned('drum', 'steel', 'z', k.disc(0.17, 1.0, 1.12), [0, 0.43, 0]) + { sides: 12 },
]), { steel: 'steel-grey' }) + { title: 'Medium steered axle' };
// A low floor passes over the beam, so it drops between risers in the wheel wells, and hubs stay `beamAxle`'s `height`
// above the base.
local steeredAxleDrop(id, massKg, drums) = k.compound(id, massKg, [
  box('beam', 'steel', [-0.06, 0.2, -0.86], [0.06, 0.31, 0.86]),
] + k.bothSides([
  box('riser', 'steel', [-0.07, 0.2, 0.86], [0.07, 0.64, 0.95]),
] + (if drums then [
  k.turned('drum', 'steel', 'z', k.disc(0.2, 0.96, 1.09), [0, 0.52, 0]) + { sides: 12 },
] else [])), { steel: 'steel-grey' });
local twistBeam(id, massKg, track) = k.compound(id, massKg, [
  box('beam', 'steel', [0.18, 0.25, -track / 2 + 0.1], [0.26, 0.33, track / 2 - 0.1]),
] + k.bothSides([
  box('trailing_arm', 'steel', [-0.04, 0.27, track / 2 - 0.16], [0.3, 0.34, track / 2 - 0.1]),
  box('stub', 'steel', [-0.04, 0.28, track / 2 - 0.1], [0.04, 0.36, track / 2 - 0.03]),
]), { steel: 'steel-grey' });
local propShaft(id, massKg, length) = k.compound(id, massKg, [
  k.turned('tube', 'steel', 'x', k.disc(driveline.propShaftRadius, -length / 2, length / 2)),
], { steel: 'steel-grey' });
// A seat for two or three, its back at -x.
local bench(id, massKg, width) = k.compound(id, massKg, [
  box('base', 'frame', [-0.25, 0, -width / 2], [0.25, 0.14, width / 2]),
  box('cushion', 'cloth', [-0.28, 0.14, -width / 2], [0.26, 0.26, width / 2]),
  k.prism('back', 'cloth', [[-0.28, 0.24], [-0.17, 0.24], [-0.3, 0.86], [-0.41, 0.86]], [-width / 2, width / 2]),
], { frame: 'steel-grey', cloth: 'cloth-seat' });
// Sits straight on a seat box, so it has no frame of its own and its back stands lower.
local benchLow = k.compound('bench_seat_low', 14, [
  box('cushion', 'cloth', [-0.28, 0, -0.5], [0.26, 0.12, 0.5]),
  k.prism('back', 'cloth', [[-0.28, 0.1], [-0.17, 0.1], [-0.27, 0.56], [-0.38, 0.56]], [-0.5, 0.5]),
], { cloth: 'cloth-seat' }) + { title: 'Low bench seat' };
// An open machine's seat: a pan on a stem with a low back, far smaller than a road seat.
local panSeat = k.compound('pan_seat', 9, [
  box('stem', 'frame', [-0.1, 0, -0.1], [0.1, 0.12, 0.1]),
  box('pan', 'cloth', [-0.24, 0.12, -0.22], [0.2, 0.2, 0.22]),
  k.prism('back', 'cloth', [[-0.25, 0.18], [-0.17, 0.18], [-0.23, 0.52], [-0.31, 0.52]], [-0.2, 0.2]),
], { frame: 'paint-charcoal', cloth: 'rubber-black' }, { hips: ['pan', [0.4, 1, 0.5]] }) + { title: 'Pan seat' };
// Fittings don't rotate, so the rake is built in: a ring of short boxes round the origin at the hub, its forward edge high.
local steeringWheelRaked =
  local radius = 0.18;
  local rake = 35 * std.pi / 180;
  local count = 20;
  local ringAt(i) = local t = 2 * std.pi * i / count; [radius * std.sin(t) * std.cos(rake), radius * std.sin(t) * std.sin(rake), radius * std.cos(t)];
  k.compound('steering_wheel_raked', 2, [
    local c = ringAt(i);
    box('rim_' + i, 'grip', [c[0] - 0.022, c[1] - 0.018, c[2] - 0.022], [c[0] + 0.022, c[1] + 0.018, c[2] + 0.022])
    for i in std.range(0, count - 1)
  ] + [
    box('hub', 'hub', [-0.05, -0.03, -0.05], [0.05, 0.03, 0.05]),
    box('spoke', 'hub', [-0.02, -0.012, -radius], [0.02, 0.012, radius]),
    box('stem', 'hub', [-0.02, -0.14, -0.02], [0.02, -0.03, 0.02]),
  ], { grip: 'polymer-black', hub: 'plastic-black' }, { column: ['stem', [0.5, 0, 0.5]] }) + { title: 'Raked steering wheel' };
local busSeat = k.compound('bus_seat_pair', 22, [
  box('leg', 'frame', [-0.05, 0, -0.02], [0.05, 0.4, 0.02]),
  box('cushion', 'cloth', [-0.2, 0.4, -0.45], [0.22, 0.5, 0.45]),
  k.prism('back', 'cloth', [[-0.2, 0.48], [-0.12, 0.48], [-0.2, 1.0], [-0.28, 1.0]], [-0.45, 0.45]),
  box('rail', 'frame', [-0.3, 1.0, -0.45], [-0.26, 1.04, 0.45]),
], { frame: 'steel-stainless', cloth: 'cloth-seat' }) + { title: 'Bus seat pair' };
// `bus_seat_pair`'s frame: the tall back, split headrest and upholstered ends fill a coach's window line.
local busSeatCoach = k.compound('bus_seat_coach', 34, [
  box('leg', 'frame', [-0.08, 0, -0.03], [0.08, 0.36, 0.03]),
  box('cushion', 'cloth', [-0.22, 0.36, -0.45], [0.24, 0.5, 0.45]),
  k.prism('back', 'cloth', [[-0.24, 0.46], [-0.04, 0.46], [-0.18, 1.14], [-0.38, 1.14]], [-0.45, 0.45]),
] + k.bothSides([
  box('headrest', 'head', [-0.4, 1.1, 0.04], [-0.18, 1.3, 0.42]),
  box('end', 'cloth', [-0.24, 0.32, 0.45], [0.2, 0.54, 0.48]),
]), { frame: 'paint-charcoal', cloth: 'cloth-seat', head: 'cloth-rag' }) + { title: 'Coach bus seat' };
// Hard crew seating. A bench lies along x with its back at +z, so a mirrored pair puts both backs to the walls and the
// crew faces inward; y = 0 is the floor.
local crewBench = k.compound('crew_bench', 24, [
  box('plank', 'seat', [-0.8, 0.42, -0.2], [0.8, 0.47, 0.2]),
  box('back', 'seat', [-0.8, 0.62, 0.2], [0.8, 0.92, 0.24]),
  box('wall_rail', 'frame', [-0.8, 0.42, 0.24], [0.8, 0.46, 0.28]),
] + std.flattenArrays([
  local x = -0.72 + 0.72 * i;
  [
    box('leg_' + i, 'frame', [x - 0.03, 0, -0.17], [x + 0.03, 0.42, -0.11]),
    box('brace_' + i, 'frame', [x - 0.03, 0, -0.17], [x + 0.03, 0.05, 0.28]),
    box('upright_' + i, 'frame', [x - 0.03, 0, 0.24], [x + 0.03, 0.92, 0.28]),
  ]
  for i in [0, 1, 2]
]), { seat: 'polymer-black', frame: 'steel-parkerized' }) + { title: 'Crew bench' };
local busSeatSingle = k.compound('bus_seat_single', 12, [
  box('leg', 'frame', [-0.05, 0, -0.02], [0.05, 0.4, 0.02]),
  box('cushion', 'cloth', [-0.2, 0.4, -0.225], [0.22, 0.5, 0.225]),
  k.prism('back', 'cloth', [[-0.2, 0.48], [-0.12, 0.48], [-0.2, 1.0], [-0.28, 1.0]], [-0.225, 0.225]),
  box('rail', 'frame', [-0.3, 1.0, -0.225], [-0.26, 1.04, 0.225]),
], { frame: 'steel-stainless', cloth: 'cloth-seat' }) + { title: 'Single bus seat' };
local grabPole(id, massKg, height) = k.compound(id, massKg, [
  k.turned('pole', 'bright', 'y', k.disc(0.025, 0, height)),
  k.turned('foot', 'bright', 'y', k.disc(0.05, 0, 0.03)),
  k.turned('head', 'bright', 'y', k.disc(0.05, height - 0.03, height)),
], { bright: 'paint-crane-yellow' });
// Stands on its base; a blueprint lifts it to the frame rail or chassis.
local exhaustStack = k.compound('exhaust_stack', 35, [
  k.turned('pipe', 'steel', 'y', k.disc(0.065, 0, 2.6)) + { sides: 12 },
  k.turned('silencer', 'steel', 'y', k.disc(0.12, 0.35, 1.45)) + { sides: 12 },
  k.turned('lip', 'steel', 'y', k.disc(0.085, 2.54, 2.6)) + { sides: 12 },
  box('clamp', 'clamp', [-0.15, 1.5, -0.04], [0, 1.56, 0.04]),
], { steel: 'steel-stainless', clamp: 'paint-charcoal' }) + { title: 'Exhaust stack' };
local exhaustStackSmall = k.compound('exhaust_stack_small', 9, [
  k.turned('pipe', 'steel', 'y', k.disc(0.035, 0, 0.98)),
  k.turned('silencer', 'steel', 'y', k.disc(0.06, 0.1, 0.6)),
  box('cap', 'steel', [-0.05, 0.98, -0.05], [0.07, 1.02, 0.05]),
], { steel: 'steel-spall-black' }) + { title: 'Small exhaust stack' };
local roofVent = k.compound('roof_vent', 3, [
  box('frame', 'frame', [-0.26, 0, -0.26], [0.26, 0.04, 0.26]),
  box('lid', 'glass', [-0.22, 0.04, -0.22], [0.22, 0.08, 0.22]),
], { frame: 'plastic-white', glass: 'plastic-frosted' }) + { title: 'Roof vent' };
// The mount is at the origin and the arm runs out along +z, as `door_mirror` does.
local doorMirrorLarge = k.compound('door_mirror_large', 4, [
  box('arm', 'trim', [-0.02, 0.2, 0], [0.02, 0.24, 0.16]),
  box('housing', 'trim', [-0.04, 0, 0.14], [0.04, 0.44, 0.34]),
  box('glass', 'mirror', [-0.05, 0.02, 0.16], [-0.04, 0.42, 0.32]),
], { trim: 'plastic-black', mirror: 'glass-grey' }) + { title: 'Large door mirror' };
// A ram's horn. The mount is at the origin on the body, +z out: the arm arches up and out while sweeping forward, then
// hangs, so the tall head droops below the mount, ahead of it and well clear of the body. A chain of short boxes because
// a prism cannot follow a curve in all three axes.
local doorMirrorBus =
  local reach = 0.36;
  local rise = 0.2;
  local sweep = 0.3;
  local count = 12;
  local hornAt(i) =
    local t = i / count;
    local a = std.pi * (1 - t);
    [sweep * t, rise * std.sin(a), reach / 2 * (1 + std.cos(a))];
  local top = -0.2;
  local bottom = -0.82;
  local lean = 0.07;
  local front = sweep + 0.05;
  k.compound('door_mirror_bus', 6, [
    box('foot', 'arm', [-0.07, -0.07, 0], [0.07, 0.07, 0.03125]),
  ] + [
    local c = hornAt(i);
    // The horn rises off the foot's face, not out of the body behind it.
    box('horn_' + i, 'arm', [c[0] - 0.035, c[1] - 0.035, std.max(c[2] - 0.035, 0)], [c[0] + 0.035, c[1] + 0.035, c[2] + 0.035])
    for i in std.range(0, count)
  ] + [
    box('drop', 'arm', [sweep - 0.035, top - 0.04, reach - 0.035], [sweep + 0.035, 0.035, reach + 0.035]),
    k.prism('head', 'arm', [[front - lean - 0.1, bottom], [front - lean, bottom], [front, top], [front - 0.1, top]], [reach - 0.11, reach + 0.11]),
    k.prism('glass', 'mirror', [[front - lean - 0.135, bottom + 0.03], [front - lean - 0.1, bottom + 0.03], [front - 0.1, top - 0.03], [front - 0.135, top - 0.03]], [reach - 0.08, reach + 0.08]),
  ], { arm: 'plastic-black', mirror: 'glass-grey' }) + { title: 'Bus door mirror' };
// The mount is at the origin and +z points out. Two long arms carry the head clear of a box body wider than the cab.
local doorMirrorBox = k.compound('door_mirror_box', 5, [
  box('arm_upper', 'trim', [-0.02, 0.4, 0], [0.02, 0.44, 0.48]),
  box('arm_lower', 'trim', [-0.02, 0.06, 0], [0.02, 0.1, 0.48]),
  box('housing', 'trim', [-0.04, 0, 0.46], [0.04, 0.5, 0.66]),
  box('glass', 'mirror', [-0.0725, 0.02, 0.48], [-0.04, 0.48, 0.64]),
], { trim: 'plastic-black', mirror: 'glass-grey' }) + { title: 'Box door mirror' };
// A small round chromed head for an old car, placed as `door_mirror` is: the mount at the origin, +z out.
local doorMirrorBright = k.compound('door_mirror_bright', 1, [
  box('arm', 'chrome', [-0.02, 0.02, 0], [0.02, 0.06, 0.08]),
  k.turned('head', 'chrome', 'x', k.disc(0.07, -0.03, 0.03), [0, 0.05, 0.13]) + { sides: 12 },
  k.turned('glass', 'mirror', 'x', k.disc(0.055, -0.0625, -0.03), [0, 0.05, 0.13]) + { sides: 12 },
], { chrome: 'steel-bright', mirror: 'glass-grey' }) + { title: 'Bright door mirror' };
// A round lens in a dark bowl behind two guard bars, its lens toward +x and its base at y = 0. The bars sit near the rim
// so the lens still reads as round between them.
local headlampMilitary = k.compound('headlamp_military', 3, [
  k.turned('bowl', 'bowl', 'x', k.disc(0.125, -0.06, 0.03), [0, 0.125, 0]) + { sides: 12 },
  k.turned('lens', 'lens', 'x', k.disc(0.1, 0.03, 0.0625), [0, 0.125, 0]) + { sides: 12 },
  box('guard_upper', 'guard', [0.0625, 0.18, -0.13], [0.094, 0.21, 0.13]),
  box('guard_lower', 'guard', [0.0625, 0.04, -0.13], [0.094, 0.07, 0.13]),
] + k.bothSides([
  box('guard_post', 'guard', [0.03, 0.04, 0.11], [0.094, 0.21, 0.135]),
]), { bowl: 'paint-charcoal', lens: 'plastic-frosted', guard: 'steel-spall-black' }) + { title: 'Military headlamp' };
// An old car's chromed bowl on a stalk, its lens toward +x inside a dark ring; y = 0 is the foot of the stalk and the
// lens stands above it.
local headlampRound = k.compound('headlamp_round', 2, [
  box('stalk', 'bowl', [-0.04, 0, -0.03], [0.04, 0.05, 0.03]),
  k.turned('bowl', 'bowl', 'x', k.disc(0.125, -0.08, 0.03), [0, 0.165, 0]) + { sides: 12 },
  k.turned('ring', 'ring', 'x', k.disc(0.11, 0.03, 0.0625), [0, 0.165, 0]) + { sides: 12 },
  k.turned('lens', 'lens', 'x', k.disc(0.085, 0.0625, 0.094), [0, 0.165, 0]) + { sides: 12 },
], { bowl: 'steel-stainless', ring: 'plastic-black', lens: 'plastic-frosted' }) + { title: 'Round headlamp' };
// A 7-inch sealed beam set into a panel: its lens, one voxel deep, toward +x, its back at x = 0 and its axis on the
// origin. Its bright retaining ring is under a voxel wide, so it is left to the panel's bezel round it. Six voxels
// across, the lens draws round when its axis lies on a voxel line.
local headlampSealedBeam = k.compound('headlamp_sealed_beam', 1, [
  k.turned('lens', 'lens', 'x', k.disc(0.095, 0, 0.03125)) + { sides: 16 },
], { lens: 'plastic-frosted' }) + { title: 'Sealed-beam headlamp' };
// A machine's lamp on a short bracket, its lens facing forward along x: y = 0 is the bracket's foot.
local workLamp = k.compound('work_lamp', 1, [
  box('bracket', 'trim', [-0.04, 0, -0.03], [0.04, 0.05, 0.03]),
  box('housing', 'trim', [-0.03, 0.05, -0.05], [0.03, 0.15, 0.05]),
  box('lens', 'lens', [0.03, 0.06, -0.04], [0.0625, 0.14, 0.04]),
], { trim: 'plastic-black', lens: 'plastic-frosted' }) + { title: 'Work lamp' };
// A blue roof bar: y = 0 is the roof and the bar is centred on the origin.
local lightBarBlue = k.compound('light_bar_blue', 12, [
  box('bar', 'bar', [-0.125, 0.03125, -0.72], [0.125, 0.1, 0.72]),
] + k.bothSides([
  box('foot', 'bar', [-0.075, 0, 0.55], [0.075, 0.03125, 0.65]),
  box('lens', 'lens', [-0.105, 0.1, 0.2], [0.105, 0.2, 0.7]),
]), { bar: 'plastic-black', lens: 'plastic-blue' }) + { title: 'Blue light bar' };
// A small plate on a skin. `hybrid_badge` lies on a side panel with z = 0 the skin and +z out; `hybrid_badge_rear` lies
// on a rear face with x = 0 the skin and -x out.
local hybridBadge = k.compound('hybrid_badge', 0.1, [
  box('plate', 'plate', [-0.11, 0, 0], [0.11, 0.0625, 0.03125]),
], { plate: 'plastic-green' }) + { title: 'Hybrid badge' };
local hybridBadgeRear = k.compound('hybrid_badge_rear', 0.1, [
  box('plate', 'plate', [-0.03125, 0, -0.11], [0, 0.0625, 0.11]),
], { plate: 'plastic-green' }) + { title: 'Rear hybrid badge' };
// A walk-in van's side step. The origin is the tread's rear inner corner, on the skin at the underside of the tread; x
// runs forward along the door and +z out, so a mirrored pair serves both sides.
local doorStepWalkIn = k.compound('door_step_walk_in', 12, [
  box('tread', 'tread', [0, 0, 0], [1.19, 0.04, 0.16]),
] + [
  box('hanger' + i, 'tread', [0.05 + i * 0.99, 0.04, 0], [0.1 + i * 0.99, 0.12, 0.03])
  for i in [0, 1]
], { tread: 'steel-galvanised' }) + { title: 'Walk-in door step' };
// Under a rear door: the origin is the centre of the tread's forward edge on the body's rear face, the tread runs back
// along -x and y = 0 is its underside.
local rearStepTread = k.compound('rear_step_tread', 14, [
  box('tread', 'tread', [-0.24, 0, -0.6], [0, 0.05, 0.6]),
] + k.bothSides([
  box('bracket', 'tread', [-0.06, 0.05, 0.42], [0, 0.16, 0.48]),
]), { tread: 'steel-galvanised' }) + { title: 'Rear step tread' };
local headlampLarge = k.compound('headlamp_large', 3, [
  box('housing', 'trim', [-0.05, 0, -0.17], [0.03, 0.22, 0.17]),
  box('lens', 'lens', [0.03, 0.02, -0.15], [0.06, 0.2, 0.15]),
], { trim: 'plastic-black', lens: 'plastic-frosted' }) + { title: 'Large headlamp' };
// A drawbar's tip, forward of the origin on the bar's rear face, so a trailer's towed end faces its tractor.
local trailerCoupling = k.compound('trailer_coupling', 9, [
  box('neck', 'frame', [0, 0, -0.05], [0.16, 0.1, 0.05]),
  box('head', 'coupling', [0.14, -0.01, -0.07], [0.34, 0.15, 0.07]),
  box('socket', 'frame', [0.2, -0.04, -0.045], [0.3, -0.01, 0.045]),
  box('lever', 'lever', [0.18, 0.15, -0.02], [0.32, 0.18, 0.02]),
], { frame: 'steel-galvanised', coupling: 'paint-charcoal', lever: 'plastic-black' }) + { title: 'Trailer coupling' };
// Tall enough to pass the lowest and the highest drawbar, like a jockey post standing proud above its clamp.
local trailerLeg = k.compound('trailer_leg', 9, [
  box('foot', 'foot', [-0.1, 0, -0.1], [0.1, 0.04, 0.1]),
  k.turned('tube', 'tube', 'y', k.disc(0.04, 0.04, 0.85)),
  box('handle', 'foot', [-0.14, 0.85, -0.02], [0.14, 0.89, 0.02]),
], { tube: 'steel-galvanised', foot: 'paint-charcoal' }) + { title: 'Trailer leg' };
// y = 0 is the ground under the tyre, so the fitting's `at` stands on the ground below the drawbar and the post rises
// past it; the blueprint places the post against a drawbar rail.
local jockeyWheel = k.compound('trailer_jockey_wheel', 8, [
  k.turned('tyre', 'tyre', 'z', k.disc(0.09, -0.03, 0.03), [0, 0.09, 0]) + { sides: 12 },
  box('crown', 'frame', [-0.04, 0.2, -0.06], [0.04, 0.24, 0.06]),
  k.turned('post', 'frame', 'y', k.disc(0.04, 0.24, 0.62)) + { sides: 12 },
  box('handle', 'grip', [-0.1, 0.62, -0.02], [0.1, 0.65, 0.02]),
] + k.bothSides([
  box('fork', 'frame', [-0.03, 0.09, 0.03], [0.03, 0.2, 0.06]),
]), { tyre: 'rubber-black', frame: 'steel-galvanised', grip: 'paint-charcoal' }) + { title: 'Trailer jockey wheel' };
// Holds `car_battery` as `kit.batteryBay` places it, 3 cm above the tray's base.
local truckBatteryTray = k.compound('truck_battery_tray', 5, [
  box('base', 'steel', [-0.3, 0, -0.22], [0.3, 0.03, 0.22]),
] + k.bothSides([
  box('lip', 'steel', [-0.3, 0.03, 0.19], [0.3, 0.09, 0.22]),
]), { steel: 'steel-grey' }, { seat: ['base', [0.5, 1, 0.5]] }) + { title: 'Truck battery tray' };
// A traction motor lies across the vehicle on its base, its reduction gear built in; the orange lead marks high voltage.
local tractionMotor(id, massKg, radius, length) = k.compound(id, massKg, [
  k.turned('stator', 'casing', 'z', k.disc(radius, -length / 2, length / 2), [0, radius, 0]) + { sides: 12 },
  box('reducer', 'casing', [-radius * 1.3, 0, -length * 0.3], [0, radius * 1.3, length * 0.3]),
  box('lead', 'lead', [radius, radius * 0.8, -0.03], [radius + 0.08, radius * 0.8 + 0.06, 0.03]),
], { casing: 'alu-bare', lead: 'plastic-orange' });
local inverter(id, massKg, length, height, width) = k.compound(id, massKg, [
  box('case', 'casing', [-length / 2, 0, -width / 2], [length / 2, height, width / 2]),
  box('lid', 'lid', [-length * 0.45, height, -width * 0.45], [length * 0.45, height + 0.03, width * 0.45]),
  box('lead', 'lead', [length / 2, height * 0.3, -0.04], [length / 2 + 0.06, height * 0.3 + 0.06, 0.04]),
], { casing: 'alu-bare', lid: 'paint-charcoal', lead: 'plastic-orange' });
// A flat pack: y = 0 is its underside, so its top meets the floor pan it bolts under.
local tractionPack(id, massKg, length, height, width) = k.compound(id, massKg, [
  box('case', 'casing', [-length / 2, 0, -width / 2], [length / 2, height, width / 2]),
  box('lead', 'lead', [length / 2 - 0.1, height, -0.05], [length / 2 - 0.04, height + 0.05, 0.05]),
], { casing: 'paint-charcoal', lead: 'plastic-orange' });
// A bus's roof pack as a faired pod, y = 0 on the roof: chamfered ends, a stepped upper deck and vent strips, with the
// lead out of sight beneath.
local tractionPackRoof(id, massKg, length, height, width) =
  local deck = height * 0.6;
  local z(half) = [-half, half];
  k.compound(id, massKg, [
    box('foot', 'trim', [-length / 2 + 0.08, 0, -width / 2 + 0.08], [length / 2 - 0.08, 0.03125, width / 2 - 0.08]),
    k.prism('body', 'skin', [[-length / 2, 0.03125], [length / 2, 0.03125], [length / 2, deck * 0.6], [length / 2 - 0.2, deck], [-length / 2 + 0.2, deck], [-length / 2, deck * 0.6]], z(width / 2)),
    k.prism('deck', 'skin', [[-length / 2 + 0.24, deck], [length / 2 - 0.24, deck], [length / 2 - 0.42, height], [-length / 2 + 0.42, height]], z(width / 2 - 0.14)),
  ] + k.bothSides([
    box('vent', 'trim', [-length * 0.28, deck * 0.35, width / 2 - 0.02], [length * 0.28, deck * 0.7, width / 2 + 0.01]),
  ]), { skin: 'paint-white', trim: 'plastic-black' });
// z = 0 is the body's skin and +z points out, so the closed flap stands just proud of a near-side panel.
local chargePort = k.compound('charge_port', 1.5, [
  box('socket', 'trim', [-0.1, 0, -0.06], [0.1, 0.18, 0]),
  box('lid', 'lid', [-0.07, 0.03, 0], [0.07, 0.15, 0.03125]),
  box('bezel_low', 'trim', [-0.1, 0, 0], [0.1, 0.03, 0.0625]),
  box('bezel_high', 'trim', [-0.1, 0.15, 0], [0.1, 0.18, 0.0625]),
  box('bezel_rear', 'trim', [-0.1, 0.03, 0], [-0.07, 0.15, 0.0625]),
  box('bezel_front', 'trim', [0.07, 0.03, 0], [0.1, 0.15, 0.0625]),
  box('lamp', 'lamp', [-0.03125, 0.06, 0.03125], [0.03125, 0.12, 0.0625]),
], { trim: 'plastic-black', lid: 'paint-charcoal', lamp: 'plastic-green' }) + { title: 'Charge port' };
local cabLamp(id, massKg, finish, depth, height, width) = k.compound(id, massKg, [
  box('lens', 'lens', [-depth / 2, 0, -width / 2], [depth / 2, height, width / 2]),
], { lens: finish });
local beacon(id, finish) = k.compound(id, 2, [
  box('foot', 'foot', [-0.1, 0, -0.1], [0.1, 0.03, 0.1]),
  k.turned('dome', 'lens', 'y', [[0, 0], [0, 0.09], [0.1, 0.08], [0.14, 0.04], [0.15, 0], [0, 0]], [0, 0.03, 0]),
], { foot: 'plastic-black', lens: finish });
// Lifts a `front_seat` 0.2 m: stands on the floor at the seat's own x and z, and the seat fits 0.2 above it.
local seatRiser = k.compound('seat_riser', 12, [
  box('base', 'plate', [-0.24, 0, -0.23], [0.24, 0.03, 0.23]),
  box('bellows', 'bellows', [-0.17, 0.03, -0.17], [0.17, 0.17, 0.17]),
  box('top', 'plate', [-0.24, 0.17, -0.23], [0.24, 0.2, 0.23]),
], { plate: 'steel-grey', bellows: 'rubber-black' }) + { title: 'Seat riser' };
// A low-floor bus's driver platform. y = 0 is its top, so it fits at the driver's seat position and reaches down to any
// floor up to 0.36 below; the long nose carries the gear lever ahead of the seat.
local seatPlinth = k.compound('seat_plinth', 30, [
  box('block', 'block', [-0.5, -0.36, -0.4], [0.44, -0.02, 0.4]),
  box('mat', 'mat', [-0.5, -0.02, -0.4], [0.44, 0, 0.4]),
], { block: 'paint-charcoal', mat: 'rubber-black' }) + { title: 'Seat plinth' };
// Holds up a `steering_wheel`, which has no stem of its own: the foot is at y = 0, the wheel's hub fits at the top.
local steeringColumn(id, massKg, height) = k.compound(id, massKg, [
  box('tube', 'tube', [-0.04, 0, -0.03], [0.04, height, 0.03]),
], { tube: 'plastic-black' });
local instrumentBinnacle = (import 'instrument-binnacle.libsonnet').row;
// Lies along x, head at +x, its underside at y = 0.
local stretcher = k.compound('stretcher', 16, [
  box('leg_fore', 'frame', [0.72, 0, -0.26], [0.78, 0.36, 0.26]),
  box('leg_aft', 'frame', [-0.78, 0, -0.26], [-0.72, 0.36, 0.26]),
  box('bed', 'frame', [-0.9, 0.36, -0.28], [0.9, 0.42, 0.28]),
  box('mattress', 'mattress', [-0.88, 0.42, -0.26], [0.88, 0.5, 0.26]),
  k.prism('backrest', 'mattress', [[0.4, 0.5], [0.88, 0.5], [0.88, 0.62]], [-0.26, 0.26]),
], { frame: 'steel-stainless', mattress: 'plastic-orange' }) + { title: 'Stretcher' };
local attendantSeat = k.compound('attendant_seat', 7, [
  box('pan', 'dark', [-0.24, 0, -0.22], [0.22, 0.08, 0.22]),
  box('cushion', 'seat', [-0.24, 0.08, -0.22], [0.22, 0.18, 0.22]),
  k.prism('back', 'seat', [[-0.3, 0.14], [-0.2, 0.14], [-0.24, 0.82], [-0.33, 0.82]], [-0.22, 0.22]),
], { dark: 'paint-charcoal', seat: 'cloth-seat' }) + { title: 'Attendant seat' };
// A helicopter's stick: foot on the cockpit floor, the T grip across z.
local controlStick = k.compound('control_stick', 2, [
  k.turned('stick', 'dark', 'y', k.disc(0.02, 0, 0.5)) + { sides: 8 },
  box('grip', 'dark', [-0.03, 0.5, -0.24], [0.03, 0.56, 0.24]),
], { dark: 'plastic-black' }) + { title: 'Control stick' };
// A lever knob turned about y, `height` tall from its foot, its widest a little over halfway up.
local leverKnob(id, height, radius, at) = k.turned(id, 'knob', 'y', [[0, 0], [0, radius * 0.7], [height / 2, radius], [height * 0.93, radius * 0.6], [height, 0], [0, 0]], at);
// An off-roader's levers on its gearbox, where a transfer box with a lockable centre differential puts them: the long
// gear lever leaning back toward the seats, the transfer box's stubby lever to its right, and the small pull-up knob
// that locks the centre differential just to the right of the gear lever, ahead of the transfer lever, with a lamp in
// its top that lights while the lock is in. The origin is the gear lever's foot on the gearbox's top, +z its right.
local transferLevers =
  local gear = { head: [-0.15, 0.3] };
  local transfer = { foot: [-0.02, 0.115], head: [-0.06, 0.15] };
  local diffLock = { at: [0.075, 0, 0.075], height: 0.06 };
  k.compound('transfer_levers', 3, [
    box('gaiter', 'gaiter', [-0.0625, 0, -0.05], [0.0625, 0.04, 0.05]),
    k.bar('gear_stick', 'stick', [0, 0.04], gear.head, 0.03125, [-0.016, 0.016]),
    leverKnob('gear_knob', 0.07, 0.035, [gear.head[0], gear.head[1] - 0.01, 0]),
    box('transfer_gaiter', 'gaiter', [transfer.foot[0] - 0.04, 0, transfer.foot[1] - 0.035], [transfer.foot[0] + 0.04, 0.03125, transfer.foot[1] + 0.035]),
    k.bar('transfer_stick', 'stick', [transfer.foot[0], 0.03125], [transfer.head[0], transfer.head[1]], 0.03125, [transfer.foot[1] - 0.016, transfer.foot[1] + 0.016]),
    leverKnob('transfer_knob', 0.05, 0.025, [transfer.head[0], transfer.head[1] - 0.01, transfer.foot[1]]),
    k.turned('diff_lock_stem', 'stick', 'y', k.disc(0.016, 0, diffLock.height), diffLock.at),
    k.turned('diff_lock_knob', 'knob', 'y', k.disc(0.03, diffLock.height, diffLock.height + 0.03125), diffLock.at),
    k.turned('diff_lock_lamp', 'lamp', 'y', k.disc(0.016, diffLock.height + 0.03125, diffLock.height + 0.04), diffLock.at),
  ], { stick: 'steel-spall-black', knob: 'plastic-black', gaiter: 'rubber-black', lamp: 'plastic-amber' }) + { title: 'Gear and transfer levers' };
// A hand brake pulled up from beside a seat: its ratchet stands on the tunnel or floor, and the lever lies back from the
// pivot at the origin along -x to its grip.
local handBrakePullUp = k.compound('hand_brake_pull_up', 2, [
  box('ratchet', 'frame', [-0.04, 0, -0.025], [0.06, 0.05, 0.025]),
  k.bar('lever', 'lever', [0.02, 0.035], [-0.22, 0.1], 0.03125, [-0.016, 0.016]),
  k.bar('grip', 'grip', [-0.2, 0.095], [-0.3, 0.12], 0.045, [-0.02, 0.02]),
  box('button', 'grip', [-0.33, 0.1, -0.016], [-0.3, 0.13, 0.016]),
], { frame: 'steel-spall-black', lever: 'steel-grey', grip: 'plastic-black' }) + { title: 'Pull-up hand brake' };
local towHitch = k.compound('tow_hitch', 18, [
  box('bar', 'steel', [0, 0, -0.45], [0.06, 0.08, 0.45]),
  box('neck', 'steel', [-0.2, 0.02, -0.03], [0, 0.07, 0.03]),
  k.turned('ball', 'steel', 'y', [[0, 0], [0, 0.015], [0.03, 0.025], [0.06, 0.015], [0.07, 0], [0, 0]], [-0.2, 0.07, 0]),
], { steel: 'paint-charcoal' }) + { title: 'Tow hitch' };
frame.vehicleRows({}, [
  wheel('wheel_165_70r13', 12, 0.165, 0.165, 0.281) + { title: 'Wheel 165/70R13' },
  wheel('wheel_235_75r15', 26, 0.235, 0.19, 0.367) + { title: 'Wheel 235/75R15' },
  wheel('wheel_225_75r16c', 28, 0.225, 0.203, 0.372) + { title: 'Wheel 225/75R16C' },
  wheel('wheel_8r19_5', 48, 0.21, 0.248, 0.43) + { title: 'Wheel 8R19.5' },
  farmWheel('wheel_16_9r30', 160, 0.43, 0.381, 0.78, 24) + { title: 'Wheel 16.9R30' },
  farmWheel('wheel_11_2r24', 55, 0.284, 0.305, 0.57, 18) + { title: 'Wheel 11.2R24' },
  wheel('wheel_265_75r16', 32, wheel265.width, wheel265.rim, wheel265.outer) + { title: 'Wheel 265/75R16' } + spareCarrier.hub(wheel265),
  wheel('wheel_205r16', wheel205Kg,wheel205.width, wheel205.rim, wheel205.outer) + { title: 'Wheel 205R16' } + spareCarrier.hub(wheel205),
  twinWheel('wheel_twin_225_75r16c', 60, 0.225, 0.203, 0.372) + { title: 'Twin wheel 225/75R16C' },
  m.wheel('wheel_military_22_5', 165, 0.32, 0.286, 0.522, 26, 0.04, 'steel-parkerized') + { title: 'Military wheel 22.5' },
  m.wheel('wheel_military_16', 30, militaryWheel16.width, militaryWheel16.rim, militaryWheel16.outer, 18, 0.04, 'steel-parkerized') + { title: 'Military wheel 16' } + spareCarrier.hub(militaryWheel16),
  carrier('spare_wheel_carrier_265_75r16', wheel265) + { title: 'Spare wheel carrier 265/75R16' },
  carrier('spare_wheel_carrier_205r16', wheel205) + { title: 'Spare wheel carrier 205R16' },
  wallCarrier('spare_wheel_wall_carrier_205r16', wheel205) + { title: 'Spare wheel wall carrier 205R16' },
  carrier('spare_wheel_carrier_military_16', militaryWheel16) + { title: 'Military spare wheel carrier 16' },
  farmWheel('wheel_6_50r16_ag', 24, 0.165, 0.203, 0.37, 14) + { title: 'Agricultural wheel 6.50R16' },
  wheel('wheel_145r10', 7, 0.145, 0.127, 0.23) + { title: 'Wheel 145R10' },
  exhaust('exhaust_rusted', 12, 2.2, 0.25, [0.42, 0.42], 'scrap-rusted', 'scrap-rusted') + { title: 'Rusted exhaust' },
  exhaust('exhaust_long', 22, 3.6, 0.3, [0.56, 0.36]) + { title: 'Long exhaust' },
  exhaust('exhaust_bus_rear', 15, 0.62, 0.55, [0.5, 0.28]) + { title: 'Rear-mounted bus exhaust' },
  exhaust('exhaust_military', 9, 1.4, 0.2, [0.4, 0.16], 'steel-spall-black') + { title: 'Military exhaust' },
  exhaustSideHigh,
  strut('front_strut', 14) + { title: 'Front strut' },
  twistBeam('twist_beam', 30, 1.52) + { title: 'Twist beam' },
  beamAxle('beam_axle_light', 75, 1.5, 0.0625, 0.37) + { title: 'Light beam axle' },
  beamAxle('beam_axle_van', 110, 1.68, 0.0625, 0.37) + { title: 'Van beam axle' },
  // A light 4x4's live front axle, steered on swivel housings, its differential beside the engine's sump. An estimate:
  // the light beam axle's mass and a swivel housing with its stub axle at each end.
  beamAxle('drive_axle_light', 95, 1.5, 0.0625, 0.37, steered=true) + { title: 'Light steered drive axle' },
  steeredAxleMedium,
  trailerAxle('trailer_axle_light', 40, 1.5, 0.035, 0.37) + { title: 'Light trailer axle' },
  // A De Dion tube carries no differential, so it is drawn as an undriven axle. Its wheels carry the kit's drums, so it
  // is drawn without its own and is lighter by theirs.
  trailerAxle('de_dion_axle_small', 35 - 2 * wheelKit.brakeMass('light', 'drum'), 1.43, 0.045, 0.3015, drums=false) + { title: 'Small de Dion axle' },
  trailerAxle('trailer_axle_van', 65, 1.68, 0.045, 0.37) + { title: 'Van trailer axle' },
] + withBare(function(id, massKg, drums) beamAxle(id, massKg, 1.86, 0.07, 0.52, drums, 'beam_axle_truck'), 'beam_axle_truck', 'Truck beam axle', 'Bare truck beam axle', truckDriveAxle, 'heavy')
+ withBare(function(id, massKg, drums) steeredAxle(id, massKg, 0.95, 0.52, 'steered_axle_heavy', drums), 'steered_axle_heavy', 'Heavy steered axle', 'Bare heavy steered axle', truckSteeredAxle, 'heavy')
// Axles long enough to reach flotation tyres set out under a 3 m wide truck, all driven.
+ withBare(function(id, massKg, drums) beamAxle(id, massKg, 2.5, 0.1, 0.52, drums, 'beam_axle_wide'), 'beam_axle_wide', 'Wide beam axle', 'Bare wide beam axle', 600, 'heavy')
+ withBare(function(id, massKg, drums)
  local axle = driveline.axles.drive_axle_wide;
  m.driveAxle(id, massKg, 1.24, true, axle.seat.z, drums, axle.seat.y, axle.diffZ), 'drive_axle_wide', 'Wide steered drive axle', 'Bare wide steered drive axle', 700, 'heavy')
+ withBare(steeredAxleDrop, 'steered_axle_drop', 'Drop steered axle', 'Bare drop steered axle', 330, 'heavy')
+ withBare(function(id, massKg, drums) trailerAxle(id, massKg, 1.86, 0.065, 0.52, drums), 'trailer_axle_truck', 'Truck trailer axle', 'Bare truck trailer axle', 190, 'heavy') + [
  propShaft('prop_shaft_short', 10, 1.2) + { title: 'Short propeller shaft' },
  propShaft('prop_shaft_long', 22, 2.6) + { title: 'Long propeller shaft' },
  bench('bench_seat_2', 18, 1.0) + { title: 'Bench seat 2' },
  bench('bench_seat_3', 26, 1.4) + { title: 'Bench seat 3' },
  benchLow,
  panSeat,
  steeringWheelRaked,
  busSeat,
  busSeatSingle,
  busSeatCoach,
  crewBench,
  grabPole('grab_pole', 4, 2.3) + { title: 'Grab pole' },
  grabPole('grab_pole_short', 3.5, 1.9) + { title: 'Short grab pole' },
  cabLamp('tail_lamp_small', 0.8, 'plastic-red', 0.06, 0.14, 0.18) + { title: 'Small tail lamp' },
  cabLamp('tail_lamp_tall', 1.2, 'plastic-red', 0.06, 0.48, 0.14) + { title: 'Tall tail lamp' },
  cabLamp('marker_lamp', 0.3, 'plastic-yellow', 0.04, 0.06, 0.12) + { title: 'Marker lamp' },
  beacon('beacon_blue', 'plastic-blue') + { title: 'Blue beacon' },
  beacon('beacon_amber', 'plastic-yellow') + { title: 'Amber beacon' },
  towHitch,
  exhaustStack,
  exhaustStackSmall,
  roofVent,
  doorMirrorLarge,
  doorMirrorBus,
  doorMirrorBox,
  doorMirrorBright,
  headlampLarge,
  headlampMilitary,
  headlampRound,
  headlampSealedBeam,
  workLamp,
  lightBarBlue,
  hybridBadge,
  hybridBadgeRear,
  doorStepWalkIn,
  rearStepTread,
  trailerCoupling,
  trailerLeg,
  jockeyWheel,
  truckBatteryTray,
  inverter('inverter_car', 14, 0.36, 0.14, 0.26) + { title: 'Car inverter' },
  inverter('inverter_large', 45, 0.6, 0.24, 0.42) + { title: 'Large inverter' },
  tractionPack('traction_pack_light', 70, 0.52, 0.2, 0.74) + { title: 'Light traction pack' },
  tractionPack('traction_pack_small', 160, 1.0, 0.12, 1.0) + { title: 'Small traction pack' },
  tractionPack('traction_pack_car', 300, 1.6, 0.11, 1.2) + { title: 'Car traction pack' },
  tractionPack('traction_pack_van', 500, 2.4, 0.16, 1.24) + { title: 'Van traction pack' },
  tractionPack('hybrid_pack', 45, 0.6, 0.11, 0.6) + { title: 'Hybrid battery pack' },
  tractionPackRoof('traction_pack_roof', 2000, 4.2, 0.36, 1.5) + { title: 'Roof traction pack' },
  tractionPackRoof('traction_pack_roof_small', 500, 2.4, 0.3, 1.24) + { title: 'Small roof traction pack' },
  chargePort,
  wheel('wheel_225_60r17', 26, 0.225, 0.216, 0.351) + { title: 'Wheel 225/60R17' },
  wheel('wheel_185r14', 16, 0.185, 0.178, 0.325) + { title: 'Wheel 185R14' },
  seatRiser,
  seatPlinth,
  steeringColumn('steering_column', 3, 0.28) + { title: 'Steering column' },
  steeringColumn('steering_column_short', 2, 0.15) + { title: 'Short steering column' },
  instrumentBinnacle,
  stretcher,
  attendantSeat,
  controlStick,
  transferLevers,
  handBrakePullUp,
] + [
  local g = gearboxes[id];
  gearbox(id, g.massKg, g.length, g.width, g.height) + { title: g.title }
  for id in std.objectFields(gearboxes)
] + [
  local m = tractionMotors[id];
  tractionMotor(id, m.massKg, m.radius, m.length) + { title: m.title }
  for id in std.objectFields(tractionMotors)
] + [
  local e = plainEngines[id];
  { inline: inline, vee: vee }[e.layout](id, e.massKg, e.length, e.width, e.height) + { title: e.title }
  for id in std.objectFields(plainEngines)
] + (import 'engine-kit.libsonnet').rows + wheelKit.rows
  + (import 'exhaust-kit.libsonnet').rows + (import 'fuel-tank-kit.libsonnet').rows + (import 'cooling-kit.libsonnet').rows)
