import { resolve } from '@skelly/construct/assembly/resolve.ts';
import { portCompat } from '@skelly/construct/assembly/rules.ts';
import { describe, expect, it } from 'vitest';
import { attachmentCompatibility } from '../src/gun/attachmentCompatibility.ts';
import { ATTACHMENT_IDS, attachmentInstanceForId, attachmentSlots } from '../src/gun/attachments.ts';
import { gunDomain } from '../src/gun/domain.ts';
import { GUN_PLATFORMS, type PlatformChoice, withPlatformPorts } from '../src/gun/platforms.ts';
import { designPlatform, loadDesignAssembly, removeRearSight } from './helpers.ts';

const AR_SIGHTS = ['ar15-rear-sight', 'ar15-rail-front-sight'];
const HUNTING_SCOPE = 'optic-hunting-3-9x';
const RAIL_BOUND = [...AR_SIGHTS, HUNTING_SCOPE];

/** The attachments among `ids` a design certifies on any of its top rails, under the platform given. */
const certifiedOnTopRails = (name: string, ids: readonly string[], platform: PlatformChoice | undefined): string[] => {
  const assembly = loadDesignAssembly(name);
  const slots = attachmentSlots(resolve(assembly, gunDomain)).filter(({ mount }) => mount === 'rail-top');
  const compatibility = attachmentCompatibility(assembly, slots, {
    platform,
    excludedAttachments: ATTACHMENT_IDS.filter((id) => !ids.includes(id)),
  });
  return [...new Set(Object.values(compatibility).flat())].sort();
};

describe('rail interfaces', () => {
  // An attachment naming a class no platform gives its mount would fit no gun at all.
  it('names for each attachment cut to one rail a class some platform gives that rail', () => {
    const given = new Set(
      [...GUN_PLATFORMS.platforms.values()].flatMap(({ shared }) =>
        Object.entries(shared).map(([mount, sizeClass]) => `${mount} ${sizeClass}`),
      ),
    );
    const declared = ATTACHMENT_IDS.flatMap((id) => {
      const { family, params } = attachmentInstanceForId(id);
      const base = gunDomain.families[family]!.build(params).ports.find((port) => port.id === 'base')!;
      return base.sizeClasses === undefined ? [] : [{ id, mount: base.mount, sizeClasses: base.sizeClasses }];
    });
    expect(declared.map(({ id }) => id).sort()).toEqual([...RAIL_BOUND].sort());
    for (const { id, mount, sizeClasses } of declared) {
      for (const sizeClass of sizeClasses) {
        expect(given.has(`${mount} ${sizeClass}`), `${id}: ${mount} ${sizeClass}`).toBe(true);
      }
    }
  });

  // The AR's sights clamp a Picatinny rail alone; the hunting scope's rings clamp a hunting rifle's own scope bases,
  // which a chassis rifle's Picatinny rail is not.
  it.each([
    { design: 'ar15-carbine-free-float', takes: AR_SIGHTS },
    { design: 'archetype-ak-akm', takes: AR_SIGHTS },
    { design: 'archetype-anti-materiel', takes: AR_SIGHTS },
    { design: 'archetype-awm', takes: AR_SIGHTS },
    { design: 'hunting-rifle', takes: [HUNTING_SCOPE] },
    { design: 'service-nine', takes: [] },
  ])('certifies on $design only the rail-bound attachments its rail is cut for: $takes', ({ design, takes }) => {
    expect(certifiedOnTopRails(design, RAIL_BOUND, designPlatform(design))).toEqual([...takes].sort());
  });

  // With no platform a rail has no class to hold a cut to, so what fits it is unknown and nothing rail-bound is offered.
  it.each(['ar15-carbine-free-float', 'hunting-rifle'])(
    'certifies nothing rail-bound on %s certified without its platform',
    (design) => {
      expect(certifiedOnTopRails(design, RAIL_BOUND, undefined)).toEqual([]);
    },
  );

  it("refuses the hunting scope on the carbine's Picatinny rail for the rail it is cut for", () => {
    const fitted = loadDesignAssembly('ar15-carbine-free-float');
    removeRearSight(fitted);
    fitted.parts.scope = { family: 'sight', params: { type: 'hunting-3-9x' } };
    fitted.connections.push({ from: 'upper.rail', slot: 8, to: 'scope.base' });
    const platformed = withPlatformPorts(resolve(fitted, gunDomain), designPlatform('ar15-carbine-free-float'));
    expect(portCompat.check(platformed).map((i) => i.message)).toEqual([
      'Size class mismatch: upper.rail is picatinny but scope.base is scope-base.',
    ]);
  });
});
