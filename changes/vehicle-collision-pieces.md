---
type: added
---
Every vehicle part's model now carries `collisionPieces`: convex pieces (vertices and outward faces) cut from the voxels and smooth solids the file draws, beside its existing collision boxes. A piece never covers an opening reachable from outside, such as the gap under a raised chassis, and stands off its solid by at most one voxel grain. Where a part's pieces hit the depth cap they fall back to boxes of its own voxels, marked `steep` where they stand in for a face steeper than the walkable slope. Depth and slope are content in `models/measures/vehicle-collision-pieces.libsonnet`.
