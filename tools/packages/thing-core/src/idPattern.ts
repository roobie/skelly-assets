// What an id of a row or a model is made of, in a file with no imports so that the Jsonnet twins, which check row ids
// and are keyed by the closure of what they import, do not take the schemas and their packages into that key.
export const ID_PATTERN = /^[a-z0-9_]+$/;
