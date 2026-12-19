// The doll's wields, its melee weapons (models/poses/wields/wields.libsonnet) and its guns (models/poses/guns/
// guns.libsonnet): each class's stances and strikes as pose files (models/poses/<class>_<action>_<kind>[-<key>].json),
// as sequences the pose page plays, and as baked clips a game plays (`wieldClips`, tools/wieldBake.mjs). A key frame
// states where the weapon's grip is and how it is turned against the chest, so its pose file states world points that
// would drift from the frame if written by hand, as the press check's do.
// Usage: node tools/wields.mjs [--built built]
/** @import { Mat3, Vec3 } from './packages/construct/src/foundation/math.ts' */
/** @import { Mesh, Solid } from '../site/clearance.mjs' */
/** @import { GunModelFields } from './packages/gun-authoring-tool/src/gun/exportGlb.ts' */
/** @import { Gait } from './gait.mjs' */
/** @import { Shard } from './generation.mjs' */
/** @import { BuiltRig } from './dollRig.mjs' */
/** @import { BakeTask, bakeClass, HandSpec, KeyPose, Pressed, Seated, WieldClass, Wields } from './wieldBake.mjs' */
/** @import { ResultFolder } from './packages/thing-export/src/cache.ts' */
/** @import { WorkerPool } from './workerPool.mjs' */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { COINCIDENT, posedSolid, runAlong, signedDepth } from '../site/clearance.mjs';
import { add, mulMM, mulMV, normalize, rotX, rotY, rotZ, scale, transpose } from '../site/kinematics.mjs';
import { lookup } from '../site/lookup.mjs';
import { dollRig } from './dollRig.mjs';
import { dollDressing, dollFrom, dollModels, modelMeshes, PLAYER } from './dress.mjs';
import { readDressing } from './dressingFiles.mjs';
import { shardUnits } from './generation.mjs';
import { evaluateJsonnet } from './jsonnet/index.mjs';
import { poseJson, r4, roundedClips } from './keyFrames.mjs';
import { outputPath, SIDECAR_DIRECTORIES, sidecarFile } from './layout.mjs';
import { readLocomotion } from './locomotion.mjs';
import { resultFolder } from './packages/thing-export/src/cache.ts';
import { pinnedFingerprint } from './pinnedFingerprint.mjs';
import { plain } from './plainData.mjs';
import { anchorPoint, clipName, keyName, keyOf, mapValues, poseOf, strikeMoves } from './wieldBake.mjs';
import { workerPool } from './workerPool.mjs';

const repo = resolve(import.meta.dirname, '..');
const POSES = 'models/poses';

/**
 * A set of wields: `{ classes, framesPerSecond, easing }` from its content file under models/poses, each class's stances
 * and, for a set that swings, its strikes.
 * @param {string} [root]
 * @param {string} [file]
 * @returns {Wields}
 */
export const readWields = (root = repo, file = 'wields/wields.libsonnet') =>
  JSON.parse(evaluateJsonnet(`import '${POSES}/${file}'`, root));

// ---- a weapon in the hands ----

/** @param {Vec3} turn */
const fromEulerXyz = ([x, y, z]) => [rotX(x), rotY(y), rotZ(z)].reduce(mulMM);

/** @typedef {{ eye: Vec3; direction: Vec3 }} Sight */
/** @typedef {{ held: Mat3; at: Vec3; anchors: Readonly<Record<string, Vec3>>; sight?: Sight | undefined }} Weapon A held model: its turn into the held axes, its grip point and named points in its file. */
/** @typedef {{ at: Vec3; into: Vec3; axis: Vec3 }} Socket */
/** @typedef {Readonly<Record<string, Socket>>} Sockets */
/** @typedef {Weapon & { solid: Solid }} HeldWeapon A held model with its solid, which the sockets are pressed onto. */
/** @typedef {{ anchors?: Readonly<Record<string, Vec3>> | undefined; grip?: { turn?: Vec3 | undefined; at?: Vec3 | undefined } | undefined; roll?: number | undefined; gun?: Pick<GunModelFields, 'sight' | 'action' | 'moving'> | undefined }} Sidecar What the wields and the press check read of a model's things sidecar, a gun's `gun` as the gun export writes it. */

/**
 * What the wields need of a held model, from its sidecar (`grip`, `roll`, `anchors`) and its mesh: the turn `held`
 * that carries its file's axes onto the held axes (working end +z, up +y), the grip point `at` in its file, its named
 * points in its file (`anchors`, the grip point among them as `grip`), a gun's sight (`sight`: the `eye` point and the
 * `direction` it looks along, in its file) and its solid.
 * @param {Sidecar} entry
 * @param {Mesh} mesh
 * @returns {HeldWeapon}
 */
export function heldWeapon(entry, mesh) {
  const held = mulMM(fromEulerXyz(entry.grip?.turn ?? [0, 0, 0]), rotZ(entry.roll ?? 0));
  const at = entry.grip?.at ?? [0, 0, 0];
  return {
    held,
    at,
    anchors: { ...entry.anchors, grip: at },
    sight: entry.gun?.sight,
    solid: posedSolid(mesh, { r: [1, 0, 0, 0, 1, 0, 0, 0, 1], t: [0, 0, 0] }),
  };
}

/**
 * The socket a hand closes on, in the weapon's file: `seat` metres along the handle from the grip point toward the
 * working end, on the handle's axis, the palm facing it from the side `into` (held axes) points away from, the thumb
 * toward the working end. A game's figure holds an item with its grip point on the palm's face, so the doll's palm
 * meets the axis rather than the handle's surface, and a clip baked on the doll seats the weapon in the figure's fist.
 * @param {HeldWeapon} weapon
 * @param {Pick<Seated, 'seat' | 'into'>} hand
 * @returns {Socket}
 */
export function gripSocket(weapon, { seat, into }) {
  const toFile = transpose(weapon.held);
  const axis = mulMV(toFile, [0, 0, 1]);
  const centre = add(weapon.at, scale(axis, seat));
  if (!(signedDepth(weapon.solid, centre) < 0)) throw new Error(`grip seat ${seat} lies off the handle`);
  return { at: r4(centre), into: r4(mulMV(toFile, normalize([into[0], into[1], 0]))), axis: r4(axis) };
}

// How far a socket may lie from its anchor's point along `into`, past which the anchor is not on that part of the
// weapon.
const PRESS_REACH = 0.03;

/**
 * The socket a hand closes on at a named point of the weapon, in its file: the anchor `from` (`heldWeapon`'s
 * `anchors`), moved by `offset` (held axes, metres), pressed along `into` (held axes, from the palm into the weapon)
 * onto the weapon's surface, so a reshaped weapon carries the palm with it. `axis` is the way the thumb points.
 * @param {HeldWeapon} weapon
 * @param {Pick<Pressed, 'from' | 'offset' | 'into' | 'axis'>} hand
 * @returns {Socket}
 */
export function anchorSocket(weapon, hand) {
  const { from, into, axis } = hand;
  const toFile = transpose(weapon.held);
  const start = anchorPoint(weapon, hand);
  const inward = mulMV(toFile, normalize(into));
  const depth = signedDepth(weapon.solid, start);
  // Out to the surface from inside, in to it from outside; a point already on it stays.
  const run =
    Math.abs(depth) < COINCIDENT
      ? 0
      : depth > 0
        ? runAlong(weapon.solid, start, inward)
        : -runAlong(weapon.solid, start, scale(inward, -1));
  if (!(Math.abs(run) <= PRESS_REACH)) throw new Error(`the socket from ${from} lies off the weapon along its into`);
  return { at: r4(add(start, scale(inward, run))), into: r4(mulMV(toFile, into)), axis: r4(mulMV(toFile, axis)) };
}

/**
 * A hand's socket on the weapon: from a named point (`anchorSocket`) when it names one, else a seat along the handle.
 * @param {HeldWeapon} weapon
 * @param {HandSpec} hand
 */
export const handSocket = (weapon, hand) =>
  hand.from === undefined ? gripSocket(weapon, hand) : anchorSocket(weapon, hand);

/** @typedef {ReturnType<typeof wieldWeapons>[string]} Carrying What a class holds in its hands, with its solid: none of either for a class that holds nothing. */
/** @typedef {Readonly<Record<string, Carrying>>} Weapons */
/** @typedef {{ wields: Wields; weapons: Weapons; gait: Gait }} WieldSet One set of wields as the bake reads it: its classes, what they hold and the gait they walk. */
/** @typedef {ReturnType<typeof bakeClass>} ClassBake One class's clips and the problems its frames show. */

/**
 * What the wields need of the built tree: each class's weapon (`heldWeapon`) and its hands' sockets (`handSocket`),
 * by class. `entryOf(model)` gives a held model's things sidecar and `meshOf(model)` its closed mesh.
 * @param {Wields} wields
 * @param {(model: string) => Sidecar} entryOf
 * @param {(model: string) => Mesh} meshOf
 */
export function wieldWeapons(wields, entryOf, meshOf) {
  return mapValues(wields.classes, (cls) => {
    if (!cls.weapon) return {};
    const weapon = heldWeapon(entryOf(cls.weapon.model), meshOf(cls.weapon.model));
    return { weapon, sockets: mapValues(cls.weapon.hands, (hand) => handSocket(weapon, hand)) };
  });
}

/**
 * Every wield's pose files by name: each stance, and each strike's key frames (`strikeMoves`).
 * @param {BuiltRig} rig
 * @param {Wields} wields
 * @param {Weapons} weapons
 */
export function wieldPoses(rig, wields, weapons) {
  /** @type {Record<string, KeyPose>} */
  const poses = {};
  for (const [name, cls] of Object.entries(wields.classes)) {
    const { weapon, sockets } = lookup(weapons, name, 'wield class');
    for (const [stance, key] of Object.entries(cls.stances))
      poses[clipName(name, 'stance', stance)] = poseOf(rig, cls, key, weapon, sockets);
    for (const [strike, spec] of Object.entries(cls.strikes ?? {})) {
      for (const { key } of strikeMoves(wields, spec)) {
        if (key)
          poses[keyName(clipName(name, 'strike', strike), key)] = poseOf(rig, cls, keyOf(spec, key), weapon, sockets);
      }
    }
  }
  return poses;
}

/**
 * Each strike as a sequence of its pose files for the pose page: guard, its keys (`strikeMoves`) and back.
 * @param {Wields} wields
 */
export function wieldSequences(wields) {
  /** @type {Record<string, { keys: { fixture: string; at: number }[]; easing: string[] }>} */
  const sequences = {};
  for (const [name, cls] of Object.entries(wields.classes)) {
    for (const [strike, spec] of Object.entries(cls.strikes ?? {})) {
      const clip = clipName(name, 'strike', strike);
      const guard = clipName(name, 'stance', 'guard');
      const moves = strikeMoves(wields, spec);
      const [, ...eased] = moves;
      sequences[clip] = {
        keys: moves.map(({ key, at }) => ({ fixture: key ? keyName(clip, key) : guard, at: at * spec.seconds })),
        easing: eased.map(({ easing }) => easing),
      };
    }
  }
  return sequences;
}

const BAKE = new URL('./wieldBake.mjs', import.meta.url);
// The code a bake runs: the import closure of its compute module, and no driver, cache or pool code. A cached bake is
// only as good as the code and the runtime that made it.
const bakeHash = () => pinnedFingerprint(BAKE);
export const CACHE_FOLDER = 'wields';

// What `bakeClass` reads, so its key changes with nothing else the wields or the gait say. The weapon's solid is its
// mesh's, which the key holds. Plain, so the task keyed as JSON is the task the worker is posted.
/**
 * @param {BuiltRig} rig
 * @param {Pick<Wields, 'easing' | 'framesPerSecond'>} wields
 * @param {Gait} gait
 * @param {string} name
 * @param {WieldClass} cls
 * @param {Carrying} carrying
 * @param {(model: string) => Mesh} meshOf
 * @returns {BakeTask}
 */
const bakeTask = (rig, { easing, framesPerSecond }, { bones, walks }, name, cls, carrying, meshOf) => {
  const head = { rig, easing, framesPerSecond, gait: { bones, walks }, name, cls };
  const mesh = cls.weapon ? meshOf(cls.weapon.model) : null;
  if (!carrying.weapon) return plain({ ...head, weapon: {}, mesh });
  const { solid, ...held } = carrying.weapon;
  return plain({ ...head, weapon: held, sockets: carrying.sockets, mesh });
};
/**
 * The task of each class of `sets`, with the set it is in.
 * @param {BuiltRig} rig
 * @param {Readonly<Record<string, WieldSet>>} sets
 * @param {(model: string) => Mesh} meshOf
 */
export const wieldTasks = (rig, sets, meshOf) =>
  Object.entries(sets).flatMap(([set, { wields, weapons, gait }]) =>
    Object.entries(wields.classes).map(([name, cls]) => ({
      set,
      task: bakeTask(rig, wields, gait, name, cls, lookup(weapons, name, 'wield class'), meshOf),
    })),
  );
/**
 * A class's task as the string its key hashes.
 * @param {BakeTask} task
 */
export const keyedTask = (task) => JSON.stringify(task);
/**
 * @param {BakeTask} task
 * @param {string} bake
 */
const taskHash = (task, bake) => createHash('sha256').update(bake).update(keyedTask(task)).digest('hex').slice(0, 32);

/**
 * Each of `sets`' clips, as `wieldClips` bakes them, and the `wieldProblems` of their frames, by set: each class from
 * the cache folder when what it reads and the bake are as they were, else baked and kept, since closing the hands on a
 * weapon is most of the bake. The missing classes are baked on a pool of `workers` threads. `bake` is the fingerprint of
 * the code that bakes, which a test may change. With `shard`, only that shard of the classes is baked, so CI can spread a clean build's bakes
 * over runners like its models (`bakeWields`), and each set holds only the shard's clips. `used` holds the keys of every
 * class of `sets`, which a walk over every set keeps.
 * @param {BuiltRig} rig
 * @param {Readonly<Record<string, WieldSet>>} sets
 * @param {(model: string) => Mesh} meshOf
 * @param {{ cache?: string | undefined; workers?: number; shard?: Shard | undefined; bake?: string }} [options]
 */
export async function wieldResults(
  rig,
  sets,
  meshOf,
  { cache, workers = availableParallelism(), shard, bake = bakeHash() } = {},
) {
  /** @type {ResultFolder<ClassBake> | undefined} */
  const folder = cache === undefined ? undefined : resultFolder(resolve(cache), CACHE_FOLDER);
  const classes = wieldTasks(rig, sets, meshOf).map(({ set, task }) => ({ set, task, hash: taskHash(task, bake) }));
  const mine = shard === undefined ? classes : shardUnits(classes, shard);
  // By hash, so classes that read the same are baked once.
  /** @type {Map<string, ClassBake | undefined>} */
  const stored = new Map(mine.map(({ hash }) => [hash, folder?.get(hash)]));
  /** @type {Map<string, BakeTask>} */
  const missing = new Map(
    mine.filter(({ hash }) => stored.get(hash) === undefined).map(({ hash, task }) => [hash, task]),
  );
  if (missing.size > 0) {
    /** @type {WorkerPool<typeof bakeClass>} */
    const pool = workerPool(BAKE, 'bakeClass', Math.min(workers, missing.size));
    try {
      await Promise.all(
        [...missing].map(async ([hash, task]) => {
          const result = await pool.run(task);
          stored.set(hash, result);
          folder?.put(hash, result);
        }),
      );
    } finally {
      await pool.close();
    }
  }
  // By class, never by completion: the clips' order is the order they are written in.
  const results = mapValues(sets, (_, set) => {
    const own = mine
      .filter(({ set: of }) => of === set)
      .map(({ hash, task }) => {
        const baked = stored.get(hash);
        if (!baked) throw new Error(`class ${task.name} was neither kept nor baked`);
        return baked;
      });
    return {
      clips: Object.fromEntries(own.flatMap(({ clips }) => Object.entries(clips))),
      problems: own.flatMap(({ problems }) => problems),
    };
  });
  return {
    results,
    reused: mine.length - missing.size,
    baked: missing.size,
    used: new Set(classes.map(({ hash }) => hash)),
  };
}

/**
 * The doll's rig as the files that play the wields name it.
 * @param {BuiltRig} rig
 * @param {{ pack: string; rigPath: string }} dressing
 */
export const wieldDoll = (rig, { pack, rigPath }) => ({ rig: { id: rig.id, revision: rig.revision }, pack, rigPath });

/**
 * Bakes every wield class of `sets`, or with `shard` one shard of them, into the cache, from `modelOf(id)`, a model's
 * `{ glb, entry }` as a build generates it (tools/stages.mjs), so the classes are baked by the shards rather than by the
 * build that reads them all back. Every shard reads the doll and every weapon, since each class's key holds the rig and
 * its seat. Returns `wieldResults`' results and used keys, and the doll's rig as the files that play them name it
 * (`wieldFiles`).
 * @param {(id: string) => Promise<ModelFiles>} modelOf
 * @param {{ root?: string; sets?: WieldSets; cache: string; shard?: Shard | undefined }} options
 */
export async function bakeWields(modelOf, { root = repo, sets = WIELD_SETS, cache, shard }) {
  // With no set there is nothing to bake, and a root without sets, such as a test's, may have no doll.
  if (Object.keys(sets).length === 0) return { results: {}, doll: undefined, used: new Set() };
  const weapons = Object.values(sets).flatMap(({ file }) =>
    Object.values(readWields(root, file).classes).flatMap(({ weapon }) => (weapon ? [weapon.model] : [])),
  );
  const ids = new Set([...dollModels(dollDressing(readDressing(root), PLAYER)), ...weapons]);
  /**
   * @param {string} id
   * @returns {Promise<[string, ModelFiles]>}
   */
  const loaded = async (id) => [id, await modelOf(id)];
  const files = new Map(await Promise.all([...ids].map(loaded)));
  /** @param {string} id */
  const filesOf = (id) => {
    const found = files.get(id);
    if (found === undefined) throw new Error(`wield shard: no files of ${id}`);
    return found;
  };
  const { rig, dressing, meshOf, sets: read } = wieldModels(filesOf, { root, sets });
  const { results, used } = await wieldResults(rig, read, meshOf, { cache, shard });
  return { results, doll: wieldDoll(rig, dressing), used };
}

/**
 * The doll's rig and its parts' sites as the built tree holds them, with what the wields need of it.
 * @param {string} built
 * @param {string} [root]
 */
export function readWieldTree(built, root = repo) {
  /** @type {Manifest} */
  const manifest = JSON.parse(readFileSync(join(built, 'manifest.json'), 'utf8'));
  return wieldModels(treeFiles(built, manifest), { root });
}

/** @typedef {{ models: readonly { id: string; pack: string; path: string }[] }} Manifest What a built tree's manifest lists of its models. */
/** @typedef {{ glb: Buffer; entry: Sidecar }} ModelFiles A model's GLB and its sidecar. */

/**
 * The player's rig and each of `sets` as `{ rig, dressing, meshOf, sets: { wields, weapons, gait } }`, from
 * `filesOf(id)`, a model's `{ glb, entry }`: its GLB and its sidecar, as a built tree holds them (`treeFiles`) or a
 * build generates them. Wields are authored for the player alone. `gait` is the player's (readLocomotion), whose walks
 * each set's classes walk holding what they hold.
 * @param {(id: string) => ModelFiles} filesOf
 * @param {{ root?: string; sets?: WieldSets }} [options]
 */
export function wieldModels(filesOf, { root = repo, sets = WIELD_SETS } = {}) {
  const dressing = dollDressing(readDressing(root), PLAYER);
  const doll = dollFrom(dressing, filesOf);
  const rig = dollRig(doll, dressing);
  const { meshOf, entryOf } = heldModels(filesOf);
  const read = mapValues(sets, ({ file }) => {
    const wields = readWields(root, file);
    return { wields, weapons: wieldWeapons(wields, entryOf, meshOf), gait: readLocomotion(root) };
  });
  return { rig, dressing, meshOf, sets: read };
}

/**
 * Each model's `{ glb, entry }` in a built tree whose models `manifest` lists: its GLB and its sidecar, from whichever
 * tool's folder under its pack holds it.
 * @param {string} built
 * @param {Manifest} manifest
 * @returns {(id: string) => ModelFiles}
 */
export function treeFiles(built, manifest) {
  return (id) => {
    const model = manifest.models.find((entry) => entry.id === id && entry.path.endsWith('.glb'));
    if (!model) throw new Error(`the built tree holds no ${id}`);
    const sidecars = Object.values(SIDECAR_DIRECTORIES).map((folder) =>
      join(built, sidecarFile(model.pack, folder, id)),
    );
    const sidecar = sidecars.find((path) => existsSync(path));
    if (!sidecar) throw new Error(`${id}: no sidecar under ${model.pack}`);
    /** @type {Sidecar} */
    const entry = JSON.parse(readFileSync(sidecar, 'utf8'));
    return { glb: readFileSync(join(built, model.pack, model.path)), entry };
  };
}

/**
 * What a hand needs of the models a built tree holds, as `heldModels` gives it.
 * @param {string} built
 * @param {Manifest} manifest
 */
export const heldItems = (built, manifest) => heldModels(treeFiles(built, manifest));

/**
 * What a hand needs of the models `filesOf` gives (`wieldModels`): `meshOf(id)`, the model's parts at rest as one mesh,
 * and `entryOf(id)`, its sidecar.
 * @param {(id: string) => ModelFiles} filesOf
 */
export function heldModels(filesOf) {
  /** @type {Map<string, ReturnType<typeof modelMeshes>>} */
  const parsed = new Map();
  /** @param {string} id */
  const meshes = (id) => {
    const known = parsed.get(id);
    if (known) return known;
    const made = modelMeshes(filesOf(id).glb);
    parsed.set(id, made);
    return made;
  };
  /** @param {string} id */
  const meshOf = (id) => {
    /** @type {{ positions: number[]; indices: number[] }} */
    const nothing = { positions: [], indices: [] };
    return meshes(id).reduce((mesh, part) => {
      const base = mesh.positions.length / 3;
      return {
        positions: [...mesh.positions, ...part.positions],
        indices: [...mesh.indices, ...part.indices.map((i) => base + i)],
      };
    }, nothing);
  };
  return { meshOf, entryOf: /** @param {string} id */ (id) => filesOf(id).entry };
}

const MELEE_DOC =
  "The doll's melee clips by name, <class>_<stance|strike|walk>_<kind>, posing the rig the manifest's motions entry names. A frame turns each bone it names from its rest by a quaternion [x, y, z, w] and stands the root at a point, which stands the doll barefoot on the ground: a game adds the largest soleLift among the models a figure wears (the manifest's models) to the root's height; a strike's frames stand evenly through durationSimSeconds, the first and last in its class's guard. phases: where each of windup, strike, follow and recovery ends; hitAtSimSeconds: where the strike phase ends and the blow lands, which a game scales with the clip to its own timing while its simulation decides the hit. <class>_<walk>_idle, for each walk of doll.locomotion.json (sneak, walk, run, crouch_walk): that walk holding what the class holds, shaped and played as the empty walk is (a loop in place, advanced by the ground travelled over strideMetres, with its speedMetresPerSecond), its legs the empty walk's; a class wielding with one hand swings its arms as there, the weapon riding the leading hand, while a two-hand class keeps both hands on its weapon as its idle holds it. held, on a weapon class's clips: the bone of the hand that leads the weapon, and the weapon's grip point (at) and its held axes (turn: working end +z, up +y) in that bone's rest model frame (the model's axes and origin before the bone's clip rotation, which is not the node frame of the rig's bind.rest), so a game seats any weapon of the class by its own grip; each hand on the weapon holds its handle's axis on the palm's face beside the arm's grip anchor, where a figure's fist holds an item.";
const GUNS_DOC =
  "The doll's held gun clips by name, <gun>_stance_<idle|guard> and <gun>_<walk>_<idle|guard>, one set per gun family (the gun's model id), posing the rig the manifest's motions entry names. A frame turns each bone it names from its rest by a quaternion [x, y, z, w] and stands the root at a point, which stands the doll barefoot on the ground: a game adds the largest soleLift among the models a figure wears (the manifest's models) to the root's height. idle: low ready, the gun carried muzzle down across the body; guard: shouldered, the bore level ahead and the eye on the sight line, the stance a game plays for ready whatever is in hand, as the melee clips' guard. <gun>_<walk>_<stance>, for each walk of doll.locomotion.json (sneak, walk, run, crouch_walk): that walk in that stance, shaped and played as the empty walk is (a loop in place, advanced by the ground travelled over strideMetres, with its speedMetresPerSecond), its legs the empty walk's and both hands on the gun as in the stance, the gun tipped down by its stance's share of the walk's forward lean; at idle the gun sways a little with the stride, at guard the bore stays ahead and does not sway. held: the bone of the hand on the pistol grip or stock wrist, and the gun's grip point (at) and its held axes (turn: bore +z, up +y) in that bone's rest model frame (the model's axes and origin before the bone's clip rotation, which is not the node frame of the rig's bind.rest), so a game seats the gun by its own grip.at; the clip was baked on that gun, so the support hand lies on its fore-end.";
/**
 * The player's sets of wields: each one's content file under models/poses, and the motions entry a release carries its
 * baked clips in, in the pack of the player's parts, so a game that plays only one set loads only its file.
 */
export const WIELD_SETS = {
  melee: {
    file: 'wields/wields.libsonnet',
    motions: { id: 'doll_melee', path: 'motions/doll.melee.json' },
    doc: MELEE_DOC,
  },
  guns: {
    file: 'guns/guns.libsonnet',
    motions: { id: 'doll_guns', path: 'motions/doll.guns.json' },
    doc: GUNS_DOC,
  },
};
/** @typedef {Readonly<Record<string, (typeof WIELD_SETS)[keyof typeof WIELD_SETS]>>} WieldSets */

/** @typedef {Omit<Awaited<ReturnType<typeof bakeWields>>, 'used'>} WieldBakes What `bakeWields` gives a reader of the bakes. */

/**
 * The files of each of `sets` of the player's baked wields (all of `WIELD_SETS` unless given), by path under their
 * packs, for a game to play on the rig exportDollRigs writes: each set's clips by name, with the manifest's motions
 * entries for them. `baked` and `doll` are `bakeWields`'. Refuses a set whose frames show any `wieldProblems`.
 * @param {WieldBakes} baked
 * @param {{ sets?: WieldSets }} [options]
 */
export function wieldFiles({ results, doll }, { sets = WIELD_SETS } = {}) {
  const problems = Object.values(results).flatMap(({ problems }) => problems);
  if (problems.length > 0) throw new Error(`baked wields: ${problems.join('; ')}`);
  /** @type {Map<string, { _doc: string; rig: Pick<BuiltRig, 'id' | 'revision'>; clips: ClassBake['clips'] }>} */
  const files = new Map();
  /** @type {{ id: string; path: string; pack: string; rig: string }[]} */
  const motions = [];
  // Baked from no set, there is no doll and nothing to write.
  if (doll === undefined) return { files, motions };
  for (const [name, { motions: entry, doc }] of Object.entries(sets)) {
    files.set(outputPath(doll.pack, entry.path), {
      _doc: doc,
      rig: doll.rig,
      clips: roundedClips(lookup(results, name, 'baked wield set').clips),
    });
    motions.push({ ...entry, pack: doll.pack, rig: doll.rigPath });
  }
  return { files, motions };
}

/**
 * Writes `files` as `wieldFiles` gives them into the built tree `out`.
 * @param {string} out
 * @param {ReturnType<typeof wieldFiles>['files']} files
 */
export function writeWieldFiles(out, files) {
  for (const [file, value] of files) {
    mkdirSync(dirname(join(out, file)), { recursive: true });
    writeFileSync(join(out, file), `${JSON.stringify(value)}\n`);
  }
}

if (import.meta.main) {
  const { values } = parseArgs({ options: { built: { type: 'string', default: join(repo, 'built') } } });
  const { rig, sets } = readWieldTree(resolve(values.built));
  const poses = Object.fromEntries(
    Object.values(sets).flatMap(({ wields, weapons }) => Object.entries(wieldPoses(rig, wields, weapons))),
  );
  for (const [name, file] of Object.entries(poses))
    writeFileSync(join(repo, POSES, `${name}.json`), `${poseJson(file)}\n`);
  console.log(`${Object.keys(poses).length} wield poses -> ${POSES}`);
}
