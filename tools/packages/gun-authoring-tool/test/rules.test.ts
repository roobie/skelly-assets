import { CORE_RULES } from '@skelly/construct/assembly/rules.ts';
import type { Assembly, Domain, FeatureDisposition, PartFeature } from '@skelly/construct/assembly/schema.ts';
import { validate } from '@skelly/construct/assembly/validate.ts';
import { CORE_RULE_IDS } from '@skelly/construct/foundation/issue.ts';
import type { Solid } from '@skelly/construct/shapes/solid.ts';
import { FEATURE_VOXELS } from '@skelly/thing-export/featureFit.ts';
import { SMOOTH, VOXEL_DETAIL } from '@skelly/thing-export/glb.ts';
import { describe, expect, it } from 'vitest';
import { gunDomain } from '../src/gun/domain.ts';
import gunVoxel from '../src/gun/gunVoxel.json' with { type: 'json' };
import { pistolBarrelCrown } from '../src/gun/rules.ts';
import { designVariant, loadDesignAssembly, loadFixture, type MutableAssembly, scopedArDesign } from './helpers.ts';

const rulesFailed = (a: Assembly, domain: Domain = gunDomain) =>
  [...new Set(validate(a, domain).issues.map((i) => i.rule))].sort();

describe('rules', () => {
  it('port-compat: rejects mismatched mounts', () => {
    const a = designVariant('archetype-battle-rifle', (x) => {
      const swapped: Record<string, (typeof x.connections)[number]> = {
        'stock.front': { from: 'receiver.stock', to: 'grip.top' },
        'grip.top': { from: 'lower.grip', to: 'stock.front' },
      };
      x.connections = x.connections.map((c) => swapped[c.to] ?? c);
    });
    const issues = validate(a, gunDomain).issues.filter((i) => i.rule === 'port-compat');
    expect(issues.map((i) => i.message)).toEqual([
      'lower.grip is a grip mount but stock.front is a stock mount.',
      'receiver.stock is a stock mount but grip.top is a grip mount.',
    ]);
  });

  it('port-compat: rejects two parts on one rail slot', () => {
    const a = designVariant('archetype-battle-rifle', (x) => {
      x.parts.sight2 = { family: 'sight' };
      x.connections.push({ from: 'receiver.rail', slot: 7, to: 'sight2.base' });
    });
    const messages = validate(a, gunDomain)
      .issues.filter((i) => i.rule === 'port-compat')
      .map((i) => i.message);
    expect(messages).toEqual(['receiver.rail[7] is used by both connection #8 and #9.']);
  });

  it('axis-alignment: rejects a bore that is parallel but offset', () => {
    // A domain whose barrel bore sits 1u above its mounting port.
    const offsetBarrel = gunDomain.families.barrel!;
    const domain: Domain = {
      ...gunDomain,
      families: {
        ...gunDomain.families,
        barrel: {
          ...offsetBarrel,
          build: (p) => {
            const def = offsetBarrel.build(p);
            return { ...def, axes: [{ kind: 'bore', origin: [0, 1, 0], dir: [1, 0, 0] }] };
          },
        },
      },
    };
    const { issues } = validate(loadDesignAssembly('archetype-battle-rifle'), domain);
    expect(issues.map((i) => i.message)).toEqual(['The bore axis of barrel is 1u off the main axis.']);
  });

  it('axis-alignment: rejects an assembly not rooted on the bore line', () => {
    const a = designVariant('archetype-battle-rifle', (x) => {
      x.root = 'grip';
    });
    expect(rulesFailed(a)).toEqual(['axis-alignment']);
  });

  it('keep-out: explicitly allowed front sights may occupy a sightline volume', () => {
    const ar = scopedArDesign();
    const sight = gunDomain.families.sight!;
    const withAllowance = (allow: boolean): Domain => ({
      ...gunDomain,
      families: {
        ...gunDomain.families,
        sight: {
          ...sight,
          build: (params) => {
            const def = sight.build(params);
            return {
              ...def,
              keepOuts: def.keepOuts.map(({ allowFamilies: _families, ...ko }) => ({
                ...ko,
                box: { ...ko.box, half: [ko.box.half[0], 10, 10] },
                ...(allow ? { allowFamilies: ['front-sight', 'rail-front-sight'] } : {}),
              })),
            };
          },
        },
      },
    });
    const hitsFrontSight = (domain: Domain): boolean =>
      validate(ar, domain).issues.some(
        ({ rule, parts }) => rule === 'keep-out' && parts.includes('front-sight') && parts.includes('sight'),
      );
    expect(hitsFrontSight(withAllowance(true))).toBe(false);
    expect(hitsFrontSight(withAllowance(false))).toBe(true);
  });

  it('keep-out: without the allowance, the magazine intrudes', () => {
    const lower = gunDomain.families.lower!;
    const domain: Domain = {
      ...gunDomain,
      families: {
        ...gunDomain.families,
        lower: {
          ...lower,
          build: (p) => {
            const def = lower.build(p);
            return { ...def, keepOuts: def.keepOuts.map(({ allowPort: _, ...k }) => k) };
          },
        },
      },
    };
    const issues = validate(loadDesignAssembly('archetype-battle-rifle'), domain).issues.filter(
      (issue) => issue.rule === 'keep-out',
    );
    expect(issues).toHaveLength(1);
    expect(issues[0]?.parts).toEqual(expect.arrayContaining(['lower', 'magazine']));
  });

  it('solid-overlap: mount-specific zero allowance rejects a too-tight clamp', () => {
    const a = designVariant('archetype-battle-rifle', (x) => {
      x.parts.handguard = { family: 'handguard', params: { barrelBore: 'S', fit: 'too-tight' } };
    });
    const issues = validate(a, gunDomain).issues.filter((issue) => issue.rule === 'solid-overlap');
    expect(issues.some((issue) => issue.parts.includes('handguard') && issue.parts.includes('barrel'))).toBe(true);
  });

  it('domain rules are pluggable: without them, a gripless rifle passes', () => {
    const gripless = loadFixture('broken-firing-grip');
    expect(rulesFailed(gripless)).toEqual(['firing-grip']);
    expect(rulesFailed(gripless, { ...gunDomain, rules: [] })).toEqual([]);
  });

  it('measures the pistol crown between the placed barrel and slide ends', () => {
    const { resolved } = validate(loadDesignAssembly('archetype-pistol'), gunDomain);
    const placed = new Map(resolved.placed);
    const barrel = placed.get('barrel')!;
    placed.set('barrel', { ...barrel, t: [barrel.t[0] + 2, barrel.t[1], barrel.t[2]] });
    const issues = pistolBarrelCrown.check({ ...resolved, placed });
    expect(issues.map(({ message }) => message)).toEqual([
      'The barrel protrudes 3.00u past the slide; the pistol crown must be 0.5–1.5u.',
    ]);
  });

  it('pistol crown rule rejects a barrel that extends more than 1.5u past the slide', () => {
    const issues = validate(loadFixture('broken-pistol-barrel-crown'), gunDomain).issues.filter(
      (issue) => issue.rule === 'pistol-barrel-crown',
    );
    expect(issues).toHaveLength(1);
    expect(issues[0]?.parts).toEqual(expect.arrayContaining(['barrel', 'slide']));
  });

  // The tube is the source of the tube length: the barrel and forend take it from it.
  const inheritTubeLength = (x: MutableAssembly) => {
    delete x.parts.barrel!.params!.tubeLengthPercent;
    delete x.parts.forend!.params!.lengthPercent;
  };

  it('refuses a pump tube longer than its barrel while allowing an equal-length tube', () => {
    const equalLength = designVariant('archetype-pump-shotgun', (x) => {
      inheritTubeLength(x);
      x.parts.tube!.params!.lengthPercent = '100';
    });
    expect(validate(equalLength, gunDomain).ok).toBe(true);

    const tube = gunDomain.families['tube-magazine']!;
    const longest = Math.max(...tube.params.lengthPercent!.values.map(Number));
    const longer = String(longest + 1);
    const domain: Domain = {
      ...gunDomain,
      families: {
        ...gunDomain.families,
        'tube-magazine': {
          ...tube,
          params: {
            ...tube.params,
            lengthPercent: { ...tube.params.lengthPercent!, values: [...tube.params.lengthPercent!.values, longer] },
          },
        },
      },
    };
    const tooLong = designVariant('archetype-pump-shotgun', (x) => {
      inheritTubeLength(x);
      x.parts.tube!.params!.lengthPercent = longer;
    });
    expect(validate(tooLong, domain).issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          rule: 'structure',
          message: 'Part "tube" (tube-magazine) cannot be built: Tube magazines cannot be longer than their barrels.',
        }),
      ]),
    );
  });

  it('feed-match: tube-fed receiver on a lower with a magazine well', () => {
    const a = designVariant('archetype-pump-shotgun', (x) => {
      x.parts.lower = { family: 'lower', params: { layout: 'conventional' } };
      x.parts.magazine = { family: 'magazine' };
      x.connections.push({ from: 'lower.magazine', to: 'magazine.top' });
    });
    const messages = validate(a, gunDomain)
      .issues.filter((i) => i.rule === 'feed-match')
      .map((i) => i.message);
    expect(messages).toEqual([
      "receiver is tube-fed, but lower (conventional) has a magazine well it can't feed from.",
    ]);
  });

  it('revolver alignment rules run on the curated design and retain generic axis-alignment', () => {
    const revolverRuleIds = [
      'revolver-top-chamber-bore',
      'revolver-cylinder-axis',
      'revolver-cylinder-gap',
      'revolver-topstrap-span',
      'revolver-grip-joint',
    ];
    expect(gunDomain.rules?.map(({ id }) => id)).toEqual(expect.arrayContaining(revolverRuleIds));
    const { issues } = validate(loadFixture('broken-revolver-misaligned-cylinder'), gunDomain);
    expect(issues.map((issue) => issue.rule)).toContain('axis-alignment');
  });
});

describe('rule id registry', () => {
  it('CORE_RULE_IDS is the core rule ids plus structure', () => {
    expect([...CORE_RULE_IDS].sort()).toEqual([...CORE_RULES.map((r) => r.id), 'structure'].sort());
  });
});

describe('min-feature', () => {
  const { metresPerUnit } = gunDomain.units;
  // Feature sizes in units, with room either side of each grain's minimum.
  const gunMinimum = FEATURE_VOXELS * gunVoxel.grain;
  const detailMinimum = FEATURE_VOXELS * gunVoxel.detailGrain;
  const fitsGun = (gunMinimum * 1.5) / metresPerUnit;
  const thinForGun = (gunMinimum * 0.5) / metresPerUnit;
  const fitsDetailOnly = (detailMinimum * 1.5) / metresPerUnit;
  const thinForDetail = (detailMinimum * 0.5) / metresPerUnit;

  const withFeature = (feature: PartFeature, tags?: readonly string[], solids: readonly Solid[] = []): Domain => {
    const barrel = gunDomain.families.barrel!;
    return {
      ...gunDomain,
      families: {
        ...gunDomain.families,
        barrel: {
          ...barrel,
          build: (p) => {
            const def = barrel.build(p);
            return {
              ...def,
              solids: [...def.solids, ...solids],
              tags: [...(def.tags ?? []), ...(tags ?? [])],
              features: [feature],
            };
          },
        },
      },
    };
  };
  const minFeatureMessages = (domain: Domain) =>
    validate(loadDesignAssembly('archetype-battle-rifle'), domain)
      .issues.filter((i) => i.rule === 'min-feature')
      .map((i) => i.message);

  it('fails an undisposed feature under the minimum, naming its size and the grain', () => {
    const messages = minFeatureMessages(withFeature({ name: 'rib', size: thinForGun }));
    expect(messages).toHaveLength(1);
    expect(messages[0]).toContain(`"rib" is ${Number((thinForGun * metresPerUnit).toPrecision(3))} m`);
    expect(messages[0]).toContain(`${FEATURE_VOXELS} voxels of the ${gunVoxel.grain} m grain (${gunMinimum} m)`);
    expect(messages[0]).toContain('give it a disposition');
  });

  it('passes a feature that fits the grain', () => {
    expect(minFeatureMessages(withFeature({ name: 'rib', size: fitsGun }))).toEqual([]);
  });

  it.each<FeatureDisposition>([{ kind: 'exaggerated', reason: 'reads from a distance' }, { kind: 'omitted' }])(
    'passes a thin feature disposed as $kind',
    (disposition) => {
      expect(minFeatureMessages(withFeature({ name: 'rib', size: thinForGun, disposition }))).toEqual([]);
    },
  );

  it('passes a thin detail feature on a part exported at the detail grain', () => {
    const feature = { name: 'rib', size: fitsDetailOnly, disposition: { kind: 'detail' } } as const;
    expect(minFeatureMessages(withFeature(feature, [VOXEL_DETAIL]))).toEqual([]);
  });

  it('fails a detail feature on a part not exported at the detail grain', () => {
    const feature = { name: 'rib', size: fitsDetailOnly, disposition: { kind: 'detail' } } as const;
    const messages = minFeatureMessages(withFeature(feature));
    expect(messages).toHaveLength(1);
    expect(messages[0]).toContain(`exports at the ${gunVoxel.grain} m grain; tag the part ${VOXEL_DETAIL}`);
  });

  describe('disposed as smooth', () => {
    const feature = { name: 'rib', size: thinForDetail, disposition: { kind: 'smooth' } } as const;
    const smoothPiece = (id: string): Solid => ({
      id,
      kind: 'box',
      box: { center: [0, 0, 0], half: [0.1, 0.1, 0.1] },
      display: { smooth: {} },
    });

    it('passes on a part with smooth pieces named after it', () => {
      expect(minFeatureMessages(withFeature(feature, [], [smoothPiece('rib-0'), smoothPiece('rib-1')]))).toEqual([]);
    });

    it('fails on a part whose smooth pieces are named after another feature', () => {
      expect(minFeatureMessages(withFeature(feature, [], [smoothPiece('ribbon')]))).toEqual([
        expect.stringContaining('feature "rib" is disposed as smooth but the part has no smooth piece named after it'),
      ]);
    });
  });

  it('fails a detail feature the detail grain cannot carry either', () => {
    const feature = { name: 'rib', size: thinForDetail, disposition: { kind: 'detail' } } as const;
    const messages = minFeatureMessages(withFeature(feature, [VOXEL_DETAIL]));
    expect(messages).toHaveLength(1);
    expect(messages[0]).toContain(`of the ${gunVoxel.detailGrain} m grain`);
    expect(messages[0]).not.toContain('give it a disposition');
  });

  it('judges an undisposed feature at the grain the export gives the part', () => {
    expect(minFeatureMessages(withFeature({ name: 'rib', size: fitsDetailOnly }, [VOXEL_DETAIL]))).toEqual([]);
    const messages = minFeatureMessages(withFeature({ name: 'rib', size: thinForDetail }, [VOXEL_DETAIL]));
    expect(messages).toHaveLength(1);
    expect(messages[0]).toContain(`of the ${gunVoxel.detailGrain} m grain`);
  });

  it('skips a part exported smooth', () => {
    expect(minFeatureMessages(withFeature({ name: 'rib', size: thinForDetail }, [SMOOTH]))).toEqual([]);
  });
});
