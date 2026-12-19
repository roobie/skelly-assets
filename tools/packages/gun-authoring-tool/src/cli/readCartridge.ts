import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { calibreSlug } from '../ammo/calibreSlug.ts';
import type { Cartridge } from '../ammo/cartridge.ts';
import { formatCartridgeParseError, parseCartridgeJson } from '../ammo/parseCartridge.ts';
import { CARTRIDGE_FOLDER } from './content.ts';

export type ReadCartridgeResult =
  | { readonly ok: true; readonly cartridge?: Cartridge }
  | { readonly ok: false; readonly message: string };

export type CartridgeTextResult =
  | { readonly ok: true; readonly text: string }
  | { readonly ok: false; readonly message: string };

/**
 * The text of the cartridge file `id` names under the repository at `root`, which a caller keys and parses. `root` has
 * no default, so that no reader takes a root its key does not hold.
 */
export const readCartridgeText = (id: string, root: string): CartridgeTextResult => {
  try {
    calibreSlug(id);
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : String(error) };
  }
  try {
    return { ok: true, text: readFileSync(join(root, CARTRIDGE_FOLDER, `${id}.json`), 'utf8') };
  } catch {
    return { ok: false, message: `no cartridge data with id ${JSON.stringify(id)}` };
  }
};

export const parseCartridgeText = (text: string): ReadCartridgeResult => {
  const parsed = parseCartridgeJson(text);
  return parsed.ok
    ? { ok: true, cartridge: parsed.cartridge }
    : { ok: false, message: formatCartridgeParseError(parsed.error) };
};

export const readCartridge = (id: string | undefined, root: string): ReadCartridgeResult => {
  if (id === undefined) {
    return { ok: true };
  }
  const found = readCartridgeText(id, root);
  return found.ok ? parseCartridgeText(found.text) : found;
};
