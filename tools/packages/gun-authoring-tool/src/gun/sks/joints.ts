import type { PortDef } from '@skelly/construct/assembly/schema.ts';
import { scale, type Vec3 } from '@skelly/construct/foundation/math.ts';
import { AK_HANGING_PORTS } from '../akFits.ts';
import { NEG_X, Y } from '../antiMateriel/common.ts';
import { SKS_PROPORTIONS as P } from '../sksProportions.ts';

/** A part another gun's family builds: it hangs by that family's own port, which the site here must meet. */
interface BorrowedPart {
  readonly family: keyof typeof AK_HANGING_PORTS;
  /** The params that pick this gun's variant of the family. */
  readonly params?: Readonly<Record<string, string>>;
}

/**
 * A part's joint to the part it hangs from: that part's slot and the point both ports share. A part drawn here names
 * the joint's mount; a borrowed part's comes with its port.
 */
type SksJoint = {
  readonly on: 'receiver' | 'barrel' | 'gas-cylinder';
  readonly pos: Vec3;
  /** Further ports of this part that close a loop onto a part already hung, as `port` to `slot.port`. */
  readonly closes?: Readonly<Record<string, string>>;
} & (
  | { readonly mount: string; readonly borrowed?: never }
  | { readonly mount?: never; readonly borrowed: BorrowedPart }
);

const G = P.gas;

/**
 * Where each SKS part meets the part it hangs from. Every part is drawn in the gun frame and both ports of a joint
 * stand at the same point facing each other, so each part goes on where it was drawn.
 */
export const SKS_JOINTS = {
  barrel: { on: 'receiver', mount: 'barrel', pos: [P.barrel.breechX, 0, 0] },
  'bolt-carrier': { on: 'receiver', mount: 'bolt-carrier', pos: [P.carrier.x[1], 0, 0] },
  lower: { on: 'receiver', mount: 'lower', pos: [P.receiver.triggerGroupX, P.receiver.y[0], 0] },
  stock: { on: 'receiver', mount: 'stock', pos: [P.receiver.x[0], 0, 0] },
  'rear-sight': { on: 'receiver', mount: 'sight-block', pos: [P.receiver.rearSightX, P.receiver.y[1], 0] },
  'gas-cylinder': { on: 'receiver', pos: [G.cylinder.rearX, G.axisU, 0], borrowed: { family: 'gas-cylinder' } },
  'gas-block': {
    on: 'barrel',
    pos: [G.stationX, 0, 0],
    borrowed: { family: 'gas-block' },
    closes: { 'gas-cylinder': 'gas-cylinder.front' },
  },
  // The cover rides on the gas cylinder, which offers its own handguard port at the band.
  handguard: { on: 'gas-cylinder', mount: 'gas-cylinder', pos: [G.cylinder.handguardX, G.axisU, 0] },
  'front-sight': {
    on: 'barrel',
    pos: [P.frontSight.x, 0, 0],
    borrowed: { family: 'front-sight', params: { style: 'ak' } },
  },
} as const satisfies Readonly<Record<string, SksJoint>>;

export type SksSlot = keyof typeof SKS_JOINTS;

/** The slots whose part is drawn here, not borrowed. */
type OwnSlot = {
  [Slot in SksSlot]: (typeof SKS_JOINTS)[Slot] extends { borrowed: BorrowedPart } ? never : Slot;
}[SksSlot];

/** The parts drawn here that others hang from: the root and the own slots among the joints' sites. */
type OwnSite = Extract<SksJoint['on'], 'receiver' | OwnSlot>;

const joints = Object.entries(SKS_JOINTS) as [SksSlot, SksJoint][];

const flip = (gender: PortDef['gender']): PortDef['gender'] => (gender === 'male' ? 'female' : 'male');

/** The port a joint's part hangs by: a borrowed family's own, or a part drawn here hanging back along the bore. */
const hangingPort = (joint: SksJoint): Pick<PortDef, 'id' | 'mount' | 'gender' | 'normal'> =>
  joint.borrowed
    ? AK_HANGING_PORTS[joint.borrowed.family]
    : { id: 'mount', mount: joint.mount, gender: 'male', normal: NEG_X };

/** The ports a part drawn here offers the parts that hang from it, each named after the slot it takes. */
export const sitePorts = (on: OwnSite): PortDef[] =>
  joints
    .filter(([, joint]) => joint.on === on)
    .map(([slot, joint]) => {
      const { mount, gender, normal } = hangingPort(joint);
      return {
        id: slot,
        mount,
        gender: flip(gender),
        pos: joint.pos,
        normal: scale(normal, -1),
        up: Y,
        required: true,
      };
    });

/** The port a part drawn here hangs by. */
export const mountPort = (slot: OwnSlot): PortDef => {
  const joint: SksJoint = SKS_JOINTS[slot];
  return { ...hangingPort(joint), pos: joint.pos, up: Y, required: true };
};

/** The template's slots for every joint: a part drawn here, or a borrowed family with its params. */
export const jointSlots = (): {
  readonly id: string;
  readonly family: string;
  readonly params?: Record<string, string>;
}[] =>
  joints.map(([slot, { borrowed }]) => ({
    id: slot,
    family: borrowed?.family ?? `sks-${slot}`,
    ...(borrowed?.params ? { params: { ...borrowed.params } } : {}),
  }));

/** The template's connections: every joint, from its site to the part's port, and every loop a part closes. */
export const jointConnections = (): { readonly from: string; readonly to: string }[] =>
  joints.flatMap(([slot, joint]) => [
    { from: `${joint.on}.${slot}`, to: `${slot}.${hangingPort(joint).id}` },
    ...Object.entries(joint.closes ?? {}).map(([port, to]) => ({ from: `${slot}.${port}`, to })),
  ]);
