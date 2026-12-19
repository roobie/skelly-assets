// The export of each doll's rig for a game, and the reader of a built tree's part meshes. They read and write files, so
// they live apart from the rig itself (tools/dollRig.mjs), which a cached check keys its work by (tools/importClosure.mjs).
/** @import { MeshesOf } from './dollRig.mjs' */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { dollRig, eyeInNode } from './dollRig.mjs';
import { dollDressings, modelMeshes } from './dress.mjs';
import { readDoll, readDressing } from './dressingFiles.mjs';
import { boneIn } from './keyFrames.mjs';
import { outputPath } from './layout.mjs';

const repo = resolve(import.meta.dirname, '..');

// What the rig holds for authoring poses, not for playing clips: the pose page's clips, the authoring eye, the hand
// presets a pose file names and the suffixes a pose is mirrored across the figure by. A game seats a first-person
// camera by the eye, so its node-frame form (`eyeInNode`) is written in the authoring eye's place.
const AUTHORING = new Set(['clips', 'eye', 'presets', 'boneSuffix']);

/**
 * Writes each doll's rig into the built tree `out`, whose models `manifest` lists, for a game to pose it by: the rig a
 * clip's frames turn, with each part's site on it, at its record's path under its pack. Returns the files written,
 * under their packs, and the manifest's `dolls` entries (tools/manifest.mjs).
 * @param {string} out
 * @param {Parameters<typeof readDoll>[1]} manifest
 */
export function exportDollRigs(out, manifest, root = repo) {
  const written = dollDressings(readDressing(root)).map((dressing) => {
    const doll = readDoll(out, manifest, dressing);
    const rig = dollRig(doll, dressing);
    const posing = Object.entries(rig).filter(([key]) => !AUTHORING.has(key));
    const eye = rig.eye ? { eye: eyeInNode(rig.eye, boneIn(rig, rig.eye.bone).node.rotation) } : {};
    const models = {
      bust: dressing.bust,
      ...Object.fromEntries(dressing.limbs.map(({ name, model }) => [name, model])),
    };
    return {
      file: outputPath(dressing.pack, dressing.rigPath),
      content: { ...Object.fromEntries(posing), ...eye, doll: doll.sites },
      entry: { id: dressing.id, pack: dressing.pack, rig: dressing.rigPath, models },
    };
  });
  for (const { file, content } of written) {
    mkdirSync(dirname(join(out, file)), { recursive: true });
    writeFileSync(join(out, file), `${JSON.stringify(content)}\n`);
  }
  return { files: written.map(({ file }) => file), dolls: written.map(({ entry }) => entry) };
}

/**
 * A built tree's part meshes by model id, read once each.
 * @param {string} built
 * @param {Parameters<typeof readDoll>[1]} manifest
 * @returns {MeshesOf}
 */
export function treeMeshes(built, manifest) {
  /** @type {Map<string, ReturnType<typeof modelMeshes>>} */
  const cache = new Map();
  return (id) => {
    const known = cache.get(id);
    if (known) return known;
    const entry = manifest.models.find((model) => model.id === id && model.path.endsWith('.glb'));
    if (!entry) throw new Error(`the built tree holds no ${id}`);
    const meshes = modelMeshes(readFileSync(join(built, entry.pack, entry.path)));
    cache.set(id, meshes);
    return meshes;
  };
}
