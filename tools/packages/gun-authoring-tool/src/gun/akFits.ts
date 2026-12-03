// A leaf, so a part folder that parts.ts imports can fit the AKM's parts to its own barrel without importing them.

import type { PortDef } from '@skelly/construct/assembly/schema.ts';
import { SIZE_CLASSES, type SizeClass } from '@skelly/construct/foundation/conventions.ts';
import { NEG_X, X } from './antiMateriel/common.ts';

/** How the AKM's gas block and cylinder stand over a barrel, in its frame. */
export interface AkGasFit {
  readonly axisU: number;
  readonly flatRadiusU: number;
  /** The block's stations, from the gas port. */
  readonly block: {
    readonly rearX: number;
    readonly flatTopX: number;
    readonly collarHalfLengthU: number;
    readonly halfWidthU: number;
  };
  /** Where the cylinder seats at its rear and carries the handguard. */
  readonly cylinder: { readonly rearX: number; readonly handguardX: number };
  /** The gas port on each barrel length. */
  readonly stationX: Readonly<Record<SizeClass, number>>;
}

export const gasStationsByLength = (station: (length: SizeClass) => number): Readonly<Record<SizeClass, number>> =>
  Object.fromEntries(SIZE_CLASSES.map((length) => [length, station(length)])) as Record<SizeClass, number>;

/** How high the AKM front sight's post and ears stand over a barrel's bore. */
export interface AkFrontSightFit {
  readonly sightLineU: number;
  readonly postBaseU: number;
  readonly earBottomU: number;
  readonly earTopU: number;
}

/** The face each of these families hangs by, which the site it hangs from must meet. */
export const AK_HANGING_PORTS = {
  'gas-block': { id: 'barrel', mount: 'gas-block', gender: 'female', normal: NEG_X },
  'gas-cylinder': { id: 'rear', mount: 'gas-cylinder', gender: 'male', normal: NEG_X },
  'front-sight': { id: 'base', mount: 'sight-block', gender: 'male', normal: X },
} as const satisfies Readonly<Record<string, Pick<PortDef, 'id' | 'mount' | 'gender' | 'normal'>>>;

/** The faces these families offer the parts that hang from them or close a loop onto them. */
export const AK_SITE_PORTS = {
  'gas-block': { cylinder: { id: 'gas-cylinder', mount: 'gas-block', gender: 'female', normal: NEG_X } },
  'gas-cylinder': {
    front: { id: 'front', mount: 'gas-block', gender: 'male', normal: X },
    handguard: { id: 'handguard', mount: 'gas-cylinder', gender: 'female', normal: X },
  },
} as const satisfies Readonly<
  Record<string, Readonly<Record<string, Pick<PortDef, 'id' | 'mount' | 'gender' | 'normal'>>>>
>;
