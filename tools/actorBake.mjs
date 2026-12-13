/** @import { Clips } from './actorFrame.mjs' */
/** @import { Figure } from './actorFigure.mjs' */
/** @import { ActorMesh, MeshAttribute } from './actorMesh.mjs' */
/** @import { MobRow } from './layout.mjs' */
/** @import { Realized } from './packages/mobgen/src/core/generate.ts' */
/** @import { Genome, Template } from './packages/mobgen/src/core/template.ts' */
import { actorBody } from './actorBody.mjs';
import { acidClips, creatureClips, fusedClips, humanoidClips, leaperClips, walkerClips } from './actorClips.mjs';
import { figureFor } from './actorFigure.mjs';
import { fileBody, fileClips } from './actorFrame.mjs';
import { actorMesh, GLB_ASSET, meshNode, meshPrimitive } from './actorMesh.mjs';
import { riggedGlb } from './actorRig.mjs';
import { rigTimelines } from './actorRigClips.mjs';
import { moveClips, nestedClips } from './clipPaths.mjs';
import { glbBuilder } from './glb.mjs';
import { meshBones } from './packages/mobgen/src/core/mesh.ts';
import { HUMANOID_GAIT_STYLE_RANGES } from './packages/mobgen/src/mob/humanoid.ts';
import { LOOK_AT_PROFILES } from './packages/mobgen/src/mob/lookAtProfiles.ts';

/** @type {Readonly<Record<string, (figure: Figure, template: Template, row: MobRow) => Clips>>} */
const clipEmitters = {
  humanoid: humanoidClips,
  acid: (figure, _template, row) => acidClips(figure, row),
  'fused-mass': fusedClips,
  quadruped: creatureClips,
  critter: creatureClips,
  insect: creatureClips,
  floater: creatureClips,
  dragon: creatureClips,
  leaper: leaperClips,
  walker: walkerClips,
};

/**
 * The plain GLB: the mesh at rest under one node, which a consumer poses from the body and clips itself. Its colour
 * carries the material's emissive in alpha, its bone and neighbour bone are TEXCOORD_1, its crowd emission
 * TEXCOORD_2, a fused mass's cell TEXCOORD_3, a painted body's paint TEXCOORD_4 and a dressable body's wear region
 * TEXCOORD_5.
 * @param {string} id
 * @param {Pick<Realized, 'body'>} realized
 * @param {ActorMesh} mesh
 */
export function actorGlb(id, realized, mesh) {
  const glb = glbBuilder();
  const colors = new Float32Array(mesh.emissive.length * 4);
  mesh.emissive.forEach((emissive, v) => {
    colors.set([...mesh.colors.subarray(v * 3, v * 3 + 3), emissive], v * 4);
  });
  const primitive = meshPrimitive(
    glb,
    [
      ['POSITION', 'VEC3', mesh.positions],
      ['NORMAL', 'VEC3', mesh.normals],
      ['COLOR_0', 'VEC4', colors],
      ['TEXCOORD_1', 'VEC2', mesh.bones],
      ['TEXCOORD_2', 'VEC2', mesh.crowdEmission],
      ...(mesh.cells ? [/** @type {MeshAttribute} */ (['TEXCOORD_3', 'VEC2', mesh.cells])] : []),
      ...(mesh.paint ? [/** @type {MeshAttribute} */ (['TEXCOORD_4', 'VEC2', mesh.paint])] : []),
      ...(mesh.wearRegion ? [/** @type {MeshAttribute} */ (['TEXCOORD_5', 'VEC2', mesh.wearRegion])] : []),
    ],
    mesh.indices,
  );
  return glb.write({
    asset: GLB_ASSET,
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [meshNode(id, realized.body.bones, mesh)],
    meshes: [{ primitives: [primitive] }],
  });
}

/**
 * Refuses by its id a run the row's body cannot bake: only a standing humanoid has a second gait to give, and each
 * gait style it sets keeps to the range its meaning allows.
 * @param {MobRow} row
 * @param {Template} template
 */
function assertRunBakeable(row, template) {
  if (row.run === undefined) return;
  if (template.bodyPlan !== 'humanoid' || template.legCut !== undefined)
    throw new RangeError(`models/mobs.json: ${row.id} sets a run, which only a standing humanoid bakes`);
  for (const [name, range] of Object.entries(HUMANOID_GAIT_STYLE_RANGES)) {
    const value = row.run.params[name];
    if (value !== undefined && !(value >= range.min && value <= range.max))
      throw new RangeError(
        `models/mobs.json: ${row.id} sets run ${name} ${value}, which must be from ${range.min} to ${range.max}`,
      );
  }
}

/**
 * The body file as the bake writes it, which names the areas of a painted body only for one.
 * @typedef {ReturnType<typeof actorBody> & { paintable?: readonly string[] }} BodyFile
 */

/**
 * The actor's files by role: `body`, `clips`, `genome` and `glb`, which the row's fields of those names place, and
 * `rigged`, which the glb's path places in the row's rigged pack (tools/layout.mjs, `riggedPack`). Every file is in
 * the model frame (tools/actorFrame.mjs); positions stay unscaled and rotations local. The genome is every value the
 * generator drew, after the row narrowed its template, so a consumer comparing two releases can tell a re-rolled
 * figure from one the same draws built differently: a seed alone names neither, since a change to the draw order or
 * a builder changes the figure under the same seed. The rigged GLB is the plain one skinned, with the clips as its
 * animations (tools/actorRig.mjs).
 * @param {MobRow} row
 * @param {Template} template
 * @param {{ readonly realized: Realized; readonly genome: Genome }} generated
 */
export function bakeActor(row, template, generated) {
  const emitClips = clipEmitters[template.bodyPlan];
  if (!emitClips) throw new Error(`unsupported actor body plan ${template.bodyPlan}`);
  assertRunBakeable(row, template);
  for (const field of /** @type {const} */ (['glb', 'body', 'clips', 'genome']))
    if (typeof row[field] !== 'string' || !row[field]) throw new Error(`pose row requires ${field}`);
  const model = row.model ?? row.template;
  const figure = figureFor(generated, template, row.scale);
  const body = fileBody(
    actorBody(figure, template, {
      type: row.type ?? row.id,
      model,
      seed: row.seed,
      scale: row.scale,
      lookAt: row.lookAt ?? LOOK_AT_PROFILES[model],
    }),
  );
  const clips = moveClips(fileClips(emitClips(figure, template, row)), row.clip_paths);
  const nested = nestedClips(clips);
  if (nested.length > 0) throw new Error(`${row.id}: a clip holds no clip, but ${nested.join('; ')}`);
  const fused = template.bodyPlan === 'fused-mass';
  const meshes = fused
    ? meshBones(generated.realized.voxels, body.bones.length, { perCell: true })
    : generated.realized.meshes;
  const mesh = actorMesh({ fused, paint: row.paint }, generated.realized, meshes);
  const paintable = mesh.paintAreas;
  return {
    body: JSON.stringify({ ...body, ...(paintable.length ? { paintable } : {}) }),
    clips: JSON.stringify(clips),
    genome: JSON.stringify(generated.genome),
    glb: actorGlb(row.id, generated.realized, mesh),
    rigged: riggedGlb(row.id, body.bones, mesh, rigTimelines(body, clips, row)),
  };
}
