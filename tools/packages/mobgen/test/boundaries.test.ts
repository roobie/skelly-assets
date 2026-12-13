import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(import.meta.dirname, '..');
const REPO = resolve(ROOT, '../..');
/** The authored mob content, which lives in the models tree so a look change touches no code. */
const CONTENT = resolve(ROOT, '../../../models/mobs');
const IMPORT_SPECIFIER = /\bfrom\s+'([^']+)'|\bimport\s+'([^']+)'|\bimport\(\s*'([^']+)'\s*\)/g;
const DOMAIN_DIR = /(^|\/)\.\.\/(mob|viewer|cli)(\/|$)/;

const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) {
      return walk(p);
    }
    return p.endsWith('.ts') ? [p] : [];
  });

const specifiers = (file: string): string[] =>
  [...readFileSync(file, 'utf8').matchAll(IMPORT_SPECIFIER)].map((m) => (m[1] ?? m[2] ?? m[3])!);

const srcFiles = walk(join(ROOT, 'src'));
const files = [...srcFiles, ...walk(join(ROOT, 'test'))];
const coreFiles = srcFiles.filter((f) => relative(ROOT, f).startsWith('src/core/'));
/** Shared mob plumbing a standalone mob may build on; everything else outside core is another mob's. */
const SHARED_PLUMBING = [
  'dismember.ts',
  'crowd.ts',
  'materials.ts',
  'keyframes.ts',
  'budgets.ts',
  'wearRegions.ts',
].map((name) => join(ROOT, 'src/mob', name));
/** Mobs kept standalone, each in its own source and content directory. */
const STANDALONE_MOBS = ['leaper', 'walker'];

describe('import boundaries', () => {
  it('finds the files it is meant to police', () => {
    expect(coreFiles.length).toBeGreaterThan(5);
    expect(files.length).toBeGreaterThan(coreFiles.length);
  });

  it('keeps every mobgen source and test import within the package or its content', () => {
    for (const file of files) {
      for (const spec of specifiers(file)) {
        if (spec.startsWith('.')) {
          const target = resolve(file, '..', spec);
          const outside = [ROOT, CONTENT].every((home) => relative(home, target).startsWith('..'));
          expect(outside, `${relative(REPO, file)} -> ${spec}`).toBe(false);
        }
        expect(spec.startsWith('/'), `${relative(REPO, file)} -> ${spec}`).toBe(false);
      }
    }
  });

  it('src/core is browser-pure and domain-agnostic (no three, node:, mob, viewer, cli)', () => {
    for (const file of coreFiles) {
      for (const spec of specifiers(file)) {
        const at = `${relative(ROOT, file)} -> ${spec}`;
        expect(spec === 'three' || spec.startsWith('three/'), at).toBe(false);
        expect(spec.startsWith('node:'), at).toBe(false);
        expect(DOMAIN_DIR.test(spec), at).toBe(false);
      }
    }
  });

  it.each(STANDALONE_MOBS)(
    'keeps the %s standalone: core, shared mob plumbing and its own files and content only',
    (mob) => {
      const home = join(ROOT, 'src/mob', mob);
      const mobFiles = srcFiles.filter((file) => file.startsWith(`${home}/`));
      expect(mobFiles.length).toBeGreaterThan(0);
      for (const file of mobFiles) {
        for (const spec of specifiers(file)) {
          const target = resolve(file, '..', spec);
          const allowed =
            spec.startsWith('.') &&
            (target.startsWith(join(ROOT, 'src/core/')) ||
              target.startsWith(`${home}/`) ||
              target.startsWith(`${CONTENT}/${mob}/`) ||
              SHARED_PLUMBING.includes(target));
          expect(allowed, `${relative(REPO, file)} -> ${spec}`).toBe(true);
        }
      }
    },
  );
});
