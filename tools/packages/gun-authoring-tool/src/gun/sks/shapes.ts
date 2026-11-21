import type { Solid } from '@skelly/construct/shapes/solid.ts';
import { box } from '../antiMateriel/common.ts';
import { octagonalSectionChamfered } from '../octagon.ts';

type Span = readonly [number, number];

/** A block centred on the bore's vertical plane. */
export const block = (id: string, { x, y, halfWidthU }: { x: Span; y: Span; halfWidthU: number }): Solid =>
  box(id, [x[0], y[0], -halfWidthU], [x[1], y[1], halfWidthU]);

/** A block centred on the bore's vertical plane with its long edges chamfered. */
export const chamferedSection = (
  id: string,
  { x, y, halfWidthU, chamferU }: { x: Span; y: Span; halfWidthU: number; chamferU: number },
): Solid => ({
  id,
  kind: 'extruded-polygon',
  axis: 'x',
  profile: octagonalSectionChamfered(y, [-halfWidthU, halfWidthU], chamferU),
  z: x,
});
