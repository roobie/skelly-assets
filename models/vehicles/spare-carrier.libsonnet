// A spare wheel carrier: a plate on a rear face that the vehicle's own road wheel hangs from as stowed kit, so the spare
// is a wheel a game can take off and fit (docs/decisions/0017-stowage-slots.md). The carrier is in its own frame: its
// mount face at x = 0 on the wheel's axis, the plate rearward of it and the wheel rearward of the plate.
local k = import 'kit.libsonnet';
local stow = import 'models/stowage.libsonnet';
// A voxel model's face stands on the lattice line nearest the authored one, so the wheel fills its room exactly and
// stands against the plate.
local lattice(x) = k.grain * std.floor(x / k.grain + 0.5);
{
  // The shared road wheels a shared carrier holds, each carrier sized to its own wheel so the wheel stands against the
  // plate; the rows are in `shared.libsonnet`. A wheel reaches half its width along its axle.
  wheels:: {
    wheel_265_75r16: { width: 0.265, rim: 0.203, outer: 0.402, half: self.width / 2 },
    wheel_military_16: { width: 0.19, rim: 0.203, outer: 0.37, half: self.width / 2 },
  },
  // The room a wheel takes: `half` either side of its centre along its axle and `radius` round, for a wheel reaching
  // `wheel.half` along its axle and `wheel.outer` round.
  room(wheel):: { half: lattice(wheel.half), radius: lattice(wheel.outer) },
  // The plate, `thick` deep behind the mount face and `half` each way across it, in finish slot `slot`.
  plate(thick, half, slot):: k.box('bracket', slot, [-thick, -half, -half], [0, half, half]),
  // The slot `wheel` on the rear face of a plate `thick` deep, holding a wheel of that reach; added to the carrier's row.
  slot(thick, wheel)::
    local room = self.room(wheel);
    stow.ports([stow.wheelSlot('wheel', -thick, room.radius, room.half)]),
}
