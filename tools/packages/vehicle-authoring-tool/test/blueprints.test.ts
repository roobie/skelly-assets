import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { blueprintIssues, checkedExport, loadSavedBlueprint, saveBlueprint } from '../src/editor.ts';

const directory = new URL('../../../../models/vehicle-blueprints/', import.meta.url);

describe('authoring blueprint inputs', () => {
  for (const file of readdirSync(directory).filter((name) => name.endsWith('.json'))) {
    it(`opens and exports ${file} as a schema-valid saved row`, () => {
      const text = readFileSync(new URL(file, directory), 'utf8');
      const blueprint = loadSavedBlueprint(text);
      expect(blueprintIssues(blueprint)).toEqual([]);
      expect(loadSavedBlueprint(saveBlueprint(blueprint))).toEqual(blueprint);
      expect(checkedExport(blueprint)).toEqual({ vehicleBlueprints: [blueprint] });
      // A blueprint with no load-out exports as the row that was read, nothing added.
      expect(checkedExport(blueprint).vehicleBlueprints[0]).toEqual(JSON.parse(text));
    });
  }
});
