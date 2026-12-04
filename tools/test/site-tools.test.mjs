// @ts-check
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { SITE_FILES, TOOLS_FILES, unlinkedTools } from '../../site/tools.mjs';

test('a served tool page or viewer that no link names is reported, and a linked one is not', () => {
  const out = mkdtempSync(join(tmpdir(), 'site-tools-'));
  try {
    for (const file of ['index.html', 'linked.html', 'stray.html', 'app.js']) writeFileSync(join(out, file), '');
    for (const dir of ['shown', 'hidden']) {
      mkdirSync(join(out, dir));
      writeFileSync(join(out, dir, 'index.html'), '');
    }
    mkdirSync(join(out, 'built'));
    const linked = [
      { label: 'Linked', page: 'linked.html' },
      { label: 'Shown', viewer: 'shown' },
    ];
    assert.deepEqual(unlinkedTools(out, linked), ['hidden/', 'stray.html']);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

const site = join(import.meta.dirname, '../../site');
const scripts = SITE_FILES.filter((f) => /\.m?js$/.test(f));

/**
 * The modules the shipped scripts import at runtime through `specifier`, a pattern capturing the module's file name;
 * a JSDoc `@import` line is a type and ships nothing.
 * @param {RegExp} specifier
 */
const importedBy = (specifier) =>
  new Set(
    scripts.flatMap((f) =>
      readFileSync(join(site, f), 'utf8')
        .split('\n')
        .filter((line) => !line.includes('@import'))
        .flatMap((line) => [...line.matchAll(specifier)].map(([, module]) => module)),
    ),
  );

test('every module a shipped site page imports from its own folder is shipped too', () => {
  const imported = importedBy(/from '\.\/([\w-]+\.mjs)'/g);
  assert.ok(imported.size > 0);
  for (const module of imported)
    assert.ok(SITE_FILES.includes(String(module)), `${module} is imported by a shipped site page but not shipped`);
});

test('every module a shipped site page imports from tools/ is shipped beside the site, for the import map to point at', () => {
  const imported = importedBy(/from '\.\.\/tools\/([\w-]+\.mjs)'/g);
  assert.ok(imported.size > 0);
  for (const module of imported)
    assert.ok(
      TOOLS_FILES.includes(String(module)),
      `${module} is imported from tools/ by a shipped site page but not in TOOLS_FILES`,
    );
});
