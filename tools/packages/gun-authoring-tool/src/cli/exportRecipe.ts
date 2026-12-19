import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  recipeAsset as assetFor,
  keyedKind,
  loadRecipe,
  recipeOptions as optionsFor,
  type RecipeExport,
  type RecipeRow as Row,
  recipeVoxel as voxelFor,
} from '@skelly/thing-export/recipe.ts';
import { nonEmpty, parse, picklist, pipe, strictObject, string } from 'valibot';
import content from '../../exports/deadvox.json' with { type: 'json' };
import { formatCartridgeParseError, parseCartridgeJson } from '../ammo/parseCartridge.ts';
import { exportAttachmentGlb } from '../gun/attachmentExport.ts';
import { ATTACHMENT_IDS } from '../gun/attachments.ts';
import { exportCartridgeModel } from '../gun/cartridgeExport.ts';
import { PART_CATALOGUE } from '../gun/catalogue.ts';
import type { DeadvoxModelEntry } from '../gun/exportGlb.ts';
import { exportMagazineGlb, magazinePrefab } from '../gun/magazineExport.ts';
import { REPO_ROOT } from './content.ts';
import { exportFileText } from './exportFile.ts';
import { exportPartItem } from './exportPart.ts';

/** A cartridge file's text, as the cartridge kinds read it: the one value the row's export and its cache key share. */
const textAt = (source: string, root: string) => readFileSync(resolve(root, source), 'utf8');
const cartridgeOf = (text: string) => {
  const parsed = parseCartridgeJson(text);
  if (!parsed.ok) {
    throw new Error(formatCartridgeParseError(parsed.error));
  }
  return parsed.cartridge;
};

// Each kind reads what its row names outside the row, files by the path the row gives under the repository root, and
// only here: the export is handed that text and the cache keys by it, so neither can differ from the other. The data
// the code itself imports is the driver's to key, since it is the same for every row.
const kindsAt = (root: string) => ({
  design: keyedKind(
    (row: Row) => {
      parse(strictObject({}), optionsFor(row));
      return textAt(row.source, root);
    },
    (row, text) => () => {
      const result = exportFileText(text, assetFor(row), {}, voxelFor(row));
      if (!result.ok) {
        throw new Error(result.message);
      }
      if (result.warnings.length > 0) {
        throw new Error(result.warnings.join('\n'));
      }
      return result;
    },
  ),
  cartridge: keyedKind(
    (row: Row) => ({
      options: parse(strictObject({ component: picklist(['round', 'case']) }), optionsFor(row)),
      text: textAt(row.source, root),
    }),
    (row, { options, text }) => {
      const cartridge = cartridgeOf(text);
      return () => {
        const result = exportCartridgeModel(cartridge, options.component, assetFor(row), {}, voxelFor(row));
        if (!result.ok) {
          throw new Error(JSON.stringify(result.error));
        }
        return result.model;
      };
    },
  ),
  attachment: keyedKind(
    (row: Row) => parse(strictObject({}), optionsFor(row)),
    (row) => {
      if (!ATTACHMENT_IDS.includes(row.source)) {
        throw new Error('unknown attachment source');
      }
      return () => {
        const result = exportAttachmentGlb(row.source, assetFor(row), undefined, voxelFor(row));
        if (!result.ok) {
          throw new Error(JSON.stringify(result.error));
        }
        return result;
      };
    },
  ),
  part: keyedKind(
    (row: Row) => parse(strictObject({}), optionsFor(row)),
    (row) => {
      if (!PART_CATALOGUE.items.has(row.source)) {
        throw new Error('unknown part item source');
      }
      return () => {
        const result = exportPartItem(row.source, assetFor(row), voxelFor(row));
        if (!result.ok) {
          throw new Error(JSON.stringify(result.error));
        }
        return result;
      };
    },
  ),
  magazine: keyedKind(
    (row: Row) => {
      const options = parse(
        strictObject({
          cartridge: pipe(string(), nonEmpty()),
          appearanceProfile: pipe(string(), nonEmpty()),
        }),
        optionsFor(row),
      );
      return { options, cartridgeText: textAt(options.cartridge, root) };
    },
    (row, { options, cartridgeText }) => {
      const prefab = magazinePrefab(row.source);
      if (!prefab) {
        throw new Error('unknown magazine prefab source');
      }
      const cartridge = cartridgeOf(cartridgeText);
      if (cartridge.kind !== 'metallic') {
        throw new Error('a magazine holds metallic cartridges');
      }
      return () => {
        const result = exportMagazineGlb({
          asset: assetFor(row),
          family: prefab.family,
          params: prefab.fixedParams,
          cartridge,
          appearance: { appearanceProfile: options.appearanceProfile },
          voxel: voxelFor(row),
        });
        if (!result.ok) {
          throw new Error(JSON.stringify(result.error));
        }
        return result;
      };
    },
  ),
});

// The recipe row kinds this tool owns; a driver hands it only rows of these kinds.
export const GUN_KINDS: readonly string[] = Object.freeze(Object.keys(kindsAt(REPO_ROOT)));

export const loadExportRecipe = (
  value: unknown = content,
  root = REPO_ROOT,
): readonly RecipeExport<DeadvoxModelEntry>[] => loadRecipe(value, kindsAt(root));
