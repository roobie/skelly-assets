import { parseOverrides } from '@skelly/tool-ui/param-panel';
import { describe, expect, it } from 'vitest';
import { setModelQuery } from '../src/viewer/shareUrl.ts';

describe('shareable model query', () => {
  it('keeps panel overrides when linking to a design', () => {
    const params = new URLSearchParams();
    setModelQuery(params, {
      designName: 'archetype-ar',
      designNames: ['archetype-ar'],
      assembly: { kind: 'design', name: 'archetype-ar' },
      template: 'ar',
      seed: '0',
      overrides: { params: { barrel: { length: 'extended' } }, presence: {} },
    });

    expect(params.get('design')).toBe('archetype-ar');
    expect(parseOverrides(params.get('set')!)).toEqual({ params: { barrel: { length: 'extended' } }, presence: {} });
  });

  it('links to a broken input by name', () => {
    const params = new URLSearchParams();
    setModelQuery(params, {
      designName: undefined,
      designNames: ['archetype-ar'],
      assembly: { kind: 'broken', name: 'broken-keep-out' },
      template: 'ar',
      seed: '0',
      overrides: { params: {}, presence: {} },
    });

    expect(params.get('broken')).toBe('broken-keep-out');
  });
});
