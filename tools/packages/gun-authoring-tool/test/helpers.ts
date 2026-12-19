import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseAssemblyOrThrow } from '@skelly/construct/assembly/parseAssembly.ts';
import type { Assembly, Resolved } from '@skelly/construct/assembly/schema.ts';
import { cross, fromColumns, normalize, scale, sub, type Vec3 } from '@skelly/construct/foundation/math.ts';
import { worldBox } from '@skelly/construct/shapes/geometry.ts';
import type { TriangleMesh } from '@skelly/construct/shapes/shapeTypes.ts';
import type { Motion } from '@skelly/motion/motion';
import { CARTRIDGES, DESIGNS, REPO_ROOT } from '../src/cli/content.ts';
import { calibreOf, type ExportFileResult, exportFileText } from '../src/cli/exportFile.ts';
import { parseCartridgeText, readCartridgeText } from '../src/cli/readCartridge.ts';
import { slideOf } from '../src/gun/actionMotion.ts';
import { loadGunDesign } from '../src/gun/designLoader.ts';
import type { PartItems } from '../src/gun/physical.ts';
import type { PlatformChoice } from '../src/gun/platforms.ts';
import type { GltfJson, readGlb } from './glbReader.ts';

const FIXTURES = join(import.meta.dirname, '..', 'fixtures');

/** A design file's text, as the export reads it. */
export const designText = (name: string): string => readFileSync(join(DESIGNS, `${name}.json`), 'utf8');
/** A cartridge data file's text, by its id. */
export const cartridgeText = (id: string): string => readFileSync(join(CARTRIDGES, `${id}.json`), 'utf8');

/**
 * `exportFileText` with the cartridge the file's calibre names, when there is data for it: a design that is wrong in
 * itself is refused for that before a missing or unreadable cartridge is.
 */
export const exportDesignText = (
  ...[text, asset, metadata = {}, voxel]: Parameters<typeof exportFileText>
): ExportFileResult => {
  const calibre = metadata.cartridge === undefined ? calibreOf(text) : undefined;
  const found = calibre === undefined ? undefined : readCartridgeText(calibre, REPO_ROOT);
  const parsed = found?.ok ? parseCartridgeText(found.text) : undefined;
  const result = exportFileText(
    text,
    asset,
    parsed?.ok && parsed.cartridge ? { ...metadata, cartridge: parsed.cartridge } : metadata,
    voxel,
  );
  return parsed?.ok === false && !result.ok && result.message.startsWith('calibre: no cartridge supplied')
    ? { ok: false, message: `calibre: ${parsed.message}` }
    : result;
};

export const expectWatertightMesh = (mesh: TriangleMesh, label = 'mesh'): number => {
  const weld = (index: number): string =>
    [0, 1, 2].map((axis) => (Math.round(mesh.positions[index * 3 + axis]! * 100_000) / 100_000).toFixed(5)).join(',');
  const directed = new Map<string, number>();
  const faces = new Set<string>();
  let signedVolume = 0;
  for (let offset = 0; offset < mesh.indices.length; offset += 3) {
    const points = [0, 1, 2].map((corner) => {
      const index = mesh.indices[offset + corner]! * 3;
      return [mesh.positions[index]!, mesh.positions[index + 1]!, mesh.positions[index + 2]!] as const;
    });
    const [a, b, c] = points as [
      readonly [number, number, number],
      readonly [number, number, number],
      readonly [number, number, number],
    ];
    const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const ac = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const area2 = Math.hypot(
      ab[1]! * ac[2]! - ab[2]! * ac[1]!,
      ab[2]! * ac[0]! - ab[0]! * ac[2]!,
      ab[0]! * ac[1]! - ab[1]! * ac[0]!,
    );
    if (!(area2 > 1e-10)) {
      throw new Error(`${label}: degenerate triangle at index ${offset / 3}`);
    }
    const keys = [0, 1, 2].map((corner) => weld(mesh.indices[offset + corner]!));
    const faceKey = [...keys].sort().join('|');
    if (faces.has(faceKey)) {
      throw new Error(`${label}: duplicate face ${faceKey}`);
    }
    faces.add(faceKey);
    for (let edge = 0; edge < 3; edge++) {
      const from = keys[edge]!;
      const to = keys[(edge + 1) % 3]!;
      const key = `${from}>${to}`;
      directed.set(key, (directed.get(key) ?? 0) + 1);
    }
    signedVolume +=
      (a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0])) /
      6;
  }
  if (mesh.triangleCount <= 0) {
    throw new Error(`${label}: empty mesh`);
  }
  for (const [edge, count] of directed) {
    const [from, to] = edge.split('>');
    if (count !== (directed.get(`${to}>${from}`) ?? 0)) {
      throw new Error(`${label}: unmatched directed edge ${edge}`);
    }
  }
  if (signedVolume <= 0) {
    throw new Error(`${label}: non-positive signed volume`);
  }
  return signedVolume;
};

/** How thick a sight line is drawn to test what stands in its way. */
export const LINE_HALF_THICKNESS = 0.05;

/** A thin box along the segment from `from` to `to`, turned onto the segment's direction. */
export const segmentBox = (from: Vec3, to: Vec3, halfThickness: number) => {
  const run = sub(to, from);
  const along = normalize(run);
  const side = normalize(cross(along, [0, 1, 0]));
  const up = cross(side, along);
  const centre: Vec3 = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2];
  return worldBox(
    { r: fromColumns(along, up, side), t: centre },
    { center: [0, 0, 0], half: [Math.hypot(...run) / 2, halfThickness, halfThickness] },
  );
};

export const loadFixtures = (): Assembly[] =>
  readdirSync(FIXTURES)
    .filter((f) => f.endsWith('.json'))
    .sort()
    .map((f) => parseAssemblyOrThrow(readFileSync(join(FIXTURES, f), 'utf8'), f));

export const loadFixture = (name: string): Assembly =>
  parseAssemblyOrThrow(readFileSync(join(FIXTURES, `${name}.json`), 'utf8'), `${name}.json`);

/** The archetype designs: the published reference gun of each template, as loaded assemblies. */
export const loadArchetypes = (): Assembly[] =>
  loadDesigns()
    .map(({ assembly }) => assembly)
    .filter(({ name }) => name.startsWith('archetype-'));

/** A deep-cloned fixture with an edit applied. */
export const variant = (name: string, edit: (a: MutableAssembly) => void): Assembly => {
  const a = structuredClone(loadFixture(name)) as MutableAssembly;
  edit(a);
  return a;
};

/** A design's loaded assembly with an edit applied. */
export const designVariant = (name: string, edit: (a: MutableAssembly) => void): Assembly => {
  const a = loadDesignAssembly(name);
  edit(a);
  return a;
};

/** Sets a param on every part that carries it: a design pins a value its parts share on each of them. */
export const setShared = (assembly: MutableAssembly, name: string, value: string): void => {
  for (const part of Object.values(assembly.parts)) {
    if (part.params && name in part.params) {
      part.params[name] = value;
    }
  }
};

type Mutable<T> = { -readonly [K in keyof T]: Mutable<T[K]> };
export type MutableAssembly = Mutable<Assembly>;

export interface CorpusEntry {
  label: string;
  assembly: Assembly;
  /** The catalogue items a design names; an export needs them where rows alone cannot tell two parts apart. */
  items: PartItems;
  /** Fixtures belong to no platform. */
  platform?: PlatformChoice;
}

/** A design file's loaded assembly, with its item references expanded into the parts they name. */
export const loadDesignAssembly = (name: string): MutableAssembly => {
  const result = loadGunDesign(readFileSync(join(DESIGNS, `${name}.json`), 'utf8'));
  if (!result.ok) {
    throw new Error(`${name}.json: ${result.error.code}: ${result.error.message}`);
  }
  return structuredClone(result.design.assembly) as MutableAssembly;
};

/** The platform a design file names, which certification needs to hold a rail-bound attachment to its rails. */
export const designPlatform = (name: string): PlatformChoice => {
  const result = loadGunDesign(designText(name));
  if (!result.ok || result.design.platform === undefined) {
    throw new Error(`${name}.json does not load with a platform`);
  }
  return result.design.platform;
};

/** Takes the rear iron off, as a player does to free the rail it sits on for an optic. */
export const removeRearSight = (assembly: MutableAssembly): void => {
  delete assembly.parts['rear-sight'];
  assembly.connections = assembly.connections.filter(({ to }) => to !== 'rear-sight.base');
};

/**
 * The published AR with an optic on its upper's rail in place of its rear iron, as a player swaps one for the other:
 * the default AR ships with irons, so a test that needs a scoped AR builds it.
 */
export const scopedArDesign = (type = 'lpvo-1-6x'): MutableAssembly => {
  const assembly = loadDesignAssembly('archetype-ar');
  removeRearSight(assembly);
  assembly.parts.sight = { family: 'sight', params: { type } };
  assembly.connections.push({ from: 'receiver.rail', to: 'sight.base', slot: 7 });
  return assembly;
};

/**
 * Fits a scope to an anti-materiel rifle's receiver rail in place of its rear iron: it ships with irons only, as a
 * player fits one.
 */
export const fitAntiMaterielScope = (assembly: MutableAssembly, type = 'high-mag-5-25x'): void => {
  removeRearSight(assembly);
  assembly.parts.sight = { family: 'sight', params: { type } };
  assembly.connections.push({ from: 'receiver.rail', to: 'sight.base', slot: 11 });
};

/** The published anti-materiel rifle with a scope on its receiver rail. */
export const scopedAntiMaterielDesign = (type?: string): MutableAssembly => {
  const assembly = loadDesignAssembly('archetype-anti-materiel');
  fitAntiMaterielScope(assembly, type);
  return assembly;
};

/** Every published design, as loaded assemblies. */
export const loadDesigns = (): CorpusEntry[] =>
  readdirSync(DESIGNS)
    .filter((f) => f.endsWith('.json') && !f.startsWith('look-'))
    .sort()
    .flatMap((f) => {
      const result = loadGunDesign(readFileSync(join(DESIGNS, f), 'utf8'));
      if (!result.ok) {
        throw new Error(`${f}: ${result.error.code}: ${result.error.message}`);
      }
      return result.declaredStatus === 'published' && result.design.status === 'published'
        ? [
            {
              label: `design ${f}`,
              assembly: result.design.assembly,
              items: result.design.items ?? {},
              ...(result.design.platform === undefined ? {} : { platform: result.design.platform }),
            },
          ]
        : [];
    });

/** The item references a trimmed copy of a design keeps: only those naming a part it still builds. */
export const itemsKept = (assembly: Assembly, items: PartItems): PartItems =>
  Object.fromEntries(Object.entries(items).filter(([id]) => id in assembly.parts));

/**
 * The regression corpus that property tests iterate instead of seeds: every published design plus every
 * fixture that `applies` to the property (default: none, as the fixtures left are the `broken-*` inputs,
 * which exist to break a rule).
 */
export const loadCorpus = (
  applies: (fixture: Assembly) => boolean = (a) => !a.name.startsWith('broken-'),
): CorpusEntry[] => [
  ...loadFixtures()
    .filter(applies)
    .map((assembly) => ({ label: `broken input ${assembly.name}`, assembly, items: {} })),
  ...loadDesigns(),
];

export type Triangle = readonly [readonly number[], readonly number[], readonly number[]];

/**
 * A node's quarter-turn rotation as a row-major matrix with whole entries, so turned vertices stay exact and a face
 * square to an axis still compares equal across its corners.
 */
const quarterTurnMatrix = (rotation: readonly number[] = [0, 0, 0, 1]): number[] => {
  const [x, y, z, w] = rotation as [number, number, number, number];
  const m = [
    1 - 2 * (y * y + z * z),
    2 * (x * y - z * w),
    2 * (x * z + y * w),
    2 * (x * y + z * w),
    1 - 2 * (x * x + z * z),
    2 * (y * z - x * w),
    2 * (x * z - y * w),
    2 * (y * z + x * w),
    1 - 2 * (x * x + y * y),
  ];
  const whole = m.map((entry) => Math.round(entry) + 0);
  if (m.some((entry, k) => Math.abs(entry - whole[k]!) > 1e-6)) {
    throw new Error(`node rotation ${rotation.join(', ')} is not a quarter turn`);
  }
  return whole;
};

/** The triangles a part's nodes draw, moved by their node transforms into file axes. */
export const partTriangles = (json: GltfJson, read: ReturnType<typeof readGlb>, partId: string): Triangle[] => {
  const triangles: Triangle[] = [];
  for (const node of json.nodes.filter(({ extras }) => extras?.part === partId)) {
    const shift = node.translation ?? [0, 0, 0];
    const turn = quarterTurnMatrix(node.rotation);
    for (const primitive of json.meshes[node.mesh!]!.primitives) {
      const positions = read.floats(primitive.attributes.POSITION);
      const accessor = json.accessors[primitive.indices]!;
      const view = json.bufferViews[accessor.bufferView]!;
      const indices = new Uint32Array(read.bin.slice(view.byteOffset, view.byteOffset + accessor.count * 4).buffer);
      for (let i = 0; i < indices.length; i += 3) {
        triangles.push(
          [0, 1, 2].map((k) =>
            [0, 1, 2].map(
              (axis) =>
                [0, 1, 2].reduce(
                  (sum, along) => sum + turn[axis * 3 + along]! * positions[indices[i + k]! * 3 + along]!,
                  0,
                ) + shift[axis]!,
            ),
          ) as unknown as Triangle,
        );
      }
    }
  }
  return triangles;
};

/** The motion a resolved part moves by. */
export const motionOf = (resolved: Resolved, id: string): Motion => {
  const motion = resolved.motions.get(id);
  if (!motion) {
    throw new Error(`${id} has no motion`);
  }
  return motion;
};

/** Where a resolved part's single slide ends up when it is fully drawn, from where it rests. */
export const strokeOf = (resolved: Resolved, id: string): Vec3 => {
  const { direction, travel } = slideOf(motionOf(resolved, id));
  return scale(direction, travel);
};
