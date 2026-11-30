// Declare only requested slots that the authored compound actually draws. No area aliases: the slot is the area.
{
  compound(row, areas):: row + {
    parts: [
      local used = std.set([piece.slot for piece in std.parseJson(part.params.pieces) if !std.objectHas(piece, 'material')]);
      local marked = [area for area in areas if std.member(used, area)];
      part + (if marked == [] then {} else { paintable: marked })
      for part in row.parts
    ],
  },
}
