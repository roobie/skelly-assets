// @ts-check
// How many findings share each value of a key. A module of its own, as the pose page and the pose sheet both report
// findings this way and neither should reach the clearance probe, whose closure the bakes are cached by, for it.

/**
 * How many findings share each value of `key`, as `value count` joined by commas in the order each value first shows,
 * for the pose page and the pose sheet to report a finding's kind by bone or by piece.
 * @template {string} Key
 * @param {readonly Record<Key, string>[]} findings
 * @param {Key} key
 */
export function countBy(findings, key) {
  /** @type {Map<string, number>} */
  const counts = new Map();
  for (const finding of findings) counts.set(finding[key], (counts.get(finding[key]) ?? 0) + 1);
  return [...counts].map(([value, count]) => `${value} ${count}`).join(', ');
}
