// @ts-check
// The key two names share whichever order they come in, for a pair of sites or of roles.

/**
 * @param {string} a
 * @param {string} b
 */
export const key = (a, b) => [a, b].sort().join('\n');
