import { resolve } from '@skelly/construct/assembly/resolve.ts';
import { portCompat } from '@skelly/construct/assembly/rules.ts';
import { describe, expect, it } from 'vitest';
import { attachmentCompatibility } from '../src/gun/attachmentCompatibility.ts';
import { ATTACHMENT_IDS, attachmentInstanceForId, attachmentSlots } from '../src/gun/attachments.ts';
import { gunDomain } from '../src/gun/domain.ts';
import { GUN_PLATFORMS, type PlatformChoice, withPlatformPorts } from '../src/gun/platforms.ts';
import { designPlatform, loadDesignAssembly, removeRearSight } from './helpers.ts';

const AR_SIGHTS = ['ar15-rear-sight', 'ar15-rail-front-sight'];
const PICATINNY_CLAMPS = ['optic-holographic', 'optic-fixed-prism-4x', 'optic-digital-thermal'];
const TUBE_SCOPES = ['optic-lpvo-1-6x', 'optic-high-mag-5-25x'];
const HUNTING_SCOPE = 'optic-hunting-3-9x';
const RAIL_BOUND = [...AR_SIGHTS, ...PICATINNY_CLAMPS, ...TUBE_SCOPES, HUNTING_SCOPE];

// A railed rifle certifies each of these attachments on every notch of its long rails, which beside the rest of the
// suite can run past the default 5 s.
const CERTIFYING = 30_000;

/** The size classes each attachment's base port is made for, by attachment, for those that name any. */
const declaredClasses = Object.fromEntries(
  ATTACHMENT_IDS.flatMap((id) => {
    const { family, params } = attachmentInstanceForId(id);
    const base = gunDomain.families[family]!.build(params).ports.find((port) => port.id === 'base')!;
    return base.sizeClasses === undefined ? [] : [[id, { mount: base.mount, sizeClasses: base.sizeClasses }]];
  }),
);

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
  // Clamps cut to a Picatinny rail's profile fit it alone; a tube scope's rings are made for either rail, and the
  // hunting scope's for its rifle's scope bases.
  it('names the rails each rail-bound attachment is made for', () => {
    expect(
      Object.fromEntries(Object.entries(declaredClasses).map(([id, { sizeClasses }]) => [id, sizeClasses])),
    ).toEqual({
      ...Object.fromEntries([...AR_SIGHTS, ...PICATINNY_CLAMPS].map((id) => [id, ['picatinny']])),
      ...Object.fromEntries(TUBE_SCOPES.map((id) => [id, ['picatinny', 'scope-base']])),
      [HUNTING_SCOPE]: ['scope-base'],
    });
  });

  // An attachment naming a class no platform gives its mount would never fit that rail.
  it('names only classes some platform gives that rail', () => {
    const given = new Set(
      [...GUN_PLATFORMS.platforms.values()].flatMap(({ shared }) =>
        Object.entries(shared).map(([mount, sizeClass]) => `${mount} ${sizeClass}`),
      ),
    );
    for (const [id, { mount, sizeClasses }] of Object.entries(declaredClasses)) {
      for (const sizeClass of sizeClasses) {
        expect(given.has(`${mount} ${sizeClass}`), `${id}: ${mount} ${sizeClass}`).toBe(true);
      }
    }
  });

  // The hunting rifle's top rail is a pair of scope bases; every other railed rifle's is Picatinny. Which scopes clear
  // each gun is its geometry's to say: the 5-25x clears none of the hunting rifle's bases, and the AK's rail is its
  // handguard's, too far forward for any optic here.
  it.each([
    { design: 'ar15-carbine-free-float', takes: [...AR_SIGHTS, ...PICATINNY_CLAMPS, ...TUBE_SCOPES] },
    { design: 'archetype-ak-akm', takes: AR_SIGHTS },
    { design: 'archetype-anti-materiel', takes: [...AR_SIGHTS, ...PICATINNY_CLAMPS, 'optic-high-mag-5-25x'] },
    { design: 'archetype-awm', takes: [...AR_SIGHTS, ...PICATINNY_CLAMPS, ...TUBE_SCOPES] },
    { design: 'hunting-rifle', takes: [HUNTING_SCOPE, 'optic-lpvo-1-6x'] },
    { design: 'service-nine', takes: [] },
  ])(
    'certifies on $design only the rail-bound attachments made for its rail: $takes',
    ({ design, takes }) => {
      expect(certifiedOnTopRails(design, RAIL_BOUND, designPlatform(design))).toEqual([...takes].sort());
    },
    CERTIFYING,
  );

  // With no platform a rail has no class to hold a mount to, so what fits it is unknown and nothing rail-bound is offered.
  it.each(['ar15-carbine-free-float', 'hunting-rifle'])(
    'certifies nothing rail-bound on %s certified without its platform',
    (design) => {
      expect(certifiedOnTopRails(design, RAIL_BOUND, undefined)).toEqual([]);
    },
  );

  it("refuses the hunting scope on the carbine's Picatinny rail for the rail it is made for", () => {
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
