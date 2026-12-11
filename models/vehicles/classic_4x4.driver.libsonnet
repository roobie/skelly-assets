// The seated driver the classic 4x4's seat, wheel and pedals are fitted to: the player doll, whose measures are the
// UAL doll's, sat on the driver's seat with its back against the seat's back, its heel on the carpet and the ball of its
// foot on the brake pedal's pad. The controls are placed from this pose and `tools/test/classic-4x4-driver.test.mjs`
// holds the wheel, the column and the headliner clear of it, so a change to the doll, the seat or the controls that
// crowds the driver fails there. Points are (x, y) in the car's side view; each leg stands `doll.hipOut` either side of
// the driver's centre line.
local leg = import 'models/measures/leg.libsonnet';
local arm = import 'models/measures/arm.libsonnet';
local bust = import 'models/measures/bust.libsonnet';
local s = import 'classic_4x4.spec.libsonnet';
local seats = import 'classic_4x4.seats.libsonnet';
local seat = seats.front;
local length(v) = std.sqrt(v[0] * v[0] + v[1] * v[1]);
local plus(a, b) = [a[0] + b[0], a[1] + b[1]];
// `v` turned `angle` radians counter-clockwise in the side view, so a positive angle tips its top rearward.
local turned(v, angle) = [v[0] * std.cos(angle) - v[1] * std.sin(angle), v[0] * std.sin(angle) + v[1] * std.cos(angle)];
// A doll joint, given (out, up, forward), as (forward, up) in the side view.
local side(joint) = [joint[2], joint[1]];
local doll = {
  hipUp: leg.hip[1],
  hipOut: leg.hip[0],
  thigh: length(side(leg.thighBone)),
  shin: length(side(leg.shinBone)),
  // The ankle over the sole and the heel behind it, the foot standing flat, and the ball from the ankle.
  ankleUp: leg.shoeHeight,
  heelBack: leg.heelReach,
  ball: side(leg.footBone),
  thighDepth: leg.thighDepth,
  shinDepth: leg.shinDepth,
  shoulder: side(bust.joints.shoulder),
  shoulderOut: bust.joints.shoulder[0],
  // A hand grips a rim at its palm's middle.
  reach: arm.upperLength + arm.foreLength + arm.palmLength / 2,
  // The neck's top, where the head stands on it, and the head with its hair over that.
  neckTop: bust.joints.neck[1] + bust.neckHeight,
  head: bust.headHeight + bust.hairRise + bust.hairThickness,
  eye: plus(side(bust.joints.head), side(bust.eye)),
};
// The foot rests with its heel on the carpet `heel` along x and is pitched `pitch` up about it, where its ball meets
// the pedal.
local foot = { heel: 0.3, pitch: 30 * std.pi / 180 };
local carpet = s.floor + 0.01;
local at = seats.frontSeat;
local hips = [
  at[0] + seat.cushion.back + seat.hips[0] * (seat.cushion.front - seat.cushion.back),
  at[1] + seat.cushion.top,
];
// The trunk leans back as the seat's back does.
local recline = std.atan2(seat.lean, seat.top - seat.frameTop);
local hip = [hips[0], hips[1] + doll.hipUp];
local heel = [foot.heel, carpet];
local ankle = plus(heel, turned([doll.heelBack, doll.ankleUp], foot.pitch));
local ball = plus(ankle, turned(doll.ball, foot.pitch));
// The knee, where the thigh from the hip and the shin from the ankle meet, bending forward.
local knee =
  local d = [ankle[0] - hip[0], ankle[1] - hip[1]];
  local span = length(d);
  assert span < doll.thigh + doll.shin : 'the driver cannot reach the pedals';
  assert span > std.abs(doll.thigh - doll.shin) : 'the pedals stand too close for the driver to fold their legs to';
  local along = (doll.thigh * doll.thigh - doll.shin * doll.shin + span * span) / (2 * span);
  local rise = std.sqrt(doll.thigh * doll.thigh - along * along);
  local u = [d[0] / span, d[1] / span];
  [hip[0] + along * u[0] - rise * u[1], hip[1] + along * u[1] + rise * u[0]];
{
  doll: doll,
  // Where the driver sits across the car.
  z: -at[2],
  pose: {
    hips: hips,
    recline: recline,
    hip: hip,
    knee: knee,
    ankle: ankle,
    heel: heel,
    ball: ball,
    // The sole's pitch, and how far along it from the heel the ball stands over it.
    pitch: foot.pitch,
    ballAlong: doll.heelBack + doll.ball[0],
    shoulder: plus(hips, turned(doll.shoulder, recline)),
    // The head stays level as the trunk leans back.
    crown: hips[1] + turned([0, doll.neckTop], recline)[1] + doll.head,
    eye: plus(plus(hips, turned([0, bust.joints.head[1]], recline)), [doll.eye[0], doll.eye[1] - bust.joints.head[1]]),
  },
}
