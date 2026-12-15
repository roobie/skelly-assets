import { compareCodeUnits } from '../../../codeUnitOrder.mjs';

/** What the dev server's `/api/vehicles` and `/api/solve` answer: the build checker's verdicts and the proposer's fix. */
interface SwingContact {
  readonly other: string;
  readonly depth: number;
  readonly allowed: boolean;
  readonly message?: string;
}

type SwingStatus = 'clear' | 'judged' | 'fails';

export interface SiteVerdict {
  readonly part: string;
  readonly clear: number;
  readonly stop?: string;
  readonly status: SwingStatus;
  readonly contacts: readonly SwingContact[];
}

export interface VehicleVerdicts {
  readonly vehicles: Readonly<Record<string, { readonly sites: Readonly<Record<string, SiteVerdict>> }>>;
}

export interface Proposal {
  readonly vehicle: string;
  readonly site: string;
  readonly part: string;
  readonly status: 'ok' | 'moved' | 'shortened' | 'none';
  readonly clear: number;
  readonly reachable?: number;
  readonly offset?: readonly number[];
  readonly partOffset?: readonly number[];
  readonly entries?: readonly string[];
  readonly stop?: {
    readonly value: number;
    readonly total: number;
    readonly unit: string;
    readonly kind: 'hinge' | 'slide' | 'turn';
  };
}

const UNAVAILABLE =
  'Vehicle verdicts come from the local dev server (npm run dev in this package). The published tool has no verdict endpoint.';

/**
 * The local verdict endpoint sends compilation failures as HTTP 400 with a plain-text diagnostic.
 */
export const fetchVerdicts = async (request: typeof fetch): Promise<VehicleVerdicts> => {
  let reason = '';
  try {
    const response = await request('./api/vehicles');
    if (response.ok) return (await response.json()) as VehicleVerdicts;
    if (response.status === 400) reason = (await response.text()).trim();
  } catch {
    // Unreachable, or answered by a static host with something that is not JSON.
  }
  const shown = reason ? `The dev server could not evaluate the vehicles.\n${reason}` : UNAVAILABLE;
  throw new Error(`${shown}\nSelect Vehicles again to retry.`);
};

const metres = (value: number): string => `${Math.round(value * 1000)} mm`;

/** The failing vehicles first, then the rest by name, so what needs fixing is on top. */
export const orderedVehicles = ({ vehicles }: VehicleVerdicts): [string, Readonly<Record<string, SiteVerdict>>][] => {
  const fails = (sites: Readonly<Record<string, SiteVerdict>>) =>
    Object.values(sites).some(({ status }) => status === 'fails');
  return Object.entries(vehicles)
    .map(([name, { sites }]): [string, Readonly<Record<string, SiteVerdict>>] => [name, sites])
    .sort(([a, siteA], [b, siteB]) => Number(fails(siteB)) - Number(fails(siteA)) || compareCodeUnits(a, b));
};

/** One line saying how far a site opens and what stops it, for a verdict. */
export const describeSwing = ({ clear, stop, status, contacts }: SiteVerdict): string => {
  if (status === 'clear') return 'opens all the way';
  const held = contacts.filter(({ allowed }) => !allowed);
  const shown = status === 'fails' ? held : contacts;
  const touches = shown.map(({ other, depth }) => `${other} by ${metres(depth)}`).join(', ');
  return `opens ${Math.round(clear * 100)}% before ${stop ?? 'a contact'}; touches ${touches}`;
};

const describeFix = (proposal: Proposal): string => {
  const { status, offset, partOffset, stop, part, reachable } = proposal;
  if (status === 'ok') return "Nothing in the vehicle's report is against this part.";
  if (status === 'moved' && offset && partOffset) {
    return `Move every pin of ${part} by (${partOffset.map(metres).join(', ')}) in the part's frame; the same in the vehicle frame is (${offset.map(metres).join(', ')}). Every site of it in this vehicle then clears; other vehicles that place the part were not checked.`;
  }
  // A turning part's proposal carries no `reachable`, because its clock is no share of its lock either way.
  const best = reachable === undefined ? '' : ` (the best opens ${Math.round(reachable * 100)}%)`;
  if (status === 'shortened' && stop) {
    const others = 'other vehicles that place the part were not checked.';
    const to = `${stop.value}${stop.unit} of ${stop.total}${stop.unit}`;
    // Only a hinge is offered other pin lines before a shorter stop, so only its proposal says none of them cleared.
    if (stop.kind === 'turn') return `Shorten ${part}'s lock to ${to} each way; ${others}`;
    const tried = stop.kind === 'hinge' ? `No pin line within reach clears it${best}. ` : '';
    return `${tried}Lower ${part}'s stop to ${to}; ${others}`;
  }
  return `Nothing tried clears it${best}. Reshape the part or the body it meets, or judge the contact with a swingContact.`;
};

/** A proposal as the plain words the author reads before hand-merging it, with the entries it leaves to drop or judge again. */
export const describeProposal = (proposal: Proposal): string => {
  const entries = proposal.entries ?? [];
  const worn = entries.length > 0 ? ` Then drop or judge again: ${entries.join('; ')}.` : '';
  return describeFix(proposal) + worn;
};
