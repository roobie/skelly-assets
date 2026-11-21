import type { PortDef } from '@skelly/construct/assembly/schema.ts';
import { scale, type Vec3 } from '@skelly/construct/foundation/math.ts';
import { NEG_X, X, Y } from '../antiMateriel/common.ts';
import { SKS_PROPORTIONS as P } from '../sksProportions.ts';

/** A part another gun's family builds: it hangs by a port of its own, which the site here must face. */
interface BorrowedPart {
  readonly family: string;
  readonly port: string;
  readonly gender: PortDef['gender'];
  readonly normal: Vec3;
  /** The params that pick this gun's variant of the family. */
  readonly params?: Readonly<Record<string, string>>;
}

/** A part's joint to the part it hangs from: that part's slot, the joint's mount and the point both ports share. */
interface SksJoint {
  readonly on: 'receiver' | 'barrel' | 'gas-cylinder';
  readonly mount: string;
  readonly pos: Vec3;
  readonly borrowed?: BorrowedPart;
}

const G = P.gas;

/**
 * Where each SKS part meets the part it hangs from. Every part is drawn in the gun frame and both ports of a joint
 * stand at the same point facing each other, so each part goes on where it was drawn. A borrowed part is drawn in its
 * own frame, which its port places at the joint.
 */
export const SKS_JOINTS = {
  barrel: { on: 'receiver', mount: 'barrel', pos: [P.barrel.breechX, 0, 0] },
  'bolt-carrier': { on: 'receiver', mount: 'bolt-carrier', pos: [P.carrier.x[1], 0, 0] },
  lower: { on: 'receiver', mount: 'lower', pos: [P.receiver.triggerGroupX, P.receiver.y[0], 0] },
  stock: { on: 'receiver', mount: 'stock', pos: [P.receiver.x[0], 0, 0] },
  'rear-sight': { on: 'receiver', mount: 'sight-block', pos: [P.receiver.rearSightX, P.receiver.y[1], 0] },
  'gas-cylinder': {
    on: 'receiver',
    mount: 'gas-cylinder',
    pos: [G.cylinder.rearX, G.axisU, 0],
    borrowed: { family: 'gas-cylinder', port: 'rear', gender: 'male', normal: NEG_X },
  },
  'gas-block': {
    on: 'barrel',
    mount: 'gas-block',
    pos: [G.stationX, 0, 0],
    borrowed: { family: 'gas-block', port: 'barrel', gender: 'female', normal: NEG_X },
  },
  // The cover rides on the gas cylinder, which offers its own handguard port at the band.
  handguard: { on: 'gas-cylinder', mount: 'gas-cylinder', pos: [G.cylinder.handguardX, G.axisU, 0] },
  'front-sight': {
    on: 'barrel',
    mount: 'sight-block',
    pos: [P.frontSight.x, 0, 0],
    borrowed: { family: 'front-sight', port: 'base', gender: 'male', normal: X, params: { style: 'ak' } },
  },
} as const satisfies Readonly<Record<string, SksJoint>>;

export type SksSlot = keyof typeof SKS_JOINTS;

const joints = Object.entries(SKS_JOINTS) as [SksSlot, SksJoint][];

const flip = (gender: PortDef['gender']): PortDef['gender'] => (gender === 'male' ? 'female' : 'male');

/** The ports a part offers the parts that hang from it, each named after the slot it takes. */
export const sitePorts = (on: SksJoint['on']): PortDef[] =>
  joints
    .filter(([, joint]) => joint.on === on)
    .map(([slot, { mount, pos, borrowed }]) => ({
      id: slot,
      mount,
      gender: borrowed ? flip(borrowed.gender) : 'female',
      pos,
      normal: borrowed ? scale(borrowed.normal, -1) : X,
      up: Y,
      required: true,
    }));

/** The port a part drawn here hangs by. */
export const mountPort = (slot: SksSlot): PortDef => {
  const { mount, pos } = SKS_JOINTS[slot];
  return { id: 'mount', mount, gender: 'male', pos, normal: NEG_X, up: Y, required: true };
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

/** The template's connections: every joint, from its site to the part's port, and the gas block closing the cylinder. */
export const jointConnections = (): { readonly from: string; readonly to: string }[] => [
  ...joints.map(([slot, { on, borrowed }]) => ({ from: `${on}.${slot}`, to: `${slot}.${borrowed?.port ?? 'mount'}` })),
  { from: 'gas-block.gas-cylinder', to: 'gas-cylinder.front' },
];
