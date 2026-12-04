// @ts-check

// Array.isArray narrows what it is given to a list of any, which a reader of parsed JSON then reads its items as.
/**
 * @param {unknown} value
 * @returns {value is readonly unknown[]}
 */
export const isList = (value) => Array.isArray(value);
