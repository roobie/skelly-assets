---
type: breaking
---
`manifest.json` has a schema, `ManifestSchema` from `@skelly/thing-core/schema`, and a `formatVersion` (1); each field's meaning moved from `_doc` onto its description in the schema, and every release carries the schema as `manifest.schema.json` (JSON Schema, draft-07, structure only). `ModelPointSchema` (and so `UnitVectorSchema`) and a `display` or `label` `size` now refuse extra numbers instead of dropping them. Skelly's workspace install gains `@valibot/to-json-schema`, and `ajv` 8.20.0 with its four dependencies, so its lockfile changes when it moves its pin.

Upgrade:
- Validate the manifest with `ManifestSchema`, or with `manifest.schema.json` from the release, or compare its `formatVersion` to `MANIFEST_FORMAT_VERSION` from `@skelly/thing-core/schema` (1 for this release), rather than reading `_doc`; refuse a manifest of a version you do not know.
- Check any data you validate with `ModelPointSchema`, or a `display` or `label` you validate with the model schema, for a point of more than three numbers or a `size` of more than two; both are now refused.

`manifest.json` is about 9.4 kB smaller (4,618,528 to 4,609,132 bytes); a release gains one file, `manifest.schema.json`, 33,089 bytes beside the archives.
