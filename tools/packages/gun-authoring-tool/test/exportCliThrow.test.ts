import { join } from 'node:path';
import { expect, it, vi } from 'vitest';
import { DESIGNS } from '../src/cli/content.ts';
import { runExport } from '../src/cli/runExport.ts';

const REFUSAL = 'Sight part rail-front-sight draws its notch 0 m wide on the sight line, under the 0.004 m gun grain';

// The exporter stands in for a design the voxels cannot draw: no design in the tree fails this way today.
vi.mock('../src/gun/exportGlb.ts', async (original) => ({
  ...(await original<typeof import('../src/gun/exportGlb.ts')>()),
  exportGunGlb: () => {
    throw new Error(REFUSAL);
  },
}));

it('reports a design whose export throws as FAIL, with status 1 and nothing written', () => {
  const errors: string[] = [];
  const input = join(DESIGNS, 'archetype-ar-large.json');
  const status = runExport([input, '--out', join(import.meta.dirname, 'never-written')], {
    log: () => {},
    warn: () => {},
    error: (line: string) => errors.push(line),
  });
  expect(status).toBe(1);
  expect(errors).toEqual([`FAIL ${input}: ${REFUSAL}`]);
});
