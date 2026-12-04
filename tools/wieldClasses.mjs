// @ts-check
// The wield class a held melee weapon's sidecar names (`wield`), checked against the classes the wields bake, since the
// class picks the guard a game plays and nothing but the weapon's own row says which one it is held in.
// A melee weapon is a model with a `strike` anchor; a gun has none, and is posed by its own family's clips instead.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const SIDECAR = /\.model\.json$/;

// One line for each melee weapon that names no wield class or one the wields do not bake, given every file written as
// <pack>/<logical path>, and the names of the classes the wields bake.
/**
 * @param {object} tree
 * @param {readonly string[]} tree.files
 * @param {string} tree.out
 * @param {readonly string[]} tree.classes
 */
export function wieldClassProblems({ files, out, classes }) {
  const known = classes.join(', ');
  return files
    .filter((file) => SIDECAR.test(file))
    .flatMap((file) => {
      /** @type {{ id: string; wield?: string; anchors?: Record<string, unknown> }} */
      const { id, wield, anchors = {} } = JSON.parse(readFileSync(join(out, file), 'utf8'));
      if (wield === undefined) {
        return Object.hasOwn(anchors, 'strike')
          ? [`${id}: a melee weapon names no wield class in its handling; the classes are ${known}`]
          : [];
      }
      return classes.includes(wield) ? [] : [`${id}: wield class ${wield} is not one the wields bake (${known})`];
    });
}
