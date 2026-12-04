// @ts-check
// Reading a map or a record for an entry that must be there. A module of its own, as the pages, the bakes and the
// authoring tools' servers all read this way and none should reach another's code, whose closure a cache is keyed by,
// for it.

/**
 * The value a map holds for `key`, which it must hold.
 * @template Key, Value
 * @param {ReadonlyMap<Key, Value>} map
 * @param {Key} key
 * @param {string} what
 * @returns {Value}
 */
export const valueFor = (map, key, what) => {
  const value = map.get(key);
  if (value === undefined) throw new Error(`no ${what} ${String(key)}`);
  return value;
};

/**
 * The entry `id` of `record`, refused by name when it has none.
 * @template T
 * @param {Readonly<Record<string, T>>} record
 * @param {string} id
 * @param {string} kind
 * @returns {T}
 */
export const lookup = (record, id, kind) => {
  const found = record[id];
  if (found === undefined) throw new Error(`no ${kind} named ${id}`);
  return found;
};
