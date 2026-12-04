// @ts-check
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { COINCIDENT, coveredSurface, PITCH, restClearance } from '../../site/clearance.mjs';
import { hides } from '../../site/hiding.mjs';
import { applyPoint, boundBox, dot, length, mulMV, normalize, scale, sub, transpose } from '../../site/kinematics.mjs';
import { lookup } from '../../site/lookup.mjs';
import { perAxis } from '../../site/modelFrame.mjs';
import { compilePose, soleLift } from '../../site/poseFile.mjs';
/** @import { Mesh, RestPiece } from '../../site/clearance.mjs' */
/** @import { Vec3 } from '../packages/construct/src/foundation/math.ts' */
import { pointAt } from '../dress.mjs';
import { mapValues } from '../wieldBake.mjs';
import { CLOTHES, dollTree, shellsOf, WEAR, WORN } from './doll-tree.mjs';
import { CLEAN, counted } from './findings.mjs';
import { itemAt } from './itemAt.mjs';

const { rig, sitesIn, restIn } = dollTree({ wears: WORN });
const rest = restIn(WEAR);
const bones = Object.fromEntries(rig.bones.map((bone) => [bone.id, bone]));
/**
 * The points of a mesh, each of its three coordinates a vertex.
 * @param {Mesh} mesh
 * @returns {Vec3[]}
 */
const pointsOf = ({ positions }) => Array.from({ length: positions.length / 3 }, (_, i) => pointAt(positions, i * 3));

test('a jacket of boxes standing off the torso and arms is clean at rest', () => {
  // Each box is its part's bounds grown by a centimetre: convex, so it encloses its part whatever the part's shape.
  // It is squared on the part as it hangs, so a sleeve's box stands as far off a swung arm's hand as a straight one's.
  const EASE = 0.01;
  /**
   * @param {Mesh} mesh
   * @param {string} bone
   */
  const boxAround = (mesh, bone) => {
    const { rest: turned } = boundBox(lookup(bones, bone, 'rig bone').bind);
    const back = { r: transpose(turned.r), t: mulMV(transpose(turned.r), scale(turned.t, -1)) };
    const points = pointsOf(mesh).map((point) => applyPoint(back, point));
    const min = perAxis((a) => Math.min(...points.map((p) => p[a])) - EASE);
    const max = perAxis((a) => Math.max(...points.map((p) => p[a])) + EASE);
    const corners = [0, 1, 2, 3, 4, 5, 6, 7].map((k) =>
      applyPoint(
        turned,
        perAxis((a) => ((k >> a) & 1 ? max : min)[a]),
      ),
    );
    const indices = [
      0, 2, 1, 1, 2, 3, 4, 5, 6, 5, 7, 6, 0, 1, 4, 1, 5, 4, 2, 6, 3, 3, 6, 7, 0, 4, 2, 2, 4, 6, 1, 3, 5, 3, 7, 5,
    ];
    return { positions: corners.flat(), indices };
  };
  const pieces = rest.body
    .filter(({ bone }) => /^(spine|clavicle|upperArm|forearm)/.test(bone))
    .map(({ bone, mesh }) => ({ piece: `box ${bone}`, bone, mesh: boxAround(mesh, bone) }));
  const jacket = { body: rest.body, pieces };
  const surface = coveredSurface(rig, jacket);
  assert.ok(
    surface.some(({ samples }) => samples.some(({ cover }) => cover >= 0)),
    'the boxes cover the body',
  );
  assert.deepEqual(counted(restClearance(rig, jacket, surface)), CLEAN);
});

test('upper sleeves narrowed inside their arms let the upper arms poke through', () => {
  // Each upper sleeve shrunk about its bone's axis until its widest reach is half the arm's, which puts it inside the
  // arm's narrowest side however much ease the jacket gives: too tight for the arm it is drawn on.
  /** @param {{ head: Vec3; tail: Vec3 }} bone */
  const radial = ({ head, tail }) => {
    const axis = normalize(sub(tail, head));
    /** @param {Vec3} p */
    return (p) => {
      const offset = sub(p, head);
      return sub(offset, scale(axis, dot(offset, axis)));
    };
  };
  /**
   * @param {Mesh} mesh
   * @param {{ head: Vec3; tail: Vec3 }} bone
   */
  const girth = (mesh, bone) => Math.max(...pointsOf(mesh).map((p) => length(radial(bone)(p))));
  /** @param {RestPiece} piece */
  const narrowed = ({ mesh, bone: id }) => {
    const bone = lookup(bones, id, 'rig bone'),
      across = radial(bone);
    const armPart = rest.body.find((part) => part.bone === id);
    assert.ok(armPart, `the rest doll has no part for ${id}`);
    const factor = (0.5 * girth(armPart.mesh, bone)) / girth(mesh, bone);
    return {
      positions: pointsOf(mesh).flatMap((p) => sub(p, scale(across(p), 1 - factor))),
      indices: mesh.indices,
    };
  };
  const pieces = rest.pieces.map((piece) =>
    piece.piece === `${WEAR}_worn_upper` ? { ...piece, mesh: narrowed(piece) } : piece,
  );
  assert.ok(
    pieces.some((piece, i) => piece !== rest.pieces[i]),
    'the jacket has upper sleeves to narrow',
  );
  const { pokes } = restClearance(rig, { ...rest, pieces });
  assert.ok(
    pokes.some(({ bone }) => bone.startsWith('upperArm.')),
    'an upper arm shows through',
  );
});

test('a grounded shod doll stands its boots on the ground and its bare feet a sole above it', () => {
  /** @param {Mesh} mesh */
  const lowest = ({ positions }) => Math.min(...Array.from(positions).filter((_, i) => i % 3 === 1));
  const shod = WORN.filter((wear) => shellsOf(wear).some((id) => id.endsWith('_worn_foot')));
  assert.ok(shod.length > 0, 'no fitted footwear among the worn garments, so nothing was checked');
  for (const wear of shod) {
    const lift = soleLift(sitesIn(wear));
    assert.ok(lift > 0, `${wear} declares no sole lift`);
    // At rest the grounded pose only moves the root, so the rest meshes stand where it puts them, raised by its root.
    const {
      frame: {
        root: [, raised],
      },
    } = compilePose(rig, { rig: { id: rig.id, revision: rig.revision }, ground: true }, { soles: lift });
    const { body, pieces } = restIn(wear);
    const feet = pieces.filter(({ piece }) => piece.endsWith('_worn_foot'));
    const bare = Math.min(...body.map(({ mesh }) => lowest(mesh))) + raised;
    const soled = Math.min(...feet.map(({ mesh }) => lowest(mesh))) + raised;
    // Within a sampling pitch, too small to see: a voxelised sole's underside stands off its authored plane.
    assert.ok(Math.abs(soled) < PITCH, `${wear}: its soles stand ${(soled * 1000).toFixed(1)} mm off the ground`);
    assert.ok(
      Math.abs(bare - lift) < PITCH,
      `${wear}: the bare feet stand ${(bare * 1000).toFixed(1)} mm up, not on its ${(lift * 1000).toFixed(1)} mm soles`,
    );
  }
});

test('a garment that leaves regions of a part bare leaves none of their skin below the top of the regions it covers', () => {
  // A piece that declares what it covers is not meant to cover the other regions it passes beneath, so the rest probe
  // above cannot see their skin poke through its wall. Below the top of the regions it does cover, that skin lies where
  // the wall wraps the part, so it would.
  const axes = mapValues(bones, ({ head, tail }) => normalize(sub(tail, head)));
  let checked = 0;
  for (const wear of CLOTHES) {
    const dressed = restIn(wear);
    const plain = dressed.pieces.map(({ covers, ...piece }) => piece);
    dressed.pieces.forEach(({ piece, bone, covers }, index) => {
      const body = dressed.body.find((entry) => entry.bone === bone);
      if (!covers) return;
      assert.ok(body?.part !== undefined, `${wear}: the doll has no part copy on ${bone} for ${piece} to ride`);
      // Covering the whole part leaves no bare region to probe; only the cost of the probe is saved by skipping it.
      const { part } = body;
      if (covers.includes(part)) return;
      const declared = itemAt(coveredSurface(rig, { body: [body], pieces: dressed.pieces }), 0);
      const undeclared = itemAt(coveredSurface(rig, { body: [body], pieces: plain }), 0);
      /** @param {{ point: Vec3 }} sample */
      const height = ({ point }) => dot(point, lookup(axes, bone, 'bone axis'));
      const top = declared.samples.reduce(
        (most, sample) => (hides(covers, part, sample.region) ? Math.max(most, height(sample)) : most),
        -Infinity,
      );
      if (top === -Infinity) return;
      checked += 1;
      const bare = declared.samples.filter(
        ({ cover }, i) => cover < 0 && itemAt(undeclared.samples, i).cover === index,
      );
      const below = bare.filter((sample) => height(sample) < top - COINCIDENT);
      assert.equal(below.length, 0, `${wear}: ${piece} passes beneath bare skin below the top of ${covers}`);
    });
  }
  assert.ok(checked > 0, 'no garment declares a region narrower than its part, so nothing was checked');
});
