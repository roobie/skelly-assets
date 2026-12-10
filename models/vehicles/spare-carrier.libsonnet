// A spare wheel carrier: a plate on a rear face that the vehicle's own road wheel hangs from as stowed kit, so the spare
// is a wheel a game can take off and fit (docs/decisions/0017-stowage-slots.md). The carrier is in its own frame: its
// mount face at x = 0 on the wheel's axis, the plate rearward of it and the wheel rearward of the plate.
//
// A wheel here is `{ word, half, outer }`: its stowage word, one per wheel size, and how far it reaches along its axle
// and round. Its road wheel's row seats by `hub` and its carrier's slot accepts that word alone.
local k = import 'kit.libsonnet';
local stow = import 'models/stowage.libsonnet';
// A voxel model's face stands on the lattice line nearest the authored one. The plate is one voxel deep and the wheel's
// room is on the lattice, so the built wheel fills its room exactly and stands against the built plate.
local lattice(x) = k.grain * std.floor(x / k.grain + 0.5);
local thick = k.grain;
{
  // The shared road wheels a shared carrier holds; the rows are in `shared.libsonnet`.
  wheels:: {
    wheel_265_75r16: { word: 'wheel-265-75r16', width: 0.265, rim: 0.203, outer: 0.402, half: self.width / 2 },
    wheel_military_16: { word: 'wheel-military-16', width: 0.19, rim: 0.203, outer: 0.37, half: self.width / 2 },
    // A full-profile 205 R16 radial, 736 mm across and 211 mm wide, on a 16-inch steel rim.
    wheel_205r16: { word: 'wheel-205r16', width: 0.211, rim: 0.203, outer: 0.368, half: self.width / 2 },
  },
  // The room a wheel takes: `half` either side of its centre along its axle and `radius` round.
  room(wheel):: { half: lattice(wheel.half), radius: lattice(wheel.outer) },
  // The seat a road wheel's row stows by.
  hub(wheel):: stow.stows(stow.hub(wheel.word)),
  // A carrier row's pieces and slot: the plate, `half` each way across its face in finish slot `finish`, and the slot
  // `wheel` that holds `wheel` on its rear face.
  plate(half, finish):: k.box('bracket', finish, [-thick, -half, -half], [0, half, half]),
  slot(wheel)::
    local room = self.room(wheel);
    stow.ports([stow.wheelSlot('wheel', wheel.word, -thick, room.radius, room.half)]),
  // A carrier on a near-side wall of a load space instead, the wheel standing upright along the wall: its mount face at
  // z = 0 on the wheel's axis, the plate inboard of it and an arm holding the wheel `reach` inboard of the wall, so it
  // stands clear of what lines the wall, such as an arch's liner.
  wallBracket(half, reach, finish):: [
    k.box('bracket', finish, [-half, -half, -thick], [half, half, 0]),
    k.box('arm', finish, [-thick, -thick, -reach], [thick, thick, -thick]),
  ],
  wallSlot(wheel, reach)::
    local room = self.room(wheel);
    stow.ports([stow.wheelSlot('wheel', wheel.word, -reach, room.radius, room.half, [0, 0, -1])]),
}
