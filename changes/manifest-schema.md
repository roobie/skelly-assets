---
type: breaking
---
`manifest.json` has a schema, `ManifestSchema`, exported from `@skelly/thing-core/schema`, and a `formatVersion` (1) that the schema accepts alone and that is raised only when the manifest's shape changes. Each field's meaning moved from the manifest's `_doc` string onto the field's description in the schema, and `_doc` is gone from the manifest. The README says how three's `GLTFLoader` changes these files.

Every release also carries `manifest.schema.json`, that schema as a JSON Schema (draft-07) with each field's description; it checks structure only, since JSON Schema cannot express the rules between fields (a volume comes with a mass, `covers` appears once, vectors are unit vectors, lengths are positive), which the build enforces and the file names in `$comment`s.

`ModelPointSchema`, and so every point in a sidecar, the manifest and anything you validate with it, now refuses more than three numbers instead of dropping the extras.

Skelly's workspace install gains `@valibot/to-json-schema`, and `ajv` 8.20.0 with its four dependencies, so its lockfile changes when it moves its pin.

Upgrade:
- Validate the manifest with `ManifestSchema`, or with `manifest.schema.json` from the release, or compare its `formatVersion` to `MANIFEST_FORMAT_VERSION` from `@skelly/thing-core/schema` (1 for this release), rather than reading `_doc`; refuse a manifest of a version you do not know.
- Check any data of your own that you validate with `ModelPointSchema` for a point of more than three numbers, which is now refused.

`manifest.json` is about 9.4 kB smaller (4,618,528 to 4,609,132 bytes). A release gains one file, `manifest.schema.json`, 33,089 bytes beside the archives.
