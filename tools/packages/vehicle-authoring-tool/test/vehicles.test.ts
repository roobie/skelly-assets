import { describe, expect, it } from 'vitest';
import { describeProposal, fetchVerdicts, type Proposal } from '../src/vehicles.ts';

describe('fetchVerdicts', () => {
  const answering = (body: string, status: number) => async () => new Response(body, { status });

  it('shows the reason the dev server gives for failing', async () => {
    await expect(fetchVerdicts(answering('RUNTIME ERROR: no such field\n', 400))).rejects.toThrow(
      'could not evaluate the vehicles.\nRUNTIME ERROR: no such field\nSelect Vehicles again',
    );
  });

  it.each([
    ['a static host without the endpoint', answering('<h1>Not found</h1>', 404)],
    ['a static host answering with a page', answering('<!doctype html>', 200)],
    ['a 400 without a reason', answering('', 400)],
    ['no network', async () => Promise.reject(new TypeError('Failed to fetch'))],
  ])('says where verdicts come from on %s', async (_case, request) => {
    await expect(fetchVerdicts(request)).rejects.toThrow(/^Vehicle verdicts come from the local dev server/);
  });

  it('reads the verdicts of a good answer', async () => {
    await expect(fetchVerdicts(answering('{"vehicles":{}}', 200))).resolves.toEqual({ vehicles: {} });
  });
});

describe('describeProposal', () => {
  const shortened = (kind: 'hinge' | 'slide' | 'turn', unit: string): Proposal => ({
    vehicle: 'v',
    site: 'wheel',
    part: 'wheel',
    status: 'shortened',
    clear: 0.4,
    ...(kind === 'turn' ? {} : { reachable: 0.6 }),
    stop: { value: 34, total: 89.64, unit, kind },
  });

  // Only a hinge was offered other pin lines before a shorter stop, so only its proposal says none of them cleared.
  it('says no pin line cleared only of a hinge, and asks a turn for a shorter lock each way', () => {
    expect(describeProposal(shortened('hinge', '°'))).toMatch(
      /^No pin line within reach clears it \(the best opens 60%\)\. Lower/,
    );
    expect(describeProposal(shortened('slide', 'mm'))).toMatch(/^Lower wheel's stop to 34mm of 89.64mm;/);
    const turn = describeProposal(shortened('turn', '°'));
    expect(turn).toMatch(/^Shorten wheel's lock to 34° of 89.64° each way;/);
    expect(turn).not.toMatch(/pin line/);
  });
});
