// The SKS: its own receiver, action and furniture, traced from one side photo into ../sksProportions.ts. parts.ts,
// templates.ts and anchorData.ts each register this folder with one line, so the rest of the work stays here. It
// borrows the AKM's gas parts and front sight, drawn to its own dimensions through its barrel's section; the sporter
// and AK receivers are other guns' and are not bent toward it.

import type { Template } from '@skelly/construct/assembly/template.ts';
import type { GunPartFamily } from '../actionRoles.ts';
import { type AkFrontSightFit, type AkGasFit, gasStationsByLength } from '../akFits.ts';
import { SKS_PROPORTIONS as P } from '../sksProportions.ts';
import { sksBoltCarrier, sksReceiver } from './action.ts';
import { SKS_SECTION, sksBarrel, sksHandguard } from './barrel.ts';
import { sksLower } from './lower.ts';
import { sksRearSight } from './sights.ts';
import { sksStock } from './stock.ts';
import { SKS_TEMPLATE } from './template.ts';

export { SKS_ANCHORS } from './anchors.ts';

/** The borrowed AKM parts' fits on this barrel, for parts.ts to spread into their tables. */
export const SKS_AK_FITS: {
  readonly gas: Readonly<Record<string, AkGasFit>>;
  readonly frontSight: Readonly<Record<string, AkFrontSightFit>>;
} = {
  // The barrel is one length, so its gas port stands at the same station whatever length class asks.
  gas: {
    [SKS_SECTION]: {
      axisU: P.gas.axisU,
      flatRadiusU: P.gas.flatRadiusU,
      block: P.gas.block,
      cylinder: P.gas.cylinder,
      stationX: gasStationsByLength(() => P.gas.stationX),
    },
  },
  frontSight: {
    [SKS_SECTION]: {
      sightLineU: P.frontSight.sightLineU,
      postBaseU: P.frontSight.postBaseU,
      earBottomU: P.frontSight.earBottomU,
      earTopU: P.frontSight.earTopU,
    },
  },
};

export const SKS_FAMILIES: Readonly<Record<string, GunPartFamily>> = Object.fromEntries(
  [sksReceiver, sksBoltCarrier, sksBarrel, sksHandguard, sksLower, sksRearSight, sksStock].map((family) => [
    family.name,
    family,
  ]),
);

export const SKS_TEMPLATES: readonly Template[] = [SKS_TEMPLATE];
