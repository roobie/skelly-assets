#!/bin/bash
# The one command that builds the produced tree from the sources in models/ into built/: models, mobs and sounds, or with
# ids only those rows, whichever kind each is. Needs the node in .node-version and, the first time, network access for
# `npm ci` and the pinned jsonnet binary (see tools/README.md).
# Usage: tools/build_models.sh [--out dir] [--cache dir | --no-cache] [id ...]
set -e
cd "$(dirname "$0")"
[ -d node_modules ] || npm ci --no-audit --no-fund
exec node build.mjs "$@"
