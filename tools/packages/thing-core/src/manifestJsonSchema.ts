// The manifest's schema as the JSON Schema a release ships beside manifest.json, so a consumer that holds only release
// files checks the manifest's structure and reads each field's meaning without this repository.
import { type JsonSchema, type OverrideActionContext, toJsonSchema } from '@valibot/to-json-schema';
import { ManifestSchema } from './manifestSchema.ts';

/**
 * What JSON Schema cannot say, a rule across a value's fields, is a `check`: it stays in the schema as the `$comment`
 * naming it, a keyword every validator ignores, so the file tells a consumer which rules it leaves to the build and a
 * check that changes changes the file. A number a JSON file holds is finite, so `finite` adds nothing to say.
 */
const keepCheckAsComment = ({ valibotAction, jsonSchema }: OverrideActionContext): JsonSchema | undefined => {
  if (valibotAction.type === 'finite') return jsonSchema;
  if (valibotAction.type !== 'check') return undefined;
  const message = 'message' in valibotAction ? valibotAction.message : undefined;
  if (typeof message !== 'string' || message === '')
    throw new Error('a check in the manifest schema must name its rule with a message, which the schema file shows');
  return { ...jsonSchema, $comment: [jsonSchema.$comment, message].filter(Boolean).join('; ') };
};

/**
 * The JSON Schema of `ManifestSchema`: its structure and every field's description. The rules between a value's
 * fields, which JSON Schema cannot express, are enforced where the manifest is built and show only as `$comment`s.
 */
export const manifestJsonSchema = (): JsonSchema =>
  toJsonSchema(ManifestSchema, { target: 'draft-07', overrideAction: keepCheckAsComment });
