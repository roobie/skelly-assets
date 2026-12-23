// Fuel filler ports: where a vehicle is refuelled, declared on the part that draws the cap or flap, the tank itself when
// it stands in the open and the body panel over it otherwise; see docs/decisions/0030-vehicle-fillers.md. A filler is a
// port with mount `filler`: its `pos` on the outer face of the drawn cap, its normal out of the vehicle, and its
// `envelope` the room a spout needs, in the port's frame, running outward from that face and centred on it.
//
// `pos` must lie on the owner's collision lattice, so the cap's outer face is drawn on a grain line: the build proves
// that the baked part stands right behind the face and that nothing stands in front of it.
local k = import 'kit.libsonnet';
local mount = 'filler';
local pieceKg = 0.1;
// What the build holds clear in front of every filler.
local reach = 0.25;
local port(id, pos, normal, width, up=[0, 1, 0]) = {
  id: id,
  mount: mount,
  gender: 'female',
  envelope: { min: [0, -width / 2, -width / 2], max: [reach, width / 2, width / 2] },
  pos: pos,
  normal: normal,
  up: up,
  required: false,
};
// The face's distance from the origin along an axis, on the next grain line out from `v` in `sign`'s direction.
local outTo(v, sign, grain) = sign * std.ceil(sign * v / grain - 1e-6) * grain;
local axisOf(normal) = if normal[0] != 0 then 0 else if normal[1] != 0 then 1 else 2;
{
  mount:: mount,
  port:: port,
  // A weighed part's mass with `caps` drawn on it, whose pieces must be weighed too: each is a small steel pressing.
  mass(massKg, caps):: if !std.isObject(massKg) then massKg else
    local ids = [piece.id for cap in caps for piece in cap.pieces];
    massKg { massKg+: pieceKg * std.length(ids), pieceMassKg+: { [id]: pieceKg for id in ids } },
  // A round flap or cap flush against a wall or lid facing `normal`, an axis unit vector, centred on `at`, whose
  // component along that axis is the surface it sits on: a `face` disc ringed by a `rim` so it reads apart from a
  // panel of its own colour, standing one grain proud. `radius` is the whole of it.
  disc(id, at, normal, radius, face, rim, grain=k.grain):
    local i = axisOf(normal);
    local sign = normal[i];
    local base = at[i];
    local top = outTo(base + sign * grain, sign, grain);
    local along = [std.min(base, top), std.max(base, top)];
    local origin = [if j == i then 0 else at[j] for j in [0, 1, 2]];
    local axis = ['x', 'y', 'z'][i];
    local inner = radius - grain;
    {
      pieces: [
        k.turned(id + '_face', face, axis, k.disc(inner, along[0], along[1]), origin) + { sides: 16 },
        k.turned(id + '_rim', rim, axis, k.annulus(inner, radius, along[0], along[1]), origin) + { sides: 16 },
      ],
      port: port(id, [if j == i then top else at[j] for j in [0, 1, 2]], normal, 2 * radius,
                 if i == 1 then [1, 0, 0] else [0, 1, 0]),
    },
}
