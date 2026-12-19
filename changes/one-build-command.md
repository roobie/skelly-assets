---
type: changed
---
`tools/build.mjs` builds the complete tree, mobs and sounds included, and takes mob and sound ids beside model ids. `tools/build_mobs.sh` and `tools/build-all.mjs` are gone, and `tools/mobs.mjs` and `tools/sounds.mjs` are no longer commands: build every mob with `tools/build_models.sh`, or one by id with `tools/build_models.sh <id>`, and give `--out <dir>` to build elsewhere.
