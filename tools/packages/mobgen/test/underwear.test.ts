import { describe, expect, it } from 'vitest';
import { generate, type Realized, realize } from '../src/core/generate.ts';
import { registerTemplate } from '../src/core/template.ts';
import { materialOf } from '../src/core/voxelize.ts';
import { acidTemplate } from '../src/mob/acidTemplate.ts';
import { fusedMassTemplate } from '../src/mob/fusedMassTemplate.ts';
import { generateValidLeaper } from '../src/mob/leaper/search.ts';
import { humanoid, TEMPLATES } from '../src/mob/templates.ts';

const leglessHumanoid = TEMPLATES.find((template) => template.name === 'legless-humanoid')!;

// Fixture seed, kept here because Deadvox authors the shipped pool.
const SEED = 3;
const BAKED = { ...humanoid, name: 'humanoid-baked-clothes-fixture', bakedClothes: true };
registerTemplate(BAKED);

/** The materials the body's cells are drawn in, by the bone that owns each. */
const materialsByBone = (realized: Realized): Map<string, Set<string>> => {
  const { voxels, body } = realized;
  const out = new Map<string, Set<string>>();
  voxels.owner.forEach((owner, index) => {
    if (owner === 0) {
      return;
    }
    const bone = body.bones[owner - 1]!.id;
    const names = out.get(bone) ?? new Set<string>();
    names.add(materialOf(voxels, voxels.color[index]!));
    out.set(bone, names);
  });
  return out;
};

const regionsOf = (realized: Realized, bone: string): Set<string> => {
  const index = realized.body.bones.findIndex((candidate) => candidate.id === bone);
  const mesh = realized.meshes.get(index);
  const { names } = realized.wearRegions!;
  return new Set([...(mesh?.region ?? [])].map((region) => (region === 0 ? 'none' : names[region - 1]!)));
};

describe('underwear in place of baked clothes', () => {
  it('draws the pelvis as underwear and no shirt, trousers or shoes on a body that bakes none', () => {
    const used = materialsByBone(realize(generate(humanoid, SEED)));
    expect(used.get('pelvis')).toContain('underwear');
    const all = new Set([...used.values()].flatMap((names) => [...names]));
    for (const clothing of ['shirt', 'pants', 'shoe']) {
      expect(all).not.toContain(clothing);
    }
    for (const [bone, names] of used) {
      if (bone !== 'pelvis') {
        expect(names, bone).not.toContain('underwear');
      }
    }
  });

  it('keeps the shirt, trousers and shoes, and no underwear, on a template that bakes its clothes', () => {
    const used = materialsByBone(realize(generate(BAKED, SEED)));
    const all = new Set([...used.values()].flatMap((names) => [...names]));
    expect(all).not.toContain('underwear');
    for (const clothing of ['shirt', 'pants', 'shoe']) {
      expect(all).toContain(clothing);
    }
  });
});

describe('wear regions', () => {
  it('lists only regions the body has cells of, and tags every vertex with one of them or none', () => {
    const realized = realize(generate(humanoid, SEED));
    const { names } = realized.wearRegions!;
    expect(new Set(names).size).toBe(names.length);
    for (const mesh of realized.meshes.values()) {
      expect(mesh.region).toBeDefined();
      expect(Math.max(...mesh.region!)).toBeLessThanOrEqual(names.length);
    }
    const tagged = new Set([...realized.meshes.values()].flatMap((mesh) => [...mesh.region!]));
    for (let index = 1; index <= names.length; index++) {
      expect(tagged, names[index - 1]).toContain(index);
    }
  });

  it('closes the faces between the regions of one bone, so hiding either leaves no hole', () => {
    const realized = realize(generate(humanoid, SEED));
    const chest = realized.body.bones.findIndex((bone) => bone.id === 'chest');
    const mesh = realized.meshes.get(chest)!;
    const names = realized.wearRegions!.names;
    const inside = new Set<string>();
    mesh.neighbourBone.forEach((neighbour, vertex) => {
      if (neighbour !== chest) {
        return;
      }
      const name = names[mesh.region![vertex]! - 1] ?? 'none';
      inside.add(name);
      // The trunk lies under the shoulders, so its inside faces look up, and a shoulder's look down or across the
      // midline; a face tagged with its neighbour's region would break this and vanish with the wrong region.
      const normal = [mesh.normals[vertex * 3]!, mesh.normals[vertex * 3 + 1]!];
      if (name === 'trunk') {
        expect(normal[1]).toBe(1);
      } else {
        expect(normal[1] === -1 || Math.abs(normal[0]!) === 1).toBe(true);
      }
    });
    expect(inside).toContain('trunk');
    expect([...inside].some((name) => name.startsWith('shoulder.'))).toBe(true);
  });

  it('has no inside faces on a bone that is one region', () => {
    const realized = realize(generate(humanoid, SEED));
    for (const id of ['pelvis', 'forearm.L']) {
      const index = realized.body.bones.findIndex((bone) => bone.id === id);
      expect(regionsOf(realized, id).size, id).toBe(1);
      expect([...realized.meshes.get(index)!.neighbourBone], id).not.toContain(index);
    }
  });

  it('names no sole or toes on a body that lost its feet', () => {
    const { names } = realize(generate(leglessHumanoid, SEED)).wearRegions!;
    expect(names).toContain('pelvis');
    expect(names.some((name) => name.startsWith('sole.') || name.startsWith('toes.'))).toBe(false);
  });

  it('gives the leaper an upper body only', () => {
    const { names } = generateValidLeaper(0)!.full.realized.wearRegions!;
    expect(names).toContain('trunk');
    expect(names).not.toContain('pelvis');
    expect(names.some((name) => name.startsWith('sole.') || name.startsWith('toes.'))).toBe(false);
  });

  it('gives the acid zombie its torso and arms, leaving the sac, skull, maw and drool in none', () => {
    const realized = realize(generate(acidTemplate, 1));
    const { names, cells } = realized.wearRegions!;
    expect(names).toContain('trunk');
    realized.voxels.owner.forEach((owner, index) => {
      const bone = realized.body.bones[owner - 1]?.id ?? '';
      if (/^(sac|skull|maw)|drool/.test(bone) || bone.startsWith('hand') || bone.startsWith('thigh')) {
        expect(cells[index], bone).toBe(0);
      }
    });
  });

  it('gives a fused mass none, whose members each wear their own underwear', () => {
    const realized = realize(generate(fusedMassTemplate, 1));
    expect(realized.wearRegions).toBeUndefined();
    const used = materialsByBone(realized);
    const pelvises = [...used].filter(([bone]) => bone.endsWith('.pelvis'));
    expect(pelvises.length).toBeGreaterThan(0);
    for (const [, names] of pelvises) {
      expect(names).toContain('underwear');
    }
  });
});
