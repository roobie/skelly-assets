// How a vehicle part's drawn voxels are cut into the convex collision pieces its model carries.
// `maxDepth` is how many times a cell set may be cut on a lattice plane before it becomes boxes of its own voxels;
// more depth fits shells closer and costs more pieces. `walkableSlopeDegrees` is the steepest upward face that is
// still floor: where boxes stand in for a continuous face steeper than it, the model marks them so a walker does not
// climb a windscreen as stairs.
{
  maxDepth: 6,
  walkableSlopeDegrees: 45,
}
