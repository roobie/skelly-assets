import { describe, expect, it, vi } from 'vitest';
import { retryableMemo } from '../src/retryableMemo.mjs';

describe('retryableMemo', () => {
  it('shares one load between concurrent callers and keeps its success', async () => {
    const load = vi.fn(async () => 'value');
    const memo = retryableMemo(load);
    const first = memo.get();
    expect(memo.get()).toBe(first);
    await first;
    expect(memo.get()).toBe(first);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('gives a failure to every waiting caller and loads again on the next call', async () => {
    const load = vi.fn(async () => 'repaired').mockRejectedValueOnce(new Error('broken'));
    const memo = retryableMemo(load);
    const waiting = [memo.get(), memo.get()];
    for (const caller of waiting) await expect(caller).rejects.toThrow('broken');
    await expect(memo.get()).resolves.toBe('repaired');
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('keeps the newer load when one dropped by clear fails late', async () => {
    const stale = Promise.withResolvers<string>();
    const load = vi.fn(async () => 'fresh').mockReturnValueOnce(stale.promise);
    const memo = retryableMemo(load);
    const dropped = memo.get();
    memo.clear();
    const current = memo.get();
    stale.reject(new Error('stale'));
    await expect(dropped).rejects.toThrow('stale');
    expect(memo.get()).toBe(current);
    expect(load).toHaveBeenCalledTimes(2);
  });
});
