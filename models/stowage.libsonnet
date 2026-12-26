// Stowage: the slots a locker part offers and the seat a stowable item stows by; the why is in
// docs/decisions/0017-stowage-slots.md. A word names a kind of kit and how it seats, so any item of one word takes
// another's place in a slot that accepts it.
local mount = 'stowage';
// How an item of each word is seated, which every item and slot of the word follows. Resting kit seats at the middle
// of what it rests on, its normal down and its up toward its front; a slot it rests in faces up out of its floor or
// shelf, its up out of the locker, so the kit faces out and lies along the locker's length.
local words = {
  bottle: 'an upright bottle or cylinder, resting',
  case: 'a box or case standing on its base, resting',
  sheet: 'a folded sheet, resting',
  'hose-roll': 'a rolled hose standing on its rim, its face to its front, resting',
  bar: 'long kit lying along the locker, resting',
  cone: 'a traffic cone, resting',
  machine: 'a machine on its own frame or foot, resting',
  // Its own word, since a slot sized for a jack's 300 mm by 120 mm would take any machine a game reads by word alone.
  'scissor-jack': 'a scissor jack on its base plate, its crank toward +x, resting',
  pad: 'a flat pad or bag lying on its face, resting',
  block: 'a timber block or chock lying on its side, resting',
  'jerry-can': 'a jerry can standing on its base, a broad face to its front, resting',
  // A road wheel seats at its centre, its normal along its axle out of the face that goes against the carrier and its
  // up vertical. Its seat is at its centre, not its face, because a slot's envelope is centred on the slot along the
  // vehicle; the slot stands off its carrier by the wheel's half width. A word is one wheel size, so a carrier takes
  // only the wheel it is sized to (`models/vehicles/spare-carrier.libsonnet`).
  'wheel-265-75r16': 'a 265/75R16 road wheel hung by its hub against a carrier',
  'wheel-205r16': 'a 205R16 road wheel hung by its hub against a carrier',
  'wheel-military-16': 'a military 16 inch road wheel hung by its hub against a carrier',
  'wheel-light-4x4-truck': "the light 4x4 truck's road wheel hung by its hub against a carrier",
  'wheel-cab-over-field-car': "the cab-over 4x4's road wheel hung by its hub against a carrier",
  'wheel-military-truck': "the military truck's road wheel hung by its hub against a carrier",
  // Hung kit seats on the face it hangs against, its normal into the board and its up toward its head; a slot it
  // hangs from faces out of the board, its up vertical.
  'hung-tool': 'a long-handled tool hung head up flat against a board',
};
local word(name) =
  assert std.objectHas(words, name) : 'stowage word %s is not one of %s' % [name, std.join(' ', std.objectFields(words))];
  name;
{
  mount:: mount,
  words:: words,
  // The male port an item stows by, at `pos` in its source frame.
  seat(name, pos, normal, up): { id: 'stow', mount: mount, gender: 'male', standard: word(name), pos: pos, normal: normal, up: up, required: false },
  // The seat of resting kit at `pos`, the middle of its base, its front on `front`.
  resting(name, pos, front=[0, 0, 1]): self.seat(name, pos, [0, -1, 0], front),
  // The seat of a road wheel of word `name`, turned about z on its centre at the origin, its -z face against the carrier.
  hub(name): self.seat(name, [0, 0, 0], [0, 0, -1], [0, 1, 0]),
  // A row given ports on its first part: an item its seat, a locker part its slots.
  ports(ports): { parts: [super.parts[0] + { ports+: ports }] + super.parts[1:] },
  stows(seat): self.ports([seat]),
  // A slot `id` in a locker part: the words it accepts and the envelope, in its frame, its kit must stay inside.
  slot(id, accepts, pos, normal, up, envelope): {
    id: id,
    mount: mount,
    gender: 'female',
    accepts: [word(name) for name in accepts],
    envelope: envelope,
    pos: pos,
    normal: normal,
    up: up,
    required: false,
  },
  // A slot on a floor or shelf of a vehicle locker, in the vehicle frame (models/vehicles/frame.libsonnet) on its near
  // side: at `pos`, the middle of the kit's base, holding kit `along` the vehicle, up to `height` tall and from
  // `out[0]` to `out[1]` outboard of `pos`.
  shelfSlot(id, accepts, pos, along, height, out):
    self.slot(id, accepts, pos, [0, 1, 0], [0, 0, 1], { min: [0, out[0], -along / 2], max: [height, out[1], along / 2] }),
  // A slot on a floor or shelf of a load space that opens at the back, in the vehicle frame: at `pos`, the middle of
  // the kit's base, its kit facing the back door, `depth` deep along the vehicle, `across` wide and up to `height` tall.
  baySlot(id, accepts, pos, across, height, depth):
    self.slot(id, accepts, pos, [0, 1, 0], [-1, 0, 0], { min: [0, -depth / 2, -across / 2], max: [height, depth / 2, across / 2] }),
  // A slot on a near-side locker's back board, in the vehicle frame: at `pos` on the board's face where a tool's
  // head hangs, holding a tool `along` the vehicle, hanging down `drop` and standing `depth` out of the board.
  boardSlot(id, accepts, pos, along, drop, depth):
    self.slot(id, accepts, pos, [0, 0, 1], [0, 1, 0], { min: [0, -drop, -along / 2], max: [depth, 0.01, along / 2] }),
  // A slot on a carrier's face that a road wheel of word `name` hangs from, in the vehicle frame: the face looks along
  // `normal`, rearward unless a carrier on a side wall turns it inboard, and stands at `face` along that axis; the wheel
  // is `radius` round and `half` its half width, so its centre stands `half` out from the face.
  wheelSlot(id, name, face, radius, half, normal=[-1, 0, 0]):
    self.slot(id, [name], [if n == 0 then 0 else face + n * half for n in normal], normal, [0, 1, 0], { min: [-half, -radius, -radius], max: [half, radius, radius] }),
  // A part's slots: its female stowage ports. A male one is the seat the part itself stows by, as a road wheel does.
  slotsOf(part): [port for port in part.ports if port.mount == mount && port.gender == 'female'],
  // The room each of a part's slots keeps for its kit, as a box piece in the part's frame: the slot's envelope, whose
  // axes are the part's (tools/stowage.mjs, slotProblems). The site checks count it as the part's, since the kit
  // that fills it stands there.
  envelopePieces(part): [
    local z = [slot.normal[1] * slot.up[2] - slot.normal[2] * slot.up[1], slot.normal[2] * slot.up[0] - slot.normal[0] * slot.up[2], slot.normal[0] * slot.up[1] - slot.normal[1] * slot.up[0]];
    local e = slot.envelope;
    local corners = [
      [slot.pos[i] + a * slot.normal[i] + b * slot.up[i] + c * z[i] for i in [0, 1, 2]]
      for a in [e.min[0], e.max[0]]
      for b in [e.min[1], e.max[1]]
      for c in [e.min[2], e.max[2]]
    ];
    {
      id: 'stowage_' + slot.id,
      kind: 'box',
      min: [std.minArray([p[i] for p in corners]) for i in [0, 1, 2]],
      max: [std.maxArray([p[i] for p in corners]) for i in [0, 1, 2]],
    }
    for slot in $.slotsOf(part)
  ],
  // What tools/stowage.mjs, readSlotParts, reads of the rows with slots: each row's first part's slots and pieces.
  slotParts(rows): [
    {
      id: row.id,
      partCount: std.length(row.parts),
      ports: $.slotsOf(row.parts[0]),
      pieces: std.parseJson(std.get(row.parts[0].params, 'pieces', '[]')),
    }
    for row in rows
    if std.length(std.flattenArrays([$.slotsOf(part) for part in row.parts])) > 0
  ],
}
