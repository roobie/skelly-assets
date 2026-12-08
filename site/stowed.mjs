// The kit a vehicle's load-outs stow, as the showcase draws it: each item a site of its own in the site of the part it
// is stowed in, seated in its slot (tools/stowage.mjs), a far twin's slot turned rather than reflected, since an item is
// never mirrored. The why is in docs/decisions/0017-stowage-slots.md.
/** @import { PlacementSite } from '../tools/placements.mjs' */
/** @import { Stowable } from '../tools/stowage.mjs' */
import { perAxis } from '../tools/packages/construct/src/foundation/math.ts';
import { mat3ToQuat } from '../tools/packages/mobgen/src/core/math.ts';
import { farSlot, stowedPose } from '../tools/stowage.mjs';
import { MIRRORED_AXIS } from './modelFrame.mjs';

/**
 * Every stowed item of `sites` as a site `in` and riding the one it is stowed in, so it comes apart with its part in an
 * exploded view and moves with it when the part, or a closure the part rides, opens (site/motionPose.mjs,
 * motionLayers). `stowage` gives the stowage of every part and item the load-outs name (tools/stowage.mjs,
 * readStowage).
 * @param {readonly PlacementSite[]} sites
 * @param {ReadonlyMap<string, Stowable>} stowage
 */
export function stowedSites(sites, stowage) {
  /** @param {string} id */
  const stowableOf = (id) => {
    const stowable = stowage.get(id);
    if (!stowable) throw new Error(`the built tree holds no stowage of ${id}`);
    return stowable;
  };
  return sites.flatMap(({ id, part, at, mirror, stowed }) =>
    Object.entries(stowed ?? {}).map(([slotId, item]) => {
      const slot = stowableOf(part).slots.find((own) => own.id === slotId);
      if (!slot) throw new Error(`${id}: ${part} has no stowage slot ${slotId}`);
      const [seat] = stowableOf(item).seats;
      if (!seat) throw new Error(`${id}: ${item} has no stowage seat for ${slotId}`);
      const { rotation, at: offset } = stowedPose(mirror ? farSlot(slot.frame, MIRRORED_AXIS) : slot.frame, seat.frame);
      return {
        site: `${id}/${slotId}`,
        in: id,
        rides: id,
        model: item,
        at: perAxis((axis) => at[axis] + offset[axis]),
        turn: mat3ToQuat(rotation),
      };
    }),
  );
}
