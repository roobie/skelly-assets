// Wear regions of the humanoid-family body plans: the surfaces a worn garment can hide, which a plan lists only where a
// shell is declared to enclose them (docs/decisions/0012-hidden-body.md). The table is conservative on purpose: a region
// no shell encloses would open a hole when hidden, so the thigh, shin and ankle, which nothing encloses, stay out.

import type { Body } from '../core/body.ts';
import type { WearRegionDef } from '../core/generate.ts';
import type { Vec3 } from '../core/math.ts';
import { cellIndex, type Voxels, worldPosition } from '../core/voxelize.ts';

const SIDES = ['L', 'R'] as const;
type Side = (typeof SIDES)[number];

/** How far down the upper arm, as a fraction of its drop, the armpit lies: chest cells above it are the shoulder. */
const ARMPIT_DROP = 0.4;

/** How far along the foot, ankle to toe, the toes begin, which is where a toe shell's ball ends. */
const BALL = 0.7;

const boneNamed = (body: Body, id: string) => body.bones.find((bone) => bone.id === id);

/** Tags every occupied cell with the one-based index in `names` that `regionOf` names for it, or 0 when it names none.
 * `regionOf` gets the id of the bone owning the cell and the cell's centre. */
const classifyBy = (
  names: readonly string[],
  voxels: Voxels,
  bones: Body['bones'],
  regionOf: (bone: string, at: Vec3) => string | undefined,
): Uint8Array => {
  const out = new Uint8Array(voxels.owner.length);
  const [ni, nj, nk] = voxels.dims;
  for (let k = 0; k < nk; k++) {
    for (let j = 0; j < nj; j++) {
      for (let i = 0; i < ni; i++) {
        const idx = cellIndex(voxels.dims, i, j, k);
        const owner = voxels.owner[idx]!;
        if (owner !== 0) {
          const region = regionOf(bones[owner - 1]!.id, worldPosition(voxels, i, j, k));
          out[idx] = region === undefined ? 0 : names.indexOf(region) + 1;
        }
      }
    }
  }
  return out;
};

/** The trunk and shoulders of the chest, and the forearms: the upper body both plans share. Chest cells at or above the
 * armpit belong to the shoulder on their side of the body. */
const upperBodyRegion = (body: Body): ((bone: string, at: Vec3) => string | undefined) => {
  const arm = boneNamed(body, 'upperArm.L');
  const armpitY = arm === undefined ? -Infinity : arm.head[1] - ARMPIT_DROP * (arm.head[1] - arm.tail[1]);
  const leftIsNegative = (arm?.head[0] ?? -1) < 0;
  return (bone, at) => {
    if (bone === 'spine') {
      return 'trunk';
    }
    if (bone === 'chest') {
      return at[1] < armpitY ? 'trunk' : `shoulder.${at[0] < 0 === leftIsNegative ? 'L' : 'R'}`;
    }
    return bone.startsWith('forearm.') ? bone : undefined;
  };
};

const HUMANOID_NAMES = [
  'pelvis',
  'trunk',
  ...SIDES.map((side) => `shoulder.${side}`),
  ...SIDES.map((side) => `forearm.${side}`),
  ...SIDES.map((side) => `sole.${side}`),
  ...SIDES.map((side) => `toes.${side}`),
];

export const HUMANOID_WEAR_REGIONS: WearRegionDef = {
  names: HUMANOID_NAMES,
  classify: (body, voxels) => {
    const upper = upperBodyRegion(body);
    return classifyBy(HUMANOID_NAMES, voxels, body.bones, (bone, at) => {
      if (bone === 'pelvis') {
        return 'pelvis';
      }
      const side = SIDES.find((s) => bone === `foot.${s}`);
      const foot = side === undefined ? undefined : boneNamed(body, bone);
      if (side === undefined || foot === undefined) {
        return upper(bone, at);
      }
      if (at[1] > foot.head[1]) {
        return undefined;
      }
      const dx = foot.tail[0] - foot.head[0];
      const dz = foot.tail[2] - foot.head[2];
      const along = ((at[0] - foot.head[0]) * dx + (at[2] - foot.head[2]) * dz) / (dx * dx + dz * dz);
      return `${along < BALL ? 'sole' : 'toes'}.${side satisfies Side}`;
    });
  },
};

const LEAPER_NAMES = ['trunk', ...SIDES.map((side) => `shoulder.${side}`), ...SIDES.map((side) => `forearm.${side}`)];

/** The leaper has no clothes to take off, only an upper body a garment may cover. */
export const LEAPER_WEAR_REGIONS: WearRegionDef = {
  names: LEAPER_NAMES,
  classify: (body, voxels) => classifyBy(LEAPER_NAMES, voxels, body.bones, upperBodyRegion(body)),
};

const ACID_REGION_OF_BONE: Readonly<Record<string, string>> = {
  hips: 'pelvis',
  belly: 'trunk',
  chest: 'trunk',
  ...Object.fromEntries(
    SIDES.flatMap((side) => [
      [`shoulder.${side}`, `shoulder.${side}`],
      [`fore.${side}`, `forearm.${side}`],
    ]),
  ),
};

const ACID_NAMES = [
  'pelvis',
  'trunk',
  ...SIDES.map((side) => `shoulder.${side}`),
  ...SIDES.map((side) => `forearm.${side}`),
];

/** The acid zombie's torso and arms by bone. The spitter sac, the skull with its eyes, the maw and the drool strands
 * are bones of their own and lie in no region, so no garment hides them. */
export const ACID_WEAR_REGIONS: WearRegionDef = {
  names: ACID_NAMES,
  classify: (body, voxels) => classifyBy(ACID_NAMES, voxels, body.bones, (bone) => ACID_REGION_OF_BONE[bone]),
};
