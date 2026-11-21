import type { Resolved } from '@skelly/construct/assembly/schema.ts';
import { applyPoint, IDENTITY, type Vec3 } from '@skelly/construct/foundation/math.ts';
import {
  boundsOfPoints,
  obbPolyhedron,
  penetrationWorld,
  type WorldSolid,
  worldBox,
  worldSolid,
} from '@skelly/construct/shapes/geometry.ts';

const worldVertices = (shape: WorldSolid): readonly Vec3[] =>
  'vertices' in shape ? shape.vertices : obbPolyhedron(shape).vertices;

/** A placed part's solids in the world, each with its bounds and its `part.solid` id. */
export const worldSolidsOf = (resolved: Resolved, partId: string) => {
  const placed = resolved.placed.get(partId)!;
  return resolved.defs.get(partId)!.solids.map((solid) => {
    const shape = worldSolid(placed, solid);
    return { id: `${partId}.${solid.id}`, shape, bounds: boundsOfPoints(worldVertices(shape)) };
  });
};

/** Where a placed sight's line starts. */
export const sightOrigin = (resolved: Resolved, partId: string): Vec3 => {
  const axis = resolved.defs.get(partId)!.axes.find(({ kind }) => kind === 'sight')!;
  return applyPoint(resolved.placed.get(partId)!, axis.origin);
};

/**
 * The solids that rise into the sight line between two points. Probe cubes ride just above the line: a part that
 * touches the line from below is the post or notch doing its job; one that rises into the probes blocks the view.
 */
export const sightLineBlockers = (resolved: Resolved, rear: Vec3, front: Vec3): string[] => {
  const lift = 0.1;
  const half = 0.05;
  const solids = [...resolved.defs.keys()].flatMap((partId) => worldSolidsOf(resolved, partId));
  const steps = Math.ceil((front[0] - rear[0]) / half);
  const blockers = new Set<string>();
  for (let step = 0; step <= steps; step++) {
    const t = step / steps;
    const center: Vec3 = [
      rear[0] + (front[0] - rear[0]) * t,
      rear[1] + (front[1] - rear[1]) * t + lift,
      rear[2] + (front[2] - rear[2]) * t,
    ];
    const probe = worldBox(IDENTITY, { center, half: [half, half, half] });
    for (const { id, shape, bounds } of solids) {
      const near = [0, 1, 2].every(
        (axis) => bounds[0][axis]! <= center[axis]! + half && bounds[1][axis]! >= center[axis]! - half,
      );
      if (near && penetrationWorld(probe, shape) > 1e-9) {
        blockers.add(id);
      }
    }
  }
  return [...blockers];
};
