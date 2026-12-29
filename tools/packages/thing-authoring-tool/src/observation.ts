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
  obbPolyhedron,
  penetrationConvex,
  polygonArea,
  worldBox,
} from '@skelly/construct/shapes/geometry.ts';
import { revolvedLocalPolyhedron } from '@skelly/construct/shapes/revolve.ts';
import type { ConvexPolyhedron } from '@skelly/construct/shapes/shapeTypes.ts';
import type { Solid } from '@skelly/construct/shapes/solid.ts';
import type { DrawnGeometry } from '@skelly/thing-export/drawn.ts';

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

/** The convex shape a solid is drawn as in its part's frame; a turned one's hull, which refuses in doubt. */
const shapeOf = (solid: Solid): ConvexPolyhedron | undefined => {
  if (solid.kind === 'box') {
    return obbPolyhedron(worldBox(IDENTITY, solid.box));
  }
  return solid.kind === 'revolved' ? revolvedLocalPolyhedron(solid) : clippedExtrudedPolygonPolyhedron(solid);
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
  /** The finish of each slot of a part. */
  readonly finishOf: (part: string) => Readonly<Record<string, string>>;
}

/**
 * The first thing of a part that stands in `sight`, given in the part's frame, in either copy of the file: a solid as
 * authored, which the smooth copy draws, or a voxel of a voxelized part.
 */
const coverIn = (
  { drawn, metresPerUnit }: OpticsContext,
  part: string,
  def: PartDef,
  sight: ConvexPolyhedron,
): string | undefined => {
  const contact = CONTACT / metresPerUnit;
  const [low, high] = boundsOfPoints(sight.vertices);
  const stands = (shape: ConvexPolyhedron): boolean => penetrationConvex(sight, shape) > contact;
  const boxStands = (min: Vec3, max: Vec3): boolean =>
    min.every((value, axis) => value < high[axis]! && max[axis]! > low[axis]!) &&
    stands(
      obbPolyhedron(
        worldBox(IDENTITY, {
          center: scale(add(min, max), 0.5),
          half: scale(sub(max, min), 0.5),
        }),
      ),
    );
  const solids = def.displaySolids ?? def.solids;
  const authored = solids.find((solid) => {
    const shape = solid.display?.voxelOnly ? undefined : shapeOf(solid);
    return shape !== undefined && stands(shape);
  });
  if (authored) {
    return `${part}/${authored.id}`;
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
