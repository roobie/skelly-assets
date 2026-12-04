// @ts-check
// Shape probes over a built model, for ranking the catalogue rows a reviewer has not yet looked at: pieces that float
// apart from the rest, and shapes that miss their own mirror or quarter turn by a little. Neither is a rule a model
// must keep, since a set of dice lies apart and a teapot has its spout on one side, so they rank a review queue rather
// than fail a build; see ../docs/decisions/0018-review-probes.md.
//
// Both read the model as the cells of its own voxel lattice that its surface passes through, so a model is judged at
// the grain it is drawn at and a smooth part at the grain of the voxel parts beside it.
/** @import { AxisIndex, Vec3 } from './packages/construct/src/foundation/math.ts' */
/** @import { Gltf } from './glb.mjs' */
import { readFileSync } from 'node:fs';
import { sampledSurface } from '../site/clearance.mjs';
import { modelMeshes, pointAt } from './dress.mjs';
import { glbJson } from './glb.mjs';
import { AXES, perAxis } from './packages/construct/src/foundation/math.ts';

/**
 * A box of lattice cells, each holding 0 for empty or one plus the index of the slot drawn there in `slots`.
 * @typedef {object} CellGrid
 * @property {Vec3} low the lowest cell of the box
 * @property {Vec3} size the box's cells along each axis
 * @property {readonly string[]} slots
 * @property {Uint8Array} slot the box's cells, x then y then z
 */
/** @typedef {{ cell: Vec3; slot: number }} DrawnCell A lattice cell and the slot drawn there. */
/** @typedef {{ cells: number; missed: number }} Tally The cells a slot draws and how many find no cell at their image. */
/** @typedef {{ bySlot: Record<string, Tally>; missed: number }} Misses */
/**
 * A finding of the shape probes: `cells` is its size in cells and `of` the cells it is a share of.
 * @typedef {{ probe: 'floating'; pieces: number; cells: number; of: number; gap?: number }
 *   | { probe: 'mirror' | 'quarter'; slot: string; axis: AxisIndex; cells: number; of: number }} ShapeFinding
 */

// The grain a model drawn only of smooth parts is read at: the finest any catalogue row is voxelized at, so no gap a
// voxel model could show is lost.
export const SMOOTH_GRAIN = 0.002;

// The finest voxel grain the model's primitives name, or SMOOTH_GRAIN when none is voxelized.
/** @param {Gltf} gltf */
export function modelGrain(gltf) {
  const grains = gltf.meshes.flatMap(({ primitives }) =>
    primitives.flatMap(({ extras }) => {
      const grain = extras?.voxelGrain;
      return grain !== undefined && grain > 0 ? [grain] : [];
    }),
  );
  return grains.length > 0 ? Math.min(...grains) : SMOOTH_GRAIN;
}

// A box of lattice cells, each holding 0 for empty or one plus the index of the slot drawn there in `slots`. The box
// has a ring of empty cells round what is drawn, so a step to any neighbour of a drawn cell stays inside it.
/**
 * @param {readonly DrawnCell[]} drawn
 * @param {readonly string[]} slots
 * @returns {CellGrid}
 */
export function cellGrid(drawn, slots) {
  const low = perAxis((a) => drawn.reduce((least, { cell }) => Math.min(least, cell[a] - 1), Infinity));
  const high = perAxis((a) => drawn.reduce((most, { cell }) => Math.max(most, cell[a] + 1), -Infinity));
  /** @type {Vec3} */
  const size = drawn.length > 0 ? perAxis((a) => high[a] - low[a] + 1) : [0, 0, 0];
  const grid = { low, size, slots, slot: new Uint8Array(size[0] * size[1] * size[2]) };
  for (const { cell, slot } of drawn) grid.slot[indexOf(grid, cell)] = slot + 1;
  return grid;
}

// A cell's index in the grid's array, or -1 outside the box.
/**
 * @param {Pick<CellGrid, 'low' | 'size'>} box
 * @param {Vec3} cell
 */
const indexOf = ({ low, size }, [i, j, k]) => {
  const [x, y, z] = [i - low[0], j - low[1], k - low[2]];
  return x < 0 || y < 0 || z < 0 || x >= size[0] || y >= size[1] || z >= size[2] ? -1 : (x * size[1] + y) * size[2] + z;
};
/**
 * @param {Pick<CellGrid, 'low' | 'size'>} box
 * @param {number} index
 * @returns {Vec3}
 */
const cellAt = ({ low, size }, index) => [
  Math.floor(index / (size[1] * size[2])) + low[0],
  (Math.floor(index / size[2]) % size[1]) + low[1],
  (index % size[2]) + low[2],
];
// What the grid holds at an index, which is nothing outside the box.
/**
 * @param {CellGrid} grid
 * @param {number} index
 */
const slotAt = ({ slot }, index) => slot[index] ?? 0;
/** @param {CellGrid} grid */
const drawnCells = (grid) => {
  /** @type {number[]} */
  const found = [];
  for (const [index, slot] of grid.slot.entries()) if (slot > 0) found.push(index);
  return found;
};

// The most cells a model is read across along its longest side. A model larger than this at its own grain is read
// coarser, so a model's cost stays bounded at the price of missing one-cell defects on the largest models.
export const MOST_CELLS = 256;

// The grain a model is read at: its own, or coarser when MOST_CELLS of it would not span the model's longest side.
/**
 * @param {readonly { positions: ArrayLike<number> }[]} meshes
 * @param {number} grain
 */
export function readGrain(meshes, grain) {
  /** @type {[number, number, number]} */
  const low = [Infinity, Infinity, Infinity];
  /** @type {[number, number, number]} */
  const high = [-Infinity, -Infinity, -Infinity];
  for (const { positions } of meshes)
    for (let i = 0; i < positions.length; i += 3) {
      const point = pointAt(positions, i);
      for (const a of AXES) {
        low[a] = Math.min(low[a], point[a]);
        high[a] = Math.max(high[a], point[a]);
      }
    }
  return Math.max(grain, Math.max(...AXES.map((a) => high[a] - low[a])) / MOST_CELLS);
}

// The lattice cells the model's surface passes through, as a cell grid. The surface is sampled a cell apart, which puts
// a sample on every voxel face, and a sample steps a quarter cell inward along its normal before it is binned, so a
// voxel face, which lies on a cell boundary, counts for the cell it closes.
/** @param {Buffer} buffer */
export function surfaceCells(buffer) {
  const gltf = glbJson(buffer);
  const slots = [
    ...new Set(gltf.meshes.flatMap(({ primitives }) => primitives.map(({ extras }) => extras?.slot ?? ''))),
  ];
  const bySlot = slots.map((name) => modelMeshes(buffer, (_part, _piece, own) => (own ?? '') === name));
  const grain = readGrain(bySlot.flat(), modelGrain(gltf));
  // Samples run to millions on a large fine model, so each mesh's are binned and let go before the next is sampled.
  /** @type {Map<string, DrawnCell>} */
  const drawn = new Map();
  bySlot.forEach((meshes, slot) => {
    for (const mesh of meshes)
      for (const { point, normal } of sampledSurface(mesh, grain)) {
        const cell = perAxis((a) => Math.floor((point[a] - (normal[a] * grain) / 4) / grain));
        drawn.set(`${cell} ${slot}`, { cell, slot });
      }
  });
  return cellGrid([...drawn.values()], slots);
}

// The model's separate pieces: the groups of cells that touch across a face, edge or corner, largest first, each as
// { cells, gap }, where `gap` is how many empty cells part it from the nearest other piece, up to `reach` (Infinity
// past it). One piece means the model holds together.
/**
 * @param {CellGrid} grid
 * @param {number} [reach]
 */
export function pieces(grid, reach = 4) {
  const owner = new Int32Array(grid.slot.length).fill(-1);
  // The group a cell belongs to, or -1 when it belongs to none or is outside the box.
  /** @param {number} index */
  const ownerAt = (index) => owner[index] ?? -1;
  /** @type {number[][]} */
  const groups = [];
  for (const start of drawnCells(grid)) {
    if (ownerAt(start) >= 0) continue;
    const group = [start];
    owner[start] = groups.length;
    // The group grows as it is walked, so the walk reaches every cell that touches it.
    for (const member of group) {
      const [i, j, k] = cellAt(grid, member);
      for (let di = -1; di <= 1; di++)
        for (let dj = -1; dj <= 1; dj++)
          for (let dk = -1; dk <= 1; dk++) {
            const next = indexOf(grid, [i + di, j + dj, k + dk]);
            if (slotAt(grid, next) > 0 && ownerAt(next) < 0) {
              owner[next] = groups.length;
              group.push(next);
            }
          }
    }
    groups.push(group);
  }
  /**
   * @param {readonly number[]} group
   * @param {number} own
   */
  const gapOf = (group, own) => {
    let best = Infinity;
    for (const cell of group) {
      const [i, j, k] = cellAt(grid, cell);
      for (let di = -reach; di <= reach; di++)
        for (let dj = -reach; dj <= reach; dj++)
          for (let dk = -reach; dk <= reach; dk++) {
            const other = ownerAt(indexOf(grid, [i + di, j + dj, k + dk]));
            if (other >= 0 && other !== own)
              best = Math.min(best, Math.max(Math.abs(di), Math.abs(dj), Math.abs(dk)) - 1);
          }
      if (best === 0) break;
    }
    return best;
  };
  return groups
    .map((group, own) => ({ cells: group.length, gap: groups.length > 1 ? gapOf(group, own) : 0 }))
    .sort((a, b) => b.cells - a.cells);
}

// How the drawn cells miss their images under `image`, a map of a cell to the cell it should match: per slot, the
// cells it draws and how many find no cell of the same slot at their image.
/**
 * @param {CellGrid} grid
 * @param {(cell: Vec3) => Vec3} image
 * @returns {Misses}
 */
const missUnder = (grid, image) => {
  const tallies = grid.slots.map(/** @returns {[string, Tally]} */ (name) => [name, { cells: 0, missed: 0 }]);
  for (const index of drawnCells(grid)) {
    const named = tallies[slotAt(grid, index) - 1];
    if (named === undefined) throw new Error(`cell ${index} draws a slot the grid does not name`);
    const own = named[1];
    own.cells++;
    if (slotAt(grid, indexOf(grid, image(cellAt(grid, index)))) !== slotAt(grid, index)) own.missed++;
  }
  const bySlot = Object.fromEntries(tallies.filter(([, { cells }]) => cells > 0));
  return { bySlot, missed: Object.values(bySlot).reduce((sum, { missed }) => sum + missed, 0) };
};

// The planes tried square to `axis`, as twice their distance from the lattice origin in cells: they step by half a
// cell, so a plane can lie on a cell boundary or through cell centres, `drift` cells either side of the middle of what
// is drawn, because a part a cell off the axis moves the middle of the box.
/**
 * @param {CellGrid} grid
 * @param {AxisIndex} axis
 * @param {number} drift
 */
const planesAlong = (grid, axis, drift) => {
  const middle = 2 * grid.low[axis] + grid.size[axis] - 1;
  return Array.from({ length: 4 * drift + 1 }, (_, n) => middle - 2 * drift + n);
};

/** @type {Readonly<Record<AxisIndex, readonly [AxisIndex, AxisIndex]>>} */
const ACROSS = { 0: [1, 2], 1: [0, 2], 2: [0, 1] };

// How each slot misses its mirror across the plane square to `axis` that it misses least: the plane, in cells from the
// lattice origin, and per slot the cells it draws and how many find no cell of the same slot across it.
/**
 * @param {CellGrid} grid
 * @param {AxisIndex} axis
 * @param {number} [drift]
 * @returns {Misses & { plane: number }}
 */
export function mirrorMiss(grid, axis, drift = 2) {
  /** @type {(Misses & { plane: number }) | undefined} */
  let best;
  for (const twice of planesAlong(grid, axis, drift)) {
    // A plane `twice` half-cells from the origin takes cell i to cell twice - 1 - i.
    const found = missUnder(grid, (cell) => perAxis((a) => (a === axis ? twice - 1 - cell[a] : cell[a])));
    if (!best || found.missed < best.missed) best = { plane: twice / 2, ...found };
  }
  if (best === undefined) throw new Error('no mirror plane was tried');
  return best;
}

// How each slot misses itself turned a quarter about the line along `axis` that it misses least, as mirrorMiss gives
// it, with the line's place across the other two axes. A round or square shape, such as a can or a cross, keeps its
// quarter turn, so arms of unequal length or a ring sampled unevenly show here and not across a mirror.
/**
 * @param {CellGrid} grid
 * @param {AxisIndex} axis
 * @param {number} [drift]
 * @returns {Misses & { line: [number, number] }}
 */
export function quarterMiss(grid, axis, drift = 1) {
  const [u, v] = ACROSS[axis];
  /** @type {(Misses & { line: [number, number] }) | undefined} */
  let best;
  for (const twiceU of planesAlong(grid, u, drift))
    for (const twiceV of planesAlong(grid, v, drift)) {
      // A quarter turn takes cell centres to cell centres only about a line through cell corners or cell centres.
      if ((twiceU - twiceV) % 2 !== 0) continue;
      const [pu, pv] = [twiceU / 2, twiceV / 2];
      // About (pu, pv) the centre c + 1/2 turns as (du, dv) -> (-dv, du).
      const found = missUnder(grid, (cell) =>
        perAxis((a) => (a === u ? pu + pv - cell[v] - 1 : a === v ? pv - pu + cell[u] : cell[a])),
      );
      if (!best || found.missed < best.missed) best = { line: [twiceU / 2, twiceV / 2], ...found };
    }
  if (best === undefined) throw new Error('no quarter-turn line was tried');
  return best;
}

// The cells of one slot, as a grid of their own, so a part is judged about its own middle.
/**
 * @param {CellGrid} grid
 * @param {string} name
 */
export function slotGrid(grid, name) {
  const slot = grid.slots.indexOf(name);
  const drawn = drawnCells(grid)
    .filter((index) => slotAt(grid, index) === slot + 1)
    .map((index) => ({ cell: cellAt(grid, index), slot: 0 }));
  return cellGrid(drawn, [name]);
}

// What counts as a near miss: a share of a slot's cells above what sampling a true mirror image leaves unmatched and
// below what a shape that is not meant to be symmetric misses, and enough cells that one stray cell is not a finding.
export const NEAR_MISS = { least: 0.04, most: 0.3, cells: 4 };
// The model frame's level axes, x and z.
/** @type {readonly AxisIndex[]} */
const LEVEL_AXES = [0, 2];
// The fewest cells a piece apart from the rest needs to be a finding, so a stray sampled cell is not one.
export const FLOATING_CELLS = 4;

/**
 * What `slot` misses, which a slot that draws no cell has none of.
 * @param {Misses} misses
 * @param {string} slot
 */
const talliedFor = ({ bySlot }, slot) => {
  const tally = bySlot[slot];
  if (tally === undefined) throw new Error(`slot ${slot} draws no cell`);
  return tally;
};

// The findings of the shape probes on a cell grid, each { probe, ...what it found }, with `cells` the size of the
// finding in cells and `of` the cells it is a share of:
// - `floating`: pieces apart from the largest and much smaller than it, with the fewest empty cells between any of them and the rest when that is
//   within the reach `pieces` looks;
// - `mirror` and `quarter`: a slot that misses its own mirror across `axis`, or its quarter turn about it, by a little.
//   A mirror is tried only across the level axes, since a thing stands on its base and its top is rarely its base
//   turned over (see ../docs/decisions/0002-model-frame.md for which axis is up).
/**
 * @param {CellGrid} grid
 * @returns {ShapeFinding[]}
 */
export function shapeFindings(grid) {
  /** @type {ShapeFinding[]} */
  const findings = [];
  // A piece as large as half the largest is one of a pair or a set, such as a pair of gloves or a set of dice.
  const [largest, ...rest] = pieces(grid);
  const apart =
    largest === undefined ? [] : rest.filter(({ cells }) => cells >= FLOATING_CELLS && cells < largest.cells / 2);
  if (apart.length > 0) {
    const gap = Math.min(...apart.map(({ gap: own }) => own));
    findings.push({
      probe: 'floating',
      pieces: apart.length,
      cells: apart.reduce((sum, { cells }) => sum + cells, 0),
      of: drawnCells(grid).length,
      ...(gap < Infinity ? { gap } : {}),
    });
  }
  /** @param {Tally} tally */
  const near = ({ cells, missed }) =>
    missed >= NEAR_MISS.cells && missed > NEAR_MISS.least * cells && missed <= NEAR_MISS.most * cells;
  for (const name of grid.slots) {
    const slot = slotGrid(grid, name);
    for (const axis of LEVEL_AXES) {
      const mirror = talliedFor(mirrorMiss(slot, axis), name);
      if (near(mirror)) findings.push({ probe: 'mirror', slot: name, axis, cells: mirror.missed, of: mirror.cells });
    }
    for (const axis of AXES) {
      // Only a slot as wide as it is deep across `axis` can keep its quarter turn.
      const [u, v] = ACROSS[axis];
      if (Math.abs(slot.size[u] - slot.size[v]) > 2) continue;
      const quarter = talliedFor(quarterMiss(slot, axis), name);
      if (near(quarter))
        findings.push({ probe: 'quarter', slot: name, axis, cells: quarter.missed, of: quarter.cells });
    }
  }
  return findings;
}

// The findings of the shape probes on the model file at `path`.
/** @param {string} path */
export const modelFindings = (path) => shapeFindings(surfaceCells(readFileSync(path)));
