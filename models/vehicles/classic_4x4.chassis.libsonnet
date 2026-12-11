// The classic 4x4's ladder chassis and running gear, as the early two-door's (1970–79): two box-section rails joined by
// crossmembers, live axles on coil springs and telescopic dampers, the front axle located by a radius arm each side and
// the rear by a trailing link each side and an A-frame over its differential (`changes/`). The rails run under the
// body's floors as drawn, inboard of the axles' spring seats and stepping up over the rear axle, and the springs fill
// what the drawn body leaves over the seats: at the front up to the wheel well's top, at the rear up to the rear floor.
// No turret or outrigger is drawn over a spring, as the drawn body leaves no room for one, so the springs bear on the
// body's wells and floor. The underbody's heights have not been checked against the reference car's. Every part is
// drawn where it stands in the car and weighs what it draws (`kit.libsonnet`, `weigh`).
local k = import 'kit.libsonnet';
local box = k.box;
local body = import 'car-body.libsonnet';
local s = import 'classic_4x4.spec.libsonnet';
local m = import 'classic_4x4.materials.libsonnet';
local sites = (import 'classic_4x4.placements.libsonnet').sites;
local shared = import 'models/vehicles/shared.libsonnet';
// The part fitted at site `id` (`fluids.libsonnet`, `ofRow`), with where it stands: a shared row, or the car's own
// engine.
local fitted(id) =
  local site = [x for x in sites if x.id == id][0];
  local row = [r for r in shared + [(import 'classic_4x4.engine.libsonnet').row] if r.id == site.part][0];
  { pieces: std.parseJson(row.parts[0].params.pieces), finish: row.parts[0].finish, at: site.at };
// The bounds of a piece of the part at site `id`, as it stands in the car.
local placed(id, piece) = local part = fitted(id); k.bounds(k.moved([p for p in part.pieces if p.id == piece][0], part.at));
local frontSeat = placed('front_axle', 'spring_seat_near');
local rearSeat = placed('rear_axle', 'spring_seat_near');
local frontDiff = placed('front_axle', 'diff');
local frontKnuckle = placed('front_axle', 'knuckle_near');
local rearDiff = placed('rear_axle', 'diff');
local tank = placed('fuel_tank', 'body');
// The axles' beams lie along the hubs' line, `beamRadius` round.
local beamRadius = 0.0625;
// The floors' undersides: the front floor's pan is 0.1 m deep under its top, and the rear floor's the same under the
// raised floor behind the seats.
local frontUnder = s.floor - 0.1;
local rearUnder = body.inside(s).bootFloor - 0.1;
// The rails, drawn `width` across by `depth` deep. They stand inboard of the spring seats with their outer faces over
// the exhaust's line, and under each floor: the front run under the front floor, clear over the exhaust, and the rear
// run under the rear floor, clear over the rear axle's beam; a kick joins them ahead of the rear axle and another rises
// from the bulkhead into the front rails, which stand where the shell's legs stood, beside the engine bay, from the
// kick's top to the front bumper and the slam panel over it, `bumperBack`. Each is drawn as deep and as wide as the
// parts around it leave room for, and weighs that drawn section in the chassis's steel: the front floor stands 0.08 m
// over the exhaust's pipes, the rear floor 0.14 m over the rear axle's beam, and the front rails stand in the wheel
// wells' inner walls between the engine's alternator, the radiator's tanks and the tyres. A kick weighs its run's
// section along its centreline. Their inner faces stand 635 mm apart, as the frame's alignment drawing gives them, and
// their width scales from it (`changes/`).
local bumperBack = (import 'car-shape.libsonnet')(s).nose - 0.05;
local rail = { inner: 0.635 / 2, width: 0.08, outer: self.inner + self.width, depth: 0.08 };
local frontRun = [frontUnder - rail.depth, frontUnder];
local rearRun = [rearUnder - rail.depth, rearUnder];
local frontKick = [s.aPost, s.frontAxle - s.arch];
local rearKick = [s.rearFloorFront - 0.2, s.rearFloorFront];
local tail = s.rear + 0.08;
local leg = body.chassisLeg(s);
local legSection = { width: leg.max[2] - leg.min[2], depth: leg.max[1] - leg.min[1] };
// The crossmembers, each `rail.width` long along the car: one behind the front bumper between the front rails, one
// behind the transfer case, one over the rear kick that the A-frame's arms reach forward to, one ahead of the fuel tank
// and one at the tail behind it.
local crossmember(name, x, y, half) = box(name, 'frame',[x, y[0], -half], [x + rail.width, y[1], half]);
// The outriggers, `rail.width` along the car, run out from the rails' outer faces under the body's sides: two under the
// front floor, out to the sills, where the links' brackets and the exhaust's catalyst leave room, and one at the tail
// beside the tail crossmember, out to the quarters. Each stands `outriggerDepth` deep under the front floor, between it
// and the exhaust's catalyst, and the rails' depth at the tail. The body's mounts on them, the gussets at the
// crossmembers' joints and the reference's outriggers by the rear wheels are not drawn: the drawn body stands straight
// on them, with no room between for the rubber bushes the real body is bolted down through, the gussets would lie inside the members drawn, and the rear wheel wells and the tank leave no room for any
// by the rear wheels.
local outriggerDepth = 0.05;
local frontOutriggers = [0.45, -0.2];
local outrigger(name, x, y, out) = box(name, 'frame', [x, y[0], rail.outer], [x + rail.width, y[1], out]);
local aFrameCross = rearKick[0] + (rearKick[1] - rearKick[0] - rail.width) / 2;
// Where the links meet the chassis: a bracket on each rail's outer face. The radius arms run back from the front beam to
// brackets under the bulkhead, and the trailing links forward from the rear beam to brackets under the front floor.
local radiusArmFoot = s.cowl;
local trailingLinkFoot = -0.4;
// The links run at the beams' height, a link `linkDepth` deep. A radius arm stands between the front differential and
// the swivel housing, and a trailing link outboard of the exhaust's catalyst, inboard of the rear drum.
local linkDepth = 0.06;
local linkY = [s.hub - linkDepth / 2, s.hub + linkDepth / 2];
local armZ = [frontDiff.max[2], frontKnuckle.min[2]];
local trailingZ = [0.49, 0.54];
local bracket(name, x, outer) = box(name, 'bracket', [x - rail.width / 2, frontRun[0], rail.outer], [x + rail.width / 2, frontRun[1], outer]);
// The springs stand on the seats: the front ones between the wheel well's inner wall and the seat's outer edge, up to the
// well's top, and the rear ones between the rail and the seat's outer edge, up to the rear floor. Each damper stands
// beside its spring, behind it at the front and ahead of it at the rear, from the seat's foot. The real springs'
// listings (`changes/`) give their free lengths, rates and rated loads, which would stand them about 0.25 m at the front
// and 0.27 m at the rear under the listed loads, not loads measured on this car (391 mm less 716 lb at 133 lb/in, and
// 411 mm less 979 lb at 170 lb/in); the drawn rear floor stands 0.1 m over the rear seats, with the rear seat on it, so
// the rear springs are drawn that short. Each spring weighs its wire, the real one's turns: 7.18 at the front and 7 at
// the rear, however far it is drawn compressed.
local spring(z0, z1, top, coils) = { z: (z0 + z1) / 2, radius: (z1 - z0) / 2, top: top, coils: coils };
local frontSpring = spring(s.frontWell.face, frontSeat.max[2], s.frontWell.top, 7.18);
local rearSpring = spring(rail.outer, rearSeat.max[2], rearUnder, 7);
local damperRadius = 0.025;
local coil(seat, sp, x, wireMm, damperX) = {
  pieces: [
    k.turned('spring', 'spring', 'y', k.disc(sp.radius, seat.max[1], sp.top), [x, 0, sp.z]) + { sides: 12 },
    k.turned('damper', 'damper', 'y', k.disc(damperRadius, seat.min[1], sp.top), [damperX, 0, sp.z]) + { sides: 8 },
  ],
  materials: { spring: m.coilSpring(2 * sp.radius, sp.top - seat.max[1], wireMm, sp.coils), damper: m.damper(damperRadius) },
};
local front = coil(frontSeat, frontSpring, s.frontAxle, 14, s.frontAxle - frontSpring.radius - damperRadius);
local rear = coil(rearSeat, rearSpring, s.rearAxle, 15, s.rearAxle + rearSpring.radius + damperRadius);
// The A-frame's ball joint sits on the rear differential's top, and its arms run forward and out from it to the
// crossmember over the rear kick, each `armHalf` either side of its line, in plan. A bar from `a` to `b` (each [z, x])
// is cut square to the car's length at both ends, so it stands flush on the joint's front face and the crossmember's
// back face rather than running into them.
local apex = { x: [s.rearAxle - 0.04, s.rearAxle + 0.04], y: [rearDiff.max[1], rearDiff.max[1] + 0.05], half: 0.04 };
local armHalf = 0.025;
local planBar(name, a, b) =
  local length = std.sqrt(std.pow(b[0] - a[0], 2) + std.pow(b[1] - a[1], 2));
  local u = [(b[0] - a[0]) / length, (b[1] - a[1]) / length];
  local n = [-u[1] * armHalf, u[0] * armHalf];
  // The edge `side` of the line (±1) meets the line x = p's x.
  local corner(p, side) = [p[0] + side * n[0] - side * n[1] * u[0] / u[1], p[1]];
  k.yPrism(name, 'frame', [corner(a, -1), corner(b, -1), corner(b, 1), corner(a, 1)], apex.y);
// The levelling unit, a self-pumping strut that holds the rear up under load, as the early car had at the rear
// (`changes/`), lies under the A-frame's arms from the differential's front face forward to a bracket under the
// crossmember they reach, `levelling.radius` round; the drawn floor leaves no room for it over them.
local levelling = { radius: 0.03, y: apex.y[0] - 0.03 };
local finish = { frame: 'steel-spall-black', bracket: 'steel-spall-black', spring: 'paint-charcoal', damper: 'steel-grey' };
local part(suffix, label, pieces, materials, byPiece={}) =
  k.compound('classic_4x4' + suffix, k.weigh(pieces, materials, byPiece), pieces, finish) + { title: 'Classic 4x4 ' + label };
// A kick rises from a run `from` ([x, y span]) to one `to`, and weighs the run's section along its centreline between
// the two.
local kick(name, from, to) = {
  piece: k.prism(name, 'frame', [[from.x, from.y[0]], [to.x, to.y[0]], [to.x, to.y[1]], [from.x, from.y[1]]], [rail.inner, rail.outer]),
  local mid(y) = (y[0] + y[1]) / 2,
  material: m.boxMember(rail.width, rail.depth, m.chassisWallMm, std.sqrt(std.pow(to.x - from.x, 2) + std.pow(mid(to.y) - mid(from.y), 2)), k.measure(self.piece).volume),
};
local frontKickMember = kick('front_kick', { x: frontKick[0], y: frontRun }, { x: frontKick[1], y: [leg.min[1], leg.max[1]] });
local rearKickMember = kick('rear_kick', { x: rearKick[0], y: rearRun }, { x: rearKick[1], y: frontRun });
local chassisPieces = k.bothSides([
  leg { id: 'front_rail', slot: 'frame', min: [frontKick[1], super.min[1], super.min[2]], max: [bumperBack, super.max[1], super.max[2]] },
  frontKickMember.piece,
  box('rail', 'frame', [rearKick[1], frontRun[0], rail.inner], [frontKick[0], frontRun[1], rail.outer]),
  rearKickMember.piece,
  box('rear_rail', 'frame', [tail, rearRun[0], rail.inner], [rearKick[0], rearRun[1], rail.outer]),
  bracket('radius_arm_bracket', radiusArmFoot, armZ[1]),
  bracket('trailing_link_bracket', trailingLinkFoot, trailingZ[1]),
] + [
  outrigger('front_outrigger_' + i, frontOutriggers[i], [frontUnder - outriggerDepth, frontUnder], s.skin - 0.02)
  for i in std.range(0, std.length(frontOutriggers) - 1)
] + [
  outrigger('tail_outrigger', tail, rearRun, s.skin),
]) + [
  crossmember('front_crossmember', bumperBack - rail.width, [leg.min[1], leg.min[1] + rail.depth], leg.min[2]),
  crossmember('gearbox_crossmember', s.transferX[0] - rail.width, frontRun, rail.inner),
  crossmember('a_frame_crossmember', aFrameCross, [apex.y[0], rearRun[1]], rail.inner),
  crossmember('tank_crossmember', tank.max[0] + k.grain, rearRun, rail.inner),
  crossmember('tail_crossmember', tail, rearRun, rail.inner),
];
{
  fitted: fitted,
  placed: placed,
  // Where the rails run, for the parts hung on them.
  rail: rail { frontRun: frontRun, run: [rearKick[1], frontKick[0]] },
  rows: [
    part('_chassis', 'chassis', chassisPieces, {
      frame: m.boxSection(rail.width, rail.depth, m.chassisWallMm),
      bracket: m.boxSection(rail.width, linkDepth, m.linkWallMm),
    }, {
      ['front_rail_' + side]: m.boxSection(legSection.width, legSection.depth, m.chassisWallMm)
      for side in ['near', 'far']
    } + {
      ['front_kick_' + side]: frontKickMember.material
      for side in ['near', 'far']
    } + {
      ['rear_kick_' + side]: rearKickMember.material
      for side in ['near', 'far']
    } + {
      ['front_outrigger_%d_%s' % [i, side]]: m.boxSection(rail.width, outriggerDepth, m.chassisWallMm)
      for i in std.range(0, std.length(frontOutriggers) - 1)
      for side in ['near', 'far']
    } + {
      a_frame_crossmember: m.boxSection(rail.width, rearRun[1] - apex.y[0], m.chassisWallMm),
    }),
    part('_front_spring', 'front spring and damper', front.pieces, front.materials),
    part('_rear_spring', 'rear spring and damper', rear.pieces, rear.materials),
    part('_radius_arm', 'radius arm', [
      box('arm', 'frame', [radiusArmFoot + rail.width / 2, linkY[0], armZ[0]], [s.frontAxle - beamRadius, linkY[1], armZ[1]]),
    ], { frame: m.boxSection(armZ[1] - armZ[0], linkDepth, m.linkWallMm) }),
    part('_trailing_link', 'trailing link', [
      box('link', 'frame', [s.rearAxle + beamRadius, linkY[0], trailingZ[0]], [trailingLinkFoot - rail.width / 2, linkY[1], trailingZ[1]]),
    ], { frame: m.boxSection(trailingZ[1] - trailingZ[0], linkDepth, m.linkWallMm) }),
    part('_a_frame', 'A-frame', [
      box('ball_joint', 'frame', [apex.x[0], apex.y[0], -apex.half], [apex.x[1], apex.y[1], apex.half]),
    ] + k.bothSides([
      planBar('arm', [apex.half / 2, apex.x[1]], [rail.inner - armHalf, aFrameCross]),
    ]), { frame: m.boxSection(2 * armHalf, apex.y[1] - apex.y[0], m.linkWallMm) }),
    part('_levelling_unit', 'levelling unit', [
      k.turned('strut', 'damper', 'x', k.disc(levelling.radius, rearDiff.max[0], aFrameCross), [0, levelling.y, 0]) + { sides: 8 },
      box('bracket', 'bracket', [aFrameCross, apex.y[0] - 2 * levelling.radius, -0.04], [aFrameCross + rail.width, apex.y[0], 0.04]),
    ], { damper: m.damper(levelling.radius), bracket: m.boxSection(0.08, 2 * levelling.radius, m.linkWallMm) }),
  ],
}
