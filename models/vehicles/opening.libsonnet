// Openings: the clear volumes a player passes into a vehicle through, declared on the part that holds the cutout and
// proved clear by the build; the why is in docs/decisions/0028-vehicle-openings.md. An opening is a port with mount
// `opening` in the vehicle frame (models/vehicles/frame.libsonnet): its `pos` on the outer face of the cutout, its normal
// out of the vehicle, and its `envelope` the volume, in the port's frame, running inward from that face and centred on
// it across and along its up.
//
// Each helper rounds the volume inward to the owner's collision lattice, `grain` apart from the origin, because drawn
// voxels overspill an authored face by up to half a grain: a volume that kept the authored faces would stand in the
// voxels beside them. A helper takes the spec values or the hole record that cut the owner, so the hole and its volume
// move together; it is a convenience, and the build proves the result.
local mount = 'opening';
// An interval `[from, to]` narrowed to the lattice planes inside it.
local inward(range, grain) = [std.ceil(range[0] / grain) * grain, std.floor(range[1] / grain) * grain];
// The same for a side of the named opening, which must keep a lattice plane's width: a doorway narrowed away is a
// mistake in its rectangle, said here with the opening's name rather than as an empty volume later.
local clear(id, range, grain) =
  local planes = inward(range, grain);
  assert planes[1] > planes[0] : 'opening %s: the interval %g to %g holds no lattice cell' % [id, range[0], range[1]];
  planes;
// The same for the axis a volume runs in along: a wall too thin to hold two lattice planes still gets one cell, reaching
// from its outer plane inward, so the opening has a depth to prove.
local through(range, grain) =
  local outer = std.floor(range[1] / grain) * grain;
  [std.min(std.ceil(range[0] / grain) * grain, outer - grain), outer];
local middle(range) = (range[0] + range[1]) / 2;
local span(range) = range[1] - range[0];
local port(id, pos, normal, up, envelope, exit=null) = {
  id: id,
  mount: mount,
  gender: 'female',
  envelope: envelope,
  pos: pos,
  normal: normal,
  up: up,
  required: false,
} + (if exit == null then {} else { exit: exit });
// The volume `depth` deep inward and `alongUp` and `alongSide` long on the port's other two axes, in the frame of a port
// whose x is its normal, y its up and z across both, centred on the port.
local volume(depth, alongUp, alongSide) = { min: [-depth, -alongUp / 2, -alongSide / 2], max: [0, alongUp / 2, alongSide / 2] };
{
  mount:: mount,
  inward:: inward,
  // A side door of a welded shell, on its near side (`near`) or its far side's reflection, at the vehicle frame's z. Its
  // rectangle runs `x` along the vehicle and `y` in height, and its volume from the outer face at z `outer` in to z
  // `inner`, both given for the near side.
  door(id, rect, grain, near=true):
    local x = clear(id, rect.x, grain);
    local y = clear(id, rect.y, grain);
    local z = through([rect.inner, rect.outer], grain);
    local sign = if near then 1 else -1;
    port(id, [middle(x), middle(y), sign * z[1]], [0, 0, sign], [0, 1, 0], volume(span(z), span(y), span(x))),
  // A door in a bulkhead at one end of the vehicle, facing its front when its outer face at x `outer` lies ahead of its
  // inner face at x `inner`, else its rear. Its rectangle runs `z` across and `y` in height.
  endDoor(id, rect, grain):
    local z = clear(id, rect.z, grain);
    local y = clear(id, rect.y, grain);
    local forward = rect.outer > rect.inner;
    local x = if forward then through([rect.inner, rect.outer], grain)
              else std.reverse([-v for v in through([-rect.inner, -rect.outer], grain)]);
    port(id, [if forward then x[1] else x[0], middle(y), middle(z)], [if forward then 1 else -1, 0, 0], [0, 1, 0], volume(span(x), span(y), span(z))),
  // A door on each side of a welded shell, named `<id>_near` and `<id>_far` as its both-sided pieces are.
  doors(id, rect, grain): [self.door(id + '_near', rect, grain), self.door(id + '_far', rect, grain, false)],
  // A `door` for a wall from `inner` to `outer` as the lattice bakes them: each face lies on its nearest plane, the way
  // the drawn voxels land, so the volume crosses the baked wall even where the authored faces round away from it. A wall
  // whose faces round to one plane bakes as the single cell its midpoint falls in, which nearest planes cannot place, so
  // it is refused rather than given a volume beside the wall.
  bakedDoor(id, rect, grain, near=true):
    local baked(v) = std.round(v / grain) * grain;
    local inner = baked(rect.inner);
    local outer = baked(rect.outer);
    assert outer > inner : 'opening %s: the wall from %g to %g rounds to one lattice plane' % [id, rect.inner, rect.outer];
    self.door(id, rect + { inner: inner, outer: outer }, grain, near),
  // The same on each side, named as `doors` names them.
  bakedDoors(id, rect, grain): [self.bakedDoor(id + '_near', rect, grain), self.bakedDoor(id + '_far', rect, grain, false)],
  // The square a hatch hole leaves clear, as { x: [from, to], z: [from, to] }. A rectangular hole leaves its whole
  // rectangle. A round one leaves only its inscribed square, because each sector piece of the plate round it has a box
  // that reaches into the circle (models/vehicles/kit.libsonnet, `holed`).
  clearOf(hole):
    if std.objectHas(hole, 'radius') then
      local half = hole.radius / std.sqrt(2);
      { x: [hole.x - half, hole.x + half], z: [hole.z - half, hole.z + half] }
    else hole,
  // A roof hatch over `hole` (a `hatchHole` or `panelHatchHole` record) in a plate whose outer face is at height `top`
  // and whose inner face is at `bottom`. `exit` is the horizontal unit vector a player climbing out steps off in.
  hatch(id, hole, top, bottom, exit, grain):
    local square = self.clearOf(hole);
    local x = clear(id, square.x, grain);
    local z = clear(id, square.z, grain);
    local y = through([bottom, top], grain);
    port(id, [middle(x), y[1], middle(z)], [0, 1, 0], [1, 0, 0], volume(span(y), span(x), span(z)), exit),
  // A hatch cut through a plate from `top` to `bottom` as the lattice bakes them: each face lies on its nearest plane, the
  // way the drawn voxels land, and the port stands on the baked outer face.
  bakedHatch(id, hole, top, bottom, exit, grain):
    local baked(y) = std.round(y / grain) * grain;
    self.hatch(id, hole, baked(top), baked(bottom), exit, grain),
  // A row given ports on its first part.
  ports(ports): { parts: [super.parts[0] + { ports+: ports }] + super.parts[1:] },
  // A list of rows with `ports` given to the first part of the row `id`, the others as they are.
  fit(rows, id, ports): [if row.id == id then row + self.ports(ports) else row for row in rows],
}
