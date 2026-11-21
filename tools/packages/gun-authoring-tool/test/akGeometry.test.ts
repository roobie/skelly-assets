import type { Resolved } from '@skelly/construct/assembly/schema.ts';
import { validate } from '@skelly/construct/assembly/validate.ts';
import { applyPoint } from '@skelly/construct/foundation/math.ts';
import { localSolidBounds } from '@skelly/construct/shapes/geometry.ts';
import { describe, expect, it } from 'vitest';
import { gunDomain } from '../src/gun/domain.ts';
import { loadCorpus } from './helpers.ts';
import { sightLineBlockers, sightOrigin, worldSolidsOf } from './sightLine.ts';

const akCorpus = loadCorpus().filter(({ assembly }) =>
  Object.values(assembly.parts).some(({ family }) => family === 'ak-receiver'),
);

const validated = new Map<(typeof akCorpus)[number]['assembly'], Resolved>();
const resolvedOf = (label: string, assembly: (typeof akCorpus)[number]['assembly']) => {
  const cached = validated.get(assembly);
  if (cached) {
    return cached;
  }
  const report = validate(assembly, gunDomain);
  expect(report.issues, label).toEqual([]);
  validated.set(assembly, report.resolved);
  return report.resolved;
};

const partIdOf = (resolved: Resolved, family: string) =>
  Object.entries(resolved.assembly.parts).find(([, part]) => part.family === family)?.[0];

describe('AK archetype geometry', () => {
  it('runs the sight line from the rear notch to the front post with nothing above it', () => {
    expect(akCorpus.length).toBeGreaterThan(0);
    for (const { label, assembly } of akCorpus) {
      const resolved = resolvedOf(label, assembly);
      const rear = sightOrigin(resolved, partIdOf(resolved, 'ak-rear-sight')!);
      const front = sightOrigin(resolved, partIdOf(resolved, 'front-sight')!);
      expect(front[0], label).toBeGreaterThan(rear[0]);
      expect(sightLineBlockers(resolved, rear, front), label).toEqual([]);
    }
  });

  it('puts the gas piston on the gas cylinder’s axis', () => {
    let checked = 0;
    for (const { label, assembly } of akCorpus) {
      const resolved = resolvedOf(label, assembly);
      const carrierId = partIdOf(resolved, 'bolt-carrier');
      const piston = carrierId
        ? worldSolidsOf(resolved, carrierId).find(({ id }) => id.endsWith('.piston'))
        : undefined;
      if (!piston) {
        continue;
      }
      checked += 1;
      const cylinderId = partIdOf(resolved, 'gas-cylinder')!;
      const axis = resolved.defs.get(cylinderId)!.axes.find(({ kind }) => kind === 'gas-cylinder')!;
      const origin = applyPoint(resolved.placed.get(cylinderId)!, axis.origin);
      const [min, max] = piston.bounds;
      expect((min[1] + max[1]) / 2, `${label}: piston height`).toBeCloseTo(origin[1], 9);
      expect((min[2] + max[2]) / 2, `${label}: piston side`).toBeCloseTo(origin[2], 9);
    }
    expect(checked).toBeGreaterThan(0);
  });

  it('keeps the AK handguard’s lowest point no lower than the receiver’s bottom at its front face', () => {
    let checked = 0;
    for (const { label, assembly } of akCorpus) {
      const resolved = resolvedOf(label, assembly);
      const handguardId = partIdOf(resolved, 'handguard')!;
      if (resolved.assembly.parts[handguardId]!.params?.layout !== 'ak') {
        continue;
      }
      checked += 1;
      const receiverId = partIdOf(resolved, 'ak-receiver')!;
      const frontPort = resolved.defs.get(receiverId)!.ports.find(({ id }) => id === 'handguard')!;
      const [frontX] = applyPoint(resolved.placed.get(receiverId)!, frontPort.pos);
      const body = [receiverId, partIdOf(resolved, 'lower')!]
        .flatMap((partId) => worldSolidsOf(resolved, partId))
        .filter(({ bounds }) => bounds[0][0] < frontX - 1e-9 && bounds[1][0] >= frontX - 1e-9);
      const receiverBottom = Math.min(...body.map(({ bounds }) => bounds[0][1]));
      const handguardBottom = Math.min(...worldSolidsOf(resolved, handguardId).map(({ bounds }) => bounds[0][1]));
      expect(handguardBottom, label).toBeGreaterThanOrEqual(receiverBottom);
    }
    expect(checked).toBeGreaterThan(0);
  });

  it('gives every wall of the AK handguard the same thickness', () => {
    let checked = 0;
    for (const { label, assembly } of akCorpus) {
      const resolved = resolvedOf(label, assembly);
      const handguardId = partIdOf(resolved, 'handguard')!;
      if (resolved.assembly.parts[handguardId]!.params?.layout !== 'ak') {
        continue;
      }
      checked += 1;
      // The clamp is the collar that grips the barrel, not a wall of the handguard.
      const walls = resolved.defs.get(handguardId)!.solids.filter(({ id }) => !id.startsWith('clamp-'));
      const thicknesses = walls.map((solid) => {
        const [min, max] = localSolidBounds(solid);
        return { id: solid.id, thickness: Math.min(max[1] - min[1], max[2] - min[2]) };
      });
      expect(thicknesses.length, label).toBeGreaterThan(3);
      for (const { id, thickness } of thicknesses) {
        expect(thickness, `${label}: ${id}`).toBeCloseTo(thicknesses[0]!.thickness, 9);
      }
    }
    expect(checked).toBeGreaterThan(0);
  });
});
