// @ts-check
// Replays the compute of a cached check from a folder holding only the files its key lists, so that every module the
// compute loads is shown to be in the keyed closure, and that it reads nothing relative to the working folder or from
// the environment. What it reads by an absolute path is for the import scanner and the guard of the compute's source
// to refuse (tools/importClosure.mjs).
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve, sep } from 'node:path';
import process from 'node:process';
import { serialize } from 'node:v8';
import { pinnedClosure } from '../importClosure.mjs';

const tools = realpathSync(resolve(import.meta.dirname, '..'));
const repo = dirname(tools);

// What a module run needs beside its files: the manifests that say how a folder's modules are loaded.
const manifestsAbove = (/** @type {string} */ file) => {
  const found = [];
  for (let folder = dirname(file); folder.startsWith(repo); folder = dirname(folder)) {
    if (existsSync(join(folder, 'package.json'))) found.push(join(folder, 'package.json'));
  }
  return found;
};

/**
 * Asserts that `name` of the tools module `module` returns, for `task`, the same bytes when run from a folder holding
 * only the files its key lists, in a process with an empty environment, another working folder and another time zone,
 * as it does in the repository.
 * @param {string} module
 * @param {string} name
 * @param {unknown} task
 */
export const assertHermetic = async (module, name, task) => {
  const { code } = pinnedClosure(tools, [join(tools, module)]);
  const files = code.map((file) => resolve(tools, file));
  const folder = realpathSync(mkdtempSync(join(tmpdir(), 'hermetic-')));
  try {
    // A module the key leaves out must not be found above the folder either.
    for (let above = dirname(folder); above !== dirname(above); above = dirname(above)) {
      for (const entry of ['node_modules', 'package.json']) {
        assert.ok(!existsSync(join(above, entry)), `${above} holds ${entry}, which the replay could load from`);
      }
    }
    for (const file of new Set([...files, ...files.flatMap(manifestsAbove)])) {
      mkdirSync(dirname(join(folder, relative(repo, file))), { recursive: true });
      copyFileSync(file, join(folder, relative(repo, file)));
    }
    // A workspace package is imported by its name, through the link npm makes to its folder.
    const workspaces = files.flatMap((file) => relative(join(tools, 'packages'), file).split(sep).slice(0, 1));
    for (const workspace of new Set(workspaces.filter((part) => part !== '..'))) {
      const manifest = JSON.parse(readFileSync(join(tools, 'packages', workspace, 'package.json'), 'utf8'));
      const link = join(folder, 'tools', 'node_modules', manifest.name);
      mkdirSync(dirname(link), { recursive: true });
      symlinkSync(relative(dirname(link), join(folder, 'tools', 'packages', workspace)), link);
    }
    writeFileSync(
      join(folder, 'run.mjs'),
      `import { deserialize, serialize } from 'node:v8';
import { ${name} } from './tools/${module}';
const chunks = [];
for await (const chunk of process.stdin) chunks.push(chunk);
process.stdout.write(serialize(${name}(deserialize(Buffer.concat(chunks)))));
`,
    );
    const replayed = spawnSync(process.execPath, [join(folder, 'run.mjs')], {
      cwd: tmpdir(),
      env: { TZ: 'Pacific/Kiritimati' },
      input: serialize(task),
      maxBuffer: 1 << 28,
    });
    assert.equal(replayed.status, 0, String(replayed.stderr));
    const direct = (await import(join(tools, module)))[name](structuredClone(task));
    assert.ok(
      Buffer.from(serialize(direct)).equals(replayed.stdout),
      `${name} returns other bytes from its key's files alone`,
    );
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
};
