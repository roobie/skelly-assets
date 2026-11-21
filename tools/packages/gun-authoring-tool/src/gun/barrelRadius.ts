import type { SizeClass } from '@skelly/construct/foundation/conventions.ts';

/**
 * A barrel's flat radius for each bore class. A leaf, so part folders that parts.ts imports draw barrels the collars
 * there fit.
 */
export const BARREL_RADIUS: Readonly<Record<SizeClass, number>> = { S: 0.75, M: 1, L: 1.25 };
