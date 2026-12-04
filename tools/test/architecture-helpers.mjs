// @ts-check
/** @import { AxisIndex, Vec3 } from '../packages/construct/src/foundation/math.ts' */
/** @import { Vec2 } from '../packages/construct/src/shapes/solid.ts' */
/** @import { Quat } from '../packages/mobgen/src/core/math.ts' */
/** @import { AnalyticPiece } from '../packages/thing-core/src/motion.ts' */
/** @import { RecipeRow } from '../packages/thing-export/src/recipe.ts' */
/** @import { Authored } from './pieces.mjs' */
import assert from 'node:assert/strict';
import { glbItem, glbJson } from '../glb.mjs';
import { AXES, extrusionPoint, perAxis } from '../packages/construct/src/foundation/math.ts';
import { itemAt } from './itemAt.mjs';

/** @typedef {Extract<Authored, { kind: 'box' | 'prism' }>} ArchitecturePiece The pieces architecture is drawn from. */
/** @typedef {Extract<AnalyticPiece, { kind: 'prism' }>} Prism */
/** @typedef {{ readonly at: Vec3; readonly turn: Quat }} Site A site's place and turn. */
/** @typedef {Site & { readonly site: string; readonly model: string }} ComposedModel A model of an example, where its site puts it. */
/** @typedef {{ category: string; keywords: string[]; tags: Record<string, string[]> }} Taxonomy A model's shelf and facet tags as its recipe row authors them. */
/** @typedef {{ halfWidth: number; height: number }} DoorSpec */
/** @typedef {{ halfWidth: number; bottom: number; top: number }} WindowSpec */
/** @typedef {{ bay: number; timber: number; storey: number; floor: number; grain: number; verge: number; roofHalfSpan: number; roofRise: number; roofThickness: number; door: DoorSpec; window: WindowSpec }} TimberSpec The timber kit's spec, as models/architecture/timber.spec.libsonnet resolves. */
/** @typedef {Omit<RecipeRow, 'taxonomy'> & { taxonomy: Taxonomy }} RecipeEntry A row of a recipe file as its Jsonnet resolves it. */

/**
 * A piece of an architecture kit, which draws boxes and prisms and no turned piece.
 * @param {Authored} piece
 * @returns {ArchitecturePiece}
 */
export const architectural = (piece) => {
  if (piece.kind === 'turned') throw new Error(`piece ${piece.id} is turned, which the architecture kits do not draw`);
  return piece;
};

/** @type {Readonly<Record<Prism['axis'], AxisIndex>>} */
const AXIS_INDEX = { x: 0, y: 1, z: 2 };

/**
 * @param {number} actual
 * @param {number} expected
 * @param {string} message
 */
export const close = (actual, expected, message) =>
  assert.ok(Math.abs(actual - expected) < 1e-6, `${message}: ${actual} != ${expected}`);

/**
 * The corners the pieces fill together, lowest then highest.
 * @param {readonly ArchitecturePiece[]} pieces
 * @returns {[Vec3, Vec3]}
 */
export const bounds = (pieces) => {
  /** @type {Vec3[]} */
  const points = pieces.flatMap((p) =>
    p.kind === 'box'
      ? [p.min, p.max]
      : p.profile.flatMap(([u, v]) => [p.start, p.end].map((along) => extrusionPoint(p.axis, [u, v], along))),
  );
  /** @param {(...values: number[]) => number} extreme */
  const corner = (extreme) => perAxis((axis) => extreme(...points.map((p) => p[axis])));
  return [corner(Math.min), corner(Math.max)];
};

/**
 * Whether `point` lies inside the piece.
 * @param {ArchitecturePiece} p
 * @param {Vec3} point
 */
export const contains = (p, point) => {
  if (p.kind === 'box') return AXES.every((axis) => point[axis] >= p.min[axis] && point[axis] <= p.max[axis]);
  const axis = AXIS_INDEX[p.axis];
  if (point[axis] < p.start || point[axis] > p.end) return false;
  const [u, v] = p.axis === 'x' ? [point[1], point[2]] : p.axis === 'y' ? [point[2], point[0]] : [point[0], point[1]];
  return p.profile.every(([x, y], i, poly) => {
    const [nx, ny] = itemAt(poly, (i + 1) % poly.length);
    return (nx - x) * (v - y) - (ny - y) * (u - x) >= -1e-9;
  });
};

// Architecture examples use quarter turns; preserve exact grid coordinates when transforming their endpoints.
/**
 * `point` of a model, as its site places it.
 * @param {Site} site
 * @param {Vec3} point
 * @returns {Vec3}
 */
export const placed = (site, point) => {
  const angle = 2 * Math.atan2(site.turn[1], site.turn[3]);
  const c = Math.round(Math.cos(angle)),
    s = Math.round(Math.sin(angle));
  /** @type {Vec3} */
  const turned = [c * point[0] + s * point[2], point[1], -s * point[0] + c * point[2]];
  return perAxis((axis) => turned[axis] + site.at[axis]);
};

/**
 * @param {Vec2} from
 * @param {Vec2} to
 * @param {Vec2} point
 */
const cross = ([x, y], [nx, ny], [u, v]) => (nx - x) * (v - y) - (ny - y) * (u - x);

/**
 * The area the two convex polygons share.
 * @param {readonly Vec2[]} subject
 * @param {readonly Vec2[]} mask
 */
export const intersectionArea = (subject, mask) => {
  const intersection = mask.reduce(
    /** @param {readonly Vec2[]} poly */
    (poly, a, i) => {
      const b = itemAt(mask, (i + 1) % mask.length);
      return poly.flatMap((p, j) => {
        const q = itemAt(poly, (j + 1) % poly.length);
        const dp = cross(a, b, p),
          dq = cross(a, b, q);
        const insideP = dp >= 0,
          insideQ = dq >= 0;
        /** @type {Vec2[]} */
        const kept = insideP ? [p] : [];
        if (insideP !== insideQ)
          kept.push([p[0] + ((q[0] - p[0]) * dp) / (dp - dq), p[1] + ((q[1] - p[1]) * dp) / (dp - dq)]);
        return kept;
      });
    },
    subject,
  );
  return (
    Math.abs(
      intersection.reduce((sum, p, i, poly) => {
        const q = itemAt(poly, (i + 1) % poly.length);
        return sum + p[0] * q[1] - p[1] * q[0];
      }, 0),
    ) / 2
  );
};

// All stone pieces are boxes or z prisms. Find same-facing, positive-area coplanar surface overlaps, not
// intentional interior volume overlap. Opposite-facing contact planes at a fitted seam are fine.
/**
 * @param {ArchitecturePiece} first
 * @param {ArchitecturePiece} second
 */
export const coplanarOverlap = (first, second) => {
  /**
   * @param {ArchitecturePiece} p
   * @returns {{ start: number; end: number; profile: readonly Vec2[] }}
   */
  const prism = (p) =>
    p.kind === 'box'
      ? {
          start: p.min[2],
          end: p.max[2],
          profile: [
            [p.min[0], p.min[1]],
            [p.max[0], p.min[1]],
            [p.max[0], p.max[1]],
            [p.min[0], p.max[1]],
          ],
        }
      : p;
  const a = prism(first);
  const b = prism(second);
  const tolerance = 1e-8;
  if (
    (Math.abs(a.start - b.start) < tolerance || Math.abs(a.end - b.end) < tolerance) &&
    intersectionArea(a.profile, b.profile) > tolerance
  )
    return true;
  const height = Math.min(a.end, b.end) - Math.max(a.start, b.start);
  if (height <= tolerance) return false;
  return a.profile.some((p, i, poly) => {
    const q = itemAt(poly, (i + 1) % poly.length);
    const length = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const dx = (q[0] - p[0]) / length,
      dy = (q[1] - p[1]) / length;
    return b.profile.some((r, j, other) => {
      const t = itemAt(other, (j + 1) % other.length);
      if (dx * (t[0] - r[0]) + dy * (t[1] - r[1]) <= 0) return false;
      if (Math.abs(cross(p, q, r) / length) > tolerance || Math.abs(cross(p, q, t) / length) > tolerance) return false;
      const u = (r[0] - p[0]) * dx + (r[1] - p[1]) * dy;
      const v = (t[0] - p[0]) * dx + (t[1] - p[1]) * dy;
      return (Math.min(length, Math.max(u, v)) - Math.max(0, Math.min(u, v))) * height > tolerance;
    });
  });
};

/**
 * The corners a GLB's accessors fill together, lowest then highest, once its nodes are known to leave them in place.
 * @param {Uint8Array} bytes
 * @returns {[Vec3, Vec3]}
 */
export const glbBounds = (bytes) => {
  const gltf = glbJson(Buffer.from(bytes));
  for (const node of gltf.nodes) {
    assert.ok(!node.matrix);
    if (node.translation) assert.ok(node.translation.every((v) => Math.abs(v) < 1e-9));
    if (node.rotation) assert.deepEqual(node.rotation, [0, 0, 0, 1]);
  }
  const positions = gltf.meshes.flatMap(({ primitives }) =>
    primitives.map(({ attributes }) => glbItem(gltf.accessors, attributes.POSITION, 'accessor')),
  );
  /** @param {'min' | 'max'} side */
  const corner = (side) => {
    const extreme = side === 'min' ? Math.min : Math.max;
    return perAxis((axis) =>
      extreme(
        ...positions.map((p) => {
          const at = p[side];
          assert.ok(at !== undefined, `an accessor lists its ${side}`);
          return at[axis];
        }),
      ),
    );
  };
  return [corner('min'), corner('max')];
};
