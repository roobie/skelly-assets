import { resolve } from '@skelly/construct/assembly/resolve.ts';
import { portCompat } from '@skelly/construct/assembly/rules.ts';
import { describe, expect, it } from 'vitest';
import { attachmentCompatibility } from '../src/gun/attachmentCompatibility.ts';
import { ATTACHMENT_IDS, attachmentInstanceForId, attachmentSlots } from '../src/gun/attachments.ts';
import { loadGunDesign } from '../src/gun/designLoader.ts';
import { gunDomain } from '../src/gun/domain.ts';
import { GUN_PLATFORMS, withPlatformPorts } from '../src/gun/platforms.ts';
import { designText, loadDesignAssembly, removeRearSight } from './helpers.ts';

const AR_SIGHTS = ['ar15-rear-sight', 'ar15-rail-front-sight'];
const HUNTING_SCOPE = 'optic-hunting-3-9x';

const loadDesign = (name: string) => {
  const result = loadGunDesign(designText(name));
  if (!result.ok || result.design.platform === undefined) {
    throw new Error(`${name} does not load with a platform`);
  }
  return { assembly: result.design.assembly, platform: result.design.platform };
};

/** The attachments among `ids` the design certifies on any of its top rails. */
const certifiedOnTopRails = (name: string, ids: readonly string[]): string[] => {
  const { assembly, platform } = loadDesign(name);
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
      return base.sizeClass === undefined ? [] : [{ id, interface: `${base.mount} ${base.sizeClass}` }];
    });
    expect(declared.map(({ id }) => id).sort()).toEqual([...AR_SIGHTS, HUNTING_SCOPE].sort());
    for (const { id, interface: cut } of declared) {
      expect(given.has(cut), `${id}: ${cut}`).toBe(true);
    }
  });

  // The AR's sights clamp a Picatinny rail alone; the hunting scope's rings clamp a hunting rifle's own scope bases.
  it.each([
    { design: 'ar15-carbine-free-float', takes: AR_SIGHTS },
    { design: 'archetype-ak-akm', takes: AR_SIGHTS },
    { design: 'archetype-anti-materiel', takes: AR_SIGHTS },
    { design: 'hunting-rifle', takes: [HUNTING_SCOPE] },
    { design: 'service-nine', takes: [] },
  ])('certifies on $design only the rail-bound attachments its rail is cut for: $takes', ({ design, takes }) => {
    expect(certifiedOnTopRails(design, [...AR_SIGHTS, HUNTING_SCOPE])).toEqual([...takes].sort());
  });

  it("refuses the hunting scope on the carbine's Picatinny rail for the rail it is cut for", () => {
    const { platform } = loadDesign('ar15-carbine-free-float');
    const fitted = loadDesignAssembly('ar15-carbine-free-float');
    removeRearSight(fitted);
    fitted.parts.scope = { family: 'sight', params: { type: 'hunting-3-9x' } };
    fitted.connections.push({ from: 'upper.rail', slot: 8, to: 'scope.base' });
    const messages = portCompat.check(withPlatformPorts(resolve(fitted, gunDomain), platform)).map((i) => i.message);
    expect(messages).toEqual(['Size class mismatch: upper.rail is picatinny but scope.base is scope-base.']);
  });
});
