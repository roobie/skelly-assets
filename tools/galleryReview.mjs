// @ts-check
// The reviews a person writes beside a model sheet for the vehicle gallery (tools/vehicle-gallery.mjs), and the tiles
// they review, which both live in the sheet's directory.
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { isList } from '../site/isList.mjs';
import { isObject } from './facetTerms.mjs';

/** @typedef {{ family?: string | undefined; faults: readonly unknown[] }} GalleryReview What a reviewer wrote of a vehicle. */

/**
 * The tile a vehicle's render is drawn to.
 * @param {string} sheetDir
 * @param {string} id
 */
export const tilePath = (sheetDir, id) => join(sheetDir, 'tiles', `${id}.png`);

/**
 * The review written for a vehicle, if any, and whether the render is newer than it.
 * @param {string} sheetDir
 * @param {string} id
 * @returns {{ review?: GalleryReview; reviewStale?: boolean }}
 */
export function readReview(sheetDir, id) {
  const path = join(sheetDir, 'reviews', `${id}.json`);
  if (!existsSync(path)) return {};
  // Written by hand, so it is read as unknown and narrowed to what the page shows.
  /** @type {unknown} */
  const written = JSON.parse(readFileSync(path, 'utf8'));
  if (!isObject(written) || !isList(written.faults)) throw new Error(`${path} has no faults list`);
  const { family, faults } = written;
  if (family !== undefined && typeof family !== 'string') throw new Error(`${path} names a family that is no text`);
  const tile = tilePath(sheetDir, id);
  return {
    review: { family, faults },
    reviewStale: existsSync(tile) && statSync(path).mtimeMs < statSync(tile).mtimeMs,
  };
}
