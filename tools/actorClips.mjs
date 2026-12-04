// @ts-check
/** @import { Clips } from './actorFrame.mjs' */
/** @import { Figure } from './actorFigure.mjs' */
/** @import { MobRow, MobRun } from './layout.mjs' */
/** @import { Vec3 } from './packages/mobgen/src/core/math.ts' */
/** @import { Pose } from './packages/mobgen/src/core/pose.ts' */
/** @import { Realized } from './packages/mobgen/src/core/generate.ts' */
/** @import { Template } from './packages/mobgen/src/core/template.ts' */
/** @import { AttackClip } from './packages/mobgen/src/mob/attack.ts' */
/** @import { WalkActor } from './packages/mobgen/src/mob/gait.ts' */
/** @import { HumanoidParams } from './packages/mobgen/src/mob/humanoid.ts' */
/** @import { ClipDef, ClipFrame } from './packages/mobgen/src/mob/keyframes.ts' */
/** @import { FrameOptions } from './packages/mobgen/src/mob/leaper/motion.ts' */
import { fusedFigure } from './actorFigure.mjs';
import { isStepTiming, STEP_TIMINGS } from './layout.mjs';
import { clamp, mat3ToQuat, smoothstep } from './packages/mobgen/src/core/math.ts';
import { consumableTemplate } from './packages/mobgen/src/core/template.ts';
import { acidDeathPose, acidIdlePose, acidStrideLength } from './packages/mobgen/src/mob/acidPoses.ts';
import { acidTemplate } from './packages/mobgen/src/mob/acidTemplate.ts';
import { ARM_BONES, attackClipFor, attackOverlayFrame, attackRotations } from './packages/mobgen/src/mob/attack.ts';
import { CRAWL_HIT_PEAK_FRACTION, crawlGaitPose, crawlHitAngles } from './packages/mobgen/src/mob/crawl.ts';
import {
  CRITTER_DEATH_SECONDS,
  CRITTER_FLINCH,
  CRITTER_POUNCE,
  critterAttackPose,
  critterDeathPose,
  critterGaitPose,
  critterHitPose,
  critterIdlePose,
  critterStance,
  critterStrideLength,
} from './packages/mobgen/src/mob/critter.ts';
import {
  DRAGON_LUNGE,
  dragonAttackPose,
  dragonIdlePose,
  dragonStompPose,
  dragonStrideLength,
} from './packages/mobgen/src/mob/dragon.ts';
import { FLOATER_CAST, floaterCastPose, floaterDriftPose, floaterIdlePose } from './packages/mobgen/src/mob/floater.ts';
import {
  advanceClock,
  createGaitCache,
  footRestExtents,
  IDLE_BLEND_SPEED_MPS,
  INITIAL_CLOCK,
  legGeometryFor,
  stepLengthMeters,
  walkPose,
} from './packages/mobgen/src/mob/gait.ts';
import { HUMANOID_GAIT_STYLE_PARAMS, HUMANOID_MOTION_PARAMS } from './packages/mobgen/src/mob/humanoid.ts';
import { idleBasePose, idleMotion } from './packages/mobgen/src/mob/idle.ts';
import {
  INSECT_LUNGE,
  insectAttackPose,
  insectGaitPose,
  insectIdlePose,
  insectStrideLength,
} from './packages/mobgen/src/mob/insect.ts';
import { leaperClip, leaperFrame } from './packages/mobgen/src/mob/leaper/motion.ts';
import {
  DOG_POUNCE,
  dogAttackPose,
  dogIdlePose,
  quadrupedGaitPose,
  quadrupedStrideLength,
} from './packages/mobgen/src/mob/quadruped.ts';
import { flinchClipFor, HIT_FLINCH } from './packages/mobgen/src/mob/reactions.ts';
import { WALKER_DAMAGE, walkerClip, walkerFrame } from './packages/mobgen/src/mob/walker/motion.ts';

/** @typedef {Pick<MobRow, 'walk_frames' | 'attack_frames'>} FrameCounts */
/** @typedef {FrameCounts & Pick<MobRow, 'walkCycles' | 'step_timing' | 'crawls' | 'crawl_stride' | 'walk_speed' | 'run'>} HumanoidRow */
/**
 * How a pose clip is sampled and what it states of itself: its frame count, whether it loops, the span its cursor runs
 * (see `poseClip`), and the moments and speeds a consumer reads beside its frames. `duration` and `period` are refused,
 * since neither names its clock.
 * @typedef {object} PoseClipSpan
 * @property {number} frames
 * @property {boolean} loop
 * @property {unknown} [duration]
 * @property {number} [durationSimSeconds]
 * @property {number} [durationRealSeconds]
 * @property {unknown} [period]
 * @property {number} [periodSimSeconds]
 * @property {number} [strideMetres]
 * @property {number} [samplePeriod]
 * @property {number} [cycles]
 * @property {number} [hitAtSimSeconds]
 * @property {number} [peakAtSimSeconds]
 * @property {number} [takeoffAtSimSeconds]
 * @property {number} [landAtSimSeconds]
 * @property {number} [idleBlendSpeed]
 * @property {number} [speedMetresPerSecond]
 */

/** @param {Figure['genome']} genome a humanoid's, whose params are its template's, which the gait names */
export const humanoidParams = (genome) => /** @type {HumanoidParams} */ (genome.params);

/**
 * Absolute local rotations in the generator frame, without precision reduction; the export turns them (tools/actorFrame.mjs).
 * @param {Pose} pose
 */
export const poseFrame = (pose) => ({
  root: /** @type {Vec3} */ ([...pose.root]),
  rotations: Object.fromEntries(Object.entries(pose.rotations).map(([id, rotation]) => [id, mat3ToQuat(rotation)])),
});

/** Loop cursors are normalized; finite cursors are seconds. One frame is a static pose. The caller names the
 * finite span's clock, so a new clip cannot get one by accident. A walk loop states the distance of one stride
 * (`strideMetres`), because travel advances it and no clock does; an idle loop states `periodSimSeconds`, because
 * the live idle runs on the saved Sim wander clock.
 * @param {(cursor: number) => Pose} at
 * @param {PoseClipSpan} span
 */
export function poseClip(
  at,
  {
    frames,
    loop,
    duration,
    durationSimSeconds,
    durationRealSeconds,
    period,
    periodSimSeconds,
    strideMetres,
    samplePeriod,
    cycles,
    ...metadata
  },
) {
  if (!Number.isInteger(frames) || frames < 1) throw new RangeError('frames must be a positive integer');
  if (typeof loop !== 'boolean') throw new TypeError('loop must be explicit');
  if (duration !== undefined)
    throw new TypeError('a finite span must name its clock: durationSimSeconds or durationRealSeconds');
  if (period !== undefined) throw new TypeError('a loop period must name its clock: periodSimSeconds');
  if (periodSimSeconds !== undefined && strideMetres !== undefined)
    throw new TypeError('a loop states a period or a stride, not both');
  const span = samplePeriod ?? periodSimSeconds ?? durationSimSeconds ?? durationRealSeconds ?? 1;
  if (!(Number.isFinite(span) && span > 0)) throw new RangeError('clip span must be positive and finite');
  if (strideMetres !== undefined && !(Number.isFinite(strideMetres) && strideMetres > 0))
    throw new RangeError('strideMetres must be positive and finite');
  return {
    kind: /** @type {const} */ ('pose'),
    loop,
    ...metadata,
    ...(durationSimSeconds === undefined ? {} : { durationSimSeconds }),
    ...(durationRealSeconds === undefined ? {} : { durationRealSeconds }),
    ...(periodSimSeconds === undefined ? {} : { periodSimSeconds }),
    ...(strideMetres === undefined ? {} : { strideMetres }),
    ...(cycles === undefined ? {} : { cycles }),
    frames: Array.from({ length: frames }, (_, i) =>
      poseFrame(at(frames === 1 ? 0 : (span * i) / (loop ? frames : frames - 1))),
    ),
  };
}

/**
 * Acid curves are serialized before live-base joint limits or speed weighting are applied.
 * @param {Pick<Figure, 'realized'>} figure
 * @param {FrameCounts} row
 */
export function acidClips(figure, row) {
  const tuning = acidTemplate.animation;
  if (
    !(
      Number.isInteger(row.walk_frames) &&
      row.walk_frames >= 2 &&
      Number.isInteger(row.attack_frames) &&
      row.attack_frames >= 2
    )
  )
    throw new RangeError('acid frame counts must be at least two');
  /**
   * @param {Readonly<Record<string, readonly number[]>>} values
   * @param {number} weight
   */
  const weighted = (values, weight) =>
    Object.fromEntries(Object.entries(values).map(([id, angles]) => [id, angles.map((a) => a * weight)]));
  /**
   * @param {number} t
   * @param {number} peak
   * @param {number} duration
   */
  const pulse = (t, peak, duration) =>
    t <= 0 || t >= duration ? 0 : smoothstep(t < peak ? t / peak : (duration - t) / (duration - peak));
  /**
   * @param {'attack' | 'spitDraw' | 'hit'} name
   * @param {'time' | 'progress'} cursor
   * @param {(u: number) => number} weight
   * @param {Readonly<Record<string, number>>} [metadata]
   */
  const action = (name, cursor, weight, metadata = {}) => ({
    kind: /** @type {const} */ ('jointDelta'),
    cursor,
    speedWeight: false,
    sideScalesZ: name === 'hit',
    footSoleHold: false,
    ...metadata,
    frames: Array.from({ length: row.attack_frames }, (_, i) => ({
      angles: weighted(tuning[name], weight(i / (row.attack_frames - 1))),
    })),
  });
  // Canonical baked fall: absolute, endpoint-inclusive, from idle frame zero; the last frame is the settled fold.
  const rest = acidIdlePose(figure.realized, 0);
  /** @param {1 | -1} direction */
  const death = (direction) =>
    poseClip((time) => acidDeathPose(figure.realized, rest, time, direction), {
      loop: false,
      durationRealSeconds: tuning.deathDuration,
      frames: row.attack_frames,
    });
  return {
    standing: {
      idle: poseClip((time) => acidIdlePose(figure.realized, time), {
        loop: true,
        periodSimSeconds: tuning.idlePeriod,
        frames: row.walk_frames,
      }),
      death: { forward: death(1), backward: death(-1) },
      walk: {
        kind: /** @type {const} */ ('jointDelta'),
        loop: true,
        cursor: 'gaitPhase',
        speedWeight: true,
        sideScalesZ: false,
        footSoleHold: true,
        cycles: 1,
        strideMetres: acidStrideLength(figure.realized),
        frames: Array.from({ length: row.walk_frames }, (_, i) => {
          /** @type {Record<string, Vec3>} */
          const angles = {};
          for (const [index, side] of ['L', 'R'].entries()) {
            const wave = Math.sin((2 * Math.PI * i) / row.walk_frames + index * Math.PI);
            const lift = Math.max(0, wave);
            angles[`thigh.${side}`] = [tuning.swing * lift, 0, 0];
            angles[`shin.${side}`] = [tuning.kneeLift * lift, 0, 0];
            angles[`arm.${side}`] = [-tuning.armSwing * wave, 0, 0];
          }
          return { angles };
        }),
      },
      attack: action(
        'attack',
        'time',
        (u) => pulse(u * tuning.attackDuration, tuning.attackPeak, tuning.attackDuration),
        { durationSimSeconds: tuning.attackDuration, hitAtSimSeconds: tuning.attackPeak },
      ),
      spitDraw: action('spitDraw', 'progress', (u) => smoothstep(clamp(u, 0, 1))),
      hit: action('hit', 'time', (u) => pulse(u * tuning.hitDuration, tuning.hitPeak, tuning.hitDuration), {
        durationSimSeconds: tuning.hitDuration,
        peakAtSimSeconds: tuning.hitPeak,
      }),
    },
  };
}

/**
 * @param {Figure} figure
 */
export function fusedClips(figure) {
  const { originOffset: offset, scale } = fusedFigure(figure);
  return {
    standing: {
      idle: poseClip(() => ({ root: [offset[0] / scale, offset[1] / scale, offset[2] / scale], rotations: {} }), {
        loop: false,
        frames: 1,
      }),
    },
  };
}

/** Non-humanoid plans bake mobgen's own absolute poses. A plan with its own reactions adds a flinch and one death
 * per side its body can fall on.
 * @param {Pick<Figure, 'realized' | 'genome'>} figure
 * @param {Pick<Template, 'bodyPlan'>} template
 * @param {FrameCounts & Pick<MobRow, 'walk_speed'>} row
 */
export function creatureClips(figure, template, row) {
  const { realized, genome } = figure;
  const frames = { walk: row.walk_frames, attack: row.attack_frames };
  if (!(Number.isInteger(frames.walk) && frames.walk >= 2 && Number.isInteger(frames.attack) && frames.attack >= 2)) {
    throw new RangeError('creature frame counts must be at least two');
  }
  /** @type {() => Pose} */
  let idle;
  /** @type {(cursor: number) => Pose} */
  let walk;
  /** @type {(time: number) => Pose} */
  let attack;
  /** @type {{ readonly duration: number; readonly hitTime: number }} */
  let action;
  /** @type {number} */
  let cycleMetres;
  /** @type {Record<string, Clips>} */
  let reactions = {};
  if (template.bodyPlan === 'quadruped') {
    // A dog's genome draws the three its stance reads, as a critter's does.
    const stance = critterStance(genome.params);
    const stride = quadrupedStrideLength(realized, stance);
    idle = () => dogIdlePose(realized, stance);
    cycleMetres = stride;
    walk = (cursor) => quadrupedGaitPose(realized, cursor * stride, row.walk_speed, stance);
    action = DOG_POUNCE;
    attack = (time) => dogAttackPose(realized, idle(), time);
  } else if (template.bodyPlan === 'critter') {
    const stance = critterStance(genome.params);
    const rest = critterIdlePose(realized, stance);
    idle = () => rest;
    const stride = critterStrideLength(realized, stance);
    cycleMetres = stride;
    walk = (cursor) => critterGaitPose(realized, cursor * stride, row.walk_speed, stance);
    action = CRITTER_POUNCE;
    attack = (time) => critterAttackPose(realized, rest, time);
    /** @param {'L' | 'R'} side */
    const death = (side) =>
      poseClip((time) => critterDeathPose(realized, rest, time, side), {
        loop: false,
        durationRealSeconds: CRITTER_DEATH_SECONDS,
        frames: frames.attack,
      });
    reactions = {
      flinch: poseClip((time) => critterHitPose(realized, rest, time), {
        loop: false,
        durationSimSeconds: CRITTER_FLINCH.duration,
        frames: frames.attack,
        peakAtSimSeconds: CRITTER_FLINCH.peakTime,
      }),
      death: { left: death('L'), right: death('R') },
    };
  } else if (template.bodyPlan === 'insect') {
    const { mandibleOpen } = genome.params;
    const stance = mandibleOpen === undefined ? {} : { mandibleOpen };
    const stride = insectStrideLength(realized);
    idle = () => insectIdlePose(realized, 0.9);
    cycleMetres = stride;
    walk = (cursor) => insectGaitPose(realized, cursor * stride, row.walk_speed, stance);
    action = INSECT_LUNGE;
    attack = (time) => insectAttackPose(realized, insectIdlePose(realized, 0), time);
  } else if (template.bodyPlan === 'floater') {
    // A genome's params are its template's, which a floater's poses name.
    const params = /** @type {Parameters<typeof floaterIdlePose>[1]} */ (genome.params);
    idle = () => floaterIdlePose(realized, params);
    cycleMetres = params.driftCycle;
    walk = (cursor) => floaterDriftPose(realized, params, cursor);
    action = FLOATER_CAST;
    attack = (time) => floaterCastPose(realized, params, time);
  } else if (template.bodyPlan === 'dragon') {
    const params = /** @type {Parameters<typeof dragonIdlePose>[1]} */ (genome.params);
    idle = () => dragonIdlePose(realized, params);
    cycleMetres = dragonStrideLength(realized, params);
    walk = (cursor) => dragonStompPose(realized, params, cursor);
    action = DRAGON_LUNGE;
    attack = (time) => dragonAttackPose(realized, params, time);
  } else throw new Error(`unsupported creature body plan ${template.bodyPlan}`);
  return {
    standing: {
      idle: poseClip(idle, { loop: true, periodSimSeconds: 1, frames: 1 }),
      walk: poseClip(walk, { loop: true, strideMetres: cycleMetres, samplePeriod: 1, frames: frames.walk, cycles: 1 }),
      attack: poseClip(attack, {
        loop: false,
        durationSimSeconds: action.duration,
        frames: frames.attack,
        hitAtSimSeconds: action.hitTime,
      }),
      ...reactions,
    },
  };
}

/**
 * A keyed-rig mob's clips are tracks on its own rig, each grounded on the supports its body keeps. Loops play in
 * place and state their stride, like every walk; finite clips keep their travel, since a pounce's distance is
 * the attack. Returns the baker of one named clip, with the cut points already severed.
 * @param {Pick<Figure, 'realized'>} figure
 * @param {FrameCounts} row
 * @param {string} mob
 * @param {(name: string) => ClipDef} clipOf
 * @param {(realized: Realized, name: string, u: number, cut: FrameOptions) => ClipFrame} frameOf
 */
function trackClipBaker(figure, row, mob, clipOf, frameOf) {
  if (
    !(
      Number.isInteger(row.walk_frames) &&
      row.walk_frames >= 2 &&
      Number.isInteger(row.attack_frames) &&
      row.attack_frames >= 2
    )
  ) {
    throw new RangeError(`${mob} frame counts must be at least two`);
  }
  /**
   * @param {string} name
   * @param {FrameOptions} [cut]
   */
  return (name, cut = {}) => {
    const clip = clipOf(name);
    /** @param {number} u */
    const at = (u) => frameOf(figure.realized, name, u, cut);
    /**
     * @param {number} u
     * @returns {Pose}
     */
    const inPlace = (u) => {
      const { pose } = at(u);
      return { ...pose, root: [pose.root[0], pose.root[1], 0] };
    };
    const travel = clip.travel?.at(-1)?.[1];
    const baked = clip.loop
      ? poseClip(inPlace, {
          loop: true,
          samplePeriod: 1,
          frames: row.walk_frames,
          ...(travel ? { strideMetres: travel, cycles: 1 } : { periodSimSeconds: clip.seconds }),
        })
      : poseClip((u) => at(u).pose, {
          loop: false,
          samplePeriod: 1,
          frames: row.attack_frames,
          durationSimSeconds: clip.seconds,
          ...(clip.hit === undefined ? {} : { hitAtSimSeconds: clip.hit * clip.seconds }),
          ...(clip.peak === undefined ? {} : { peakAtSimSeconds: clip.peak * clip.seconds }),
          ...(clip.air === undefined
            ? {}
            : { takeoffAtSimSeconds: clip.air.from * clip.seconds, landAtSimSeconds: clip.air.to * clip.seconds }),
        });
    // A charged telegraph is per frame, so it stays aligned with the pose it brightens.
    /** @param {number} i */
    const cursor = (i) => (clip.loop ? i / baked.frames.length : i / (baked.frames.length - 1));
    return clip.charge
      ? { ...baked, frames: baked.frames.map((frame, i) => ({ ...frame, charge: at(cursor(i)).charge })) }
      : baked;
  };
}

/** The leaper's clips. Bodies that lost hind springs get their own sets, as a legless humanoid gets a crawling
 * one; `limping.walk` is keyed by the side that lost its spring.
 * @param {Pick<Figure, 'realized'>} figure
 * @param {unknown} _template
 * @param {FrameCounts} row
 */
export function leaperClips(figure, _template, row) {
  const bake = trackClipBaker(figure, row, 'leaper', leaperClip, leaperFrame);
  return {
    standing: {
      idle: bake('idle'),
      walk: bake('stalk'),
      run: bake('bound'),
      attack: bake('rake'),
      pounce: bake('pounce'),
      flinch: bake('flinch'),
    },
    limping: {
      walk: { left: bake('limp', { cuts: ['thigh.L'] }), right: bake('limp', { cuts: ['thigh.R'], mirrored: true }) },
    },
    dragging: { walk: bake('drag', { cuts: ['thigh.L', 'thigh.R'] }) },
  };
}

/** The walker's clips: a boss that stomps and fires, and flinches only when a heavy round hits it, so its flinch
 * names those rounds. A leg lost from the heel down leaves a stump it limps on, so `limping.walk` is keyed by the side
 * that lost its foot; a leg lost whole leaves it nothing to walk on, so it has no dragging set.
 * @param {Pick<Figure, 'realized'>} figure
 * @param {unknown} _template
 * @param {FrameCounts} row
 */
export function walkerClips(figure, _template, row) {
  const bake = trackClipBaker(figure, row, 'walker', walkerClip, walkerFrame);
  return {
    standing: {
      idle: bake('idle'),
      walk: bake('stomp'),
      attack: bake('fire'),
      flinch: { ...bake('flinch'), heavyRounds: [...WALKER_DAMAGE.heavyRounds] },
    },
    limping: { walk: { left: bake('limp', { cuts: ['foot.L'] }), right: bake('limp', { cuts: ['foot.R'] }) } },
  };
}

/** @typedef {WalkActor & { planPeriodSteps: number }} LoopingWalker a walker whose step plans repeat, so it bakes a loop */

/**
 * Both locomotion sets use the same figure, including injured crawling on a standing rig. A row's `crawls` flag
 * selects whether it bakes a crawling set at all: built data holds only what the game uses. Its crawl walk
 * states the row's authored `crawl_stride` as `strideMetres`, like the standing walk states its own distance. A row's
 * `run` bakes a second standing gait the same way, so a chase and a wander are the game's to choose between.
 * @param {Pick<Figure, 'realized' | 'genome' | 'seed'>} figure
 * @param {HumanoidRow & { legCut?: number | undefined }} row
 */
export function humanoidPoseClips(figure, row) {
  if (!(Number.isInteger(row.walkCycles) && row.walkCycles > 0))
    throw new RangeError('walkCycles must be a positive integer');
  if (typeof row.crawls !== 'boolean') throw new TypeError('crawls must be a boolean');
  if (!isStepTiming(row.step_timing)) throw new TypeError(`step_timing must be ${STEP_TIMINGS.join(' or ')}`);
  if (row.legCut !== undefined && !row.crawls) throw new RangeError('a legless rig only crawls');
  const actor = {
    bones: figure.realized.body.bones,
    extents: footRestExtents(figure.realized.body.bones, figure.realized.voxels),
    params: humanoidParams(figure.genome),
    seed: figure.seed,
    cache: createGaitCache(),
    planPeriodSteps: 2 * row.walkCycles,
  };
  const crawling = row.crawls
    ? {
        idle: poseClip(() => crawlGaitPose(figure.realized, 0, 0), { frames: 1, loop: false }),
        walk: poseClip((cursor) => crawlGaitPose(figure.realized, cursor * 2 * Math.PI, row.walk_speed), {
          frames: row.walk_frames,
          loop: true,
          strideMetres: row.crawl_stride,
          samplePeriod: 1,
          cycles: 1,
        }),
      }
    : undefined;
  if (row.legCut !== undefined) return { crawling };
  /**
   * A standing gait at `speed`, both feet once over each of the row's cycles, stating the ground one cycle covers.
   * With `distance` step timing its cursor is the share of that ground travelled, as the live gait's clock is
   * distance, so a long step takes longer than a short one and a planted foot keeps pace with the ground a game
   * advances the loop by. With `even` timing every step takes the same share of the loop, as a mob's walk was drawn
   * before it chose otherwise.
   * @param {LoopingWalker} mover
   * @param {number} speed
   * @param {Omit<PoseClipSpan, 'frames' | 'loop'>} [span] what the loop states of itself besides its stride
   */
  const standingGait = (mover, speed, span) => {
    const basis = {
      params: mover.params,
      geomL: legGeometryFor(mover.bones, mover.extents, 'L'),
      speed,
      seed: mover.seed,
      cache: mover.cache,
      planPeriodSteps: mover.planPeriodSteps,
    };
    const loopMetres = Array.from({ length: mover.planPeriodSteps }, (_, step) => stepLengthMeters(basis, step)).reduce(
      (sum, length) => sum + length,
      0,
    );
    /** @param {number} cursor */
    const clockAt = (cursor) => {
      if (row.step_timing === 'distance') return advanceClock(INITIAL_CLOCK, cursor * loopMetres, basis);
      const steps = cursor * mover.planPeriodSteps;
      return { stepIndex: Math.floor(steps), progress: steps % 1 };
    };
    return poseClip((cursor) => walkPose(mover, clockAt(cursor), speed), {
      frames: row.walk_frames * row.walkCycles,
      loop: true,
      strideMetres: loopMetres / row.walkCycles,
      samplePeriod: 1,
      cycles: row.walkCycles,
      ...span,
    });
  };
  const standing = {
    idle: Object.fromEntries(
      /** @type {const} */ (['slack', 'aggravated']).map((stance) => [
        stance,
        {
          base: poseFrame(idleBasePose(actor, stance)),
          motion: idleMotion(stance),
        },
      ]),
    ),
    walk: standingGait(actor, row.walk_speed, { idleBlendSpeed: IDLE_BLEND_SPEED_MPS }),
    // A run is played at its own pace, not the row's walk speed, so it states it.
    ...(row.run === undefined
      ? {}
      : { run: standingGait(runner(actor, row.run), row.run.speed, { speedMetresPerSecond: row.run.speed }) }),
  };
  return crawling ? { standing, crawling } : { standing };
}

const MOTION_PARAMS = new Set(
  /** @type {readonly string[]} */ ([...HUMANOID_MOTION_PARAMS, ...HUMANOID_GAIT_STYLE_PARAMS]),
);

/**
 * The walker as it runs: the same body moving by the run's motion params, gait styles included, with a cache of its
 * own, since the step plans it keeps are drawn from the params.
 * @param {LoopingWalker} walker
 * @param {MobRun} run
 * @returns {LoopingWalker}
 */
function runner(walker, run) {
  const unknown = Object.keys(run.params).filter((name) => !MOTION_PARAMS.has(name));
  if (unknown.length > 0) throw new RangeError(`a run sets only motion params, not ${unknown.join(', ')}`);
  return { ...walker, params: { ...walker.params, ...run.params }, cache: createGaitCache() };
}

/**
 * Endpoint-inclusive action frames are independent of their eventual live base.
 * @param {Pick<Figure, 'realized' | 'genome' | 'seed'>} figure
 * @param {Pick<Template, 'name' | 'attackClip' | 'flinchClip' | 'legCut'>} template
 * @param {HumanoidRow} row
 */
export function humanoidClips(figure, template, row) {
  const sets = humanoidPoseClips(figure, { ...row, legCut: template.legCut });
  const actor = {
    bones: figure.realized.body.bones,
    extents: footRestExtents(figure.realized.body.bones, figure.realized.voxels),
    params: humanoidParams(figure.genome),
    seed: figure.seed,
  };
  if (!(Number.isInteger(row.attack_frames) && row.attack_frames >= 2))
    throw new RangeError('attack_frames must be at least two');
  /**
   * @param {AttackClip} clip
   * @param {boolean} flinch
   * @param {boolean} crawling
   */
  const overlay = (clip, flinch, crawling) => ({
    kind: /** @type {const} */ ('overlay'),
    durationSimSeconds: clip.duration,
    ...(flinch ? { peakAtSimSeconds: peakOf(clip).t } : { hitAtSimSeconds: clip.hitTime }),
    sideScalesZ: flinch,
    walkBlendBones: [...ARM_BONES],
    frames: Array.from({ length: row.attack_frames }, (_, i) => {
      const time = (clip.duration * i) / (row.attack_frames - 1);
      if (!crawling) return attackOverlayFrame(actor, clip, time);
      // A crawling rig may have no lower legs; its live action never computes a standing pelvis drop.
      const frame = attackRotations(actor, clip, time, { root: [0, 0, 0], rotations: {}, angles: {} });
      if (!frame.clipAngles) throw new Error(`clip ${clip.name} states no angles at ${time}`);
      return { angles: frame.clipAngles, walkBlendWeight: frame.armWalkWeight, dropMetres: 0 };
    }),
  });
  const standing = sets.standing && {
    ...sets.standing,
    attack: overlay(attackClipFor(template), false, false),
    flinch: overlay(flinchClipFor(template), true, false),
  };
  const crawling = sets.crawling && {
    ...sets.crawling,
    attack: overlay(attackClipFor(consumableTemplate('legless-humanoid')), false, true),
    flinch: {
      kind: /** @type {const} */ ('overlay'),
      durationSimSeconds: HIT_FLINCH.duration,
      peakAtSimSeconds: HIT_FLINCH.duration * CRAWL_HIT_PEAK_FRACTION,
      sideScalesZ: true,
      walkBlendBones: [],
      frames: Array.from({ length: row.attack_frames }, (_, i) => ({
        angles: crawlHitAngles((HIT_FLINCH.duration * i) / (row.attack_frames - 1)),
        walkBlendWeight: 1,
        dropMetres: 0,
      })),
    },
  };
  return { ...(standing ? { standing } : {}), ...(crawling ? { crawling } : {}) };
}

/** @param {AttackClip} clip a flinch, which peaks at its second key */
const peakOf = (clip) => {
  const peak = clip.keys[1];
  if (!peak) throw new Error(`flinch clip ${clip.name} needs a second key, its peak`);
  return peak;
};
