import type { PortDef } from '@skelly/construct/assembly/schema.ts';
import { scale, type Vec3 } from '@skelly/construct/foundation/math.ts';
import { AK_HANGING_PORTS, AK_SITE_PORTS } from '../akFits.ts';
import { NEG_X, Y } from '../antiMateriel/common.ts';
import { SKS_PROPORTIONS as P } from '../sksProportions.ts';

/** A port's face: what a port on the other part must meet. */
type PortFace = Pick<PortDef, 'id' | 'mount' | 'gender' | 'normal'>;

/** A part another gun's family builds: it hangs by that family's own port, which the site here must meet. */
interface BorrowedPart {
  readonly family: keyof typeof AK_HANGING_PORTS;
  /** The params that pick this gun's variant of the family. */
  readonly params?: Readonly<Record<string, string>>;
}

/** A further port of a part that closes a loop onto a part already hung. */
interface Closure {
  readonly port: PortFace;
  readonly onto: string;
  readonly at: PortFace;
}

/**
 * A part's joint to the part it hangs from: that part's slot and the point both ports share. A part drawn here names
 * the joint's mount, or the borrowed site's own port it meets; a borrowed part's comes with its port.
 */
type SksJoint = {
  readonly on: 'receiver' | 'barrel' | 'gas-cylinder';
  readonly pos: Vec3;
  readonly closes?: readonly Closure[];
} & (
  | { readonly mount: string; readonly site?: never; readonly borrowed?: never }
  | { readonly site: PortFace; readonly mount?: never; readonly borrowed?: never }
  | { readonly borrowed: BorrowedPart; readonly mount?: never; readonly site?: never }
);

const G = P.gas;
const GAS_BLOCK = AK_SITE_PORTS['gas-block'];
const GAS_CYLINDER = AK_SITE_PORTS['gas-cylinder'];

/**
 * Where each SKS part meets the part it hangs from. Every part drawn here is drawn in the gun frame and both ports of
 * a joint stand at the same point facing each other, so each goes on where it was drawn; a borrowed part is drawn
 * about its own port, which places it at the joint.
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
    closes: [{ port: GAS_BLOCK.cylinder, onto: 'gas-cylinder', at: GAS_CYLINDER.front }],
  },
  // The cover rides on the gas cylinder, which offers its own handguard port at the band.
  handguard: { on: 'gas-cylinder', site: GAS_CYLINDER.handguard, pos: [G.cylinder.handguardX, G.axisU, 0] },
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

/** The face that meets this one: the other gender, facing back at it. */
const meeting = ({ mount, gender, normal }: PortFace): Omit<PortFace, 'id'> => ({
  mount,
  gender: flip(gender),
  normal: scale(normal, -1),
});

/**
 * The port a joint's part hangs by: a borrowed family's own, the face that meets a borrowed site's port, or a part
 * drawn here hanging back along the bore.
 */
const hangingPort = (joint: SksJoint): PortFace => {
  if (joint.borrowed) {
    return AK_HANGING_PORTS[joint.borrowed.family];
  }
  if (joint.site) {
    return { id: 'mount', ...meeting(joint.site) };
  }
  return { id: 'mount', mount: joint.mount, gender: 'male', normal: NEG_X };
};

/** The port of the joint's site that its part hangs from: a borrowed site's own, or one named after the slot. */
const sitePortId = (slot: SksSlot, joint: SksJoint): string => joint.site?.id ?? slot;

/** The ports a part drawn here offers the parts that hang from it, each named after the slot it takes. */
export const sitePorts = (on: OwnSite): PortDef[] =>
  joints
    .filter(([, joint]) => joint.on === on)
    .map(([slot, joint]) => ({
      id: slot,
      ...meeting(hangingPort(joint)),
      pos: joint.pos,
      up: Y,
      required: true,
    }));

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
    { from: `${joint.on}.${sitePortId(slot, joint)}`, to: `${slot}.${hangingPort(joint).id}` },
    ...(joint.closes ?? []).map(({ port, onto, at }) => ({ from: `${slot}.${port.id}`, to: `${onto}.${at.id}` })),
  ]);
