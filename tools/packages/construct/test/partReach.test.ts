import { describe, expect, it } from 'vitest';
import { resolve } from '../src/assembly/resolve.ts';
import { keepOutBetweenParts, partReach, reachesMeet, solidOverlapBetweenParts } from '../src/assembly/rules.ts';
import type { Domain, PartDef } from '../src/assembly/schema.ts';
import { TOLERANCE } from '../src/foundation/conventions.ts';

const HALF = 0.25;
const body = { id: 'body', kind: 'box', box: { center: [0, HALF, 0], half: [HALF, HALF, HALF] } } as const;

/** A rail whose two slots stand `pitch` apart, and a sight that keeps the unit ahead of it clear. */
const railDomain = (pitch: number): Domain => ({
  name: 'reach-domain',
  units: { metresPerUnit: 0.001, grid: 0.05, bevel: 0.025 },
  axisRules: [],
  families: {
    rail: {
      name: 'rail',
      params: {},
      build: (): PartDef => ({
        family: 'rail',
        solids: [],
        ports: [
          {
            id: 'rail',
            mount: 'rail-top',
            gender: 'female',
            pos: [0, 0, 0],
            normal: [0, 1, 0],
            up: [1, 0, 0],
            slots: { count: 2, pitch },
          },
        ],
        keepOuts: [],
        axes: [],
      }),
    },
    sight: {
      name: 'sight',
      params: {},
      build: (): PartDef => ({
        family: 'sight',
        solids: [body],
        ports: [{ id: 'base', mount: 'rail-top', gender: 'male', pos: [0, 0, 0], normal: [0, -1, 0], up: [1, 0, 0] }],
        keepOuts: [{ id: 'ahead', kind: 'sightline', box: { center: [HALF + 0.5, HALF, 0], half: [0.5, 0.1, 0.1] } }],
        axes: [],
      }),
    },
  },
});

const twoSights = (pitch: number) =>
  resolve(
    {
      name: 'railed',
      root: 'rail',
      parts: { rail: { family: 'rail' }, rear: { family: 'sight' }, front: { family: 'sight' } },
      connections: [
        { from: 'rail.rail', slot: 0, to: 'rear.base' },
        { from: 'rail.rail', slot: 1, to: 'front.base' },
      ],
    },
    railDomain(pitch),
  );

describe('a part’s reach', () => {
  // Past its keep-out, the rear sight's reach ends a contact tolerance beyond, so a front sight standing just past it
  // is out of reach, and one standing just inside it is weighed by the rules.
  const touching = 2 * HALF + 1;
  it.each([
    { pitch: touching + 3 * TOLERANCE.contact, meet: false, issues: 0 },
    { pitch: touching + TOLERANCE.contact, meet: true, issues: 0 },
    { pitch: 2 * HALF + 0.5, meet: true, issues: 1 },
    { pitch: 2 * HALF - 0.1, meet: true, issues: 2 },
  ])('of a sight $pitch ahead meets: $meet, with $issues issues between them', ({ pitch, meet, issues }) => {
    const resolved = twoSights(pitch);
    expect(reachesMeet(partReach(resolved, 'rear')!, partReach(resolved, 'front')!)).toBe(meet);
    expect(
      [...solidOverlapBetweenParts(resolved, 'rear', 'front'), ...keepOutBetweenParts(resolved, 'rear', 'front')]
        .length,
    ).toBe(issues);
  });

  it('is none for a part with no solids or keep-outs', () => {
    expect(partReach(twoSights(2), 'rail')).toBeUndefined();
  });
});
