import type { PartDef, PortDef } from '@skelly/construct/assembly/schema.ts';
import { localSolidBounds } from '@skelly/construct/shapes/geometry.ts';
import { MOUNT_STANDARDS, type MountKind } from './mounts.ts';

/** The notches a rail attachment covers, counted from the one its connector is seated on. */
export interface RailSpan {
  readonly minOffset: number;
  readonly maxOffset: number;
}

/** The connector by which an attachment mounts on its host. */
export const attachmentMountPort = (part: PartDef | undefined, mount: MountKind): PortDef | undefined =>
  part?.ports.find(({ gender, mount: portMount }) => gender === 'male' && portMount === mount);

/** The notches `solids` of an attachment cover along its rail, or nothing if it does not mount on a slotted rail. */
export const railSpanNotches = (
  part: PartDef | undefined,
  mount: MountKind,
  solids = part?.solids,
): RailSpan | undefined => {
  const pitch = MOUNT_STANDARDS[mount].slotPitchU;
  if (pitch === undefined || !part || !solids) {
    return;
  }
  const port = attachmentMountPort(part, mount);
  if (!port) {
    return;
  }
  const bounds = solids.map(localSolidBounds);
  if (bounds.length === 0) {
    throw new Error(`Rail attachment ${part.family} has no solids to define its span`);
  }
  let min = Number.POSITIVE_INFINITY;
  let max = Number.NEGATIVE_INFINITY;
  for (const [low, high] of bounds) {
    for (const x of [low[0], high[0]]) {
      for (const y of [low[1], high[1]]) {
        for (const z of [low[2], high[2]]) {
          const offset =
            (x - port.pos[0]) * port.up[0] + (y - port.pos[1]) * port.up[1] + (z - port.pos[2]) * port.up[2];
          min = Math.min(min, offset);
          max = Math.max(max, offset);
        }
      }
    }
  }
  // Include every half-pitch notch cell the solid overlaps, not only notch centres inside it.
  return {
    minOffset: Math.floor(min / pitch + 0.5),
    maxOffset: Math.ceil(max / pitch + 0.5) - 1,
  };
};
