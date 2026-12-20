// One vehicle's sweep for the swing check (tools/swingClearance.mjs): each moving site opens from rest to its stop
// against every other site's pieces and the ground, and every such site opens at once for a final pose. It reads only
// its task, so a worker thread runs it and the check's cache keeps what it returns, keyed by the code this module
// imports and no more: the driver's file, cache and pool code are no part of a sweep.
/** @import { Vec3 } from './packages/construct/src/foundation/math.ts' */
/** @import { Forward } from './packages/thing-core/src/frame.ts' */
/** @import { Motion, StageMove } from './packages/motion/src/motion.ts' */
/** @import { Piece } from './pieceSolid.mjs' */
/** @import { PartMotion } from './siteOverlap.mjs' */
/** @import { OpenBody, OpenContact, Shape, SweepContact, SweepEntry } from './swingSweep.mjs' */
import { AUTHORED_LATERAL, motionAtSite, motionLayers, poseAt, stowPlanesOf } from '../site/motionPose.mjs';
import { column, dot, perAxis } from './packages/construct/src/foundation/math.ts';
import { shareStages, TURN_STOPS, turnLockError } from './packages/motion/src/motion.ts';
import { FRONT_TURNS, toModelFrame } from './packages/thing-core/src/frame.ts';
import {
  centreOf,
  cornersOf,
  hingeSense,
  piecesBounds,
  pinAxis,
  shiftPiece,
  TOWARD,
} from './packages/thing-core/src/motion.ts';
import { key } from './pairKey.mjs';
import { shapeOf, sweepBody, sweepOpenPose } from './swingSweep.mjs';

/**
 * The change `adjustedMotion` tries on a part: its pins drawn `offset` further, its whole way scaled to `scale`.
 * @typedef {{ readonly offset?: Vec3; readonly scale?: number }} Adjust
 */
/**
 * A site as a sweep reads it.
 * @typedef {object} SweepSite
 * @property {string} id
 * @property {string} part
 * @property {Vec3} at
 * @property {boolean | undefined} [mirror]
 * @property {string | undefined} [rides]
 * @property {readonly Piece[]} pieces
 */
/**
 * One vehicle's sweep task. `adjust` maps a part id to the `adjustedMotion` change to try on it, for every site that
 * places it. With `only`, just that site's body is swept, with no all-open pose.
 * @typedef {object} SweepTask
 * @property {number} grain
 * @property {Forward} forward
 * @property {Readonly<Record<string, PartMotion>>} motions
 * @property {readonly SweepSite[]} sites
 * @property {Readonly<Record<string, Adjust>>} [adjust]
 * @property {string | undefined} [only]
 */
/** @typedef {{ unit: 'mm' | '°'; total: number } | null} Extent How far a body opens, for a message. */
/** @typedef {SweepContact & { other: string }} SiteContact A moving site's contact with the `other` site. */
/**
 * A moving site's sweep: the clock it opens to before it touches anything, and each contact it makes.
 * @typedef {{ clear: number; extent: Extent; contacts: SiteContact[] }} SiteSweep
 */
/** @typedef {{ sites: Record<string, SiteSweep>; open: OpenContact[] }} SweepResult One vehicle's sweep. */

export const GROUND = 'ground';
/**
 * The most turns one site may move with, its own and those of the parts it rides. A steering wheel is one, and a part
 * that turns on it, such as a dial on a valve wheel, a second; no vehicle part is known to need a third. Two keep each
 * body's all-open stands at four, where the stands double with every turn allowed.
 */
export const TURN_DEPTH = 2;
/** @param {number} metres */
export const millimetres = (metres) => Math.round(metres * 1e3);

/** @type {Shape} The ground: a slab below y = 0, deep as far as any part reaches. */
const ground = {
  id: GROUND,
  min: [-1e4, -1e3, -1e4],
  max: [1e4, 0, 1e4],
  distance: (p) => Math.max(-1e4 - p[0], p[0] - 1e4, -1e3 - p[1], p[1], -1e4 - p[2], p[2] - 1e4),
};

/**
 * A direction of the model frame, in the vehicle's authored frame.
 * @param {Forward} forward
 * @param {Vec3} direction
 */
const fromModelFrame = (forward, direction) => perAxis((j) => dot(column(FRONT_TURNS[forward], j), direction));

/**
 * A part's motion as authored, with its pins, resolved in the vehicle frame for the part at its own origin: the same
 * derivation the build exports, so the swing proven is the swing played (docs/decisions/0015-motion-as-content.md). A
 * stowing slide's plane is the leading face of the part's rest bounds, as the solids the check measures draw it. The
 * pins are held to the part's own grain, as the build holds them, so a needle drawn finer than the vehicle turns where
 * it is drawn to.
 * @param {PartMotion} part
 * @param {Forward} forward
 * @returns {Motion}
 */
export function resolveMotion({ stages, stops, pieces, grain }, forward) {
  const bounds = piecesBounds(pieces);
  const centre = toModelFrame(forward, centreOf(bounds));
  const moves = stages.map((stage) => {
    if (stage.kind === 'slide') {
      const direction = fromModelFrame(forward, TOWARD[stage.toward]);
      const stow = stage.stow ? { stow: Math.max(...cornersOf(bounds).map((corner) => dot(corner, direction))) } : {};
      /** @type {StageMove} */
      const slide = { kind: 'slide', direction, travel: stage.travel, ...stow };
      return slide;
    }
    const pins = stage.pins.map((id) => {
      const pin = pieces.find((piece) => piece.id === id);
      if (pin === undefined) throw new Error(`${stage.kind} pin ${id} is no piece of its part`);
      return pin;
    });
    const axis = pinAxis(pins, grain);
    if (stage.kind === 'turn') {
      // A part's stages reach the sweep as the vehicle's source wrote them, past the item schema, so the cap that bounds
      // the sweep's work is held here too, by the same check the schemas use.
      const lock = 360 * stage.turns;
      const error = turnLockError(lock);
      if (error !== undefined) throw new Error(error);
      /** @type {StageMove} */
      const turn = { kind: 'turn', axis, lock };
      return turn;
    }
    const sense = hingeSense(
      { from: toModelFrame(forward, axis.from), to: toModelFrame(forward, axis.to) },
      centre,
      stage.toward,
      grain,
    );
    /** @type {StageMove} */
    const hinge = { kind: 'hinge', axis, angle: sense * stage.open };
    return hinge;
  });
  return { stages: shareStages(moves, cornersOf(bounds)), stops };
}

/**
 * How far a body's motion opens, for a message: its degrees or millimetres when it is one hinge or slide, else null. A
 * turn's clock passes its locks out and back, so no one measure grows with it and its message reads a share of its way.
 * @param {readonly Motion[]} layers
 * @returns {Extent}
 */
const extentOf = (layers) => {
  const stage = layers.length === 1 && layers[0]?.stages.length === 1 ? layers[0].stages[0] : undefined;
  if (stage === undefined || stage.kind === 'turn') return null;
  return stage.kind === 'slide'
    ? { unit: 'mm', total: millimetres(stage.travel) }
    : { unit: '°', total: Math.round(Math.abs(stage.angle)) };
};

/**
 * A part's motion as a proposed fix would give it (tools/swingPropose.mjs): its pins drawn `offset` further in the
 * part's own frame and the motion resolved again from them, so the sense is the one the build would derive, then its
 * whole way scaled to `scale` of the authored stop. A pin line that no longer carries the part clearly toward its hint
 * throws, as the build does.
 * @param {PartMotion} part
 * @param {Adjust} adjust
 * @param {Forward} forward
 * @returns {Motion}
 */
export function adjustedMotion(part, { offset, scale = 1 }, forward) {
  const pins = new Set(part.stages.flatMap((stage) => (stage.kind === 'slide' ? [] : stage.pins)));
  const moved = offset
    ? { ...part, pieces: part.pieces.map((piece) => (pins.has(piece.id) ? shiftPiece(piece, offset) : piece)) }
    : part;
  const resolved = resolveMotion(moved, forward);
  return {
    ...resolved,
    stages: resolved.stages.map((stage) => {
      if (stage.kind === 'slide') return { ...stage, travel: stage.travel * scale };
      if (stage.kind === 'turn') return { ...stage, lock: stage.lock * scale };
      return { ...stage, angle: stage.angle * scale };
    }),
  };
}

/**
 * One vehicle's sweep: for every moving site, how far it opens before it touches anything and each contact it makes,
 * and the pairs of moving sites that touch with all of them open. It reads only its task, so a worker can run it and a
 * cache can keep it. With `only`, just that site's body is swept, with no all-open pose, which is what a search over
 * adjustments can afford.
 * @param {SweepTask} task
 * @returns {SweepResult}
 */
export function sweepVehicle({ grain, forward, motions, sites, adjust = {}, only }) {
  /** @type {Map<string, Motion>} */
  const resolved = new Map();
  /** @param {SweepSite} site */
  const motionOf = (site) => {
    const part = motions[site.part];
    if (!part) return null;
    let motion = resolved.get(site.part);
    if (motion === undefined) {
      try {
        motion = adjustedMotion(part, adjust[site.part] ?? {}, forward);
      } catch (error) {
        throw new Error(`${site.part}'s motion: ${error instanceof Error ? error.message : error}`, { cause: error });
      }
      resolved.set(site.part, motion);
    }
    return motionAtSite(motion, site, AUTHORED_LATERAL);
  };
  const byId = new Map(sites.map((site) => [site.id, site]));
  const own = new Map(sites.map((site) => [site.id, motionOf(site)]));
  /**
   * The chain of carriers a site rides, nearest first.
   * @param {SweepSite} site
   * @returns {SweepSite[]}
   */
  const carriersOf = (site) => {
    if (!site.rides) return [];
    const carrier = byId.get(site.rides);
    if (carrier === undefined) throw new Error(`${site.id} rides ${site.rides}, which is no site with pieces`);
    return [carrier, ...carriersOf(carrier)];
  };
  /**
   * The site whose own motion moves this one: itself, or the nearest carrier that has one.
   * @param {SweepSite} site
   */
  const anchorOf = (site) => [site, ...carriersOf(site)].find(({ id }) => own.get(id)) ?? null;
  const shapes = new Map(sites.map((site) => [site.id, site.pieces.map(shapeOf)]));
  /** @param {string} id */
  const shapesOf = (id) => shapes.get(id) ?? [];
  const anchors = sites.filter((site) => own.get(site.id));
  const bodies = anchors.map((anchor) => {
    const carriers = carriersOf(anchor).filter(({ id }) => own.get(id));
    const members = sites.filter((site) => anchorOf(site) === anchor).map(({ id }) => id);
    const layers = motionLayers(anchor, byId, ({ id }) => own.get(id));
    // The all-open pose stands a body at every mix of its turning layers' locks, two to the power of how many there
    // are, so their depth is capped before any pose is made rather than left to exhaust the check.
    const turning = layers.filter(({ stages }) => stages.some(({ kind }) => kind === 'turn')).length;
    if (turning > TURN_DEPTH) {
      throw new Error(
        `${anchor.id} moves with ${turning} turns, its own and those of the parts it rides; a site moves with at most ${TURN_DEPTH}`,
      );
    }
    return {
      site: anchor.id,
      layers,
      members,
      carriers: carriers.map(({ id }) => id),
    };
  });
  const step = grain / 4;
  /** @type {SweepResult} */
  const result = { sites: {}, open: [] };
  const bodyOf = new Map(bodies.flatMap((body) => body.members.map((id) => [id, body])));
  for (const body of only === undefined ? bodies : bodies.filter(({ site }) => site === only)) {
    const members = new Set(body.members);
    const movers = body.members.flatMap((id) => shapesOf(id).map((shape) => ({ site: id, shape })));
    // What shares a carrier with this body moves with it on the one clock; what shares none stands at rest.
    /** @type {SweepEntry[]} */
    const obstacles = [
      ...sites
        .filter(({ id }) => !members.has(id))
        .flatMap(({ id }) => {
          const layers = bodyOf.get(id)?.layers ?? [];
          return shapesOf(id).map((shape) => ({ site: id, shape, layers: layers[0] === body.layers[0] ? layers : [] }));
        }),
      { site: GROUND, shape: ground, layers: [] },
    ];
    const { clear, contacts } = sweepBody({ layers: body.layers, movers, obstacles, step, tolerance: step });
    result.sites[body.site] = {
      clear,
      extent: extentOf(body.layers),
      contacts: [...contacts].map(([other, contact]) => ({ other, ...contact })),
    };
  }
  if (only !== undefined) return result;
  // A turn's way ends at both its locks, which stand it in two different places, so a body stands open at every mix of
  // its layers' ends: a turn's at each lock, any other's at the end of its travel.
  const ends = (/** @type {Motion} */ motion) =>
    motion.stages.some(({ kind }) => kind === 'turn') ? TURN_STOPS.slice(1).map(({ clock }) => clock) : [1];
  const posed = bodies.flatMap(({ site, layers, members, carriers }) =>
    layers
      .reduce(
        (mixes, motion) => mixes.flatMap((mix) => ends(motion).map((end) => [...mix, end])),
        [/** @type {number[]} */ ([])],
      )
      .map((clocks) => ({
        site,
        carriers,
        layers,
        clocks,
        pose: poseAt(layers, clocks),
        planes: stowPlanesOf(layers),
        shapes: members.flatMap(shapesOf),
        members,
      })),
  );
  /** @typedef {OpenBody & { carriers: readonly string[]; layers: readonly Motion[]; clocks: readonly number[] }} Posed */
  /**
   * Two riders of one carrier share its layer and so its clock: a pair stood at two different locks of a turning
   * carrier they both ride is no pose the vehicle can take.
   * @type {(a: Posed, b: Posed) => boolean}
   */
  const apart = (a, b) => a.layers.some((motion, i) => motion === b.layers[i] && a.clocks[i] !== b.clocks[i]);
  /**
   * Whether a rider's sweep already met its carrier `outer` as `inner` stands it: the rider is swept against each of
   * its carriers moving on the one clock (docs/decisions/0016-swing-check.md), which stands it against the carrier as
   * its own layers inside the carrier put it when they share one clock. A turn's two locks stand those layers at
   * different clocks too, out of the sweep's way, so only those stands are met here.
   * @type {(outer: Posed, inner: Posed) => boolean}
   */
  const swept = (outer, inner) => inner.clocks.slice(outer.layers.length).every((clock, _, [first]) => clock === first);
  /** @type {(a: Posed, b: Posed) => boolean} */
  const related = (a, b) =>
    apart(a, b) || (b.carriers.includes(a.site) && swept(a, b)) || (a.carriers.includes(b.site) && swept(b, a));
  const open = sweepOpenPose({ bodies: posed, step, tolerance: step, key, related });
  result.open = [...open.values()];
  return result;
}
