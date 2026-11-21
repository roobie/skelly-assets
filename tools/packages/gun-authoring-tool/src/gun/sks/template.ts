import type { Template } from '@skelly/construct/assembly/template.ts';
import { jointConnections, SKS_JOINTS, type SksSlot, slotFamily } from './joints.ts';

/** The SKS: every part hangs where it was drawn, from the receiver, the barrel or the gas cylinder. */
export const SKS_TEMPLATE: Template = {
  name: 'sks-carbine',
  description:
    'Simonov SKS-45 carbine: one-piece wooden stock, fixed ten-round magazine, gas cylinder under a wooden handguard, tangent rear sight, hooded front sight.',
  variant: '7.62x39',
  root: 'receiver',
  slots: [
    { id: 'receiver', family: 'sks-receiver' },
    ...(Object.keys(SKS_JOINTS) as SksSlot[]).map((slot) => ({ id: slot, family: slotFamily(slot) })),
  ],
  connections: jointConnections(),
};
