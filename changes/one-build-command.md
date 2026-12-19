---
type: changed
---
`tools/build.mjs` builds the complete tree, mobs and sounds included, and takes mob and sound ids beside model ids. `tools/build-all.mjs` and `npm run build` in `tools/` are gone, since `node tools/build.mjs` does their work; `tools/build_mobs.sh` is gone too, and `tools/mobs.mjs` and `tools/sounds.mjs` are no longer commands: build every mob with `tools/build_models.sh`, or one by id with `tools/build_models.sh <id>`, and give `--out <dir>` to build elsewhere.
