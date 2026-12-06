import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DESIGNS } from '../src/cli/content.ts';
import { exportFileText } from '../src/cli/exportFile.ts';
import { designAppearance, loadGunDesign } from '../src/gun/designLoader.ts';
import { gunDomain } from '../src/gun/domain.ts';
import { GUN_APPEARANCE } from '../src/gun/palette.ts';
import { TEMPLATES } from '../src/gun/templates.ts';
import { editorStateFromDesign, saveDesign } from '../src/viewer/designEditor.ts';

const designText = (name: string) => readFileSync(join(DESIGNS, `${name}.json`), 'utf8');
const withFields = (name: string, fields: Record<string, unknown>) =>
  JSON.stringify({ ...JSON.parse(designText(name)), ...fields });

interface Marked {
  readonly materialId?: string;
  readonly paintable?: string;
  readonly colourMultiplier?: readonly number[];
}
/** The extras of each material of an exported file. */
const materialsOf = (text: string): { readonly marks: readonly Marked[]; readonly paintable: unknown } => {
  const exported = exportFileText(text, { id: 'gun', file: 'assets/models/gun.glb' }, {});
  if (!exported.ok) {
    throw new Error(exported.message);
  }
  const { glb } = exported;
  const view = new DataView(glb.buffer, glb.byteOffset, glb.byteLength);
  const json = JSON.parse(new TextDecoder().decode(glb.subarray(20, 20 + view.getUint32(12, true)))) as {
    materials: readonly { extras?: Marked }[];
  };
  return { marks: json.materials.map(({ extras }) => extras ?? {}), paintable: exported.modelEntry.paintable };
};

const loaded = (text: string) => {
  const result = loadGunDesign(text);
  if (!result.ok) {
    throw new Error(result.error.message);
  }
  return result.design;
};

describe('a gun design declares paintable finish slots', () => {
  // A part drawn from a family takes the design's finish; a part that names a catalogue item brings its own.
  it.each([
    ['sks-carbine', 'families'],
    ['archetype-ak-akm', 'catalogue items'],
  ])('%s, built of %s, marks every furniture surface and no other', (name) => {
    const design = loaded(designText(name));
    expect(design.paintable).toEqual(['furniture']);
    const { marks, paintable } = materialsOf(designText(name));
    const furniture = designAppearance(design).finish?.furniture;
    expect(furniture).toBeDefined();
    const marked = marks.filter((mark) => mark.paintable !== undefined);
    expect(marked.length).toBeGreaterThan(0);
    for (const mark of marked) {
      expect(mark).toMatchObject({ paintable: 'furniture', materialId: furniture });
      // A repaint swaps in the finish's own material, so a marked surface carries no shade of its own.
      expect(mark.colourMultiplier).toEqual([1, 1, 1]);
    }
    expect(marks.filter((mark) => mark.materialId === furniture && mark.paintable === undefined)).toEqual([]);
    expect(paintable).toEqual(['furniture']);
  });

  it('leaves a design that declares none unmarked', () => {
    const text = withFields('archetype-ak-akm', { paintable: undefined });
    const { marks, paintable } = materialsOf(text);
    expect(marks.filter((mark) => mark.paintable !== undefined)).toEqual([]);
    expect(paintable).toBeUndefined();
  });

  it("takes a paintable slot's default look from the template when the design names no finish", () => {
    const design = loaded(designText('archetype-ak-akm'));
    expect(design.finish?.furniture).toBeUndefined();
    expect(designAppearance(design)).toEqual({
      appearanceProfile: 'ak',
      finish: { furniture: GUN_APPEARANCE.gun.profileFinishes.ak.furniture },
      paintable: ['furniture'],
    });
  });

  it('keeps the slots through the editor', () => {
    const design = loaded(designText('archetype-ak-akm'));
    const template = TEMPLATES.find(({ name }) => name === design.template);
    const saved = saveDesign(editorStateFromDesign(design, template), gunDomain);
    if (!saved.ok) {
      throw new Error(saved.reason);
    }
    expect(loaded(saved.text).paintable).toEqual(['furniture']);
  });

  it('refuses a slot neither the design nor its template gives a finish', () => {
    const result = loadGunDesign(withFields('ar15-carbine-free-float', { paintable: ['furniture'] }));
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toMatchObject({ code: 'invalid-shape', path: 'paintable' });
      expect(result.error.message).toContain('no finish to be its default look');
    }
  });

  it('refuses to export a slot that colours no surface of the gun', () => {
    const text = withFields('archetype-pistol', { paintable: ['furniture'] });
    const exported = exportFileText(text, { id: 'gun', file: 'assets/models/gun.glb' }, {});
    expect(exported.ok).toBe(false);
    if (!exported.ok) {
      expect(exported.message).toContain('paintable slot furniture colours no surface of the gun');
    }
  });

  it.each([
    ['a value that is no list', 'furniture', 'expected a list'],
    ['an empty list', [], 'expected a list'],
    ['a slot listed twice', ['furniture', 'furniture'], 'listed twice'],
    ['a slot guns do not have', ['cloth'], 'unknown gun finish slot'],
    ['a gun slot that is no shared paint area', ['metal'], 'not a shared paint area'],
  ])('refuses %s', (_name, paintable, message) => {
    const result = loadGunDesign(withFields('archetype-ak-akm', { paintable }));
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toMatchObject({ code: 'invalid-shape', path: 'paintable' });
      expect(result.error.message).toContain(message);
    }
  });
});
