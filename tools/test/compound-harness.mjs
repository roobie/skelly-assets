// @ts-check
import { resolve } from 'node:path';
import { evaluateJsonnet } from '../jsonnet/index.mjs';

const repo = resolve(import.meta.dirname, '../..');

/**
 * Evaluates Jsonnet that has the compound helpers bound to `h`, and parses the result.
 * @param {string} source
 * @returns {unknown} whatever the Jsonnet evaluates to
 */
export const evaluateCompound = (source) =>
  JSON.parse(
    evaluateJsonnet(
      `
  local h = import 'tools/packages/thing-authoring-tool/compound.libsonnet';
  ${source}`,
      repo,
    ),
  );
