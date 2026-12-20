/** @import { Transform, Vec3 } from '../packages/construct/src/foundation/math.ts' */
/** @import { BuiltBone } from '../dollRig.mjs' */
/** @import { Baked, BakedClip, HeldSeat, KeyPose, WieldClass, Wields } from '../wieldBake.mjs' */
/** @import { Weapon, Weapons } from '../wields.mjs' */
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import process from 'node:process';
import { test } from 'node:test';
import { posedSolid, signedDepth } from '../../site/clearance.mjs';
import { decodeFrame } from '../../site/clipFrames.mjs';
import { holdItem } from '../../site/fingers.mjs';
import {
  add,
  applyPoint,
  boundBox,
  composed,
  length,
  mulMM,
  mulMV,
  quatToMat3,
  scale,
  sub,
  transformOf,
  transpose,
} from '../../site/kinematics.mjs';
import { lookup } from '../../site/lookup.mjs';
import { compilePose } from '../../site/poseFile.mjs';
import { pointAt } from '../dress.mjs';
import { walkLoop } from '../gait.mjs';
import { boneIn, poseJson, shoulderOf } from '../keyFrames.mjs';
import { outputPath } from '../layout.mjs';
import { locomotionClips, readLocomotion } from '../locomotion.mjs';
import { IDENTITY } from '../packages/construct/src/foundation/math.ts';
import { boneTransforms } from '../packages/mobgen/src/core/pose.ts';
import { partMotions, pressCheckPoses } from '../press-check.mjs';
import {
  bakeClass,
  graspOf,
  mapValues,
  strikeMoves,
  strikePhases,
  strikeTiming,
  wieldClips,
  wieldProblems,
} from '../wieldBake.mjs';
import {
  heldWeapon,
  keyedTask,
  treeFiles,
  WIELD_SETS,
  wieldDoll,
  wieldFiles,
  wieldModels,
  wieldPoses,
  wieldResults,
  wieldTasks,
  wieldWeapons,
  writeWieldFiles,
} from '../wields.mjs';
import { boxes } from './boxes.mjs';
import { dollTree, heldThings, repo, WEAR } from './doll-tree.mjs';
import { assertHermetic } from './hermetic.mjs';
import { itemAt, present } from './itemAt.mjs';
import { ARM_DEGREES_PER_SECOND, seam } from './swing.mjs';
import { assertUnitRotations } from './unitRotations.mjs';

// One garment dresses the doll, for the body a held gun must stand clear of.
const { built, manifest, doll, rig, restIn, itemMesh, thingOf } = dollTree({ wears: [WEAR], held: true });
const PLAYER_PACK = 'skelly.body';
const { pressCheck, wields, guns, gunIds } = heldThings();
const rest = restIn(WEAR);

// A held gun stands clear of the body but for the hands that close on it: no point of its mesh deeper inside any other
// part than a garment's thickness would hide (SINK), and some point within a finger's breadth of the torso or the
// firing arm (TOUCH), so a shouldered stock bears on the body rather than floating before it.
const SINK = 0.005,
  TOUCH = 0.01;
const holding = new Set();
for (const { id, parent } of rig.bones) if (id.startsWith('hand.') || holding.has(parent)) holding.add(id);
const unheld = rest.body.filter(({ bone }) => !holding.has(bone));
/** @typedef {ReturnType<typeof boneTransforms>} Posed The world transform of each bone of a posed figure. */
// How deep the held mesh `positions`, placed in the world by `place`, stands inside each unheld part of the posed body.
/**
 * @param {Posed} posed
 * @param {readonly number[]} positions
 * @param {(p: Vec3) => Vec3} place
 */
const sinking = (posed, positions, place) => {
  /** @type {Vec3[]} */
  const points = [];
  for (let i = 0; i < positions.length; i += 3) points.push(place(pointAt(positions, i)));
  return unheld.map(({ bone, mesh }) => {
    const solid = posedSolid(mesh, transformOf(posed, bone));
    return { bone, depth: Math.max(...points.map((p) => -signedDepth(solid, p, 0.1))) };
  });
};
/**
 * @param {string} name
 * @param {ReturnType<typeof sinking>} depths
 */
const assertBorne = (name, depths) => {
  for (const { bone, depth } of depths)
    assert.ok(depth <= SINK, `${name}: the gun stands ${(depth * 1000).toFixed(0)} mm into the ${bone}`);
  const touch = Math.max(
    ...depths.filter(({ bone }) => ['spine', 'upperArm.R'].includes(bone)).map(({ depth }) => depth),
  );
  assert.ok(touch >= -TOUCH, `${name}: the gun stands ${(-touch * 1000).toFixed(0)} mm off the shoulder`);
};

const pressPoses = pressCheckPoses(
  rig,
  pressCheck,
  heldWeapon(thingOf(pressCheck.rifle), itemMesh(pressCheck.rifle)),
  partMotions(thingOf(pressCheck.rifle)),
);

test("the press check's pose files are what its tool writes from its key frames", () => {
  assert.ok(Object.keys(pressPoses).length > 0);
  for (const [name, file] of Object.entries(pressPoses)) {
    assert.equal(
      readFileSync(join(repo, 'models/poses', `${name}.json`), 'utf8'),
      `${poseJson(file)}\n`,
      `${name}: run tools/press-check.mjs`,
    );
  }
});

test('through the press check the rifle points ahead, level or down, its stock borne in the shoulder', () => {
  const { positions } = itemMesh(pressCheck.rifle);
  for (const [name, file] of Object.entries(pressPoses)) {
    const { model, turn } = file.hold['hand.R'];
    assert.equal(model, pressCheck.rifle);
    const bore = mulMV(quatToMat3(turn), [0, 0, 1]);
    const heading = (Math.atan2(bore[0], bore[2]) * 180) / Math.PI,
      tip = (-Math.asin(bore[1]) * 180) / Math.PI;
    assert.ok(Math.abs(heading) < 10, `${name}: the bore heads ${heading.toFixed(1)}° off straight ahead`);
    assert.ok(tip > -0.5 && tip < 30, `${name}: the bore tips ${tip.toFixed(1)}° down`);
    const { frame, held } = compilePose(rig, file, { meshOf: itemMesh });
    const item = lookup(held, 'hand.R', 'held item');
    assertBorne(
      name,
      sinking(boneTransforms(rig.bones, decodeFrame(frame)), positions, (p) => applyPoint(item, p)),
    );
  }
});

const weapons = wieldWeapons(wields, thingOf, itemMesh);
const gait = readLocomotion(repo);
// The one walk a test of the held classes' bake takes, unless it sweeps them all.
const walkAlone = { walk: lookup(gait.walks, 'walk', 'walk') };
// A set of wields with no class walking, for the tests of what a class does standing and striking; the held walks are
// baked and checked on their own (below).
/**
 * @param {Wields} set
 * @returns {Wields}
 */
const stillsOf = (set) => ({ ...set, classes: mapValues(set.classes, (c) => ({ ...c, walks: {} })) });
/**
 * The weapon the class `kind` of `set` holds.
 * @param {Weapons} set
 * @param {string} kind
 */
const heldBy = (set, kind) => {
  const { weapon } = lookup(set, kind, 'wield class');
  assert.ok(weapon, `${kind} holds no weapon`);
  return weapon;
};
/**
 * The seat of the weapon a baked clip holds.
 * @param {BakedClip} clip
 */
const seatOf = (clip) => {
  assert.ok(clip.held, `a ${clip.kind} clip holds no weapon`);
  return clip.held;
};
/**
 * Frame `k` of a baked clip, counted from its end when negative.
 * @param {BakedClip} clip
 * @param {number} k
 */
const frameOf = (clip, k) => {
  const frame = clip.frames.at(k);
  assert.ok(frame, `a ${clip.kind} clip of ${clip.frames.length} frames has no frame ${k}`);
  return frame;
};
/**
 * What a pose file reaches for.
 * @param {KeyPose} pose
 */
const reachOf = ({ reach }) => {
  assert.ok(reach, 'the pose reaches for nothing');
  return reach;
};
/**
 * The hand the bare-handed strike `name` of the class `kind` strikes with: the one its hit key carries farthest from
 * the guard.
 * @param {Readonly<Record<string, KeyPose>>} poses
 * @param {string} kind
 * @param {string} name
 */
const strikingHand = (poses, kind, name) => {
  const hitReach = reachOf(lookup(poses, `${kind}_strike_${name}-hit`, 'pose')),
    guardReach = reachOf(lookup(poses, `${kind}_stance_guard`, 'pose'));
  /** @param {string} id */
  const travel = (id) => length(sub(lookup(hitReach, id, 'reach').target, lookup(guardReach, id, 'reach').target));
  const [hand] = Object.keys(hitReach).sort((a, b) => travel(b) - travel(a));
  assert.ok(hand !== undefined, 'the hit reaches with no hand');
  return hand;
};
/**
 * The class a stance's or strike's clip is of, by its name.
 * @param {string} name
 * @param {'stance' | 'strike'} action
 */
const classOf = (name, action) => {
  const [kind] = name.split(`_${action}_`);
  assert.ok(kind, `${name} is no ${action}'s name`);
  return kind;
};
/**
 * The entries of two lists of one length, paired.
 * @param {readonly number[]} a
 * @param {readonly number[]} b
 * @returns {[number, number][]}
 */
const paired = (a, b) => {
  assert.equal(b.length, a.length);
  return a.map((x, i) => {
    const y = b[i];
    assert.ok(y !== undefined);
    return [x, y];
  });
};
/**
 * The sum of the products of two lists' paired entries.
 * @param {readonly number[]} a
 * @param {readonly number[]} b
 */
const inner = (a, b) => paired(a, b).reduce((sum, [x, y]) => sum + x * y, 0);
/**
 * The weapon as a clip's held `seat` stands it on the leading hand's joint node in `posed`: its file carried into the
 * root frame, turned to its held axes, then by the seat's turn. The node rests at the bone's head, turned by its
 * node.rotation, and the bone's transform carries it from there.
 * @param {HeldSeat} seat
 * @param {Pick<Weapon, 'held' | 'at'>} weapon
 * @param {Posed} posed
 * @returns {Transform}
 */
const seatedWeapon = (seat, weapon, posed) => {
  const { head, node } = boneIn(rig, seat.bone);
  const hand = composed(transformOf(posed, seat.bone), { r: quatToMat3(node.rotation), t: head }),
    turn = quatToMat3(seat.turn);
  return {
    r: [hand.r, turn, weapon.held].reduce(mulMM),
    t: add(hand.t, mulMV(hand.r, sub(seat.at, mulMV(mulMM(turn, weapon.held), weapon.at)))),
  };
};
// Baking every wield takes most of a minute, so the default run bakes one strike of a class whose second hand takes the
// weapon again in every frame, the path a one-hand strike never walks, and the bare-handed classes, which hold nothing
// to bake against and whose block work a game times by its clips; ASSETS_SWEEPS=1 bakes them all, as the build does
// when it refuses any frame `wieldProblems` finds.
const twoHandedClass = Object.entries(wields.classes).find(
  ([, { weapon }]) => Object.keys(weapon?.hands ?? {}).length > 1,
);
const bareClasses = Object.fromEntries(Object.entries(wields.classes).filter(([, { weapon }]) => !weapon));
// The bare-handed classes' key poses, for the hand each strike strikes with and where its hit lands.
const barePoses = wieldPoses(
  rig,
  { ...wields, classes: bareClasses },
  mapValues(bareClasses, () => ({})),
);
assert.ok(twoHandedClass, 'no wield class holds a weapon in two hands');
const [twoHanded, cls] = twoHandedClass;
const { strikes: strikeSpecs } = cls;
assert.ok(strikeSpecs, `${twoHanded} has no strikes`);
const [strike] = Object.keys(strikeSpecs);
assert.ok(strike !== undefined, `${twoHanded} has no strike`);
/** @type {Wields} */
const baking = process.env.ASSETS_SWEEPS
  ? stillsOf(wields)
  : {
      ...wields,
      classes: {
        [twoHanded]: {
          ...cls,
          stances: { guard: lookup(cls.stances, 'guard', 'stance') },
          strikes: { [strike]: lookup(strikeSpecs, strike, 'strike') },
          walks: {},
        },
        ...stillsOf({ ...wields, classes: bareClasses }).classes,
      },
    };
/** @type {Baked | undefined} */
let baked;
const bakedWields = () => (baked ??= wieldClips(rig, { wields: baking, weapons, gait }, itemMesh));
const strikes = () => Object.entries(bakedWields().clips).filter(([, clip]) => clip.phases);

test("the wields' pose files are what their tool writes from their key frames", () => {
  const poses = wieldPoses(rig, wields, weapons);
  assert.ok(Object.keys(poses).length > 0);
  for (const [name, file] of Object.entries(poses)) {
    assert.equal(
      readFileSync(join(repo, 'models/poses', `${name}.json`), 'utf8'),
      `${poseJson(file)}\n`,
      `${name}: run tools/wields.mjs`,
    );
  }
});

test('a strike whose phase shares are not all positive or do not sum to 100 is refused', () => {
  const shares = { windup: 25, strike: 25, follow: 25, recovery: 25 };
  assert.equal(strikePhases({ shares }).at(-1)?.to, 1);
  for (const bad of [
    { ...shares, follow: 0 },
    { windup: 25, strike: 25, follow: 50 },
    { ...shares, windup: 30 },
  ]) {
    assert.throws(() => strikePhases({ shares: bad }), JSON.stringify(bad));
  }
});

test("every strike's phases end one after another, the last with the clip, and its hit lands where the strike phase ends", () => {
  const timings = Object.values(wields.classes).flatMap(({ strikes: all }) => {
    assert.ok(all, 'a wield class has no strikes');
    return Object.entries(all).map(([name, spec]) => ({ name, ...strikeTiming(spec) }));
  });
  assert.ok(timings.length > 0);
  for (const { name, durationSimSeconds, hitAtSimSeconds, phases } of timings) {
    const ends = phases.map(({ endsAtSimSeconds }) => endsAtSimSeconds);
    assert.ok(
      ends.every((end, i) => end > (ends[i - 1] ?? 0)),
      `${name}: phases end at [${ends}]`,
    );
    assert.equal(ends.at(-1), durationSimSeconds, `${name}: the last phase ends with the clip`);
    assert.equal(hitAtSimSeconds, phases.find(({ phase }) => phase === 'strike')?.endsAtSimSeconds, name);
  }
});

test('a strike that names a drawn key recovers through it halfway, gathering speed into it and slowing out of it', () => {
  const spec = { shares: { windup: 20, strike: 10, follow: 30, recovery: 40 }, seconds: 1 };
  const plain = strikeMoves(wields, spec);
  const drawn = strikeMoves(wields, { ...spec, drawn: { body: {} } });
  assert.deepEqual(
    plain.map(({ key }) => key),
    [undefined, 'windup', 'hit', 'follow', undefined],
  );
  assert.deepEqual(drawn.slice(0, 4), plain.slice(0, 4), 'the moves up to the follow are unchanged');
  assert.deepEqual(drawn.slice(4), [
    { key: 'drawn', at: 0.8, easing: 'ease-in' },
    { at: 1, easing: 'ease-out' },
  ]);
});

test("a baked strike starts and ends in its class's guard", () => {
  const { clips } = bakedWields();
  assert.ok(strikes().length > 0);
  for (const [name, clip] of strikes()) {
    const guard = frameOf(lookup(clips, name.replace(/_strike_.*/, '_stance_guard'), 'clip'), 0);
    for (const frame of [frameOf(clip, 0), frameOf(clip, -1)]) {
      assert.ok(Math.max(...sub(frame.root, guard.root).map(Math.abs)) < 1e-6, `${name}: stands where the guard does`);
      for (const [id, q] of Object.entries(guard.rotations)) {
        const turn = Math.abs(inner(q, lookup(frame.rotations, id, 'rotation')));
        assert.ok(turn > 1 - 1e-9, `${name}: ${id} turns as in the guard`);
      }
    }
  }
});

test("every baked wield frame stays within its limits, each hand on its weapon's grip", () => {
  assert.deepEqual(wieldProblems(bakedWields().reports), []);
});

test("a weapon seated by a strike's held seat stands where the hit key holds it, its striking end ahead of the chest", () => {
  const armed = strikes().filter(([, clip]) => clip.held);
  assert.ok(armed.length > 0);
  const poses = wieldPoses(rig, baking, weapons);
  for (const [name, clip] of armed) {
    const weapon = heldBy(weapons, classOf(name, 'strike'));
    const { frame, held: holding } = compilePose(rig, lookup(poses, `${name}-hit`, 'pose'), { meshOf: itemMesh });
    const posed = boneTransforms(rig.bones, decodeFrame(frame));
    const chest = transformOf(posed, 'spine');
    const seat = seatOf(clip);
    const { r, t } = seatedWeapon(seat, weapon, posed);
    const item = lookup(holding, seat.bone, 'held item');
    assert.ok(
      length(sub(t, item.t)) < 1e-3,
      `${name}: the seat puts the weapon ${length(sub(t, item.t))} m from where the hit key holds it`,
    );
    assert.ok(
      paired(r, item.r).every(([x, y]) => Math.abs(x - y) < 1e-3),
      `${name}: the seat turns the weapon off the hit key's`,
    );
    const end = applyPoint({ r, t }, lookup(weapon.anchors, 'strike', 'anchor'));
    assert.ok(
      end[2] > chest.t[2] + 0.3,
      `${name}: the striking end stands ${(end[2] - chest.t[2]).toFixed(2)} m ahead of the chest`,
    );
  }
});

// skelly holds an item with its grip point on the palm's face where the arm's grip anchor lies
// (https://github.com/roobie/skelly, `packages/presentation/src/render/armRig.ts`, `gripFromWrist`), and plays a wield
// clip's held seat on its figure only within this of that point (https://github.com/roobie/skelly,
// `packages/deadvox/test/wieldStance.test.ts`, `HAND_TOLERANCE_METRES`).
const FIST_TOLERANCE = 0.005;
// Where the figure's fist of `hand` closes, in the doll frame at rest: the palm's face beside the arm's grip anchor,
// read as the hand hangs, before the doll's rest turn carries both.
/** @param {BuiltBone} hand */
const fistPoint = (hand) => {
  const { model, site, mirror } = hand.bind;
  const { box, rest } = boundBox(hand.bind);
  const sign = mirror ? -1 : 1;
  const { anchors } = thingOf(model);
  assert.ok(anchors, `${model} has no anchors`);
  const [x, y, z] = lookup(anchors, 'grip', 'anchor');
  const sited = doll.sites[site];
  assert.ok(sited, `the doll has no site ${site}`);
  const resting = add(sited.at, mulMV(rest.r, [sign * x, y, z]));
  const anchor = mulMV(transpose(rest.r), sub(resting, rest.t));
  return applyPoint(rest, [sign > 0 ? box.max[0] : box.min[0], anchor[1], anchor[2]]);
};

test("a melee guard's held seat closes each hand's fist on the weapon where the player figure holds it", () => {
  const armed = Object.entries(wields.classes).filter(([, { weapon }]) => weapon);
  assert.ok(armed.length > 1);
  /** @type {Wields} */
  const guards = {
    ...wields,
    classes: mapValues(Object.fromEntries(armed), (c) => ({
      ...c,
      stances: { guard: lookup(c.stances, 'guard', 'stance') },
      strikes: {},
      walks: {},
    })),
  };
  const { clips } = wieldClips(rig, { wields: guards, weapons, gait }, itemMesh);
  for (const [kind, { weapon: spec }] of armed) {
    assert.ok(spec, `${kind} holds no weapon`);
    const clip = lookup(clips, `${kind}_stance_guard`, 'clip');
    const { turn } = seatOf(clip);
    assert.ok(Math.abs(Math.hypot(...turn) - 1) < 1e-12, `${kind}: the held turn is ${Math.hypot(...turn)} long`);
    const posed = boneTransforms(rig.bones, decodeFrame(frameOf(clip, 0)));
    const weapon = heldBy(weapons, kind);
    const seated = seatedWeapon(seatOf(clip), weapon, posed);
    const along = mulMV(seated.r, mulMV(transpose(weapon.held), [0, 0, 1]));
    for (const [id, { seat }] of Object.entries(spec.hands)) {
      assert.ok(seat !== undefined, `${kind}: ${id} is not seated along the handle`);
      const onHandle = add(applyPoint(seated, weapon.at), scale(along, seat));
      const fist = applyPoint(transformOf(posed, id), fistPoint(boneIn(rig, id)));
      const off = length(sub(onHandle, fist));
      assert.ok(off <= FIST_TOLERANCE, `${kind}: ${id}'s fist closes ${(off * 1000).toFixed(1)} mm off the handle`);
    }
  }
});

test("every baked strike's hit falls within a frame of where its striking end reaches farthest ahead", () => {
  // A game lands the blow and the target's flinch at the hit, and the target stands ahead of the figure, so the weapon's
  // striking end, or a bare hand's fist, meets it where it reaches farthest ahead. A bare strike's striking hand is the
  // one that reaches farthest.
  assert.ok(strikes().length > 0);
  for (const [name, clip] of strikes()) {
    const kind = classOf(name, 'strike');
    const { held, durationSimSeconds, hitAtSimSeconds } = clip;
    assert.ok(durationSimSeconds !== undefined && hitAtSimSeconds !== undefined, `${name} has no timing`);
    const posed = clip.frames.map((frame) => boneTransforms(rig.bones, decodeFrame(frame)));
    /** @param {HeldSeat} seat */
    const weaponEnd = (seat) => {
      const weapon = heldBy(weapons, kind);
      const end = lookup(weapon.anchors, 'strike', 'anchor');
      return posed.map((p) => applyPoint(seatedWeapon(seat, weapon, p), end));
    };
    /** The track of each free hand's tip, for a class that holds nothing. */
    const handTracks = () => {
      const { free } = lookup(wields.classes, kind, 'wield class');
      assert.ok(free, `${kind} has no free hands`);
      return Object.keys(free).map((hand) =>
        posed.map((p) => applyPoint(transformOf(p, hand), boneIn(rig, hand).tail)),
      );
    };
    const tracks = held ? [weaponEnd(held)] : handTracks();
    // Each track's farthest reach ahead and the frame it comes in; the striking track is the one reaching farthest.
    const reaches = tracks.map((track) =>
      track.reduce((best, [, , z], k) => (z > best.z ? { z, k } : best), { z: -Infinity, k: 0 }),
    );
    const { k } = reaches.reduce((best, reach) => (reach.z > best.z ? reach : best));
    const step = durationSimSeconds / (clip.frames.length - 1);
    const contact = k * step;
    assert.ok(
      Math.abs(contact - hitAtSimSeconds) <= step + 1e-9,
      `${name}: the striking end reaches farthest ahead at ${contact.toFixed(3)} s, the hit lands at ${hitAtSimSeconds} s`,
    );
  }
});

test('a bare-handed strike lands its fist ahead of the shoulders, between them and ahead of its own elbow', () => {
  // The target stands ahead of the figure: a fist landing out to the side misses it, and one level with its elbow lands
  // an elbow strike.
  const bare = Object.entries(bareClasses);
  assert.ok(bare.length > 0);
  for (const [kind, { strikes: all }] of bare) {
    assert.ok(all, `${kind} has no strikes`);
    for (const name of Object.keys(all)) {
      const hit = lookup(barePoses, `${kind}_strike_${name}-hit`, 'pose');
      const hitReach = reachOf(hit);
      const hand = strikingHand(barePoses, kind, name);
      const posed = boneTransforms(rig.bones, decodeFrame(compilePose(rig, hit).frame));
      /**
       * @param {string} id
       * @param {'head' | 'tail'} end
       */
      const point = (id, end) => applyPoint(transformOf(posed, id), boneIn(rig, id)[end]);
      const { parent } = boneIn(rig, hand);
      assert.ok(parent !== null, `${hand} has no elbow`);
      const fist = point(hand, 'tail'),
        elbow = point(parent, 'head');
      const shoulders = Object.keys(hitReach).map((id) => point(shoulderOf(rig, id).id, 'head'));
      const [right, left] = shoulders.map(([x]) => x).sort((a, b) => a - b);
      assert.ok(right !== undefined && left !== undefined, `${kind} ${name}: the hit reaches with no shoulders`);
      assert.ok(
        shoulders.every(([, , z]) => fist[2] > z),
        `${kind} ${name}: the fist lands behind a shoulder`,
      );
      assert.ok(
        fist[0] > right && fist[0] < left,
        `${kind} ${name}: the fist lands ${fist[0].toFixed(2)} m across, outside the shoulders`,
      );
      assert.ok(
        fist[2] > elbow[2],
        `${kind} ${name}: the fist lands ${(elbow[2] - fist[2]).toFixed(2)} m behind its elbow`,
      );
    }
  }
});

// How far into a block a part only touching it may stand, and how near the block the hit brings the fist.
const CONTACT = 0.002;
// How far off a block its depth is measured; a part farther off stands clear of it.
const BLOCK_REACH = 0.1;
// Every part of the body, as the vertices of its mesh in its bone's frame: a part reaching into a block through one of
// its faces reaches deepest at one of them. The legs stand as the guard's do, close behind the block, so they are
// probed with the arms.
const bodyParts = rest.body.map(({ bone, mesh }) => ({
  bone,
  points: Array.from({ length: mesh.positions.length / 3 }, (_, i) => pointAt(mesh.positions, 3 * i)),
}));

test('a bare fist meets the top of the block its strike works at the hit, no part of the body enters the block, and no arm swings faster than a swing reads outside the blow', () => {
  // A game sets the block or breaks it at the hit, so the fist meets it in the frame played there; a part within a
  // block the game shows reads as buried. A fist setting the block slows to rest on it; one breaking it is driven down
  // onto it, the one swing let snap.
  const { clips } = bakedWields();
  const arms = [...gait.bones.arms, ...gait.bones.elbows];
  const worked = Object.entries(bareClasses).flatMap(([kind, { strikes: all }]) =>
    Object.entries(all ?? {}).flatMap(([name, { block }]) => (block ? [{ kind, name, block }] : [])),
  );
  assert.ok(worked.length > 0, 'no bare-handed strike works a block');
  for (const { kind, name, block } of worked) {
    const clip = lookup(clips, `${kind}_strike_${name}`, 'clip');
    const named = `${kind} ${name}`;
    const { frames } = clip;
    const durationSimSeconds = present(clip.durationSimSeconds, `${named}'s duration`),
      hitAtSimSeconds = present(clip.hitAtSimSeconds, `${named}'s hit`);
    const step = durationSimSeconds / (frames.length - 1);
    const k = Math.round(hitAtSimSeconds / step);
    assert.ok(Math.abs(hitAtSimSeconds / step - k) < 1e-9, `${named}: the hit falls between frames`);
    const posed = frames.map((frame) => boneTransforms(rig.bones, decodeFrame(frame)));
    const solid = posedSolid(boxes([block.min, block.max]), IDENTITY);
    // How far the body stands off the block in each frame, and the point of it nearest the block.
    const gaps = posed.map((p, f) => {
      let nearest = { depth: Infinity, bone: '', at: /** @type {Vec3} */ ([0, 0, 0]) };
      for (const { bone, points } of bodyParts) {
        const t = transformOf(p, bone);
        for (const local of points) {
          const at = applyPoint(t, local);
          const depth = signedDepth(solid, at, BLOCK_REACH);
          if (depth < nearest.depth) nearest = { depth, bone, at };
        }
      }
      assert.ok(
        nearest.depth >= -CONTACT,
        `${named} frame ${f}: the ${nearest.bone} stands ${(-nearest.depth * 1000).toFixed(1)} mm into the block`,
      );
      return nearest;
    });
    const hit = itemAt(gaps, k);
    assert.ok(
      hit.depth <= CONTACT,
      `${named}: at the hit the body stands ${(hit.depth * 1000).toFixed(1)} mm off the block`,
    );
    assert.ok(hit.at[1] >= block.max[1] - CONTACT, `${named}: at the hit the ${hit.bone} meets the block's side`);
    gaps.forEach(({ depth }, f) =>
      assert.ok(f === k || depth > hit.depth, `${named}: frame ${f} comes nearer the block than the hit`),
    );
    const hand = strikingHand(barePoses, kind, name);
    /** @param {number} f */
    const knuckles = (f) => applyPoint(transformOf(itemAt(posed, f), hand), boneIn(rig, hand).tail);
    /**
     * @param {number} f
     * @returns {Vec3}
     */
    const velocity = (f) => scale(sub(knuckles(f), knuckles(f - 1)), 1 / step);
    const landing = velocity(k);
    const [vx, vy, vz] = landing;
    if (block.landing === 'blow')
      assert.ok(-vy > 2 * Math.hypot(vx, vz), `${named}: the fist lands at ${landing} m/s, not down`);
    else {
      const fastest = Math.max(...frames.slice(1).map((_, f) => length(velocity(f + 1))));
      assert.ok(length(landing) < fastest / 10, `${named}: the fist sets the block at ${landing} m/s, still moving`);
    }
    // A blow runs from the end of its wind-up through the frame after the hit, where the fist rebounds.
    const windup = present(
      clip.phases?.find(({ phase }) => phase === 'windup'),
      `${named}'s wind-up`,
    );
    /** @param {number} f */
    const inBlow = (f) => block.landing === 'blow' && f * step > windup.endsAtSimSeconds && f <= k + 1;
    frames.slice(1).forEach((frame, i) => {
      if (inBlow(i + 1)) return;
      const { degrees, bone } = seam(rig, itemAt(frames, i), frame, arms);
      const speed = degrees / step;
      assert.ok(speed <= ARM_DEGREES_PER_SECOND, `${named} frame ${i + 1}: ${bone} swings at ${speed}°/s`);
    });
  }
});

const gunWeapons = wieldWeapons(guns, thingOf, itemMesh);
const gunPoses = wieldPoses(rig, guns, gunWeapons);
/** @type {Baked | undefined} */
let gunBake;
const bakedGuns = () => (gunBake ??= wieldClips(rig, { wields: stillsOf(guns), weapons: gunWeapons, gait }, itemMesh));
const DEG = 180 / Math.PI;
// A gun stance's pose file compiled: the figure posed round the gun, and the gun's points where the pose holds it.
/** @param {string} name */
const gunStance = (name) => {
  const family = classOf(name, 'stance');
  const { frame, held } = compilePose(rig, lookup(gunPoses, name, 'pose'), { meshOf: itemMesh });
  const { weapon } = lookup(guns.classes, family, 'gun class');
  assert.ok(weapon, `${family} holds no gun`);
  const item = lookup(held, weapon.lead, 'held item');
  return {
    family,
    item,
    weapon: heldBy(gunWeapons, family),
    posed: boneTransforms(rig.bones, decodeFrame(frame)),
    /** @param {Vec3} p */
    at: (p) => applyPoint(item, p),
  };
};
/** @param {string} stance */
const stancesOf = (stance) => Object.keys(gunPoses).filter((name) => name.endsWith(`_stance_${stance}`));

test("the gun clips' pose files are what their tool writes from their key frames", () => {
  assert.deepEqual(
    Object.keys(gunPoses).sort(),
    gunIds.flatMap((id) => [`${id}_stance_guard`, `${id}_stance_idle`]).sort(),
  );
  for (const [name, file] of Object.entries(gunPoses)) {
    assert.equal(
      readFileSync(join(repo, 'models/poses', `${name}.json`), 'utf8'),
      `${poseJson(file)}\n`,
      `${name}: run tools/wields.mjs`,
    );
  }
});

test('every baked gun frame stays within its limits, each palm on its socket', () => {
  assert.deepEqual(wieldProblems(bakedGuns().reports), []);
});

test("a gun seated by its clip's held seat stands where the clip's key holds it", () => {
  for (const [name, clip] of Object.entries(bakedGuns().clips)) {
    const { weapon, item } = gunStance(name);
    const { r, t } = seatedWeapon(seatOf(clip), weapon, boneTransforms(rig.bones, decodeFrame(frameOf(clip, 0))));
    const off = length(sub(t, item.t));
    assert.ok(off < 1e-3, `${name}: the seat puts the gun ${(off * 1000).toFixed(2)} mm from its key's`);
    const cos = (inner(r, item.r) - 1) / 2;
    const turn = Math.acos(Math.min(1, cos)) * DEG;
    assert.ok(turn < 0.1, `${name}: the seat turns the gun ${turn.toFixed(2)}° off its key's`);
  }
});

test('at guard the bore points level and straight ahead', () => {
  assert.ok(stancesOf('guard').length > 0);
  for (const name of stancesOf('guard')) {
    const bore = mulMV(gunStance(name).item.r, [0, 0, 1]);
    const heading = Math.atan2(bore[0], bore[2]) * DEG,
      tip = -Math.asin(bore[1]) * DEG;
    assert.ok(Math.abs(heading) < 10, `${name}: the bore heads ${heading.toFixed(1)}° off straight ahead`);
    assert.ok(Math.abs(tip) <= 0.5, `${name}: the bore tips ${tip.toFixed(2)}°`);
  }
});

// A shouldered gun is leaned into, so a guard that tips the chest or the head back, as a twist far round with a lean
// or a tilt across it can, reads as recoiling from the gun.
test('at guard the trunk and the head stand upright or lean forward, never back', () => {
  assert.ok(stancesOf('guard').length > 0);
  for (const name of stancesOf('guard')) {
    const { posed } = gunStance(name);
    for (const id of ['spine', 'head']) {
      const back = -Math.asin(mulMV(transformOf(posed, id).r, [0, 1, 0])[2]) * DEG;
      assert.ok(back <= 1e-6, `${name}: the ${id} leans ${back.toFixed(1)}° back`);
    }
  }
});

test('at idle the muzzle points down ahead of the toes', () => {
  assert.ok(stancesOf('idle').length > 0);
  for (const name of stancesOf('idle')) {
    const { weapon, posed, at } = gunStance(name);
    const muzzle = at(lookup(weapon.anchors, 'muzzle', 'anchor')),
      grip = at(weapon.at);
    assert.ok(muzzle[1] < grip[1], `${name}: the muzzle stands ${(muzzle[1] - grip[1]).toFixed(2)} m above the grip`);
    const toes = Math.max(
      ...['foot.L', 'foot.R'].map((id) => applyPoint(transformOf(posed, id), boneIn(rig, id).tail)[2]),
    );
    assert.ok(muzzle[2] > toes, `${name}: the muzzle stands ${(toes - muzzle[2]).toFixed(2)} m behind the toes`);
  }
});

test('in every stance the stock is borne in the shoulder, no part of the gun sunk into the body', () => {
  assert.ok(Object.keys(gunPoses).length > 0);
  for (const name of Object.keys(gunPoses)) {
    const { family, posed, at } = gunStance(name);
    assertBorne(name, sinking(posed, itemMesh(family).positions, at));
  }
});

test('a wield class baked once is read from the cache, and a changed class, gait, mesh or bake bakes it again', async () => {
  const cache = mkdtempSync(join(tmpdir(), 'wields-cache-'));
  try {
    const [family] = Object.keys(guns.classes);
    assert.ok(family !== undefined, 'the guns have no class');
    const one = stillsOf({ ...guns, classes: { [family]: lookup(guns.classes, family, 'gun class') } });
    /**
     * @param {Wields} wields
     * @param {typeof itemMesh} [meshOf]
     * @param {string} [code]
     * @param {typeof gait} [walking]
     */
    const bake = (wields, meshOf = itemMesh, code = 'code', walking = gait) =>
      wieldResults(rig, { guns: { wields, weapons: gunWeapons, gait: walking } }, meshOf, {
        cache,
        workers: 1,
        bake: code,
      });
    // Compared as the export writes them: JSON keeps no -0, so a clip read back from the cache differs only there.
    /** @param {unknown} value */
    const written = (value) => JSON.stringify(value);
    const first = await bake(one);
    assert.deepEqual([first.baked, first.reused], [1, 0]);
    const again = await bake(one);
    assert.deepEqual([again.baked, again.reused], [0, 1]);
    assert.equal(written(again.results), written(first.results));
    for (const [name, clip] of Object.entries(lookup(first.results, 'guns', 'result').clips))
      assert.equal(written(clip), written(lookup(bakedGuns().clips, name, 'clip')));
    const slower = { ...one, framesPerSecond: one.framesPerSecond + 1 };
    assert.equal((await bake(slower)).baked, 1);
    /** @param {string} id */
    const moved = (id) => {
      const mesh = itemMesh(id);
      return { ...mesh, positions: mesh.positions.map((x, i) => (i === 0 ? x + 1e-3 : x)) };
    };
    assert.equal((await bake(one, moved)).baked, 1);
    assert.equal((await bake(one, itemMesh, 'other code')).baked, 1);
    const [walk] = Object.keys(gait.walks);
    assert.ok(walk !== undefined, 'the gait has no walk');
    const longer = { ...gait, walks: { ...gait.walks, [walk]: { ...lookup(gait.walks, walk, 'walk'), swingDeg: 1 } } };
    assert.equal((await bake(one, itemMesh, 'code', longer)).baked, 1);
  } finally {
    rmSync(cache, { recursive: true });
  }
});

// The guns as stills but for the first, which also walks: it bakes far longer than the rest, so on a pool the others
// finish before it does.
const gunSets = () => {
  const [first] = Object.keys(guns.classes);
  const classes = mapValues(guns.classes, (c, name) => (name === first ? c : { ...c, walks: {} }));
  return { guns: { wields: { ...guns, classes }, weapons: gunWeapons, gait: { ...gait, walks: walkAlone } } };
};
const gunTasks = () => wieldTasks(rig, gunSets(), itemMesh);

// A class is keyed by its task as JSON and its worker is posted the task by structured clone, so the task must come
// back from JSON as the task it was.
test('the task a wield class is keyed by holds all of what the worker is posted', () => {
  assert.ok(gunTasks().length > 1);
  const melee = wieldTasks(rig, { melee: { wields, weapons, gait } }, itemMesh);
  for (const { task } of [...gunTasks(), ...melee])
    assert.deepEqual(JSON.parse(keyedTask(task)), structuredClone(task));
});

// The first class walks, so the replay takes the gait's path through the bake as well as the stances'.
test('a wield class bakes the same from the files its key lists alone', async () => {
  const [first] = gunTasks();
  assert.ok(first, 'the guns have no class to bake');
  await assertHermetic('wieldBake.mjs', 'bakeClass', first.task);
});

test('classes baked on a pool come back in the order of the classes, whichever bakes first', async () => {
  const serial = gunTasks().map(({ task }) => bakeClass(task));
  const pooled = await wieldResults(rig, gunSets(), itemMesh, { workers: serial.length });
  const { clips } = lookup(pooled.results, 'guns', 'result');
  assert.deepEqual(
    Object.keys(clips),
    serial.flatMap((baked) => Object.keys(baked.clips)),
  );
  assert.equal(JSON.stringify(clips), JSON.stringify(Object.assign({}, ...serial.map((baked) => baked.clips))));
});

// The held walks: by default one gun and one melee class in one walk, every stance each walks in, since every walk
// takes the same path through the bake; ASSETS_SWEEPS=1 bakes every class in every walk.
const walkSets = {
  melee: { wields, weapons, classes: [twoHanded] },
  guns: { wields: guns, weapons: gunWeapons, classes: ['rifle_pipe'] },
};
const emptyWalks = locomotionClips(rig, gait).clips;
/**
 * The empty walk `walk`, a loop of pose frames.
 * @param {string} walk
 */
const emptyWalk = (walk) => {
  const clip = lookup(emptyWalks, walk, 'walk');
  assert.ok('frames' in clip, `${walk} is not a pose clip`);
  return clip;
};
// Each held walk baked: its set, class, walk and stance, the clip, its reports and the class's weapon and sockets.
const bakeHeldWalks = () =>
  Object.entries(walkSets).flatMap(([setName, set]) => {
    const names = process.env.ASSETS_SWEEPS ? Object.keys(set.wields.classes) : set.classes;
    const walks = process.env.ASSETS_SWEEPS ? gait.walks : walkAlone;
    const classes = Object.fromEntries(
      names.map(
        /** @returns {[string, WieldClass]} */
        (name) => [name, { ...lookup(set.wields.classes, name, 'wield class'), strikes: {} }],
      ),
    );
    const { clips, reports } = wieldClips(
      rig,
      { wields: { ...set.wields, classes }, weapons: set.weapons, gait: { ...gait, walks } },
      itemMesh,
    );
    return Object.entries(classes).flatMap(([kind, cls]) =>
      Object.keys(walks).flatMap((walk) => {
        assert.ok(cls.walks, `${kind} has no walks`);
        return Object.entries(cls.walks).map(([stance, carry]) => {
          const name = `${kind}_${walk}_${stance}`;
          const baked = { clip: lookup(clips, name, 'clip'), reports: lookup(reports, name, 'report list') };
          return {
            name,
            set: setName,
            kind,
            cls,
            walk,
            stance,
            carry,
            ...baked,
            ...lookup(set.weapons, kind, 'wield class'),
          };
        });
      }),
    );
  });
/** @type {ReturnType<typeof bakeHeldWalks> | undefined} */
let walkBake;
const heldWalks = () => (walkBake ??= bakeHeldWalks());
// The held walks of the classes that hold a weapon, with the weapon's spec.
const armedWalks = () =>
  heldWalks().flatMap((walking) => {
    const { cls, weapon, sockets } = walking;
    if (!cls.weapon) return [];
    assert.ok(weapon && sockets, `${walking.name}: its class holds a weapon its set gives no seat for`);
    return [{ ...walking, spec: cls.weapon, weapon, sockets }];
  });
// Each frame of an armed held walk: its pose, its posed bones and its weapon as the held seat stands it.
/** @param {{ clip: BakedClip; weapon: Weapon }} walking */
const seatedFrames = ({ clip, weapon }) => {
  const seat = seatOf(clip);
  return clip.frames.map((frame) => {
    const pose = decodeFrame(frame);
    const posed = boneTransforms(rig.bones, pose);
    return { pose, posed, seated: seatedWeapon(seat, weapon, posed) };
  });
};

test('every held walk is baked, each frame within its limits and each hand on its grip', () => {
  assert.ok(armedWalks().length > 0);
  for (const { name, reports } of heldWalks()) {
    assert.deepEqual(wieldProblems({ [name]: reports }), [], name);
  }
});

test('a held walk is played as its empty walk is: its header, and its legs frame for frame', () => {
  const { legs, knees } = gait.bones;
  for (const { name, walk, clip } of heldWalks()) {
    const { frames, ...header } = clip;
    const { held, ...shape } = header;
    assert.deepEqual(shape, walkLoop(rig, gait, lookup(gait.walks, walk, 'walk')), name);
    const empty = emptyWalk(walk);
    assert.equal(frames.length, empty.frames.length, name);
    frames.forEach((frame, k) => {
      for (const id of [...legs, ...knees])
        assert.deepEqual(frame.rotations[id], frameOf(empty, k).rotations[id], `${name} frame ${k}: ${id}`);
    });
  }
});

test("a held walk's palms stay on their sockets of the weapon its held seat stands", () => {
  for (const walking of armedWalks()) {
    const { name, spec, carry, sockets } = walking;
    const hands = carry.arms === 'held' ? Object.keys(spec.hands) : [spec.lead];
    seatedFrames(walking).forEach(({ pose, seated }, k) => {
      for (const id of hands) {
        const socket = lookup(sockets, id, 'socket');
        const { item } = holdItem(rig, pose, id, {
          model: spec.model,
          socket,
          ...graspOf(lookup(spec.hands, id, 'hand')),
        });
        const off = length(sub(applyPoint(item, socket.at), applyPoint(seated, socket.at)));
        assert.ok(off < 1e-3, `${name} frame ${k}: ${id} stands ${(off * 1000).toFixed(1)} mm off its socket`);
      }
    });
  }
});

test("walking at guard the bore points straight ahead, level but for its stance's share of the walk's lean", () => {
  const guards = armedWalks().filter(({ set, stance }) => set === 'guns' && stance === 'guard');
  assert.ok(guards.length > 0);
  for (const walking of guards) {
    const leaning = (walking.carry.lean ?? 0) * lookup(gait.walks, walking.walk, 'walk').leanDeg;
    seatedFrames(walking).forEach(({ seated }, k) => {
      const bore = mulMV(seated.r, [0, 0, 1]);
      const heading = Math.atan2(bore[0], bore[2]) * DEG,
        tip = -Math.asin(bore[1]) * DEG;
      assert.ok(Math.abs(heading) < 10, `${walking.name} frame ${k}: the bore heads ${heading.toFixed(1)}° off ahead`);
      assert.ok(
        Math.abs(tip - leaning) <= 0.5,
        `${walking.name} frame ${k}: the bore tips ${tip.toFixed(2)}°, the lean it follows ${leaning.toFixed(2)}°`,
      );
    });
  }
});

test('a walking gun, or a weapon walked in both hands, stands clear of the body, and none reaches below the ground', () => {
  for (const walking of armedWalks()) {
    const { positions } = itemMesh(walking.spec.model);
    seatedFrames(walking).forEach(({ posed, seated }, k) => {
      /** @param {Vec3} p */
      const at = (p) => applyPoint(seated, p);
      const name = `${walking.name} frame ${k}`;
      if (walking.carry.arms === 'held')
        for (const { bone, depth } of sinking(posed, positions, at))
          assert.ok(depth <= SINK, `${name}: the weapon stands ${(depth * 1000).toFixed(0)} mm into the ${bone}`);
      let lowest = Infinity;
      for (let i = 0; i < positions.length; i += 3) lowest = Math.min(lowest, at(pointAt(positions, i))[1]);
      assert.ok(lowest >= 0, `${name}: the weapon reaches ${(-lowest * 1000).toFixed(0)} mm below the ground`);
    });
  }
});

/**
 * The export of `sets` as the build writes it, but read from the tree it writes into.
 * @param {Partial<typeof WIELD_SETS>} sets
 */
const exportWields = async (sets) => {
  const { rig, dressing, meshOf, sets: read } = wieldModels(treeFiles(built, manifest), { sets });
  const { results } = await wieldResults(rig, read, meshOf);
  const exported = wieldFiles({ results, doll: wieldDoll(rig, dressing) }, { sets });
  writeWieldFiles(built, exported.files);
  return { files: [...exported.files.keys()], motions: exported.motions };
};

/**
 * The clips of the motions file the export wrote at `path` in the player's pack.
 * @param {string} path
 */
const exportedClips = (path) => {
  /** @type {{ clips: Record<string, Pick<BakedClip, 'held' | 'frames'>> }} */
  const { clips } = JSON.parse(readFileSync(join(built, outputPath(PLAYER_PACK, path)), 'utf8'));
  return clips;
};

test("the export lists the gun clips' motions entry, a clip with its held seat for every gun and stance", async () => {
  // The export reads the doll and the guns from the tree it writes into, so it writes into this test's own.
  const { files, motions } = await exportWields({ guns: WIELD_SETS.guns });
  const { path } = WIELD_SETS.guns.motions;
  assert.deepEqual(motions, [{ ...WIELD_SETS.guns.motions, pack: PLAYER_PACK, rig: 'motions/doll.rig.json' }]);
  assert.ok(files.includes(outputPath(PLAYER_PACK, path)));
  const clips = exportedClips(path);
  assertUnitRotations(clips);
  for (const id of gunIds)
    for (const stance of ['idle', 'guard']) {
      assert.ok(lookup(clips, `${id}_stance_${stance}`, 'clip').held, `${id}_stance_${stance}`);
      for (const walk of Object.keys(gait.walks))
        assert.ok(lookup(clips, `${id}_${walk}_${stance}`, 'clip').held, `${id}_${walk}_${stance}`);
    }
});

// Every melee strike bakes in this export, so it runs only on demand, and the melee file's rotations are guarded only
// then: the gun and locomotion files go through the same `roundedClips` and its length bound holds whatever the content.
const sweep = process.env.ASSETS_SWEEPS ? false : 'bakes every strike: set ASSETS_SWEEPS=1';
test('the export lists every melee class in every walk, held on a class with a weapon', { skip: sweep }, async () => {
  const { path } = WIELD_SETS.melee.motions;
  await exportWields({ melee: WIELD_SETS.melee });
  const clips = exportedClips(path);
  assertUnitRotations(clips);
  const expected = Object.entries(wields.classes).flatMap(([kind, { walks: carries, weapon }]) => {
    assert.ok(carries, `${kind} has no walks`);
    return Object.keys(gait.walks).flatMap((walk) =>
      Object.keys(carries).map((stance) => ({ name: `${kind}_${walk}_${stance}`, armed: Boolean(weapon) })),
    );
  });
  for (const { name, armed } of expected)
    assert.equal(Boolean(lookup(clips, name, 'clip').held), armed, `${name}: held`);
});
