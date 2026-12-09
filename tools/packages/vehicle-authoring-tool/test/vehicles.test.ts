import { describe, expect, it } from 'vitest';
import { describeProposal, type Proposal } from '../src/vehicles.ts';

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
