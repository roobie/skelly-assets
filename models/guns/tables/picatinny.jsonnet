// The Picatinny (MIL-STD-1913) rail, one interface every rail and rail clamp in the pack is cut to, so its sourced
// dimensions live once here. Each value says where it comes from: 'sourced: <URL>' or 'derived: <reason>'.
local mmPerU = (import 'unitScale.jsonnet').metresPerUnit * 1000;
local standard = 'sourced: https://en.wikipedia.org/wiki/Picatinny_rail';
local dim(mm, source) = { mm: mm, source: source };
local topWidth = dim(21.21, 'sourced: https://www.shootingillustrated.com/content/is-your-rail-truly-mil-spec');
// The model grid a solid's faces snap to, in gun units.
local grid = 0.25;
{
  // The size class a platform gives the rail mounts of its guns cut to this rail, and a part made to clamp this rail
  // alone declares, so that part is refused on a rail cut to anything else.
  sizeClass: 'picatinny',
  pitch: dim(10.01, standard),
  slotWidth: dim(5.23, standard),
  slotDepth: dim(3.0, standard),
  topWidth: topWidth,
  // A clamp foot's sides snap to the grid, so the widest foot centred on the rail that keeps both sides on its top is
  // the half width rounded down to the grid; one grid step wider hangs over the rail's edge.
  clampFootHalfWidthU: std.floor(topWidth.mm / 2 / mmPerU / grid) * grid,
}
