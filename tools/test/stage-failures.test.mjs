import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { exportPool } from '../exports.mjs';
import { installJsonnetSources } from '../sources.mjs';
import { execute, STAGES } from '../stages.mjs';
import { recipeRoot } from './recipeFixtures.mjs';

/** @import { Stage } from '../stages.mjs' */

const quiet = () => {};
const OK = 'bolt_carbine';
const BROKEN = 'bolt_carbine_drum';

/** @param {string} name */
const real = (name) => {
  const found = STAGES.find((stage) => stage.name === name);
  assert.ok(found, `no stage ${name}`);
  return found;
};

// A row that fails to export is reported and left out, and the walk goes on as the build always has, so what a later
// stage writes does not depend on one author's broken row: the stages that read models must not ask for it again.
test('a row that fails to export is left out of the models later stages read, and the walk fails past it', async () => {
  await installJsonnetSources();
  const root = recipeRoot('fixture.failures', []);
  const out = mkdtempSync(join(tmpdir(), 'stage-failures-'));
  writeFileSync(join(root, 'models/export.json'), JSON.stringify({ 'fixture.failures': [OK, BROKEN] }));
  mkdirSync(out, { recursive: true });
  const pool = exportPool();
  const run = pool.run;
  /** @type {string[]} */
  const generated = [];
  pool.run = async (task) => {
    const id = /** @type {{ row?: { id?: string } }} */ (task.task).row?.id;
    generated.push(`${id}`);
    if (id === BROKEN) throw new Error('broken on purpose');
    return run(task);
  };
  /** @type {{ models?: string[]; modelOf?: string; manifest?: boolean }} */
  const seen = {};
  /** @type {Stage} */
  const reader = {
    name: 'reader',
    takes: ['generated', 'exported'],
    gives: [],
    adds: [],
    whole: true,
    cached: false,
    run: async (input) => {
      const { generated: models } =
        /** @type {{ generated: { models: { id: string }[]; modelOf: (id: string) => Promise<unknown> } }} */ (
          /** @type {unknown} */ (input)
        );
      seen.models = models.models.map(({ id }) => id);
      await models.modelOf(BROKEN).catch((/** @type {Error} */ error) => {
        seen.modelOf = error.message;
      });
      return {};
    },
  };
  /** @type {Stage} */
  const last = {
    ...reader,
    name: 'last',
    takes: [],
    run: async () => {
      seen.manifest = true;
      return {};
    },
  };
  try {
    const { failed } = await execute([real('pool'), real('exports'), real('exportFiles'), reader, last], {
      root,
      out,
      given: { pool },
      log: quiet,
    });
    assert.equal(failed, true);
    assert.deepEqual(seen, { models: [OK], modelOf: `${BROKEN} failed to export`, manifest: true });
    assert.equal(generated.filter((id) => id === BROKEN).length, 1, 'the broken row was run once');
  } finally {
    await pool.close();
    rmSync(root, { recursive: true, force: true });
    rmSync(out, { recursive: true, force: true });
  }
});
