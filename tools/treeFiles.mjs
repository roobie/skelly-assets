import { readdirSync } from 'node:fs';
import { join, relative } from 'node:path';

// Every file under root, as sorted paths relative to it.
/** @param {string} root */
export function treeFiles(root) {
  return readdirSync(root, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(root, join(entry.parentPath, entry.name)))
    .sort();
}
