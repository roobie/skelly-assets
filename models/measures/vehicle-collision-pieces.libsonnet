// How a vehicle part's drawn voxels are cut into the convex collision pieces its model carries.
// `maxDepth` is how many times a cell set may be cut on a lattice plane before it becomes boxes of its own voxels;
// more depth fits shells closer and costs more pieces. `walkableSlopeDegrees` is the steepest upward face that is
// still floor: where boxes stand in for a continuous face steeper than it, the model marks them so a walker does not
// climb a windscreen as stairs. `slopeRadius` is how many voxel columns a top voxel's slope is read over, along each
// lattice direction: a slope a degree over the limit shows as one extra step in every few dozen columns, so 46 degrees
// needs 25 and a window narrower than the gap between those steps reads the exact 45 of plain stairs.
{
  maxDepth: 6,
  walkableSlopeDegrees: 45,
  slopeRadius: 26,
}
