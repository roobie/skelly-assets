---
type: breaking
---
`manifest.json` has a schema, `ManifestSchema`, exported from `@skelly/thing-core/schema`, and a `formatVersion` (1) that the schema accepts alone and that is raised only when the manifest's shape changes. Each field's meaning moved from the manifest's `_doc` string onto the field's description in the schema, and `_doc` is gone from the manifest. The README says how three's `GLTFLoader` changes these files.

Upgrade:
- Validate the manifest with `ManifestSchema`, or compare its `formatVersion` to the one you read, rather than reading `_doc`; refuse a manifest of a version you do not know.
