// What an id of a row or a model is made of, in a file with no imports so that the Jsonnet twins, which check row ids
// and are keyed by the closure of what they import, do not take the schemas and their packages into that key. The
// cartridge pattern is here for the same reason: the gun tool's export reads it through
// `@skelly/thing-core/id-pattern`, so its cache key does not take in the schemas either.
export const ID_PATTERN = /^[a-z0-9_]+$/;
// What a cartridge-data id is made of: lowercase alphanumeric runs, joined by single `.`, `_` or `-`.
export const CALIBRE_ID_PATTERN = /^[a-z0-9]+(?:[._-][a-z0-9]+)*$/;
