// The liquids a vehicle carries, each its own part drawn inside the parts that hold it, so the vehicle weighs what its
// tank, sump and radiator hold and its centre of mass sits where they do. A liquid weighs what the drawn volume of its
// holders' pieces holds, never a capacity copied from elsewhere.
local k = import 'kit.libsonnet';
// The pieces and finish of a part's row, for `holder`.
local ofRow(row) = { pieces: std.parseJson(row.parts[0].params.pieces), finish: row.parts[0].finish };
// The liquid in `part` (`{ pieces, finish }`, as `ofRow` gives), placed at `at`: each of its pieces `ids` is filled to
// `level`, the share of its volume under the liquid's top, and the liquid fills `share` of that, the rest being what
// else the piece stands for, such as a gearbox's gears or a radiator core's fins. `name` keeps the pieces of two
// holders apart.
local holder(name, part, ids, at, level, share=1) = {
  name: name,
  pieces:
    local drawnIds = [p.id for p in part.pieces];
    local missing = [id for id in ids if !std.member(drawnIds, id)];
    assert std.length(missing) == 0 : 'liquid holder ' + name + ' has no piece ' + missing[0];
    [p for p in part.pieces if std.member(ids, p.id)],
  finish: part.finish,
  at: at,
  level: level,
  share: share,
};
// A piece of a holder as the liquid is drawn in it: the box it fills, shrunk from every face by a grain, or a quarter
// of its extent where that is less, and from the top down to its level, though never under three such insets above its
// floor, so it still draws a voxel. A holder's piece must be full enough of its box, a box or a slab with chamfered
// edges no deeper than two insets, that this box stands wholly inside it. The liquid takes the holder's finish, so
// where its voxels meet the holder's they read as one.
local drawn(h, piece) =
  local b = k.bounds(piece);
  local inset = [std.min(k.grain, (b.max[a] - b.min[a]) / 4) for a in [0, 1, 2]];
  local height = b.max[1] - b.min[1];
  local top = std.min(b.max[1] - inset[1], b.min[1] + std.max(h.level * height, 3 * inset[1]));
  k.moved(k.box(h.name + '_' + piece.id, h.name + '_' + piece.slot,
                [b.min[a] + inset[a] for a in [0, 1, 2]],
                [b.max[0] - inset[0], top, b.max[2] - inset[2]]), h.at);
{
  ofRow: ofRow,
  holder: holder,
  // The liquid `id`, `kgPerM3`, in `holders`: each piece it fills weighs the piece's drawn volume times its level and
  // share.
  liquid(id, title, kgPerM3, holders):
    local filled = [p { id: h.name + '_' + p.id, kgPerM3: kgPerM3 * h.level * h.share } for h in holders for p in h.pieces];
    local finish(h) = { [h.name + '_' + slot]: h.finish[slot] for slot in std.set([p.slot for p in h.pieces]) };
    k.compound(id, k.weigh(filled, {}, { [p.id]: { kgPerM3: p.kgPerM3 } for p in filled }),
               [drawn(h, p) for h in holders for p in h.pieces],
               std.foldl(function(all, h) all + finish(h), holders, {})) + { title: title },
}
