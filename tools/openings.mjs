// Vehicle openings: what the built models say about the doorways and hatches a vehicle declares, for the placements
// check that binds each to its closure (tools/placements.mjs, siteProblems). The why is in
// docs/decisions/0028-vehicle-openings.md.
/** @import { Placements } from './placements.mjs' */
import { thingEntry } from './stowage.mjs';

/**
 * What the placements need of the built models to bind openings: `ports`, the ids of the opening ports each placed part
 * holds, and `moving`, the placed parts that carry a motion and so can shut one.
 * @typedef {{ ports: ReadonlyMap<string, readonly string[]>; moving: ReadonlySet<string> }} LoadedOpenings
 */

/**
 * The openings and motions of every part the placements place, from the built tree.
 * @param {string} out
 * @param {readonly { id: string; pack: string }[]} models
 * @param {Placements} placements
 * @returns {LoadedOpenings}
 */
export function loadOpenings(out, models, placements) {
  const packOf = new Map(models.map((model) => [model.id, model.pack]));
  const parts = new Set(Object.values(placements).flatMap(({ sites }) => (sites ?? []).map((site) => site?.part)));
  /** @type {Map<string, readonly string[]>} */
  const ports = new Map();
  /** @type {Set<string>} */
  const moving = new Set();
  for (const part of parts) {
    const pack = packOf.get(part);
    const entry = pack === undefined ? undefined : thingEntry(out, pack, part);
    if (entry === undefined) continue;
    if (entry.motion !== undefined) moving.add(part);
    if (entry.openings !== undefined)
      ports.set(
        part,
        entry.openings.map((/** @type {{ id: string }} */ { id }) => id),
      );
  }
  return { ports, moving };
}
