---
type: breaking
---
`manifest.json` has a schema, `ManifestSchema`, exported from `@skelly/thing-core/schema`, and a `formatVersion` (1) that the schema accepts alone and that is raised only when the manifest's shape changes. Each field's meaning moved from the manifest's `_doc` string onto the field's description in the schema, and `_doc` is gone from the manifest. The README says how three's `GLTFLoader` changes these files.

Upgrade:
- Validate the manifest with `ManifestSchema`, or compare its `formatVersion` to `MANIFEST_FORMAT_VERSION` from `@skelly/thing-core/schema` (1 for this release), rather than reading `_doc`; refuse a manifest of a version you do not know.

`manifest.json` is about 9.4 kB smaller (4,618,528 to 4,609,132 bytes).
