#!/bin/sh
# Stop hook: Claude may not end a turn while dev-proc check fails.
# Exit 2 hands the problems back to Claude; a second stop in a row passes, so an unfixable problem cannot loop.
# A host without dev-proc (or chirp) passes silently, and one without jq passes with a note: a missing tool is not a
# records problem to hand back.
script="$HOME/.agents/skills/dev-proc/scripts/dev-proc.janet"
if ! command -v chirp >/dev/null 2>&1 || [ ! -f "$script" ]; then exit 0; fi
if ! command -v jq >/dev/null 2>&1; then
  echo 'dev-proc-gate: jq is missing, so the gate is skipped' >&2
  exit 0
fi
if jq -e '.stop_hook_active == true' >/dev/null 2>&1; then exit 0; fi
if out=$(chirp "$script" check 2>&1); then exit 0; fi
printf 'dev-proc check fails; fix it before ending the turn:\n%s\n' "$out" >&2
exit 2
