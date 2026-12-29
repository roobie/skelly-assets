// An item's optical paths: each end is a face of a named solid, so the rectangle a consumer aims at and the glass the
// player sees come from the same geometry.

import type { PartDef, Resolved } from '@skelly/construct/assembly/schema.ts';
import {
  add,
  applyDir,
  applyPoint,
  cross,
  dot,
  invert,
  normalize,
  scale,
  sub,
  type Transform,
  type Vec3,
} from '@skelly/construct/foundation/math.ts';
import {
  boundsOfPoints,
  clippedExtrudedPolygonPolyhedron,
  localSolidBounds,
  obbPolyhedron,
  penetrationConvex,
  polygonArea,
  worldBox,
} from '@skelly/construct/shapes/geometry.ts';
import type { ConvexPolyhedron } from '@skelly/construct/shapes/shapeTypes.ts';
import type { Solid } from '@skelly/construct/shapes/solid.ts';
import type { DrawnGeometry } from '@skelly/thing-export/drawn.ts';
import { SMOOTH } from '@skelly/thing-export/glb.ts';

/** A face of a solid, by the way it faces and the way its top points, both in the part's frame. */
export interface GlassFace {
  readonly part?: string | undefined;
  readonly solid: string;
  readonly normal: Vec3;
  readonly up: Vec3;
}

/** What one end of a path must see clear: the eye behind an eyepiece, or the way out of an aperture. */
export type Sight = { readonly eyeReliefMetres: number } | { readonly along: Vec3; readonly metres: number };

interface Rectangle {
  readonly centre: Vec3;
  readonly normal: Vec3;
  readonly up: Vec3;
  readonly side: Vec3;
  /** Across and along the top, in part units. */
  readonly size: readonly [number, number];
}

const IDENTITY: Transform = { r: [1, 0, 0, 0, 1, 0, 0, 0, 1], t: [0, 0, 0] };

/** How deep, in metres, a solid may stand in a sight before it covers it; a touching face is this side of it. */
const CONTACT = 1e-7;

const boxShape = (min: Vec3, max: Vec3): ConvexPolyhedron =>
  obbPolyhedron(worldBox(IDENTITY, { center: scale(add(min, max), 0.5), half: scale(sub(max, min), 0.5) }));

/**
 * A convex shape in its part's frame that holds all a solid is drawn as. A turned solid's collision hull lies inside
 * its drawn facets, so its bounds stand for it, which refuses in doubt.
 */
const shapeOf = (solid: Solid): ConvexPolyhedron | undefined => {
  if (solid.kind === 'box') {
    return obbPolyhedron(worldBox(IDENTITY, solid.box));
  }
  return solid.kind === 'revolved' ? boxShape(...localSolidBounds(solid)) : clippedExtrudedPolygonPolyhedron(solid);
};

/**
 * Where the voxel file draws a solid beyond its authored shape, as bounds reached `depth` along a normal: a smooth
 * part's boxes on the port it mounts by, and a smooth piece on its seat (see thing-export's `glb.ts`, `seatedDef` and
 * `reachedThrough`). Every port is taken as the mounting one, which refuses in doubt.
 */
const reachedBy = (def: PartDef, solid: Solid, depth: number): ConvexPolyhedron[] => {
  const [min, max] = localSolidBounds(solid);
  const seat = solid.display?.smooth?.seat;
  const mounts =
    def.tags?.includes(SMOOTH) && solid.kind === 'box'
      ? def.ports.filter(({ pos, normal }) =>
          normal.some(
            (along, axis) => Math.abs(along) === 1 && Math.abs((along > 0 ? max : min)[axis]! - pos[axis]!) <= 1e-9,
          ),
        )
      : [];
  return [...mounts.map(({ normal }) => normal), ...(seat ? [seat] : [])].map((normal) =>
    boxShape(
      add(min, scale(normal.map((along) => Math.min(along, 0)) as unknown as Vec3, depth)),
      add(max, scale(normal.map((along) => Math.max(along, 0)) as unknown as Vec3, depth)),
    ),
  );
};

const centroidOf = (points: readonly Vec3[]): Vec3 =>
  scale(
    points.reduce((sum, point) => add(sum, point), [0, 0, 0] as Vec3),
    1 / points.length,
  );

/** The flat faces of a box or prism, each with its corners and outward normal, whichever way they wind. */
const planesOf = (solid: Solid) => {
  const shape = solid.kind === 'revolved' ? undefined : shapeOf(solid);
  if (!shape) {
    return [];
  }
  const inside = centroidOf(shape.vertices);
  return shape.faces.map((face) => {
    const corners = face.map((index) => shape.vertices[index]!);
    const across = normalize(cross(sub(corners[1]!, corners[0]!), sub(corners[2]!, corners[0]!)));
    const normal = dot(across, sub(corners[0]!, inside)) < 0 ? scale(across, -1) : across;
    return { corners, normal };
  });
};

const rectangleOf = (solid: Solid, face: GlassFace, where: string): Rectangle => {
  const normal = normalize(face.normal);
  const up = normalize(face.up);
  if (Math.abs(dot(normal, up)) > 1e-6) {
    throw new Error(`${where}: face up is not across its normal`);
  }
  const found = planesOf(solid).find((plane) => dot(plane.normal, normal) > 1 - 1e-6);
  if (!found) {
    throw new Error(`${where}: solid ${solid.id} has no flat face toward ${face.normal.join(' ')}`);
  }
  const side = cross(up, normal);
  const [min, max] = boundsOfPoints(
    found.corners.map((corner): Vec3 => [dot(corner, side), dot(corner, up), dot(corner, normal)]),
  );
  const size = [max[0] - min[0], max[1] - min[1]] as const;
  if (Math.abs(polygonArea(found.corners) - size[0] * size[1]) > 1e-6 * size[0] * size[1]) {
    throw new Error(`${where}: the face of ${solid.id} is not a rectangle with its top that way`);
  }
  const centre = add(add(scale(side, (min[0] + max[0]) / 2), scale(up, (min[1] + max[1]) / 2)), scale(normal, max[2]));
  return { centre, normal, up, side, size };
};

const cornersOf = ({ centre, side, up, size }: Rectangle): Vec3[] =>
  (
    [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ] as const
  ).map(([across, along]) => add(centre, add(scale(side, (across * size[0]) / 2), scale(up, (along * size[1]) / 2))));

/** The pyramid from a rectangle's corners to a point. */
const pyramid = (base: readonly Vec3[], apex: Vec3): ConvexPolyhedron => ({
  vertices: [...base, apex],
  faces: [
    [0, 1, 2, 3],
    [0, 1, 4],
    [1, 2, 4],
    [2, 3, 4],
    [3, 0, 4],
  ],
});

/** What a rectangle sweeps through moving by `offset`. */
const swept = (base: readonly Vec3[], offset: Vec3): ConvexPolyhedron => ({
  vertices: [...base, ...base.map((corner) => add(corner, offset))],
  faces: [
    [0, 1, 2, 3],
    [4, 5, 6, 7],
    [0, 1, 5, 4],
    [1, 2, 6, 5],
    [2, 3, 7, 6],
    [3, 0, 4, 7],
  ],
});

export interface OpticsContext {
  readonly item: string;
  readonly resolved: Resolved;
  readonly drawn: DrawnGeometry;
  readonly metresPerUnit: number;
  /** The voxel file's class grain in metres, none for an export without one. */
  readonly voxelGrain: number | undefined;
  /** The finish of each slot of a part. */
  readonly finishOf: (part: string) => Readonly<Record<string, string>>;
}

/**
 * The first thing of a part that stands in `sight`, given in the part's frame, in either copy of the file: a solid as
 * authored, which the smooth copy draws, as the voxel file reaches it into a mount, or a voxel of a voxelized part.
 */
const coverIn = (
  { drawn, metresPerUnit, voxelGrain }: OpticsContext,
  part: string,
  def: PartDef,
  sight: ConvexPolyhedron,
): string | undefined => {
  const contact = CONTACT / metresPerUnit;
  const [low, high] = boundsOfPoints(sight.vertices);
  const stands = (shape: ConvexPolyhedron): boolean => penetrationConvex(sight, shape) > contact;
  const boxStands = (min: Vec3, max: Vec3): boolean =>
    min.every((value, axis) => value < high[axis]! && max[axis]! > low[axis]!) && stands(boxShape(min, max));
  const solids = def.displaySolids ?? def.solids;
  const authored = solids.find((solid) => {
    const shape = solid.display?.voxelOnly ? undefined : shapeOf(solid);
    return shape !== undefined && stands(shape);
  });
  if (authored) {
    return `${part}/${authored.id}`;
  }
  if (voxelGrain !== undefined) {
    const reached = solids.find((solid) => reachedBy(def, solid, voxelGrain / metresPerUnit).some(stands));
    if (reached) {
      return `${part}/${reached.id}, which the voxel file reaches a grain into what it stands on`;
    }
  }
  const voxelized = solids.filter((solid) => !drawn.authored(part, solid));
  if (voxelized.length === 0) {
    return undefined;
  }
  const fill = drawn.voxels(part);
  if (fill) {
    const inUnits = (voxel: readonly number[], far: number): Vec3 =>
      voxel.map((index, axis) => ((index + far) * fill.grain + fill.origin[axis]!) / metresPerUnit) as unknown as Vec3;
    const covered = fill.cells.keys().some((key) => {
      const voxel = fill.cells.voxelOf(key);
      return boxStands(inUnits(voxel, 0), inUnits(voxel, 1));
    });
    return covered ? `the voxels of ${part}` : undefined;
  }
  // A part that merges solids has no fill of its own here, so each solid's drawn bounds stand for its voxels.
  const merged = voxelized.find((solid) => {
    const { min, max } = drawn.measure(part, solid);
    return boxStands(min, max);
  });
  return merged && `the voxels of ${part}/${merged.id}`;
};

/**
 * The rectangle of one end of an optical path in the model frame and metres, refused unless it is a glass face that
 * both copies draw as authored and no part of the item stands in what its whole area sees.
 */
export const glassRectangle = (context: OpticsContext, face: GlassFace, end: string, first: string, sight: Sight) => {
  const { item, resolved, drawn, metresPerUnit, finishOf } = context;
  const part = face.part ?? first;
  const where = `${item}: ${end}`;
  const def = resolved.defs.get(part);
  const placed = resolved.placed.get(part);
  const solid = (def?.displaySolids ?? def?.solids)?.find(({ id }) => id === face.solid);
  if (!(placed && solid)) {
    throw new Error(`${where}: missing glass ${part}/${face.solid}`);
  }
  if (!(solid.slot && finishOf(part)[solid.slot]?.startsWith('glass'))) {
    throw new Error(`${where}: ${face.solid} is not finished in glass`);
  }
  if (!drawn.authored(part, solid)) {
    throw new Error(
      `${where}: part ${part} is voxelized, so its faces are not where they are authored; draw it smooth`,
    );
  }
  const rectangle = rectangleOf(solid, face, where);
  const at = applyPoint(placed, rectangle.centre);
  const normal = normalize(applyDir(placed, rectangle.normal));
  const corners = cornersOf(rectangle).map((corner) => applyPoint(placed, corner));
  const seen =
    'eyeReliefMetres' in sight
      ? pyramid(corners, add(at, scale(normal, sight.eyeReliefMetres / metresPerUnit)))
      : swept(corners, scale(sight.along, sight.metres / metresPerUnit));
  for (const [id, other] of resolved.defs) {
    const toPart = invert(resolved.placed.get(id)!);
    const local = { ...seen, vertices: seen.vertices.map((point) => applyPoint(toPart, point)) };
    const cover = coverIn(context, id, other, local);
    if (cover) {
      throw new Error(`${where}: ${face.solid} is covered by ${cover}`);
    }
  }
  return {
    at: scale(at, metresPerUnit),
    normal,
    up: normalize(applyDir(placed, rectangle.up)),
    size: [rectangle.size[0] * metresPerUnit, rectangle.size[1] * metresPerUnit] as [number, number],
  };
};
