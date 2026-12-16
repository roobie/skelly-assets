import assert from 'node:assert/strict';
import { test } from 'node:test';
import { evaluateJsonnet } from '../jsonnet/index.mjs';
import { meshForSolid } from '../packages/construct/src/shapes/mesh.ts';
import { compound } from '../packages/thing-authoring-tool/src/families/compound.ts';
import { fillVoxels } from '../packages/thing-export/src/voxelize.ts';

const grain = 0.03125;

// Undersides off the lattice's rows of centres, on one above the origin and one below it, and within the voxeliser's
// seam of one, where the kit must send the row the way the voxeliser does.
const undersides = [1.74, 1.734375, 1.734375 + 1e-4 * grain, 1.734375 - 1e-4 * grain, -0.015625, -0.2];

test("the vehicle kit's drawn underside is where the voxeliser draws a solid's lower face", () => {
  /** @type {{ y: number; drawn: number; pieces: string }[]} */
  const cases = JSON.parse(
    evaluateJsonnet(`
local k = import 'models/vehicles/kit.libsonnet';
[
  { y: y, drawn: k.drawnUnderside(y, ${grain}), pieces: std.manifestJson([k.box('block', 'paint', [0, y, 0], [0.2, y + 0.2, 0.2])]) }
  for y in ${JSON.stringify(undersides)}
]`),
  );
  for (const { y, drawn, pieces } of cases) {
    const solids = compound({ pieces });
    const fill = fillVoxels(
      solids.map((solid) => meshForSolid(solid, 0, 8)),
      grain,
    );
    const measure = fill.measures[0];
    assert.ok(measure, `the block from ${y} fills voxels`);
    assert.ok(
      Math.abs(measure.min[1] - drawn) < 1e-9,
      `from ${y}: the kit says ${drawn}, the voxeliser ${measure.min[1]}`,
    );
  }
});
