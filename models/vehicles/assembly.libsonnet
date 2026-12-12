// A part built as a core and accessories that are each a row of their own, and the two ways a vehicle fits it: one
// fused model, or the core with each accessory at its own site, so each is its own loot. Both are drawn from the same
// pieces and weigh the same, so a vehicle or a mod picks the detail without changing what it is; see
// `docs/decisions/0004-assemblies.md`.
//
// A drawing is { pieces, finish } and, for one that opens, its `motion`. An accessory is { site, id, massKg, drawn,
// at }: the site it is fitted at, its row, and where its own frame's origin sits in the part's frame. One row may be
// fitted at several sites.
local k = import 'kit.libsonnet';
local site = import 'site.libsonnet';
local plus(a, b) = [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

// An accessory's pieces in the part's frame, renamed after its site so they cannot clash with the core's or another
// fitting's of the same row. The body paint slot keeps its name, so a site's paint repaints the fused part as it
// repaints the core and each accessory (`docs/decisions/0024-named-paint-areas.md`).
local paint = 'paint';
local renamed(accessory, name) = accessory.site + '_' + name;
local slotOf(accessory, slot) = if slot == paint then paint else renamed(accessory, slot);
local fitted(accessory) = {
  pieces: [
    k.moved(piece, accessory.at) + { id: renamed(accessory, piece.id), slot: slotOf(accessory, piece.slot) }
    for piece in accessory.drawn.pieces
  ],
  finish: { [slotOf(accessory, slot)]: accessory.drawn.finish[slot] for slot in std.objectFields(accessory.drawn.finish) },
};
// The finish of the core and its fitted accessories, which must agree on the body paint they share.
local merged(core, dressed) = std.foldl(function(all, d)
  assert !std.objectHas(all, paint) || !std.objectHas(d.finish, paint) || all[paint] == d.finish[paint] : 'an assembly paints its parts in one finish';
  all + d.finish, dressed, core.finish);
// The fused part's drawing: the core's pieces and its fitted accessories'.
local fusedDrawing(core, accessories) =
  local dressed = [fitted(a) for a in accessories];
  { pieces: core.pieces + std.flattenArrays([d.pieces for d in dressed]), finish: merged(core, dressed) };

{
  // The core and fused rows of a part whose whole dressed mass is `massKg`, so the core takes what its accessories
  // leave; `title` is the fused row's and `coreTitle` the core's.
  rows(fusedId, coreId, title, coreTitle, massKg, core, accessories):
    local accessoryMass = std.sum([a.massKg for a in accessories]);
    assert accessoryMass < massKg : fusedId + "'s accessories outweigh the whole part";
    [
      k.compound(coreId, massKg - accessoryMass, core.pieces, core.finish) + { title: coreTitle },
      self.fused(fusedId, title, massKg, core, accessories),
    ],
  // The fused row alone, for a vehicle's own part that is never fitted as an assembly.
  fused(fusedId, title, massKg, core, accessories):
    local drawn = fusedDrawing(core, accessories);
    k.compound(fusedId, massKg, drawn.pieces, drawn.finish) + { title: title },
  // The fused part weighed from every piece it draws (`kit.libsonnet`, `weigh`), for its `massKg`. `materials` and
  // `byPiece` name the core's and each accessory drawing's own slots and pieces, so every fitting of one accessory
  // weighs alike; a piece named in `byPiece` must be drawn by just one of them, the core or one accessory's row.
  weigh(core, accessories, materials, byPiece={}):
    local own(drawn, name) = std.member([p.id for p in drawn.pieces], name);
    local owners(name) = (if own(core, name) then [''] else []) + std.set([a.id for a in accessories if own(a.drawn, name)]);
    assert std.all([std.length(owners(name)) == 1 for name in std.objectFields(byPiece)]) : 'byPiece names a piece not drawn, or drawn by two parts';
    k.weigh(fusedDrawing(core, accessories).pieces,
            materials + { [slotOf(a, slot)]: materials[slot] for a in accessories for slot in std.objectFields(a.drawn.finish) if std.objectHas(materials, slot) },
            { [name]: byPiece[name] for name in std.objectFields(byPiece) if own(core, name) }
            + { [renamed(a, name)]: byPiece[name] for a in accessories for name in std.objectFields(byPiece) if own(a.drawn, name) }),
  // An accessory's own row, which moves as its drawing does; fused into its part, it stays put.
  row(id, title, massKg, drawn): k.compound(id, massKg, drawn.pieces, drawn.finish, motion=std.get(drawn, 'motion')) + { title: title },
  // Every site the part can take: its core's and each accessory's.
  siteIds(coreSite, accessories): [coreSite] + [a.site for a in accessories],
  // The part's sites, its frame placed at `at`. `detail` picks how much of it is salvageable: 'fused' fits the whole
  // part as one model at `coreSite`, and 'assembly' fits the core there and each accessory at its own site. A body
  // kit that builds a game's blueprint passes its own vehicle kit (`site.libsonnet`, `kit`) and what holds the part
  // on, so its fittings and placements come from one list.
  sites(coreSite, fusedId, coreId, accessories, at, detail, kit=site.kit, supportedBy=[]):
    assert std.member(['fused', 'assembly'], detail) : 'a part is fused or an assembly, not ' + detail;
    if detail == 'fused' then [kit.fitting(coreSite, fusedId, at, supportedBy)]
    else [kit.fitting(coreSite, coreId, at, supportedBy)] + [kit.fitting(a.site, a.id, plus(at, a.at), supportedBy) for a in accessories],
}
