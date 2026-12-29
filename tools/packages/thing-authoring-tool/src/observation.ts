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
  type Vec3,
} from '@skelly/construct/foundation/math.ts';
import {
  boundsOfPoints,
  clippedExtrudedPolygonPolyhedron,
  obbPolyhedron,
  polygonArea,
  worldBox,
} from '@skelly/construct/shapes/geometry.ts';
import type { Solid } from '@skelly/construct/shapes/solid.ts';
import type { DrawnGeometry } from '@skelly/thing-export/drawn.ts';

/** A face of a solid, by the way it faces and the way its top points, both in the part's frame. */
export interface GlassFace {
  readonly part?: string | undefined;
  readonly solid: string;
  readonly normal: Vec3;
  readonly up: Vec3;
}

interface Rectangle {
  readonly centre: Vec3;
  readonly normal: Vec3;
  readonly up: Vec3;
  readonly side: Vec3;
  /** Across and along the top, in part units. */
  readonly size: readonly [number, number];
}

const IDENTITY = { r: [1, 0, 0, 0, 1, 0, 0, 0, 1] as const, t: [0, 0, 0] as Vec3 };

/** The faces of a solid drawn as a convex shape, as cycles of corners, or none for a turned one. */
const facesOf = (solid: Solid): readonly (readonly Vec3[])[] | undefined => {
  const shape =
    solid.kind === 'box'
      ? obbPolyhedron(worldBox(IDENTITY, solid.box))
      : solid.kind === 'extruded-polygon'
        ? clippedExtrudedPolygonPolyhedron(solid)
        : undefined;
  return shape?.faces.map((face) => face.map((index) => shape.vertices[index]!));
};

const centroidOf = (points: readonly Vec3[]): Vec3 =>
  scale(
    points.reduce((sum, point) => add(sum, point), [0, 0, 0] as Vec3),
    1 / points.length,
  );

/** Each face with its outward normal, whichever way its corners wind. */
const planesOf = (faces: readonly (readonly Vec3[])[]) => {
  const inside = centroidOf(faces.flat());
  return faces.map((corners) => {
    const across = normalize(cross(sub(corners[1]!, corners[0]!), sub(corners[2]!, corners[0]!)));
    const normal = dot(across, sub(corners[0]!, inside)) < 0 ? scale(across, -1) : across;
    return { corners, normal };
  });
};

/**
 * Whether a point lies in the solid's drawn shape: within every face of a solid drawn as authored, and within its drawn
 * bounds where voxels or a turned profile draw it, which refuses in doubt.
 */
const holds = (solid: Solid, authored: boolean, bounds: () => readonly [Vec3, Vec3], point: Vec3): boolean => {
  const faces = authored ? facesOf(solid) : undefined;
  if (faces) {
    return planesOf(faces).every(({ corners, normal }) => dot(normal, sub(point, corners[0]!)) < -1e-9);
  }
  const [min, max] = bounds();
  return point.every((value, axis) => value > min[axis]! + 1e-9 && value < max[axis]! - 1e-9);
};

const rectangleOf = (solid: Solid, face: GlassFace, where: string): Rectangle => {
  const normal = normalize(face.normal);
  const up = normalize(face.up);
  if (Math.abs(dot(normal, up)) > 1e-6) {
    throw new Error(`${where}: face up is not across its normal`);
  }
  const found = planesOf(facesOf(solid) ?? []).find((plane) => dot(plane.normal, normal) > 1 - 1e-6);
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

/** Points across a face, its edges drawn in so that a neighbour's flush side does not count as cover. */
const samples = ({ centre, side, up, size }: Rectangle): Vec3[] => {
  const steps = [-0.49, -0.25, 0, 0.25, 0.49];
  return steps.flatMap((across) =>
    steps.map((along) => add(centre, add(scale(side, across * size[0]), scale(up, along * size[1])))),
  );
};

/** How finely, in metres, the way from a pane is walked, far under any drawn feature. */
const STEP = 0.002;

export interface OpticsContext {
  readonly item: string;
  readonly resolved: Resolved;
  readonly drawn: DrawnGeometry;
  readonly metresPerUnit: number;
  /** The finish of each slot of a part. */
  readonly finishOf: (part: string) => Readonly<Record<string, string>>;
}

/**
 * The rectangle of one end of an optical path in the model frame and metres, refused unless it is a glass face that
 * both copies draw as authored and whose whole area sees `toward`, the way out of it, past every solid of the item.
 */
export const glassRectangle = (
  { item, resolved, drawn, metresPerUnit, finishOf }: OpticsContext,
  face: GlassFace,
  end: string,
  first: string,
  toward: (at: Vec3, normal: Vec3) => (from: Vec3, metres: number) => Vec3 | undefined,
) => {
  const part = face.part ?? first;
  const where = `${item}: ${end}`;
  const def: PartDef | undefined = resolved.defs.get(part);
  const placed = resolved.placed.get(part);
  const solid = def?.solids.find(({ id }) => id === face.solid);
  if (!(def && placed && solid)) {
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
  const toModel = (point: Vec3): Vec3 => scale(applyPoint(placed, point), metresPerUnit);
  const at = toModel(rectangle.centre);
  const normal = normalize(applyDir(placed, rectangle.normal));
  const solids = [...resolved.defs].flatMap(([id, other]) => {
    const where = resolved.placed.get(id)!;
    const local = invert(where);
    return (other.displaySolids ?? other.solids).map((piece) => {
      const authored = drawn.authored(id, piece);
      return (point: Vec3): boolean =>
        holds(
          piece,
          authored,
          () => {
            const { min, max } = drawn.measure(id, piece);
            return [min, max];
          },
          applyPoint(local, scale(point, 1 / metresPerUnit)),
        );
    });
  });
  const way = toward(at, normal);
  for (const sample of samples(rectangle)) {
    const from = toModel(sample);
    for (let metres = STEP / 2; ; metres += STEP) {
      const point = way(from, metres);
      if (!point) {
        break;
      }
      if (solids.some((covers) => covers(point))) {
        throw new Error(`${where}: ${face.solid} is covered ${metres.toFixed(3)} m from its face`);
      }
    }
  }
  return {
    at,
    normal,
    up: normalize(applyDir(placed, rectangle.up)),
    size: [rectangle.size[0] * metresPerUnit, rectangle.size[1] * metresPerUnit] as [number, number],
  };
};
