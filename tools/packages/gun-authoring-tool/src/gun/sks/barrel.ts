import type { PartDef } from '@skelly/construct/assembly/schema.ts';
import type { Solid } from '@skelly/construct/shapes/solid.ts';
import type { GunPartFamily } from '../actionRoles.ts';
import { choice, X, Y } from '../antiMateriel/common.ts';
import { muzzleBlastKeepOut } from '../muzzleBlast.ts';
import { octagonalPrism, octagonalSectionChamfered } from '../octagon.ts';
import { type SectionPocket, subtractAxialPockets } from '../receiverSection.ts';
import { SKS_PROPORTIONS as P } from '../sksProportions.ts';
import { mountPort, sitePorts } from './joints.ts';
import { block } from './shapes.ts';

/**
 * The exposed barrel from the breech to the muzzle, with the front sight's base. Its bore and section tell the
 * borrowed AKM gas block how to fit it.
 */
export const sksBarrel: GunPartFamily = {
  name: 'sks-barrel',
  params: { bore: choice('S'), section: choice('sks') },
  build(): PartDef {
    const { breechX, muzzleX, radiusU, sightBase } = P.barrel;
    return {
      family: 'barrel',
      solids: [octagonalPrism('barrel', radiusU, [breechX, muzzleX]), block('front-sight-base', sightBase)],
      ports: [
        mountPort('barrel'),
        ...sitePorts('barrel'),
        {
          id: 'muzzle',
          mount: 'plain-muzzle',
          standard: 'rifled',
          size: 'standard',
          gender: 'female',
          pos: [muzzleX, 0, 0],
          normal: X,
          up: Y,
        },
      ],
      keepOuts: [muzzleBlastKeepOut(muzzleX)],
      axes: [{ kind: 'bore', origin: [0, 0, 0], dir: X }],
    };
  },
};

type Span = readonly [number, number];

const chamferedSection = (
  id: string,
  { x, y, halfWidthU, chamferU }: { x: Span; y: Span; halfWidthU: number; chamferU: number },
): Solid => ({
  id,
  kind: 'extruded-polygon',
  axis: 'x',
  profile: octagonalSectionChamfered(y, [-halfWidthU, halfWidthU], chamferU),
  z: x,
});

/** The wooden cover over the gas cylinder and the band that holds its front, both grooved underneath to take it. */
export const sksHandguard: GunPartFamily = {
  name: 'sks-handguard',
  params: {},
  build(): PartDef {
    const { cover, band } = P.handguard;
    const { axisU, flatRadiusU } = P.gas;
    const groove: SectionPocket = {
      x: [cover.x[0], band.x[1]],
      y: [cover.y[0], axisU + flatRadiusU],
      z: [-flatRadiusU, flatRadiusU],
    };
    return {
      family: 'handguard',
      solids: [
        ...subtractAxialPockets({ ...chamferedSection('cover', cover), slot: 'furniture' }, [groove]),
        ...subtractAxialPockets({ ...chamferedSection('band', band), slot: 'metal' }, [groove]),
      ],
      ports: [mountPort('handguard')],
      keepOuts: [],
      axes: [],
    };
  },
};
