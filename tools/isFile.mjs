// statSync throws on a path that is not there, so a check that a path names a file asks whether it exists first.
import { existsSync, statSync } from 'node:fs';

/** @param {string} path */
export const isFile = (path) => existsSync(path) && statSync(path).isFile();
