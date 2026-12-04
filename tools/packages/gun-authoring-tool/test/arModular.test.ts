import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { resolve } from '@skelly/construct/assembly/resolve.ts';
import { validate } from '@skelly/construct/assembly/validate.ts';
import { applyPoint, type Vec3 } from '@skelly/construct/foundation/math.ts';
import { distanceWorld, localSolidBounds, penetrationWorld, worldSolid } from '@skelly/construct/shapes/geometry.ts';
import type { Solid } from '@skelly/construct/shapes/solid.ts';
import type { Motion } from '@skelly/motion/motion';
import { recipeVoxel } from '@skelly/thing-export/recipe.ts';
import { describe, expect, it } from 'vitest';
import catalogue from '../../../../models/guns/tables/catalogue.json' with { type: 'json' };
import { arActionLayout } from '../src/gun/arModular/action.ts';
import { AR15_FRAME, checkFrameTable, checkRailSeats, FRAME_PICKS, pick, u } from '../src/gun/arModular/frame.ts';
import { AR_MODULAR_FAMILIES } from '../src/gun/arModular/index.ts';
import { arUpper } from '../src/gun/arModular/upper.ts';
import {
  type AttachmentCompatibilityPair,
  attachmentCompatibility,
  attachmentCompatibilityPairs,
} from '../src/gun/attachmentCompatibility.ts';
import { exportAttachmentGlb } from '../src/gun/attachmentExport.ts';
import { ATTACHMENT_IDS, attachmentMountSlot, attachmentSlots } from '../src/gun/attachments.ts';
import { loadGunDesign } from '../src/gun/designLoader.ts';
import { gunDomain } from '../src/gun/domain.ts';
import { exportGunGlb } from '../src/gun/exportGlb.ts';
import gunVoxel from '../src/gun/gunVoxel.json' with { type: 'json' };
import { getOptic } from '../src/gun/optics.ts';
import { isTriggerBlade } from '../src/gun/roundedTriggerGuard.ts';
import { readGlb } from './glbReader.ts';
import {
  designText,
  itemsKept,
  LINE_HALF_THICKNESS,
  loadDesignAssembly,
  loadDesigns,
  loadFixtures,
  segmentBox,
  variant,
} from './helpers.ts';

const FOLDER = join(import.meta.dirname, '../src/gun/arModular');
const AR15 = AR15_FRAME.table;

describe('modular AR', () => {
  it('imports nothing from the first AR', () => {
    // Any specifier naming the module, at any depth, whether imported, re-exported or loaded on demand.
    const firstAr = /(?:from\s*|import\s*\(\s*)['"](?:[^'"]*\/)?(?:arLayout|arFrames|templates)(?:\.ts)?['"]/;
    const offenders = readdirSync(FOLDER, { recursive: true, encoding: 'utf8' })
      .filter((file) => file.endsWith('.ts'))
      .filter((file) => firstAr.test(readFileSync(join(FOLDER, file), 'utf8')));
    expect(offenders).toEqual([]);
    for (const specifier of [
      "import { a } from '../arLayout.ts'",
      "import { a } from '../../gun/arFrames'",
      "export * from '../templates.ts'",
      "await import('../arLayout.ts')",
    ]) {
      expect(firstAr.test(specifier), specifier).toBe(true);
    }
  });

  it('refuses a frame table with an unsourced measurement', () => {
    const kinds = { rifle: { mm: 1, source: 'sourced: x' } };
    const rifle = { choice: 'rifle', of: 'kinds' };
    // Every table below holds the picks its pins place, so each case tests only what it adds.
    const check =
      (extra: object, picks: object = { b: rifle }) =>
      () =>
        checkFrameTable('t', { kinds, picks, ...extra }, { 'picks.*': 'kinds' });
    expect(check({ a: { mm: 1, source: 'sourced: x' } })).not.toThrow();
    expect(check({ a: { mm: 1 } })).toThrow(/t\.a/);
    expect(check({ a: { mm: 1, source: 'a guess' } })).toThrow(/^t\.a: /);
    // A leaf its schema refuses is reported at its place, which valibot's own message does not name.
    expect(check({ a: { choice: 'rifle', of: 'kinds', mm: 1, source: 'sourced: x' } })).toThrow(/^t\.a: /);
    expect(check({ a: 1 })).toThrow(/t\.a/);
    expect(check({ a: 'rifle' })).toThrow(/t\.a/);
    // A pick names the group its place pins, which must hold it.
    expect(check({}, { b: { choice: 'rilfe', of: 'kinds' } })).toThrow(/t\.picks\.b/);
    expect(check({}, { b: { choice: 'rifle', of: 'sorts' } })).toThrow(/t\.picks\.b/);
    expect(check({ sorts: kinds }, { b: { choice: 'rifle', of: 'sorts' } })).toThrow(/not the kinds/);
    expect(check({ b: rifle })).toThrow(/t\.b: no pick belongs here/);
    expect(check({}, { b: { choice: 'rifle' } })).toThrow(/^t\.picks\.b: /);
    // A place the pins name holds a pick, and a pin names some place.
    expect(check({}, { b: rifle, c: { mm: 1, source: 'sourced: x' } })).toThrow(
      /t\.picks\.c: expected a pick from kinds/,
    );
    expect(check({}, {})).toThrow(/t\.picks\.\*: no place holds/);
    expect(() => checkFrameTable('t', { kinds, a: { b: kinds.rifle } }, { 'a.b': 'kinds' })).toThrow(
      /t\.a\.b: expected/,
    );
    expect(() => checkFrameTable('t', { kinds, a: {} }, { 'a.b': 'kinds' })).toThrow(/t\.a\.b: expected/);
    // A standard must be one its mount lists.
    expect(check({ a: { standard: 'ar15-magazine', mount: 'magazine' } })).not.toThrow();
    expect(check({ a: { standard: 'ar15-magzine', mount: 'magazine' } })).toThrow(/t\.a/);
    expect(check({ a: { standard: 'ar15-magazine', mount: 'stock' } })).toThrow(/t\.a/);
  });

  it('refuses a table whose rails would not stand on what carries them', () => {
    const withUpperTop = (mm: number) => ({ ...AR15, upper: { ...AR15.upper, topY: { ...AR15.upper.topY, mm } } });
    expect(() => checkRailSeats('ar15', AR15)).not.toThrow();
    expect(() => checkRailSeats('ar15', withUpperTop(AR15.upper.topY.mm + 1))).toThrow(/ar15\.upper\.topY/);
    const railTopY = { ...AR15.handguard.railTopY, mm: AR15.handguard.outerTopY.mm };
    expect(() => checkRailSeats('ar15', { ...AR15, handguard: { ...AR15.handguard, railTopY } })).toThrow(
      /ar15\.handguard\.outerTopY/,
    );
  });

  it("keeps the receiver's roof over the charging handle's channel at least upper.roof thick", () => {
    const channelTopY = arActionLayout(AR15_FRAME).channel.y[1];
    expect(u(AR15.upper.topY) - channelTopY).toBeGreaterThanOrEqual(u(AR15.upper.roof) - 1e-9);
    const thinnedMm = AR15.upper.topY.mm - AR15.upper.roof.mm / 2;
    const thinned = { ...AR15, upper: { ...AR15.upper, topY: { ...AR15.upper.topY, mm: thinnedMm } } };
    expect(() => arActionLayout({ ...AR15_FRAME, table: thinned })).toThrow(/ar15\.upper\.topY: the receiver's roof/);
  });

  it('refuses an ejection port whose front is off the bolt face', () => {
    const port = AR15.upper.ejectionPort;
    const shifted = { ...port, frontX: { ...port.frontX, mm: port.frontX.mm - 1 } };
    const table = { ...AR15, upper: { ...AR15.upper, ejectionPort: shifted } };
    expect(() => arUpper({ ...AR15_FRAME, table }).build({ top: 'flat-top' })).toThrow(
      /ar15\.upper\.ejectionPort: the port's front is off the bolt face/,
    );
  });

  it('refuses the AR-15 table with a pick it pins left out or turned into a measurement', () => {
    const withBuffer = { ...AR15, stock: { ...AR15.stock, buffer: AR15.receiverExtension.buffers.carbine!.radius } };
    expect(() => checkFrameTable('ar15', withBuffer, FRAME_PICKS)).toThrow(/ar15\.stock\.buffer: expected a pick/);
    const { gas: _, ...gasless } = AR15.barrel.lengths['16-mid']!;
    const withoutGas = {
      ...AR15,
      barrel: { ...AR15.barrel, lengths: { ...AR15.barrel.lengths, '16-mid': gasless } },
    };
    expect(() => checkFrameTable('ar15', withoutGas, FRAME_PICKS)).toThrow(/16-mid\.gas: expected a pick/);
  });

  it('reads a pick from the group the pick names', () => {
    const buffer = { choice: 'carbine', of: 'receiverExtension.buffers' } as const;
    expect(pick(AR15_FRAME, buffer)).toBe(AR15.receiverExtension.buffers.carbine);
    expect(pick(AR15_FRAME, AR15.barrel.journal)).toBe(AR15.gasBlock.journals[AR15.barrel.journal.choice]);
  });

  it('gives every item the sourced mass of its frame table', () => {
    const items = catalogue.parts.filter((entry) => entry.id.startsWith('ar15_'));
    expect(items.map(({ id }) => id).sort()).toEqual(Object.keys(AR15.masses).sort());
    for (const { id, massKg } of items) {
      const mass = AR15.masses[id];
      expect(massKg, id).toBe(mass?.kg);
      expect(mass?.source, id).toMatch(/^(sourced|derived): /);
    }
  });

  it('carries its thin features only at the detail grain', () => {
    const coarse: typeof gunDomain = {
      ...gunDomain,
      families: Object.fromEntries(
        Object.entries(gunDomain.families).map(([name, family]) => [
          name,
          Object.hasOwn(AR_MODULAR_FAMILIES, name)
            ? { ...family, build: (params) => ({ ...family.build(params), tags: [] }) }
            : family,
        ]),
      ),
    };
    expect(validate(loadDesignAssembly('ar15-carbine-free-float'), gunDomain).issues).toEqual([]);
    const issues = validate(loadDesignAssembly('ar15-carbine-free-float'), coarse).issues;
    expect(new Set(issues.filter(({ rule }) => rule === 'min-feature').flatMap(({ parts }) => parts))).toEqual(
      new Set(['upper', 'handguard', 'lower', 'gas-block', 'stock', 'bolt-carrier', 'charging-handle']),
    );
    // Every stock style has sleeve walls under the coarse grain, the A2's as the collapsible's.
    const a2 = validate(loadDesignAssembly('ar15-rifle-a2'), coarse).issues;
    expect(a2.filter(({ rule }) => rule === 'min-feature').flatMap(({ parts }) => parts)).toContain('stock');
  });

  it('seats the STANAG magazine in its well without touching the walls', () => {
    const resolved = resolve(loadDesignAssembly('ar15-carbine-free-float'), gunDomain);
    expect(resolved.issues).toEqual([]);
    const solidsOf = (part: string) =>
      resolved.defs.get(part)!.solids.map((solid) => worldSolid(resolved.placed.get(part)!, solid));
    const walls = resolved.defs
      .get('lower')!
      .solids.filter(({ id }) => id.startsWith('well-'))
      .map((solid) => worldSolid(resolved.placed.get('lower')!, solid));
    const gap = Math.min(...solidsOf('magazine').flatMap((mag) => walls.map((wall) => distanceWorld(mag, wall))));
    expect(gap).toBeGreaterThan(0);
    expect(gap).toBeLessThanOrEqual(u(AR15.lower.well.clearance) + 1e-6);
  });

  it('closes the buffer tower against the upper receiver, with no gap at the rear of the receiver', () => {
    const resolved = resolve(loadDesignAssembly('ar15-carbine-free-float'), gunDomain);
    const boundsOf = (part: string, solid: string) => {
      const def = resolved.defs.get(part)!;
      const placed = resolved.placed.get(part)!;
      return localSolidBounds(def.solids.find(({ id }) => id === solid)!).map((corner) => applyPoint(placed, corner));
    };
    const towerFront = boundsOf('lower', 'tower')[1]!;
    const upperRear = boundsOf('upper', 'receiver-floor')[0]!;
    expect(towerFront[0]).toBeCloseTo(upperRear[0], 9);
  });

  it.each(['flat-top', 'carry-handle'])(
    "keeps every solid of the %s upper receiver ahead of its rear face, clear of the lower's buffer tower",
    (top) => {
      const upper = arUpper(AR15_FRAME).build({ top });
      const behind = upper.solids.filter((solid) => localSolidBounds(solid)[0][0] < u(AR15.upper.rearX) - 1e-9);
      expect(behind.map(({ id }) => id)).toEqual([]);
    },
  );

  it('draws the trigger blade smooth inside the voxelized lower, not as its voxels', () => {
    const { assembly, items } = loadDesigns().find(({ label }) => label === 'design ar15-carbine-free-float.json')!;
    const result = exportGunGlb(
      assembly,
      { id: 'ar_trigger_test', file: 'assets/models/ar_trigger_test.glb' },
      { appearanceProfile: 'ar' },
      { ...recipeVoxel({ voxel: gunVoxel }), items: itemsKept(assembly, items) },
    );
    if (!result.ok) {
      throw new Error(`export failed: ${JSON.stringify(result.error)}`);
    }
    const { json, floats } = readGlb(result.glb);
    const lower = json.nodes.find(({ extras }) => extras?.part === 'lower')!;
    const primitives = json.meshes[lower.mesh!]!.primitives;
    const blade = resolve(assembly, gunDomain)
      .defs.get('lower')!
      .solids.filter(({ id }) => isTriggerBlade(id));
    expect(blade.length).toBeGreaterThan(0);
    const smooth = primitives.filter(({ extras }) => extras?.voxelGrain === undefined);
    expect(smooth.map(({ extras }) => extras?.solids)).toEqual([blade.map(({ id }) => id)]);
    const voxels = primitives.filter(({ extras }) => extras?.voxelGrain !== undefined);
    expect(voxels.flatMap(({ extras }) => extras?.solids ?? []).filter(isTriggerBlade)).toEqual([]);
    // Below the guard's top bar the blade hangs in the open guard, where no voxel may draw it.
    const { metresPerUnit } = gunDomain.units;
    const guardTop = u(AR15.lower.triggerGuard.topY) * metresPerUnit;
    const corners = blade.map(localSolidBounds);
    const low = [0, 1, 2].map((axis) => Math.min(...corners.map(([min]) => min[axis]!)) * metresPerUnit);
    const high = [0, 1, 2].map((axis) => Math.max(...corners.map(([, max]) => max[axis]!)) * metresPerUnit);
    const inBlade = (p: readonly number[]) =>
      p[1]! < guardTop - 1e-6 && [0, 1, 2].every((axis) => p[axis]! > low[axis]! && p[axis]! < high[axis]!);
    const voxelPoints = voxels.flatMap(({ attributes }) => {
      const positions = floats(attributes.POSITION);
      return Array.from({ length: positions.length / 3 }, (_, i) => [...positions.subarray(i * 3, i * 3 + 3)]);
    });
    expect(voxelPoints.filter(inBlade)).toEqual([]);
  });

  it('refuses each broken modular AR for the reason a builder would give', () => {
    // The reason each broken-ar15-* fixture is built to show, by the rule that gives it.
    const reasons: Readonly<Record<string, readonly [string, string]>> = {
      'broken-ar15-carry-handle-rail': [
        'ar15-carry-handle-rail',
        'the carry-handle upper has no top rail: rear-sight needs the flat-top upper',
      ],
      'broken-ar15-drop-in-cap': [
        'ar15-drop-in-cap',
        'drop-in handguard needs a front sight base to hold its front; a low-profile gas block has no handguard cap',
      ],
      'broken-ar15-drop-in-gas': [
        'ar15-drop-in-gas',
        'mid-length drop-in handguard does not fit a rifle-length gas system; use the rifle-length drop-in',
      ],
      'broken-ar15-free-float-sight-base': [
        'ar15-free-float-sight-base',
        'free-float handguard (381 mm) runs past the front sight base at 218 mm; fit a low-profile gas block',
      ],
      'broken-ar15-magazine-well': [
        'port-compat',
        'Standard mismatch: lower.magazine is ar15-magazine but magazine.top is ar10-magazine.',
      ],
      'broken-ar15-rear-sight': [
        'ar15-rear-sight',
        'front sight base without a rear sight: add a rail rear sight or an optic',
      ],
      'broken-ar15-sight-height': [
        'ar15-sight-height',
        'flat-top front sight base does not match the rear sight on upper: its sight stands 1.02 mm above the sight line',
      ],
      'broken-ar15-tube-stock': [
        'port-compat',
        'Standard mismatch: receiver-extension.stock is ar-tube-rifle but stock.front is ar-tube-carbine.',
      ],
    };
    const broken = loadFixtures().filter(({ name }) => name.startsWith('broken-ar15-'));
    expect(broken.map(({ name }) => name).sort()).toEqual(Object.keys(reasons).sort());
    for (const fixture of broken) {
      const [rule, message] = reasons[fixture.name]!;
      const messages = validate(fixture, gunDomain)
        .issues.filter((issue) => issue.rule === rule)
        .map((issue) => issue.message);
      expect(messages, fixture.name).toEqual([message]);
    }
  });

  it('aims a flat-top with only an optic past the front sight base, judging no iron sight line', () => {
    const optic = variant('broken-ar15-rear-sight', (assembly) => {
      assembly.parts.sight = { family: 'sight' };
      assembly.connections.push({ from: 'upper.rail', slot: 1, to: 'sight.base' });
    });
    const { resolved, issues } = validate(optic, gunDomain);
    expect(resolved.placed.has('sight')).toBe(true);
    const rules = issues.map(({ rule }) => rule);
    expect(rules).not.toContain('ar15-rear-sight');
    expect(rules).not.toContain('ar15-sight-height');
  });

  // The profile is only what the sight stands on, so every profile must keep every height's sight on its rear sight.
  const sightBaseFamily = gunDomain.families['ar15-front-sight-base']!;
  const sightMatrix = sightBaseFamily.params.profile!.values.flatMap((profile) =>
    sightBaseFamily.params.height!.values.flatMap((height) =>
      [
        { design: 'ar15-rifle-a2', rearHeight: 'carry-handle' },
        { design: 'ar15-carbine-front-sight', rearHeight: 'flat-top' },
      ].map((rear) => ({ profile, height, ...rear })),
    ),
  );
  it.each(sightMatrix)(
    'stands a $profile $height base on $design only at its own height, its line clear to the sight',
    ({ profile, height, design, rearHeight }) => {
      const assembly = loadDesignAssembly(design);
      assembly.parts['front-sight-base']!.params = { height, profile };
      const { resolved, issues } = validate(assembly, gunDomain);
      expect(issues.filter(({ rule }) => rule === 'ar15-sight-height')).toHaveLength(height === rearHeight ? 0 : 1);
      if (height !== rearHeight) {
        return;
      }
      const sightOf = (part: string) => {
        const axis = resolved.defs.get(part)!.axes.find(({ kind }) => kind === 'sight')!;
        return applyPoint(resolved.placed.get(part)!, axis.origin);
      };
      const rearPart = design === 'ar15-rifle-a2' ? 'upper' : 'rear-sight';
      const eye = sightOf(rearPart);
      const post = sightOf('front-sight-base');
      const along = (x: number): Vec3 => [x, eye[1] + ((post[1] - eye[1]) * (x - eye[0])) / (post[0] - eye[0]), 0];
      // The line stops short of a post's rear face by its own half-thickness, so its end stays off the target; an
      // A-frame has no post, and its line runs the same way into the notch between the ears.
      const line = segmentBox(
        eye,
        along(post[0] - u(AR15.frontSightBase.postWidth) / 2 - LINE_HALF_THICKNESS),
        LINE_HALF_THICKNESS,
      );
      // The rail rear sight's aperture is a ring, which penetration sees as its convex hull, hole and all, and the line
      // starts in that hole; so that one ring is left out. Every other solid, the A2's aperture plates included, is
      // tested.
      const isApertureRing = (id: string, solid: Solid) => id === rearPart && solid.kind === 'revolved';
      for (const [id, part] of resolved.defs) {
        const placed = resolved.placed.get(id)!;
        for (const solid of part.solids.filter((solid) => !isApertureRing(id, solid))) {
          expect(penetrationWorld(line, worldSolid(placed, solid)), `${id}.${solid.id}`).toBeLessThanOrEqual(0);
        }
      }
    },
  );

  it("stands the free-float carbine's rail front post on its rear sight's line", () => {
    const { resolved, issues } = validate(loadDesignAssembly('ar15-carbine-free-float'), gunDomain);
    expect(issues).toEqual([]);
    const sightY = (part: string) => {
      const axis = resolved.defs.get(part)!.axes.find(({ kind }) => kind === 'sight')!;
      return applyPoint(resolved.placed.get(part)!, axis.origin)[1];
    };
    expect(sightY('front-sight')).toBeCloseTo(sightY('rear-sight'), 6);
  });

  // No other gun certifies these optics, so the carbine's flat-top is where each must fit: in the rail rear sight's
  // place, with a magnifier's eye point behind the receiver, where the shooter's head can be.
  it("certifies the optics no other gun takes on the free-float carbine's upper rail, in its rear sight's place", () => {
    const assembly = loadDesignAssembly('ar15-carbine-free-float');
    const resolved = resolve(assembly, gunDomain);
    const upperRail = attachmentSlots(resolved).filter(({ id }) => id.startsWith('upper.rail.'));
    const compatibility = attachmentCompatibility(assembly, upperRail);
    expect(compatibility['upper.rail.1']).toContain('ar15-rear-sight');
    const irons = new Set(['rear-sight', 'front-sight']);
    const withoutIrons = {
      ...assembly,
      parts: Object.fromEntries(Object.entries(assembly.parts).filter(([id]) => !irons.has(id))),
      connections: assembly.connections.filter(({ to }) => !irons.has(to.split('.')[0]!)),
    };
    const upper = resolved.defs.get('upper')!;
    const receiverRearX = Math.min(
      ...upper.solids.map((solid) => applyPoint(resolved.placed.get('upper')!, localSolidBounds(solid)[0])[0]),
    );
    for (const type of ['fixed-prism-4x', 'high-mag-5-25x', 'holographic', 'digital-thermal']) {
      const slots = upperRail.filter(({ id }) => compatibility[id]!.includes(`optic-${type}`));
      expect(slots, type).not.toEqual([]);
      const optic = getOptic(type);
      if (optic.magnification === undefined || optic.eyeReliefU === undefined) {
        continue;
      }
      for (const { notchIndex } of slots) {
        const fitted = resolve(
          {
            ...withoutIrons,
            parts: { ...withoutIrons.parts, optic: { family: 'sight', params: { type } } },
            connections: [...withoutIrons.connections, { from: 'upper.rail', slot: notchIndex!, to: 'optic.base' }],
          },
          gunDomain,
        );
        const eye = applyPoint(fitted.placed.get('optic')!, [optic.ocularX - optic.eyeReliefU, optic.opticalAxisY, 0]);
        expect(eye[0], `${type} at notch ${notchIndex}`).toBeLessThan(receiverRearX);
      }
    }
  });

  // Where each optic may stand on the upper's rail is the fit the game offers, so it is pinned; a scope whose line
  // runs low over the handguard is refused while the front post stands on it, and takes the rail once it is off.
  it("certifies each optic on a run of the free-float carbine's upper rail, a scope over the front post refused", () => {
    const loaded = loadGunDesign(designText('ar15-carbine-free-float'));
    if (!(loaded.ok && loaded.design.platform)) {
      throw new Error('the free-float carbine does not load with its platform');
    }
    const { assembly, platform } = loaded.design;
    const resolved = resolve(assembly, gunDomain);
    const frontPost: AttachmentCompatibilityPair[0] = [
      attachmentMountSlot(resolved, 'front-sight', 'rail-top')!,
      'ar15-rail-front-sight',
    ];
    const slots = attachmentSlots(resolved).filter(({ id }) => id.startsWith('upper.rail.') || id === frontPost[0]);
    const optics = ATTACHMENT_IDS.filter((id) => id.startsWith('optic-'));
    const compatibility = attachmentCompatibility(assembly, slots, {
      platform,
      excludedAttachments: ATTACHMENT_IDS.filter((id) => !optics.includes(id) && id !== frontPost[1]),
    });
    const runs = Object.fromEntries(
      optics.map((optic) => {
        const notches = slots
          .filter(({ id }) => id.startsWith('upper.rail.') && compatibility[id]!.includes(optic))
          .map(({ notchIndex }) => notchIndex!);
        // A run has no gaps, so its ends say where the optic may stand.
        expect(notches.length, optic).toBe(notches.length === 0 ? 0 : notches.at(-1)! - notches[0]! + 1);
        return [optic, notches.length === 0 ? 'none' : `${notches[0]}-${notches.at(-1)}`];
      }),
    );
    expect(runs).toEqual({
      'optic-digital-thermal': '7-9',
      'optic-fixed-prism-4x': '5-9',
      'optic-high-mag-5-25x': '7-9',
      'optic-holographic': '4-12',
      // Its rings clamp a hunting rifle's scope bases, not a Picatinny rail.
      'optic-hunting-3-9x': 'none',
      'optic-lpvo-1-6x': '7-9',
      'optic-mini-reflex': '3-13',
      'optic-tube-dot': '3-13',
    });
    const pairs = attachmentCompatibilityPairs(assembly, slots, compatibility);
    const samePlace = (a: AttachmentCompatibilityPair[0], b: AttachmentCompatibilityPair[0]) =>
      a[0] === b[0] && a[1] === b[1];
    const withPost = new Set(
      pairs.flatMap(([a, b]) => {
        if (samePlace(a, frontPost)) {
          return [b[1]];
        }
        return samePlace(b, frontPost) ? [a[1]] : [];
      }),
    );
    // The 3-9x is on no notch at all; the others' lines run through the post.
    expect(optics.filter((optic) => !withPost.has(optic)).sort()).toEqual([
      'optic-high-mag-5-25x',
      'optic-hunting-3-9x',
      'optic-lpvo-1-6x',
    ]);
  });

  // A red dot is seen through with the irons standing on its line; a magnifier is seen through from its eye point, so
  // a rear sight between its eyepiece and that point blinds it.
  it.each([
    { type: 'holographic', messages: [] },
    {
      type: 'fixed-prism-4x',
      messages: ['rear-sight intrudes 0.33u into the eye path volume of optic (sight).'],
    },
  ])("fits a $type ahead of the free-float carbine's rail rear sight: $messages", ({ type, messages }) => {
    const assembly = loadDesignAssembly('ar15-carbine-free-float');
    assembly.parts.optic = { family: 'sight', params: { type } };
    assembly.connections.push({ from: 'upper.rail', slot: 9, to: 'optic.base' });
    expect(validate(assembly, gunDomain).issues.map(({ message }) => message)).toEqual(messages);
  });

  it('exports the carbine action through the sourced stroke, and its cover and stock moving through their own stops', () => {
    const result = exportGunGlb(
      loadDesignAssembly('ar15-carbine-free-float'),
      { id: 'ar15_motion_test', file: 'assets/models/ar15_motion_test.glb' },
      { appearanceProfile: 'ar' },
    );
    if (!result.ok) {
      throw new Error(`export failed: ${JSON.stringify(result.error)}`);
    }
    const { action, moving } = result.modelEntry.gun;
    const travelOf = (motion: Motion) => motion.stages.find((stage) => stage.kind === 'slide')?.travel;
    const stroke = AR15.boltCarrier.stroke.mm / 1000;
    expect(travelOf(action!.parts.carrier!.motion)).toBeCloseTo(stroke, 6);
    expect(travelOf(action!.parts.handle!.motion)).toBeCloseTo(stroke, 6);
    const motionOf = (part: string) => moving!.find(({ node }) => node.startsWith(`${part}:`))!.motion;
    expect(moving!.map(({ node }) => node.split(':')[0]).sort()).toEqual(['port-cover', 'stock']);
    const cover = motionOf('port-cover');
    expect(cover.stages.map(({ kind }) => kind)).toEqual(['hinge']);
    expect(cover.stages[0]!.kind === 'hinge' && cover.stages[0]!.angle).toBeCloseTo(AR15.portCover.openAngle.deg, 6);
    const stock = motionOf('stock');
    expect(stock.stops).toHaveLength(AR15.stock.positions.count);
    const pitch = AR15.stock.pitch.mm / 1000;
    expect(travelOf(stock)).toBeCloseTo((AR15.stock.positions.count - 1) * pitch, 6);
  });

  it("draws the free-float carbine's rail sights in its upper's metal, fitted and alone", () => {
    const fitted = exportGunGlb(
      loadDesignAssembly('ar15-carbine-free-float'),
      { id: 'ar15_finish_test', file: 'assets/models/ar15_finish_test.glb' },
      { appearanceProfile: 'ar' },
    );
    if (!fitted.ok) {
      throw new Error(`export failed: ${JSON.stringify(fitted.error)}`);
    }
    const metalOf = (glb: Uint8Array, node: string) => {
      const { json } = readGlb(glb);
      const mesh = json.nodes.find(({ name }) => name?.startsWith(`${node}:`))!.mesh!;
      return json.materials[json.meshes[mesh]!.primitives[0]!.material!]!.extras?.materialId;
    };
    const upperMetal = metalOf(fitted.glb, 'upper');
    expect(upperMetal).toBe('alu-anodized-black');
    for (const [node, id] of [
      ['rear-sight', 'ar15-rear-sight'],
      ['front-sight', 'ar15-rail-front-sight'],
    ] as const) {
      expect(metalOf(fitted.glb, node), node).toBe(upperMetal);
      const alone = exportAttachmentGlb(id, { id: 'ar15_sight_test', file: 'assets/models/ar15_sight_test.glb' });
      if (!alone.ok) {
        throw new Error(`export failed: ${JSON.stringify(alone.error)}`);
      }
      expect(metalOf(alone.glb, id), id).toBe(upperMetal);
    }
  });

  // The doll's support hand and the press check's fingers seat by these anchors, so every v2 design must export them.
  it.each(['ar15-carbine-free-float', 'ar15-carbine-front-sight', 'ar15-rifle-a2'])(
    'exports %s with the anchors the hands seat by',
    (design) => {
      const result = exportGunGlb(
        loadDesignAssembly(design),
        { id: 'ar15_anchor_test', file: 'assets/models/ar15_anchor_test.glb' },
        { appearanceProfile: 'ar' },
      );
      if (!result.ok) {
        throw new Error(`export failed: ${JSON.stringify(result.error)}`);
      }
      const { anchors, grip } = result.modelEntry;
      expect(Object.keys(anchors!).sort()).toEqual(['butt', 'charging_handle', 'ejection', 'muzzle', 'support']);
      // The support hand cups the handguard below the bore and ahead of the grip; the T stands above the bore behind
      // the port.
      expect(anchors!.support![1]).toBeLessThan(0);
      expect(anchors!.support![2]).toBeGreaterThan(grip!.at[2]);
      expect(anchors!.charging_handle![1]).toBeGreaterThan(0);
      expect(anchors!.charging_handle![2]).toBeLessThan(anchors!.ejection![2]);
    },
  );

  it('takes a rail front sight for no rear sight', () => {
    const front = variant('broken-ar15-rear-sight', (assembly) => {
      assembly.parts['rail-front-sight'] = { family: 'rail-front-sight' };
      assembly.connections.push({ from: 'upper.rail', slot: 1, to: 'rail-front-sight.base' });
    });
    expect(validate(front, gunDomain).issues.map(({ rule }) => rule)).toEqual(['ar15-rear-sight']);
  });

  // An optic's foot centred on a notch stands over that notch's cross slot, where its recoil lug sits: it bears on the
  // teeth either side of a slot, and on nothing over a gap any wider.
  it.each([
    { gap: 'a slot wide', widenedBy: 0, messages: [] },
    {
      gap: 'a hair wider than a slot',
      widenedBy: 0.01,
      messages: [
        'optic (mini-reflex) needs rail-top with 3.5u contact length and 1.5u width; upper.rail offers rail-top with ' +
          `${16 * u(AR15.rail.pitch)}u span at slot 8. mount foot is not supported by a physical receiver top solid.`,
      ],
    },
  ])("seats an optic's foot over a gap $gap between the upper rail's teeth: $messages", ({ widenedBy, messages }) => {
    const notch = 8;
    const assembly = loadDesignAssembly('ar15-carbine-free-float');
    const irons = new Set(['rear-sight', 'front-sight']);
    const optic = {
      ...assembly,
      parts: {
        ...Object.fromEntries(Object.entries(assembly.parts).filter(([id]) => !irons.has(id))),
        optic: { family: 'sight', params: { type: 'mini-reflex' } },
      },
      connections: [
        ...assembly.connections.filter(({ to }) => !irons.has(to.split('.')[0]!)),
        { from: 'upper.rail', slot: notch, to: 'optic.base' },
      ],
    };
    // The tooth behind a notch's slot shares its index; cutting its front face back widens that slot alone.
    const upper = gunDomain.families['ar15-upper']!;
    const domain = {
      ...gunDomain,
      families: {
        ...gunDomain.families,
        'ar15-upper': {
          ...upper,
          build: (params: Readonly<Record<string, string>>) => {
            const def = upper.build(params);
            return {
              ...def,
              solids: def.solids.map((solid) =>
                solid.id === `rail-tooth-${notch}` && solid.kind === 'box'
                  ? {
                      ...solid,
                      box: {
                        center: [solid.box.center[0] - widenedBy / 2, solid.box.center[1], solid.box.center[2]] as Vec3,
                        half: [solid.box.half[0] - widenedBy / 2, solid.box.half[1], solid.box.half[2]] as Vec3,
                      },
                    }
                  : solid,
              ),
            };
          },
        },
      },
    };
    const { issues } = validate(optic, domain);
    expect(issues.filter(({ rule }) => rule === 'optic-mount-fit').map(({ message }) => message)).toEqual(messages);
  });
});
