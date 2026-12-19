---
type: breaking
---
`tools/build.mjs` builds the complete tree, mobs and sounds included, and takes mob and sound ids beside model ids. `tools/build-all.mjs`, `tools/build_mobs.sh` and `npm run build` in `tools/` are gone, and `tools/mobs.mjs` and `tools/sounds.mjs` are no longer commands.

Upgrade:
- Replace `tools/build-all.mjs` and `npm run build` in `tools/` with `node tools/build.mjs`.
- Replace `tools/build_mobs.sh` with `tools/build_models.sh`, which with no ids builds the whole tree, mobs included, or with ids only those rows; give `--out <dir>` to build elsewhere.
- Stop running `tools/mobs.mjs` and `tools/sounds.mjs`; `node tools/build.mjs <id>` builds a single mob or sound.
