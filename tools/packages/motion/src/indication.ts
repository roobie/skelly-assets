// What a part's motion shows, such as a gauge needle's speed, and the clock that shows a value; see
// docs/decisions/0029-indicated-value.md. It sits beside the motion rather than in it, since a motion says how a part
// moves and this what its moving means, and the showcase, which ships motion.ts to a browser, never reads it.
import type { Motion, Stop, Vec3 } from './motion.ts';

/**
 * The units each quantity's dials are printed in. The list grows with the gauges the library draws, so a consumer
 * knows every unit it may be handed.
 */
export const QUANTITY_UNITS = {
  speed: ['km/h'],
  // How full a tank is, as a share of the full tank: 0 empty, 1 full.
  fuel_level: ['full'],
} as const satisfies Record<string, readonly string[]>;

export type Quantity = keyof typeof QUANTITY_UNITS;

/** A figure of the dial and the clock its needle stands at to show it. */
export interface ScalePoint {
  readonly value: number;
  readonly clock: number;
}

/**
 * The quantity a part shows, in the `unit` its dial is printed in, over `scale`: from its first figure at rest to its
 * last at the end of travel, the clock following the value linearly between two points.
 */
export interface Indication {
  readonly quantity: Quantity;
  readonly unit: string;
  readonly scale: readonly ScalePoint[];
}

/** The stops of a part that shows a value: its lowest figure at rest, its highest at the end of travel. */
export const INDICATION_STOPS: readonly Stop[] = [
  { name: 'rest', clock: 0 },
  { name: 'full_scale', clock: 1 },
];

/** Why `scale` cannot map values to clocks, if it cannot. */
export const scaleError = (scale: readonly ScalePoint[]): string | undefined => {
  if (scale.length < 2) {
    return 'a scale needs a figure at rest and one at full scale';
  }
  if (scale[0]!.clock !== 0 || scale.at(-1)!.clock !== 1) {
    return 'a scale runs from clock 0 to clock 1';
  }
  const rising = scale.every(
    (point, i) => i === 0 || (point.value > scale[i - 1]!.value && point.clock > scale[i - 1]!.clock),
  );
  return rising ? undefined : "a scale's values and clocks both rise";
};

/** Why `unit` is not one `quantity`'s dials are printed in, if it is not. */
export const unitError = (quantity: Quantity, unit: string): string | undefined =>
  (QUANTITY_UNITS[quantity] as readonly string[]).includes(unit)
    ? undefined
    : `${quantity} is shown in ${QUANTITY_UNITS[quantity].join(' or ')}, not ${unit}`;

// Two hinges built from the same pins carry the same numbers, so this only absorbs a transform's rounding.
const SAME_AXIS = 1e-9;

const sameLine = (a: { from: Vec3; to: Vec3 }, b: { from: Vec3; to: Vec3 }) =>
  [0, 1, 2].every((i) => Math.abs(a.from[i]! - b.from[i]!) <= SAME_AXIS && Math.abs(a.to[i]! - b.to[i]!) <= SAME_AXIS);

/**
 * Why `motion` cannot show a value, if it cannot: it turns about one pivot, every stage a hinge on the same axis
 * opening the same way, so its clock is linear in its angle and a scale point is one place on its dial; and its stops
 * are `INDICATION_STOPS`.
 */
export const indicatingMotionError = ({ stages, stops }: Motion): string | undefined => {
  const [first] = stages;
  if (first?.kind !== 'hinge') {
    return 'a part that shows a value turns on hinges';
  }
  const onePivot = stages.every(
    (stage) =>
      stage.kind === 'hinge' && sameLine(stage.axis, first.axis) && Math.sign(stage.angle) === Math.sign(first.angle),
  );
  if (!onePivot) {
    return 'a part that shows a value turns about one pivot, one way';
  }
  const ownStops =
    stops.length === INDICATION_STOPS.length &&
    INDICATION_STOPS.every(({ name, clock }, i) => stops[i]?.name === name && stops[i]?.clock === clock);
  return ownStops ? undefined : 'a part that shows a value stops at rest at 0 and full_scale at 1';
};

/**
 * The clock that stands a part at `value`: linear between the two scale points either side of it, and at rest or full
 * scale for a value below or above the dial's range, as a needle stands on its stop pin.
 */
export const indicatedClock = ({ scale }: Indication, value: number): number => {
  const first = scale[0]!;
  const last = scale.at(-1)!;
  if (!(value > first.value)) {
    return first.clock;
  }
  if (value >= last.value) {
    return last.clock;
  }
  const above = scale.findIndex((point) => point.value > value);
  const low = scale[above - 1]!;
  const high = scale[above]!;
  return low.clock + ((value - low.value) / (high.value - low.value)) * (high.clock - low.clock);
};
